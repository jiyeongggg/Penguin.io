import { randomUUID } from 'node:crypto';

const LOBBY_ROOM = 'lobby';
const PLAYER_COLORS = [
  '#2563eb',
  '#dc2626',
  '#16a34a',
  '#9333ea',
  '#ea580c',
  '#0891b2',
];

/**
 * Socket.IO 서버에 로비 입장과 연결 종료 처리기를 등록한다.
 * @param {import('socket.io').Server} io - 게임 서버의 Socket.IO 인스턴스
 */
export function registerLobby(io) {
  // 연결이 끊겼을 때 해당 참가자를 찾을 수 있도록 socket.id를 키로 저장한다.
  const playersBySocketId = new Map();

  // 입장을 완료한 소켓에 현재 참가자 전체 목록을 보낸다.
  function broadcastLobbyState() {
    io.to(LOBBY_ROOM).emit('lobby:state', {
      players: [...playersBySocketId.values()],
    });
  }

  io.on('connection', (socket) => {
    socket.on('lobby:join', (...args) => {
      const [payload] = args;
      // 클라이언트가 응답 콜백을 보내면 Socket.IO는 마지막 인자로 전달한다.
      const reply = args.at(-1);
      const acknowledge = typeof reply === 'function' ? reply : () => {};
      const nickname =
        typeof payload?.nickname === 'string' ? payload.nickname.trim() : '';

      if (!nickname) {
        acknowledge({ ok: false, message: '닉네임을 입력해 주세요.' });
        return;
      }

      // 같은 연결에서 다시 입장 요청이 오면 이전 참가자 정보를 돌려준다.
      const existingPlayer = playersBySocketId.get(socket.id);
      if (existingPlayer) {
        acknowledge({ ok: true, player: existingPlayer });
        return;
      }

      const usedColors = new Set(
        [...playersBySocketId.values()].map((player) => player.color),
      );
      const color =
        PLAYER_COLORS.find((candidate) => !usedColors.has(candidate)) ??
        PLAYER_COLORS[0];
      // playerId는 조준과 펭귄 상태에서 공통으로 사용하는 참가자 ID다.
      const player = { playerId: randomUUID(), nickname, color };

      playersBySocketId.set(socket.id, player);
      socket.join(LOBBY_ROOM);
      acknowledge({ ok: true, player });
      broadcastLobbyState();
    });

    socket.on('disconnect', () => {
      // 입장했던 참가자가 목록에서 제거됐을 때 새 목록을 보낸다.
      if (playersBySocketId.delete(socket.id)) {
        broadcastLobbyState();
      }
    });
  });
}
