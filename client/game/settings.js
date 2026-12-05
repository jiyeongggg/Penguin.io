// 게임 화면(C) 전용 설정값.
// 물리와 관련된 공동 숫자는 shared/config.js가 생기면 그쪽을 따른다.

/** 세기 100이 되는 드래그 거리(화면 픽셀). A와 합의 전 임시값. */
export const MAX_DRAG_PX = 150;

/** 얼음판이 캔버스에서 차지하는 반지름 비율 (캔버스 짧은 변의 절반 기준) */
export const BOARD_FILL = 0.8;

/** 펭귄을 그릴 반지름(좌표 단위). 충돌 반지름이 정해지면 맞춘다. */
export const PENGUIN_RADIUS = 1;

/** 탈락 연출 길이(ms) */
export const ELIMINATION_MS = 700;
