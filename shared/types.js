// 펭귄은 어떤 값을 갖나?
// id, 닉네임, x, y, 살아있는지, 색깔

// 좌표의 원점은 얼음판 중앙

// 조준 각도 단위는 도(°), 세기 범위는 0~100

// 화면 배치:
// 중앙 상단에 n라운드
// 중앙 하단에 게이지
// 좌측에 플레이어 상태 (생존, 사망)
// 중앙에 얼음판
// 펭귄 n마리
// 드래그 시 화살표 (세기에 따라 크기 바뀜)

// Penguin.io MVP 데이터 형식 · 팀 검토 초안

/*
 * MVP 연결 규약 제안 · A/B/C 검토용
 *
 * Socket.IO 이벤트
 * 브라우저 → 서버
 * - lobby:join       { nickname: string } → 응답 { ok: true, player: Player }
 * - game:start       별도 데이터 없이 요청 → 응답 { ok: true }
 * - round:aim        AimSubmission → 응답 { ok: true }
 * 세 요청 모두 거절 시 { ok: false, message: string }으로 해당 브라우저에 응답한다.
 *
 * 서버 → 브라우저
 * - lobby:state      { players: Player[] } · 로비 목록이 바뀌거나 로비로 돌아올 때
 * - round:start      RoundStart · 조준 시작과 마감 시각 안내
 * - round:frames     RoundFrames · 마감 뒤 발사 결과를 한 번에 전송
 * - round:result     RoundResult · 프레임 재생 시간 뒤 결과 안내
 *
 * 서버 진행 규칙 (B)
 * - 방은 하나다. 로비에서 닉네임 앞뒤 공백을 제거하고 빈 값은 거절한다.
 *   입장한 참가자가 2명 이상일 때 누구나 시작을 요청할 수 있다. 서버는
 *   로비에서 들어온 첫 유효 요청으로만 경기를 시작한다.
 * - roundId는 서버가 시작한 첫 라운드에서 1이고, 새 경기에서도 이어서 증가한다.
 *   조준 창은 10초다. 서버 수신 시각이 aimEndsAt보다 이르고, 조준 단계의
 *   생존 참가자가 현재 roundId와 유효한 각도·세기를 보내야 접수한다.
 *   같은 라운드에 다시 제출하면 마지막으로 접수한 값으로 갱신한다.
 * - 서버는 제출자의 연결로 playerId를 확인하고 조준값을 서버에 보관한다.
 *   미제출과 조준 중 연결 종료는 이전에 제출했어도 angleDeg: 0, power: 0으로 넘긴다.
 *   진행 중 새 입장과 재입장은 경기 종료 뒤 로비에서 받는다. 모두 연결을
 *   끊으면 진행 타이머를 정리하고 로비로 돌아간다.
 * - round:frames를 보낸 뒤 (frames.length - 1) * frameMs가 지나면 round:result를
 *   보낸다. 결과 표시 시간 2초 뒤, 경기가 진행 중이면 다음 round:start를
 *   보내고 끝났으면 연결된 참가자와 함께 로비로 돌아간다.
 *
 * 물리 함수 입출력 (A/B)
 * - createGame(players: Player[]) → PenguinState[] · 첫 배치
 * - simulate(penguins: PenguinState[], aims: SimulationAim[])
 *   → { frameMs: number, frames: PenguinState[][] }
 *   frames[0]은 발사 전 상태이고, 마지막 프레임은 이동이 끝난 상태다.
 * - endRound(before: PenguinState[], after: PenguinState[])
 *   → { penguins: PenguinState[], eliminatedIds: string[], finished: boolean,
 *       winnerId: string | null }
 *   before는 조준 시작 상태, after는 마지막 프레임이다. B는 판정이 반영된
 *   penguins를 다음 라운드에 쓰고, 결과 필드에 roundId를 붙여 보낸다.
 *   직진 모의 물리도 이 입출력을 따른다.
 *
 * 물리와 화면 규약 (A/C)
 * - 이번 주 MVP는 모든 라운드에 같은 얼음판 반지름을 사용한다. B는 A의 탈락
 *   판정에 사용하는 고정 반지름을 매 라운드 RoundStart.iceRadius로 보내고,
 *   C는 받은 반지름으로 얼음판을 그린다. 라운드별 축소는 후속 작업에서 정한다.
 * - 얼음판 반지름과 펭귄 충돌 반지름을 같은 좌표 단위로 정한다. C는 (0, 0)을
 *   화면에 그린 얼음판의 중앙에 놓고, 위치와 반지름에 같은 픽셀 배율을 적용한다.
 * - 드래그한 방향으로 발사한다. C는 같은 방향으로 조준 화살표를 표시하고
 *   오른쪽은 0°, 아래쪽은 90°로 보낸다. power가 100이 되는 드래그 거리는
 *   A와 C가 정한다.
 * - 펭귄 중심과 얼음판 중심 사이의 거리가 얼음판 반지름보다 커지는 첫
 *   프레임에서 탈락한다. A는 그 프레임부터 alive를 false로 기록한다.
 *   C는 프레임의 좌표와 alive에 따라 재생하고, 최종 탈락과 승자는 서버
 *   결과로 표시한다.
 *
 * 브라우저 연결 함수 (B/C)
 * - joinLobby(nickname), startGame(), sendAim(aim)은 서버 응답을 Promise로 돌려준다.
 * - onLobby(cb), onRoundStart(cb), onFrames(cb), onRoundResult(cb)는 각 서버
 *   이벤트의 데이터를 cb에 넘긴다. C는 현재 roundId에 해당하는 프레임을
 *   재생하고, 결과가 먼저 도착하면 마지막 프레임까지 재생한 뒤 표시한다.
 */

/**
 * 로비에 입장한 참가자. 같은 playerId를 물리와 화면에서도 사용한다.
 * @typedef {Object} Player
 * @property {string} playerId - 서버에서 부여한 참가자 ID
 * @property {string} nickname - 화면에 표시할 닉네임
 * @property {string} color - 화면에 표시할 펭귄 색상
 */

/**
 * 특정 시점의 펭귄 상태. 좌표 원점은 얼음판 중앙이다.
 * @typedef {Object} PenguinState
 * @property {string} playerId - 이 펭귄을 조작하는 참가자의 ID
 * @property {number} x - 가로 좌표. 오른쪽으로 갈수록 증가한다.
 * @property {number} y - 세로 좌표. 아래쪽으로 갈수록 증가한다.
 * @property {boolean} alive - 생존 여부
 */

/**
 * 브라우저에서 서버로 제출하는 조준값.
 * @typedef {Object} AimSubmission
 * @property {number} roundId - 조준을 제출할 라운드 번호. 1부터 시작한다.
 * @property {number} angleDeg - 조준 각도. 0° 이상 360° 미만.
 *   0°는 오른쪽, 90°는 아래쪽이다.
 * @property {number} power - 발사 세기. 0~100.
 */

/**
 * 서버가 물리 함수에 넘기는 참가자 한 명의 조준값.
 * 미제출 또는 조준 중 연결 종료 시 power를 0으로 전달한다.
 * @typedef {Object} SimulationAim
 * @property {string} playerId - 조준한 참가자의 ID
 * @property {number} angleDeg - 조준 각도(도)
 * @property {number} power - 발사 세기. 0~100.
 */

/**
 * 서버가 조준을 시작할 때 보내는 데이터.
 * @typedef {Object} RoundStart
 * @property {number} roundId - 시작하는 라운드 번호
 * @property {number} aimEndsAt - 조준 마감 시각. 유닉스 시간(ms).
 * @property {number} iceRadius - 얼음판 반지름. 펭귄 좌표와 같은 단위를 쓰며 MVP에서는 매 라운드 동일하다.
 * @property {PenguinState[]} penguins - 조준 시작 시점의 펭귄 상태 목록
 */

/**
 * 발사 후 화면에서 재생할 이동 데이터.
 * @typedef {Object} RoundFrames
 * @property {number} roundId - 이 프레임이 속한 라운드 번호
 * @property {number} frameMs - 프레임 사이의 재생 간격(ms)
 * @property {PenguinState[][]} frames - 시간순 프레임. 한 프레임은 펭귄 상태 목록이다.
 */

/**
 * 한 라운드의 결과.
 * @typedef {Object} RoundResult
 * @property {number} roundId - 종료된 라운드 번호
 * @property {string[]} eliminatedIds - 이번 라운드에서 탈락한 참가자 ID 목록
 * @property {boolean} finished - 경기 전체의 종료 여부
 * @property {?string} winnerId - 승자 ID. 경기가 진행 중이거나 무승부면 null.
 */
