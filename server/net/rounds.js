import { createGame, endRound, simulate } from '../game/index.js';
import { ICE_RADIUS } from '../../shared/config.js';


const AIM_MS = 10_000;
const RESULT_MS = 2000;

export function createRounds(send, onFinish) {
  let match = null;
  let roundId = 0;
  let timer;

  function beginRound() {
    match.aims.clear();
    match.roundStart = {
      roundId: ++roundId,
      aimEndsAt: Date.now() + AIM_MS,
      iceRadius: ICE_RADIUS,
      penguins: match.penguins,
    };
    send('round:start', match.roundStart);
    timer = setTimeout(fire, AIM_MS);
  }

  function fire() {
    const { aims, penguins } = match;
    match.roundStart = null;
    const submissions = penguins
      .filter((penguin) => penguin.alive)
      .map(({ playerId }) => ({
        playerId,
        ...(aims.get(playerId) ?? { angleDeg: 0, power: 0 }),
      }));
    const { frameMs, frames } = simulate(penguins, submissions);
    const result = endRound(penguins, frames.at(-1));
    match.penguins = result.penguins;

    send('round:frames', { roundId, frameMs, frames });
    timer = setTimeout(
      () => {
        const { eliminatedIds, finished, winnerId } = result;
        send('round:result', { roundId, eliminatedIds, finished, winnerId });
        timer = setTimeout(() => {
          if (!finished) {
            beginRound();
            return;
          }
          match = null;
          onFinish();
        }, RESULT_MS);
      },
      (frames.length - 1) * frameMs,
    );
  }

  return {
    get active() {
      return match !== null;
    },
    get players() {
      return match?.players;
    },
    get roundStart() {
      return match?.roundStart;
    },
    start(players) {
      match = { players, penguins: createGame(players), aims: new Map() };
      beginRound();
    },
    submitAim(playerId, aim, receivedAt) {
      const round = match?.roundStart;
      if (
        !round ||
        receivedAt >= round.aimEndsAt ||
        aim?.roundId !== round.roundId ||
        !round.penguins.some(
          (penguin) => penguin.playerId === playerId && penguin.alive,
        )
      ) {
        return { ok: false, message: '현재 라운드의 조준을 제출할 수 없어요.' };
      }
      const { angleDeg, power } = aim;
      if (
        !Number.isFinite(angleDeg) ||
        angleDeg < 0 ||
        angleDeg >= 360 ||
        !Number.isFinite(power) ||
        power < 0 ||
        power > 100
      ) {
        return { ok: false, message: '조준 각도나 세기가 올바르지 않아요.' };
      }
      match.aims.set(playerId, { angleDeg, power });
      return { ok: true };
    },
    removeAim(playerId) {
      match?.aims.delete(playerId);
    },
    cancel() {
      clearTimeout(timer);
      match = null;
    },
  };
}
