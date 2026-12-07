export const ICE_RADIUS = 10;

const FRAME_MS = 50;
const STEPS = 20;
const MAX_DISTANCE = 8;

export function createGame(players) {
  return players.map(({ playerId }, index) => {
    const angle = (index / players.length) * 2 * Math.PI;
    const radius = ICE_RADIUS * 0.55;
    return {
      playerId,
      x: Math.cos(angle) * radius,
      y: Math.sin(angle) * radius,
      alive: true,
    };
  });
}

export function simulate(penguins, aims) {
  const moves = new Map(
    aims.map(({ playerId, angleDeg, power }) => {
      const angle = (angleDeg * Math.PI) / 180;
      const distance = (power / 100) * MAX_DISTANCE;
      return [
        playerId,
        { x: Math.cos(angle) * distance, y: Math.sin(angle) * distance },
      ];
    }),
  );

  const frames = [penguins.map((penguin) => ({ ...penguin }))];
  for (let step = 1; step <= STEPS; step += 1) {
    const progress = 1 - (1 - step / STEPS) ** 2;
    frames.push(
      frames.at(-1).map((previous, index) => {
        const move = moves.get(previous.playerId);
        if (!previous.alive || !move) return previous;

        const start = penguins[index];
        const x = start.x + move.x * progress;
        const y = start.y + move.y * progress;
        return { ...previous, x, y, alive: Math.hypot(x, y) <= ICE_RADIUS };
      }),
    );
  }
  return { frameMs: FRAME_MS, frames };
}

export function endRound(before, after) {
  const aliveBefore = new Set(
    before
      .filter((penguin) => penguin.alive)
      .map((penguin) => penguin.playerId),
  );
  const survivors = after.filter((penguin) => penguin.alive);
  const eliminatedIds = after
    .filter((penguin) => !penguin.alive && aliveBefore.has(penguin.playerId))
    .map((penguin) => penguin.playerId);
  return {
    penguins: after,
    eliminatedIds,
    finished: survivors.length <= 1,
    winnerId: survivors.length === 1 ? survivors[0].playerId : null,
  };
}
