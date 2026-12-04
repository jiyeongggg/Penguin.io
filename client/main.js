// 클라이언트 진입점 (C 담당).
// 지금은 B의 연결 함수 대신 가짜(mock)를 쓴다.
// B의 client/net/이 준비되면 아래 import를 B의 파일로 바꾸면 된다.
import * as net from './game/mock/net.mock.js';
import { createGameScreen } from './game/screen.js';

const canvas = document.getElementById('game');
const { player } = await net.joinLobby('상민펭');
const screen = createGameScreen(canvas, net, {
  myId: player.playerId,
  players: net.mockPlayers,
});

document.getElementById('replay')?.addEventListener('click', () => {
  screen.state.roundId = null; // 아무 라운드 번호의 파일이든 재생
  net.replayFile();
});
document
  .getElementById('start')
  ?.addEventListener('click', () => net.startGame());
