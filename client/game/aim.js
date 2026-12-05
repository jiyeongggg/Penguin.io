// 드래그 조준: 드래그한 방향 그대로 발사한다.
// 오른쪽 0°, 아래쪽 90° (화면 y축이 아래로 증가하므로 atan2 결과를 그대로 쓴다).
import { MAX_DRAG_PX } from './settings.js';

/**
 * 드래그 시작점과 현재점으로 각도와 세기를 계산한다.
 * @param {number} dx - 드래그 가로 이동(px), 오른쪽 +
 * @param {number} dy - 드래그 세로 이동(px), 아래쪽 +
 * @returns {{ angleDeg: number, power: number }} angleDeg는 0 이상 360 미만, power는 0~100 정수
 */
export function computeAim(dx, dy) {
  const dist = Math.hypot(dx, dy);
  if (dist === 0) return { angleDeg: 0, power: 0 };
  let angleDeg = (Math.atan2(dy, dx) * 180) / Math.PI;
  if (angleDeg < 0) angleDeg += 360;
  angleDeg = Math.round(angleDeg * 10) / 10;
  if (angleDeg >= 360) angleDeg = 0;
  const power = Math.round(Math.min(dist / MAX_DRAG_PX, 1) * 100);
  return { angleDeg, power };
}

/**
 * 캔버스에 드래그 조준을 붙인다.
 * @param {HTMLCanvasElement} canvas
 * @param {Object} opts
 * @param {() => boolean} opts.canAim - 지금 조준 가능한지 (조준 단계이고 내 펭귄이 살아 있는지)
 * @param {(aim: {angleDeg:number, power:number}) => void} opts.onChange - 드래그 중 값이 바뀔 때
 * @param {(aim: {angleDeg:number, power:number}) => void} opts.onRelease - 손을 뗐을 때 (확정)
 * @param {AbortSignal} [opts.signal] - 화면을 닫을 때 입력 리스너를 해제한다.
 * @returns {{ getDrag: () => ({dx:number, dy:number} | null), cancel: () => void }}
 */
export function attachAim(canvas, { canAim, onChange, onRelease, signal }) {
  let start = null;
  let drag = null;

  const pos = (e) => {
    const r = canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };

  const onPointerDown = (e) => {
    if (!canAim()) return;
    start = pos(e);
    drag = { dx: 0, dy: 0 };
    canvas.setPointerCapture(e.pointerId);
  };

  const onPointerMove = (e) => {
    if (!start) return;
    const p = pos(e);
    drag = { dx: p.x - start.x, dy: p.y - start.y };
    onChange(computeAim(drag.dx, drag.dy));
  };

  const onPointerUp = (e) => {
    if (!start) return;
    const p = pos(e);
    const aim = computeAim(p.x - start.x, p.y - start.y);
    start = null;
    drag = null;
    if (canAim()) onRelease(aim);
  };
  const cancel = () => {
    start = null;
    drag = null;
  };

  canvas.addEventListener('pointerdown', onPointerDown, { signal });
  canvas.addEventListener('pointermove', onPointerMove, { signal });
  canvas.addEventListener('pointerup', onPointerUp, { signal });
  canvas.addEventListener('pointercancel', cancel, { signal });

  return {
    getDrag: () => drag,
    cancel,
  };
}
