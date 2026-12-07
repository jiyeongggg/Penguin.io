import { createGameScreen } from './game/screen.js';
import * as net from './net/index.js';

const player = net.transferredPlayer;
if (!player) {
  location.replace('/');
} else {
  const status = document.getElementById('game-status');
  const canvas = document.getElementById('game');
  const screen = createGameScreen(canvas, net, {
    myId: player.playerId,
    players: [],
  });

  let finished = false;
  const stopResult = net.onRoundResult((result) => {
    finished = result.finished;
  });
  const stopLobby = net.onLobby(({ players }) => {
    if (finished) {
      net.savePageTransfer(player);
      location.replace('/');
      return;
    }
    screen.setPlayers(players);
  });
  function stop(message) {
    screen.destroy();
    stopResult();
    stopLobby();
    stopDisconnect();
    status.textContent = message;
  }
  const stopDisconnect = net.onDisconnect(() => {
    stop('경기 연결이 끊겼어요. 로비로 돌아가 주세요.');
  });

  try {
    const result = await net.joinLobby(player.nickname);
    if (result.ok) status.textContent = '';
    else stop(result.message);
  } catch {
    stop('경기에 연결할 수 없어요. 로비로 돌아가 주세요.');
  }
}
