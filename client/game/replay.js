// 서버에서 받은 프레임을 부드럽게 재생한다.
// 프레임 사이 위치는 선형 보간하고, alive는 지난 프레임 값을 따른다.

/**
 * @typedef {import('../../shared/types.js').PenguinState} PenguinState
 * @typedef {import('../../shared/types.js').RoundFrames} RoundFrames
 */

/**
 * 재생 시작 후 elapsedMs 시점의 펭귄 상태를 계산한다.
 * @param {RoundFrames} data
 * @param {number} elapsedMs
 * @returns {{ penguins: PenguinState[], done: boolean }}
 */
export function sampleFrames(data, elapsedMs) {
  const { frames, frameMs } = data;
  if (frames.length === 0) return { penguins: [], done: true };
  const last = frames.length - 1;
  const t = Math.max(0, elapsedMs / frameMs);
  if (t >= last) return { penguins: frames[last], done: true };

  const i = Math.floor(t);
  const k = t - i;
  const a = frames[i];
  const nextById = new Map(frames[i + 1].map((p) => [p.playerId, p]));
  const penguins = a.map((p) => {
    const n = nextById.get(p.playerId) ?? p;
    return {
      ...p,
      x: p.x + (n.x - p.x) * k,
      y: p.y + (n.y - p.y) * k,
    };
  });
  return { penguins, done: false };
}

/** 재생 상태를 관리하는 객체를 만든다. */
export function createReplay() {
  let data = null;
  let startedAt = 0;
  let onDone = null;
  let finished = true;

  return {
    /**
     * @param {RoundFrames} frames
     * @param {number} now - performance.now()
     * @param {() => void} [done] - 마지막 프레임까지 재생하면 호출
     */
    start(frames, now, done) {
      data = frames;
      startedAt = now;
      onDone = done ?? null;
      finished = false;
    },
    get playing() {
      return !finished;
    },
    get roundId() {
      return data?.roundId ?? null;
    },
    /** @returns {PenguinState[] | null} 재생 중이 아니면 null */
    update(now) {
      if (!data) return null;
      const s = sampleFrames(data, now - startedAt);
      if (s.done && !finished) {
        finished = true;
        const cb = onDone;
        onDone = null;
        cb?.();
      }
      return s.penguins;
    },
  };
}
