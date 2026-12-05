# client/game — 게임 화면 (역할 C)

| 파일               | 하는 일                                                                                 |
| ------------------ | --------------------------------------------------------------------------------------- |
| `settings.js`      | C 전용 설정값 (세기 100 드래그 거리 150px 등, A와 합의 전 임시값)                       |
| `aim.js`           | 드래그 조준. 드래그한 방향 그대로, 오른쪽 0°·아래 90°, 세기 0~100                       |
| `replay.js`        | 서버 프레임을 `frameMs` 간격으로 보간해서 부드럽게 재생                                 |
| `renderer.js`      | 얼음판, 펭귄, 닉네임, 화살표, 세기 게이지, 남은 시간, 탈락 효과 그리기                  |
| `screen.js`        | 위 기능을 묶어 연결 함수(`onRoundStart`, `onFrames`, `onRoundResult`, `sendAim`)와 연결 |
| `mock/net.mock.js` | B의 `client/net/` 대신 쓰는 가짜 연결 함수                                              |
| `mock/frames.json` | 손으로 만든 가짜 프레임 파일 (파랑 펭귄이 밀려 떨어지는 장면)                           |
| `dev.html`         | C 혼자 확인하는 페이지                                                                  |

## 확인 방법

1. 저장소 최상위에서 `npm install` 후 `npm run dev`
2. 브라우저에서 `http://localhost:3000/game/dev.html`
3. **가짜 프레임 파일 재생**: `mock/frames.json` 재생, 파랑 펭귄 탈락 효과 확인
4. **모의 라운드 시작**: 10초 동안 드래그로 조준하면 개발자 도구 콘솔에
   `[C] 조준 제출 {roundId, angleDeg, power}`가 찍힘

## B와 합칠 때

`client/main.js`의 `import * as net from './game/mock/net.mock.js'`를 B의 연결 함수 파일로 바꾸고,
참가자 목록은 `onLobby`로 받은 값을 넘기면 된다. `client/index.html`에 `<canvas id="game">`과
`<script type="module" src="/main.js">`를 넣는 건 B와 정한다.
