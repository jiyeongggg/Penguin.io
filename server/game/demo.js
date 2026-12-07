// 콘솔로 프레임 확인: npm run physics:demo
// node server/game/demo.js [인원] [세기]
import { createGame, simulate, endRound } from './index.js';
import { ICE_RADIUS } from '../../shared/config.js';

const n = Number(process.argv[2] ?? 3);
const power = Number(process.argv[3] ?? 80);
const players = Array.from({ length: n }, (_, i) => ({
  playerId: `p${i + 1}`,
  nickname: `펭귄${i + 1}`,
  color: '#000',
}));

let penguins = createGame(players);
for (let round = 1; round <= 20; round++) {
  // 모두 얼음판 중앙을 향해 쏜다
  const aims = penguins.map((p) => ({
    playerId: p.playerId,
    angleDeg:
      ((Math.atan2(-p.y, -p.x) * 180) / Math.PI + 360 + round * 7) % 360,
    power,
  }));
  const { frameMs, frames } = simulate(penguins, aims);
  console.log(
    `\n=== 라운드 ${round} · 프레임 ${frames.length}개 · ${frameMs}ms 간격 · 반지름 ${ICE_RADIUS}`,
  );
  frames.forEach((f, i) => {
    if (i % 5 !== 0 && i !== frames.length - 1) return;
    const row = f
      .map(
        (p) =>
          `${p.playerId}(${p.x.toFixed(2)},${p.y.toFixed(2)})${p.alive ? '' : '✗'}`,
      )
      .join('  ');
    console.log(String(i).padStart(3), row);
  });
  const r = endRound(penguins, frames.at(-1));
  console.log(
    '탈락:',
    r.eliminatedIds.join(', ') || '없음',
    '| 종료:',
    r.finished,
    '| 승자:',
    r.winnerId,
  );
  penguins = r.penguins;
  if (r.finished) break;
}
