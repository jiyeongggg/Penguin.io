import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGame, simulate, endRound } from './physics.js';
import {
  ICE_RADIUS,
  PENGUIN_RADIUS,
  FRAME_MS,
  MAX_FRAMES,
} from '../../shared/config.js';

const players = (n) =>
  Array.from({ length: n }, (_, i) => ({
    playerId: `p${i + 1}`,
    nickname: `펭귄${i + 1}`,
    color: '#000',
  }));
const last = (frames) => frames.at(-1);
const byId = (frame, id) => frame.find((p) => p.playerId === id);

test('createGame: 모두 얼음판 안, 서로 겹치지 않게 원형으로 배치', () => {
  for (const n of [2, 3, 6, 12, 20]) {
    const ps = createGame(players(n));
    assert.equal(ps.length, n);
    for (const p of ps) {
      assert.ok(p.alive);
      assert.ok(Math.hypot(p.x, p.y) <= ICE_RADIUS - PENGUIN_RADIUS + 1e-9);
    }
    for (let i = 0; i < n; i++)
      for (let k = i + 1; k < n; k++) {
        const d = Math.hypot(ps[i].x - ps[k].x, ps[i].y - ps[k].y);
        assert.ok(d >= PENGUIN_RADIUS * 2, `${n}명: ${i},${k} 겹침 (${d})`);
      }
    // 원형: 중심에서 거리가 모두 같다
    const r0 = Math.hypot(ps[0].x, ps[0].y);
    for (const p of ps) assert.ok(Math.abs(Math.hypot(p.x, p.y) - r0) < 0.01);
  }
});

test('simulate: 아무도 조준하지 않으면 프레임 1개', () => {
  const ps = createGame(players(3));
  const { frameMs, frames } = simulate(ps, []);
  assert.equal(frameMs, FRAME_MS);
  assert.equal(frames.length, 1);
  assert.deepEqual(frames[0], ps);
});

test('simulate: frames[0]은 발사 전 상태', () => {
  const ps = createGame(players(2));
  const { frames } = simulate(ps, [
    { playerId: 'p1', angleDeg: 90, power: 50 },
  ]);
  assert.deepEqual(frames[0], ps);
});

test('simulate: 각도 방향대로 움직인다 (0°=오른쪽, 90°=아래)', () => {
  const start = [{ playerId: 'a', x: 0, y: 0, alive: true }];
  const right = last(
    simulate(start, [{ playerId: 'a', angleDeg: 0, power: 40 }]).frames,
  );
  assert.ok(right[0].x > 0 && Math.abs(right[0].y) < 1e-6);
  const down = last(
    simulate(start, [{ playerId: 'a', angleDeg: 90, power: 40 }]).frames,
  );
  assert.ok(down[0].y > 0 && Math.abs(down[0].x) < 1e-6);
});

test('simulate: 세기가 클수록 더 멀리 간다', () => {
  const start = [{ playerId: 'a', x: -8, y: 0, alive: true }];
  const dist = (power) =>
    last(simulate(start, [{ playerId: 'a', angleDeg: 0, power }]).frames)[0].x +
    8;
  assert.ok(dist(20) < dist(40));
  assert.ok(dist(40) < dist(60));
});

test('정면충돌: 같은 세기로 마주 보고 쏘면 서로 튕겨 나가고 대칭을 유지한다', () => {
  const start = [
    { playerId: 'a', x: -3, y: 0, alive: true },
    { playerId: 'b', x: 3, y: 0, alive: true },
  ];
  const { frames } = simulate(start, [
    { playerId: 'a', angleDeg: 0, power: 50 },
    { playerId: 'b', angleDeg: 180, power: 50 },
  ]);
  // 어느 프레임에서도 겹치지 않는다 (작은 오차 허용)
  for (const f of frames) {
    const d = Math.hypot(f[0].x - f[1].x, f[0].y - f[1].y);
    assert.ok(d >= PENGUIN_RADIUS * 2 - 0.05, `겹침 ${d}`);
  }
  const end = last(frames);
  assert.ok(Math.abs(end[0].x + end[1].x) < 0.01, '좌우 대칭');
  assert.ok(end[0].x < -PENGUIN_RADIUS, 'a는 왼쪽으로 튕겨남');
  assert.ok(end[1].x > PENGUIN_RADIUS, 'b는 오른쪽으로 튕겨남');
});

test('정지한 펭귄을 정면으로 치면 운동량이 넘어간다', () => {
  const start = [
    { playerId: 'a', x: -4, y: 0, alive: true },
    { playerId: 'b', x: 0, y: 0, alive: true },
  ];
  const end = last(
    simulate(start, [{ playerId: 'a', angleDeg: 0, power: 50 }]).frames,
  );
  const a = byId(end, 'a');
  const b = byId(end, 'b');
  assert.ok(b.x > 2, 'b가 밀려남');
  assert.ok(b.x - a.x > 2, 'b가 a보다 더 멀리 감');
});

test('가장자리에서 떨어지기: 밖으로 나간 첫 프레임부터 alive: false, 그 뒤로 멈춤', () => {
  const start = [{ playerId: 'a', x: 8, y: 0, alive: true }];
  const { frames } = simulate(start, [
    { playerId: 'a', angleDeg: 0, power: 100 },
  ]);
  const fallIdx = frames.findIndex((f) => !f[0].alive);
  assert.ok(fallIdx > 0, '떨어져야 함');
  for (let i = 0; i < fallIdx; i++) assert.ok(frames[i][0].alive);
  assert.ok(
    Math.hypot(frames[fallIdx][0].x, frames[fallIdx][0].y) > ICE_RADIUS,
  );
  assert.deepEqual(last(frames)[0], frames[fallIdx][0], '떨어진 뒤엔 그 자리');
  assert.equal(frames.length, fallIdx + 1, '모두 멈추면 바로 끝남');
});

test('밀려서 떨어지기: 가장자리 펭귄을 치면 맞은 쪽이 떨어진다', () => {
  const start = [
    { playerId: 'a', x: 2, y: 0, alive: true },
    { playerId: 'b', x: 8.5, y: 0, alive: true },
  ];
  const end = last(
    simulate(start, [{ playerId: 'a', angleDeg: 0, power: 80 }]).frames,
  );
  assert.equal(byId(end, 'b').alive, false);
  assert.equal(byId(end, 'a').alive, true);
});

test('결국 멈춘다: 많은 펭귄이 최대 세기로 쏴도 MAX_FRAMES 전에 끝난다', () => {
  const ps = createGame(players(12));
  const aims = ps.map((p, i) => ({
    playerId: p.playerId,
    angleDeg: (i * 137) % 360,
    power: 100,
  }));
  const { frames } = simulate(ps, aims);
  assert.ok(frames.length < MAX_FRAMES, `프레임 ${frames.length}`);
  // 마지막 두 프레임에서 살아 있는 펭귄은 움직이지 않는다 (마지막 프레임 = 정지 상태)
  const again = simulate(last(frames), []);
  assert.equal(again.frames.length, 1);
});

test('이상한 조준값은 제자리로 처리한다', () => {
  const start = [{ playerId: 'a', x: 0, y: 0, alive: true }];
  for (const aim of [
    { playerId: 'a', angleDeg: NaN, power: 50 },
    { playerId: 'a', angleDeg: 0, power: 'abc' },
    { playerId: 'a', angleDeg: 0, power: -10 },
    { playerId: 'a', angleDeg: 0, power: 0 },
  ]) {
    assert.equal(simulate(start, [aim]).frames.length, 1);
  }
  // 100 초과는 100으로 자른다
  const a = last(
    simulate(start, [{ playerId: 'a', angleDeg: 0, power: 999 }]).frames,
  );
  const b = last(
    simulate(start, [{ playerId: 'a', angleDeg: 0, power: 100 }]).frames,
  );
  assert.deepEqual(a, b);
});

test('죽은 펭귄은 조준해도 움직이지 않고 충돌에도 끼지 않는다', () => {
  const start = [
    { playerId: 'a', x: 0, y: 0, alive: true },
    { playerId: 'dead', x: 12, y: 0, alive: false },
  ];
  const end = last(
    simulate(start, [
      { playerId: 'dead', angleDeg: 180, power: 100 },
      { playerId: 'a', angleDeg: 0, power: 100 },
    ]).frames,
  );
  assert.deepEqual(byId(end, 'dead'), start[1]);
});

test('endRound: 떨어진 펭귄 판정과 경기 계속', () => {
  const before = [
    { playerId: 'a', x: 0, y: 0, alive: true },
    { playerId: 'b', x: 5, y: 0, alive: true },
    { playerId: 'c', x: -5, y: 0, alive: true },
    { playerId: 'd', x: 20, y: 0, alive: false },
  ];
  const after = [
    { playerId: 'a', x: 1, y: 0, alive: true },
    { playerId: 'b', x: 10.5, y: 0, alive: false },
    { playerId: 'c', x: -4, y: 0, alive: true },
    { playerId: 'd', x: 20, y: 0, alive: false },
  ];
  const r = endRound(before, after);
  assert.deepEqual(r.eliminatedIds, ['b']);
  assert.equal(r.finished, false);
  assert.equal(r.winnerId, null);
  assert.equal(r.penguins.filter((p) => p.alive).length, 2);
  assert.equal(r.iceRadius, ICE_RADIUS);
});

test('endRound: 한 명 남으면 승자, 모두 떨어지면 무승부', () => {
  const before = [
    { playerId: 'a', x: 0, y: 0, alive: true },
    { playerId: 'b', x: 5, y: 0, alive: true },
  ];
  const win = endRound(before, [
    { playerId: 'a', x: 0, y: 0, alive: true },
    { playerId: 'b', x: 11, y: 0, alive: false },
  ]);
  assert.equal(win.finished, true);
  assert.equal(win.winnerId, 'a');

  const draw = endRound(before, [
    { playerId: 'a', x: -11, y: 0, alive: false },
    { playerId: 'b', x: 11, y: 0, alive: false },
  ]);
  assert.equal(draw.finished, true);
  assert.equal(draw.winnerId, null);
  assert.deepEqual(draw.eliminatedIds.sort(), ['a', 'b']);
});

test('endRound: alive 표시가 빠져도 얼음판 밖이면 탈락', () => {
  const before = [
    { playerId: 'a', x: 0, y: 0, alive: true },
    { playerId: 'b', x: 0, y: 0, alive: true },
    { playerId: 'c', x: 0, y: 0, alive: true },
  ];
  const r = endRound(before, [
    { playerId: 'a', x: 0, y: 0, alive: true },
    { playerId: 'b', x: 0, y: 10.01, alive: true },
    { playerId: 'c', x: 3, y: 0, alive: true },
  ]);
  assert.deepEqual(r.eliminatedIds, ['b']);
});

test('endRound: 얼음이 줄면 밖에 걸친 생존자를 안쪽으로 당긴다', () => {
  const before = [
    { playerId: 'a', x: 0, y: 0, alive: true },
    { playerId: 'b', x: 0, y: 0, alive: true },
  ];
  const after = [
    { playerId: 'a', x: 0, y: 0, alive: true },
    { playerId: 'b', x: 6, y: 0, alive: true },
  ];
  // 반지름 6에서 시작하면 줄어든 반지름(또는 최소값) 안으로 들어와야 한다
  const r = endRound(before, after, { iceRadius: 6.5 });
  const b = byId(r.penguins, 'b');
  assert.ok(b.alive);
  assert.ok(Math.hypot(b.x, b.y) <= r.iceRadius - PENGUIN_RADIUS + 1e-9);
});

test('전체 흐름: 한 경기가 끝까지 진행된다', () => {
  let penguins = createGame(players(4));
  let rounds = 0;
  while (rounds < 50) {
    rounds++;
    // 모두 중앙의 반대편 방향(바깥쪽)이 아닌, 시계 방향으로 쏜다
    const aims = penguins.map((p, i) => ({
      playerId: p.playerId,
      angleDeg: ((Math.atan2(-p.y, -p.x) * 180) / Math.PI + 360 + i * 20) % 360,
      power: 90,
    }));
    const { frames } = simulate(penguins, aims);
    const r = endRound(penguins, last(frames));
    penguins = r.penguins;
    if (r.finished) break;
  }
  assert.ok(rounds < 50, '경기가 끝나지 않음');
});
