// 게임 화면(C)의 본체. 연결 함수(net)를 받아 화면 상태를 관리하고 매 프레임 그린다.
import { attachAim } from './aim.js';
import { createReplay } from './replay.js';
import {
  makeView,
  clear,
  drawBoard,
  drawPenguins,
  drawAimArrow,
  drawGauge,
  drawTopBar,
  drawPlayerList,
  drawBanner,
} from './renderer.js';

/**
 * @param {HTMLCanvasElement} canvas
 * @param {Object} net - B의 연결 함수 묶음 (sendAim, onRoundStart, onFrames, onRoundResult)
 * @param {Object} opts
 * @param {string} opts.myId - 내 playerId
 * @param {{playerId:string,nickname:string,color:string}[]} opts.players - 참가자 목록
 */
export function createGameScreen(canvas, net, { myId, players }) {
  const ctx = canvas.getContext('2d');
  let playerMap;
  function setPlayers(nextPlayers) {
    playerMap = new Map(nextPlayers.map((player) => [player.playerId, player]));
  }
  setPlayers(players);

  const input = new AbortController();
  const replay = createReplay();

  const state = {
    phase: 'waiting', // waiting | aiming | replaying | result
    roundId: null,
    aimEndsAt: 0,
    iceRadius: 10,
    penguins: [],
    aim: null, // 드래그 중이거나 확정한 조준값
    banner: '',
    pendingResult: null,
    fallen: new Map(),
  };

  const me = () => state.penguins.find((p) => p.playerId === myId);
  const canAim = () =>
    state.phase === 'aiming' && Date.now() < state.aimEndsAt && !!me()?.alive;

  attachAim(canvas, {
    signal: input.signal,
    canAim,
    onChange: (aim) => {
      state.aim = aim;
    },
    onRelease: async (aim) => {
      state.aim = aim;
      const submission = {
        roundId: state.roundId,
        angleDeg: aim.angleDeg,
        power: aim.power,
      };
      console.log('[C] 조준 제출', submission);
      try {
        const res = await net.sendAim(submission);
        if (!res?.ok) console.warn('[C] 조준 거절', res?.message);
      } catch (error) {
        console.warn('[C] 조준 응답 없음', error.message);
      }
    },
  });

  const stopRoundStart = net.onRoundStart((rs) => {
    state.phase = 'aiming';
    state.roundId = rs.roundId;
    state.aimEndsAt = rs.aimEndsAt;
    state.iceRadius = rs.iceRadius;
    state.penguins = rs.penguins;
    state.aim = null;
    state.banner = '';
    state.pendingResult = null;
    state.fallen.clear();
  });

  const stopFrames = net.onFrames((rf) => {
    // 현재 라운드의 프레임만 재생 (대기 중이면 처음 받은 프레임도 재생)
    if (state.roundId != null && rf.roundId !== state.roundId) return;
    state.roundId = rf.roundId;
    state.phase = 'replaying';
    state.banner = '';
    state.fallen.clear();
    replay.start(rf, performance.now(), () => {
      state.phase = 'result';
      if (state.pendingResult) showResult(state.pendingResult);
    });
  });

  const stopRoundResult = net.onRoundResult((rr) => {
    if (rr.roundId !== state.roundId) return;
    // 결과가 먼저 오면 마지막 프레임까지 재생한 뒤 표시
    if (replay.playing) state.pendingResult = rr;
    else showResult(rr);
  });

  function showResult(rr) {
    state.pendingResult = null;
    const name = (id) => playerMap.get(id)?.nickname ?? id;
    if (rr.finished) {
      state.banner = rr.winnerId ? `${name(rr.winnerId)} 승리!` : '무승부';
    } else if (rr.eliminatedIds.length) {
      state.banner = `탈락: ${rr.eliminatedIds.map(name).join(', ')}`;
    } else {
      state.banner = '탈락자 없음';
    }
  }

  function frame(nowPerf) {
    // 재생 중이면 보간된 위치로 갱신하고, 새로 탈락한 펭귄은 탈락 연출 시작
    const sampled = replay.update(nowPerf);
    if (sampled && state.phase !== 'aiming') {
      for (const p of sampled) {
        const prev = state.penguins.find((q) => q.playerId === p.playerId);
        if (prev?.alive && !p.alive)
          state.fallen.set(p.playerId, { ...p, at: nowPerf });
      }
      state.penguins = sampled;
    }

    clear(ctx);
    const view = makeView(canvas, state.iceRadius);
    drawBoard(ctx, view, state.iceRadius);
    drawPenguins(
      ctx,
      view,
      state.penguins,
      playerMap,
      myId,
      state.fallen,
      nowPerf,
    );
    const participants =
      state.phase === 'waiting' ? playerMap.values() : state.penguins;
    drawPlayerList(ctx, participants, playerMap, myId);

    if (state.phase === 'aiming') {
      const remaining = Math.max(0, state.aimEndsAt - Date.now());
      drawTopBar(ctx, state.roundId, remaining);
      if (me()?.alive) {
        drawAimArrow(ctx, view, me(), state.aim);
        drawGauge(ctx, state.aim?.power ?? 0);
      }
    } else {
      const label = { waiting: '대기 중', replaying: '발사!', result: '' }[
        state.phase
      ];
      drawTopBar(ctx, state.roundId, null, label);
    }
    drawBanner(ctx, state.banner);
    frameId = requestAnimationFrame(frame);
  }
  let frameId = requestAnimationFrame(frame);

  return {
    state,
    setPlayers,
    destroy() {
      cancelAnimationFrame(frameId);
      input.abort();
      stopRoundStart?.();
      stopFrames?.();
      stopRoundResult?.();
    },
  };
}
