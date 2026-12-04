// B의 client/net/ 연결 함수를 흉내 내는 가짜(mock).
// 함수 이름과 입출력은 shared/types.js의 "브라우저 연결 함수 (B/C)" 규약을 따른다.
// B의 진짜 함수가 준비되면 client/main.js의 import 한 줄만 바꾸면 된다.

const listeners = { lobby: [], roundStart: [], frames: [], result: [] };
const emit = (type, data) => listeners[type].forEach((cb) => cb(data));

const AIM_MS = 10_000;
const ICE_RADIUS = 10;
const FRAME_MS = 50;

const players = [
  { playerId: 'p1', nickname: '상민펭', color: '#e74c3c' },
  { playerId: 'p2', nickname: '파랑펭', color: '#3498db' },
  { playerId: 'p3', nickname: '초록펭', color: '#27ae60' },
];

let penguins = [
  { playerId: 'p1', x: -6, y: 0, alive: true },
  { playerId: 'p2', x: 2, y: 0, alive: true },
  { playerId: 'p3', x: 0, y: 6, alive: true },
];
let roundId = 0;
let aims = new Map();
let timer = null;

/** 가짜 모드에서 로그인한 내 참가자 정보 */
export const mockMe = players[0];
export const mockPlayers = players;

export async function joinLobby(nickname) {
  console.log('[mock] joinLobby', nickname);
  setTimeout(() => emit('lobby', { players }), 0);
  return { ok: true, player: mockMe };
}

export async function startGame() {
  console.log('[mock] startGame');
  clearTimeout(timer);
  penguins = penguins.map((p, i) => ({
    ...p,
    x: [-6, 2, 0][i],
    y: [0, 0, 6][i],
    alive: true,
  }));
  setTimeout(startRound, 0);
  return { ok: true };
}

/** @param {{roundId:number, angleDeg:number, power:number}} aim */
export async function sendAim(aim) {
  console.log('[mock] sendAim', aim);
  const valid =
    aim.roundId === roundId &&
    aim.angleDeg >= 0 &&
    aim.angleDeg < 360 &&
    aim.power >= 0 &&
    aim.power <= 100;
  if (!valid) return { ok: false, message: '잘못된 조준값' };
  aims.set(mockMe.playerId, aim);
  return { ok: true };
}

export function onLobby(cb) {
  listeners.lobby.push(cb);
}
export function onRoundStart(cb) {
  listeners.roundStart.push(cb);
}
export function onFrames(cb) {
  listeners.frames.push(cb);
}
export function onRoundResult(cb) {
  listeners.result.push(cb);
}

/** 손으로 만든 프레임 파일을 그대로 보낸다 (완료 기준 확인용). */
export async function replayFile(
  url = new URL('./frames.json', import.meta.url),
) {
  const data = await (await fetch(url)).json();
  emit('frames', data);
  return data;
}

function startRound() {
  roundId += 1;
  aims = new Map();
  emit('roundStart', {
    roundId,
    aimEndsAt: Date.now() + AIM_MS,
    iceRadius: ICE_RADIUS,
    penguins,
  });
  timer = setTimeout(fire, AIM_MS);
}

// 직진 모의 물리: 충돌 없이 조준 방향으로 미끄러지다 멈춘다. 상대는 무작위로 조준.
function fire() {
  const vel = new Map();
  for (const p of penguins) {
    if (!p.alive) continue;
    const aim =
      p.playerId === mockMe.playerId
        ? (aims.get(p.playerId) ?? { angleDeg: 0, power: 0 })
        : { angleDeg: Math.random() * 360, power: 30 + Math.random() * 50 };
    const rad = (aim.angleDeg * Math.PI) / 180;
    const speed = (aim.power / 100) * 1.2;
    vel.set(p.playerId, {
      vx: Math.cos(rad) * speed,
      vy: Math.sin(rad) * speed,
    });
  }
  const frames = [penguins.map((p) => ({ ...p }))];
  let cur = frames[0];
  for (let i = 0; i < 60; i++) {
    cur = cur.map((p) => {
      const v = vel.get(p.playerId);
      if (!v || !p.alive) return { ...p };
      v.vx *= 0.93;
      v.vy *= 0.93;
      const x = p.x + v.vx;
      const y = p.y + v.vy;
      return { ...p, x, y, alive: Math.hypot(x, y) <= ICE_RADIUS };
    });
    frames.push(cur);
  }
  const before = penguins;
  penguins = cur;
  emit('frames', { roundId, frameMs: FRAME_MS, frames });

  const eliminatedIds = before
    .filter(
      (b) => b.alive && !penguins.find((p) => p.playerId === b.playerId).alive,
    )
    .map((p) => p.playerId);
  const alive = penguins.filter((p) => p.alive);
  const finished = alive.length <= 1;
  const result = {
    roundId,
    eliminatedIds,
    finished,
    winnerId: alive.length === 1 ? alive[0].playerId : null,
  };
  setTimeout(
    () => {
      emit('result', result);
      if (!finished) timer = setTimeout(startRound, 2000);
    },
    (frames.length - 1) * FRAME_MS,
  );
}
