// 얼음판, 펭귄, 닉네임, 조준 화살표, 시간, 탈락 효과를 캔버스에 그린다.
import {
  BOARD_FILL,
  PENGUIN_RADIUS,
  ELIMINATION_MS,
  MAX_DRAG_PX,
} from './settings.js';

/**
 * 좌표 단위 → 화면 픽셀 변환. (0,0)은 얼음판 중앙.
 * 위치와 반지름에 같은 배율을 적용한다.
 */
export function makeView(canvas, iceRadius) {
  const cx = canvas.width / 2;
  const cy = canvas.height / 2;
  const scale =
    ((Math.min(canvas.width, canvas.height) / 2) * BOARD_FILL) / iceRadius;
  return {
    scale,
    toScreen: (x, y) => ({ x: cx + x * scale, y: cy + y * scale }),
    center: { x: cx, y: cy },
  };
}

export function clear(ctx) {
  ctx.fillStyle = '#0b2a4a';
  ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
}

export function drawBoard(ctx, view, iceRadius) {
  const r = iceRadius * view.scale;
  const g = ctx.createRadialGradient(
    view.center.x,
    view.center.y,
    r * 0.1,
    view.center.x,
    view.center.y,
    r,
  );
  g.addColorStop(0, '#f4fbff');
  g.addColorStop(1, '#b9def2');
  ctx.beginPath();
  ctx.arc(view.center.x, view.center.y, r, 0, Math.PI * 2);
  ctx.fillStyle = g;
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#7fb8d8';
  ctx.stroke();
}

function drawOnePenguin(
  ctx,
  view,
  p,
  info,
  { alpha = 1, shrink = 1, isMe = false } = {},
) {
  const s = view.toScreen(p.x, p.y);
  const r = PENGUIN_RADIUS * view.scale * shrink;
  ctx.save();
  ctx.globalAlpha = alpha;
  // 몸통
  ctx.beginPath();
  ctx.arc(s.x, s.y, r, 0, Math.PI * 2);
  ctx.fillStyle = info?.color ?? '#333';
  ctx.fill();
  // 배
  ctx.beginPath();
  ctx.arc(s.x, s.y + r * 0.15, r * 0.62, 0, Math.PI * 2);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  // 눈
  ctx.fillStyle = '#111';
  ctx.beginPath();
  ctx.arc(s.x - r * 0.25, s.y - r * 0.2, r * 0.09, 0, Math.PI * 2);
  ctx.arc(s.x + r * 0.25, s.y - r * 0.2, r * 0.09, 0, Math.PI * 2);
  ctx.fill();
  // 부리
  ctx.fillStyle = '#f5a623';
  ctx.beginPath();
  ctx.moveTo(s.x - r * 0.12, s.y);
  ctx.lineTo(s.x + r * 0.12, s.y);
  ctx.lineTo(s.x, s.y + r * 0.16);
  ctx.fill();
  // 내 펭귄 표시
  if (isMe) {
    ctx.beginPath();
    ctx.arc(s.x, s.y, r + 4, 0, Math.PI * 2);
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#ffd400';
    ctx.stroke();
  }
  // 닉네임
  ctx.font = 'bold 14px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'bottom';
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(0,0,0,0.6)';
  const name = info?.nickname ?? p.playerId;
  ctx.strokeText(name, s.x, s.y - r - 6);
  ctx.fillStyle = '#fff';
  ctx.fillText(name, s.x, s.y - r - 6);
  ctx.restore();
}

/**
 * @param {Map<string, {nickname:string,color:string}>} players
 * @param {Map<string, {x:number,y:number,at:number}>} fallen - 탈락 연출 중인 펭귄 (탈락 순간 위치와 시각)
 */
export function drawPenguins(ctx, view, penguins, players, myId, fallen, now) {
  for (const p of penguins) {
    if (p.alive) {
      drawOnePenguin(ctx, view, p, players.get(p.playerId), {
        isMe: p.playerId === myId,
      });
    }
  }
  // 탈락 효과: 떨어진 자리에서 작아지며 사라지고 물결이 퍼진다
  for (const [id, f] of fallen) {
    const k = (now - f.at) / ELIMINATION_MS;
    if (k >= 1) continue;
    const s = view.toScreen(f.x, f.y);
    const r = PENGUIN_RADIUS * view.scale;
    ctx.save();
    ctx.globalAlpha = 1 - k;
    ctx.beginPath();
    ctx.arc(s.x, s.y, r * (1 + k * 1.5), 0, Math.PI * 2);
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#9fd3ff';
    ctx.stroke();
    ctx.restore();
    drawOnePenguin(ctx, view, f, players.get(id), {
      alpha: 1 - k,
      shrink: 1 - k * 0.8,
    });
  }
}

/** 내 펭귄에서 드래그 방향으로 화살표를 그린다. 세기에 따라 길이와 색이 바뀐다. */
export function drawAimArrow(ctx, view, me, aim) {
  if (!me || !aim) return;
  const s = view.toScreen(me.x, me.y);
  const rad = (aim.angleDeg * Math.PI) / 180;
  const base = PENGUIN_RADIUS * view.scale + 6;
  const len = base + (aim.power / 100) * MAX_DRAG_PX;
  const ex = s.x + Math.cos(rad) * len;
  const ey = s.y + Math.sin(rad) * len;
  const sx = s.x + Math.cos(rad) * base;
  const sy = s.y + Math.sin(rad) * base;
  const color = powerColor(aim.power);
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 4 + (aim.power / 100) * 4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(sx, sy);
  ctx.lineTo(ex, ey);
  ctx.stroke();
  const head = 14 + (aim.power / 100) * 8;
  ctx.beginPath();
  ctx.moveTo(ex + Math.cos(rad) * head * 0.6, ey + Math.sin(rad) * head * 0.6);
  ctx.lineTo(ex + Math.cos(rad + 2.5) * head, ey + Math.sin(rad + 2.5) * head);
  ctx.lineTo(ex + Math.cos(rad - 2.5) * head, ey + Math.sin(rad - 2.5) * head);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function powerColor(power) {
  // 0: 초록 → 100: 빨강
  const hue = 120 - (power / 100) * 120;
  return `hsl(${hue}, 85%, 50%)`;
}

/** 중앙 하단 세기 게이지 */
export function drawGauge(ctx, power) {
  const w = 260;
  const h = 18;
  const x = (ctx.canvas.width - w) / 2;
  const y = ctx.canvas.height - 40;
  ctx.save();
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.fillRect(x - 4, y - 4, w + 8, h + 8);
  ctx.fillStyle = '#222';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = powerColor(power);
  ctx.fillRect(x, y, (w * power) / 100, h);
  ctx.font = 'bold 13px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#fff';
  ctx.fillText(`세기 ${power}`, x + w / 2, y + h / 2);
  ctx.restore();
}

/** 중앙 상단 라운드 번호와 남은 시간 */
export function drawTopBar(ctx, roundId, remainingMs, label) {
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 22px sans-serif';
  ctx.fillText(roundId ? `${roundId}라운드` : '', ctx.canvas.width / 2, 14);
  ctx.font = 'bold 18px sans-serif';
  if (remainingMs != null) {
    const sec = Math.ceil(remainingMs / 1000);
    ctx.fillStyle = sec <= 3 ? '#ff6b6b' : '#fff';
    ctx.fillText(`남은 시간 ${sec}초`, ctx.canvas.width / 2, 44);
  } else if (label) {
    ctx.fillText(label, ctx.canvas.width / 2, 44);
  }
  ctx.restore();
}

/** 좌측 플레이어 상태 목록 */
export function drawPlayerList(ctx, participants, players, myId) {
  ctx.save();
  ctx.font = '15px sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  let y = 24;
  for (const p of participants) {
    const info = players.get(p.playerId);
    ctx.fillStyle = info?.color ?? '#333';
    ctx.globalAlpha = p.alive === false ? 0.4 : 1;
    ctx.beginPath();
    ctx.arc(22, y, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff';
    let label = info?.nickname ?? p.playerId;
    if (p.playerId === myId) label += ' (나)';
    if (p.alive != null) label += p.alive ? ' 생존' : ' 탈락';
    ctx.fillText(label, 38, y);
    y += 26;
  }
  ctx.restore();
}

/** 화면 가운데 큰 안내 문구 (결과 표시 등) */
export function drawBanner(ctx, text) {
  if (!text) return;
  ctx.save();
  ctx.font = 'bold 30px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const w = ctx.measureText(text).width + 40;
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fillRect((ctx.canvas.width - w) / 2, ctx.canvas.height / 2 - 30, w, 60);
  ctx.fillStyle = '#fff';
  ctx.fillText(text, ctx.canvas.width / 2, ctx.canvas.height / 2);
  ctx.restore();
}
