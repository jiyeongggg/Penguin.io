// 역할 A: 물리와 규칙. 입출력 형식은 shared/types.js를 따른다.
import {
  ICE_RADIUS,
  PENGUIN_RADIUS,
  SPAWN_RATIO,
  FRAME_MS,
  SUBSTEPS,
  MAX_SPEED,
  FRICTION,
  RESTITUTION,
  STOP_SPEED,
  MAX_FRAMES,
  ICE_SHRINK_PER_ROUND,
  MIN_ICE_RADIUS,
} from '../../shared/config.js';

/** @typedef {import('../../shared/types.js').Player} Player */
/** @typedef {import('../../shared/types.js').PenguinState} PenguinState */
/** @typedef {import('../../shared/types.js').SimulationAim} SimulationAim */

const round3 = (n) => Math.round(n * 1000) / 1000;

/** 펭귄 상태를 화면으로 보낼 형태로 복사한다. */
function snapshot(bodies) {
  return bodies.map((b) => ({
    playerId: b.playerId,
    x: round3(b.x),
    y: round3(b.y),
    alive: b.alive,
  }));
}

/**
 * 펭귄을 얼음판 위 원형으로 배치한다. 첫 펭귄은 위쪽, 이후 시계 방향.
 * 인원이 많아 겹치면 원을 키우되 얼음판 밖으로는 나가지 않는다.
 * @param {Player[]} players
 * @param {{ iceRadius?: number }} [options]
 * @returns {PenguinState[]}
 */
export function createGame(players, { iceRadius = ICE_RADIUS } = {}) {
  const n = players.length;
  if (n === 0) return [];
  if (n === 1)
    return [{ playerId: players[0].playerId, x: 0, y: 0, alive: true }];

  // 이웃한 펭귄 사이 거리(현의 길이)가 지름보다 약간 크도록 한다.
  const minRing = (PENGUIN_RADIUS * 1.1) / Math.sin(Math.PI / n);
  const maxRing = iceRadius - PENGUIN_RADIUS;
  const ring = Math.min(Math.max(iceRadius * SPAWN_RATIO, minRing), maxRing);

  return players.map((p, i) => {
    const a = -Math.PI / 2 + (2 * Math.PI * i) / n;
    return {
      playerId: p.playerId,
      x: round3(ring * Math.cos(a)),
      y: round3(ring * Math.sin(a)),
      alive: true,
    };
  });
}

/** 조준값을 안전한 숫자로 바꾼다. */
function toVelocity(aim) {
  const angle = Number(aim?.angleDeg);
  const power = Number(aim?.power);
  if (!Number.isFinite(angle) || !Number.isFinite(power))
    return { vx: 0, vy: 0 };
  const p = Math.min(Math.max(power, 0), 100);
  const speed = (p / 100) * MAX_SPEED;
  const rad = (angle * Math.PI) / 180;
  return { vx: speed * Math.cos(rad), vy: speed * Math.sin(rad) };
}

/** 살아 있는 두 펭귄이 겹치면 밀어내고 속도를 주고받는다 (같은 질량). */
function collide(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const minDist = PENGUIN_RADIUS * 2;
  const distSq = dx * dx + dy * dy;
  if (distSq >= minDist * minDist) return;

  let dist = Math.sqrt(distSq);
  let nx, ny;
  if (dist < 1e-9) {
    // 정확히 겹친 경우: 아무 방향으로나 떼어 낸다.
    nx = 1;
    ny = 0;
    dist = 0;
  } else {
    nx = dx / dist;
    ny = dy / dist;
  }

  // 1) 위치 보정: 겹친 만큼 반씩 밀어낸다.
  const overlap = minDist - dist;
  a.x -= (nx * overlap) / 2;
  a.y -= (ny * overlap) / 2;
  b.x += (nx * overlap) / 2;
  b.y += (ny * overlap) / 2;

  // 2) 속도: 서로 다가오는 중일 때만 충격량을 준다.
  const relVel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
  if (relVel >= 0) return;
  const j = (-(1 + RESTITUTION) * relVel) / 2;
  a.vx -= j * nx;
  a.vy -= j * ny;
  b.vx += j * nx;
  b.vy += j * ny;
}

/** 마찰: 속도 크기를 일정하게 줄이고, 아주 느려지면 멈춘다. */
function applyFriction(b, dt) {
  const speed = Math.hypot(b.vx, b.vy);
  if (speed === 0) return;
  const next = speed - FRICTION * dt;
  if (next <= STOP_SPEED) {
    b.vx = 0;
    b.vy = 0;
    return;
  }
  b.vx *= next / speed;
  b.vy *= next / speed;
}

/**
 * 조준값으로 발사하고, 모두 멈출 때까지의 프레임을 만든다.
 * frames[0]은 발사 전, 마지막 프레임은 모두 멈춘 상태.
 * 얼음판 밖으로 나간 첫 프레임부터 alive: false이며, 그 뒤로는 그 자리에 멈춘다.
 * @param {PenguinState[]} penguins
 * @param {SimulationAim[]} aims - 없거나 power 0이면 제자리
 * @param {{ iceRadius?: number }} [options]
 * @returns {{ frameMs: number, frames: PenguinState[][] }}
 */
export function simulate(penguins, aims, { iceRadius = ICE_RADIUS } = {}) {
  const aimById = new Map((aims ?? []).map((a) => [a.playerId, a]));
  const bodies = penguins.map((p) => {
    const v = p.alive ? toVelocity(aimById.get(p.playerId)) : { vx: 0, vy: 0 };
    return { playerId: p.playerId, x: p.x, y: p.y, alive: p.alive, ...v };
  });

  const frames = [snapshot(bodies)];
  const dt = FRAME_MS / 1000 / SUBSTEPS;
  const moving = () =>
    bodies.some((b) => b.alive && (b.vx !== 0 || b.vy !== 0));

  while (moving() && frames.length < MAX_FRAMES) {
    for (let s = 0; s < SUBSTEPS; s++) {
      for (const b of bodies) {
        if (!b.alive) continue;
        b.x += b.vx * dt;
        b.y += b.vy * dt;
      }
      for (let i = 0; i < bodies.length; i++) {
        if (!bodies[i].alive) continue;
        for (let k = i + 1; k < bodies.length; k++) {
          if (bodies[k].alive) collide(bodies[i], bodies[k]);
        }
      }
      for (const b of bodies) {
        if (!b.alive) continue;
        applyFriction(b, dt);
        if (Math.hypot(b.x, b.y) > iceRadius) {
          b.alive = false;
          b.vx = 0;
          b.vy = 0;
        }
      }
    }
    frames.push(snapshot(bodies));
  }

  // 최대 프레임에 걸렸다면 마지막 프레임에서 강제로 멈춘 것으로 본다.
  return { frameMs: FRAME_MS, frames };
}

/**
 * 다음 라운드의 얼음판 반지름. MVP는 ICE_SHRINK_PER_ROUND = 0이라 그대로다.
 * @param {number} iceRadius - 이번 라운드 반지름
 */
export function nextIceRadius(iceRadius = ICE_RADIUS) {
  return Math.max(MIN_ICE_RADIUS, iceRadius - ICE_SHRINK_PER_ROUND);
}

/**
 * 라운드 결과를 판정한다.
 * - 떨어진 펭귄: before에서 살아 있었는데 after에서 죽었거나 얼음판 밖에 있는 펭귄
 * - 얼음 줄이기: 다음 라운드 반지름을 iceRadius로 돌려준다.
 *   줄어든 얼음판 밖에 있던 생존 펭귄은 가장자리 안쪽으로 당겨 놓는다.
 * - 승자: 생존자가 1명이면 그 사람, 0명이면 무승부(null). 2명 이상이면 계속.
 * @param {PenguinState[]} before - 조준 시작 상태
 * @param {PenguinState[]} after - simulate의 마지막 프레임
 * @param {{ iceRadius?: number }} [options] - 이번 라운드 반지름
 * @returns {{ penguins: PenguinState[], eliminatedIds: string[], finished: boolean,
 *   winnerId: string | null, iceRadius: number }}
 */
export function endRound(before, after, { iceRadius = ICE_RADIUS } = {}) {
  const wasAlive = new Set(
    before.filter((p) => p.alive).map((p) => p.playerId),
  );
  const radius = nextIceRadius(iceRadius);

  const eliminatedIds = [];
  const penguins = after.map((p) => {
    const out = Math.hypot(p.x, p.y) > iceRadius;
    const alive = p.alive && !out;
    if (wasAlive.has(p.playerId) && !alive) eliminatedIds.push(p.playerId);

    let { x, y } = p;
    const limit = radius - PENGUIN_RADIUS;
    const d = Math.hypot(x, y);
    if (alive && d > limit && d > 0) {
      x = round3((x / d) * limit);
      y = round3((y / d) * limit);
    }
    return { playerId: p.playerId, x, y, alive };
  });

  const survivors = penguins.filter((p) => p.alive);
  const finished = survivors.length <= 1;
  const winnerId = survivors.length === 1 ? survivors[0].playerId : null;

  return { penguins, eliminatedIds, finished, winnerId, iceRadius: radius };
}
