// 물리와 화면이 함께 쓰는 숫자. 손맛을 맞출 때는 이 파일만 고친다.
// 길이 단위는 "좌표 단위"다. 얼음판 중앙이 (0, 0), 오른쪽 +x, 아래쪽 +y.

/** 얼음판 반지름 (MVP는 매 라운드 동일) */
export const ICE_RADIUS = 10;

/** 펭귄 충돌 반지름 */
export const PENGUIN_RADIUS = 1;

/** 첫 배치 원의 반지름 = ICE_RADIUS * SPAWN_RATIO */
export const SPAWN_RATIO = 0.6;

/** 화면에 보내는 프레임 간격(ms) */
export const FRAME_MS = 50;

/** 한 프레임을 몇 번 나눠 계산할지. 클수록 충돌이 정확하다. */
export const SUBSTEPS = 8;

/** 세기 100일 때 처음 속도 (좌표 단위/초) */
export const MAX_SPEED = 16;

/** 마찰로 인한 감속 (좌표 단위/초²). 세기 100 → 약 MAX_SPEED²/(2*FRICTION) 만큼 미끄러진다. */
export const FRICTION = 6;

/** 충돌 반발 계수. 1이면 완전 탄성, 작을수록 덜 튕긴다. */
export const RESTITUTION = 0.9;

/** 이 속도보다 느리면 멈춘 것으로 본다 (좌표 단위/초) */
export const STOP_SPEED = 0.05;

/** 안전장치: 한 라운드 최대 프레임 수 (50ms × 400 = 20초) */
export const MAX_FRAMES = 400;

/** 라운드가 끝날 때마다 줄일 얼음판 반지름. MVP는 0(줄이지 않음). */
export const ICE_SHRINK_PER_ROUND = 0;

/** 얼음판이 이보다 작아지지는 않는다 */
export const MIN_ICE_RADIUS = 4;
