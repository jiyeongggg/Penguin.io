import { randomUUID } from 'node:crypto';
import { createRounds } from './rounds.js';

const LOBBY_ROOM = 'lobby';
const GAME_ROOM = 'game';
const MIN_PLAYERS = 2;
const AUTO_START_PLAYERS = 4;
const PAGE_TRANSFER_MS = 5000;
const PLAYER_COLORS = [
  '#2563eb',
  '#dc2626',
  '#16a34a',
  '#9333ea',
  '#ea580c',
  '#0891b2',
];

function getReply(args) {
  const reply = args.at(-1);
  return typeof reply === 'function' ? reply : () => {};
}

/**
 * Socket.IO 서버에 로비 입장과 경기 진행을 등록한다.
 * @param {import('socket.io').Server} io - 게임 서버의 Socket.IO 인스턴스
 */
export function registerLobby(io) {
  const membersBySocket = new Map();
  const transfers = new Map();
  const rounds = createRounds(
    (event, payload) => io.to(GAME_ROOM).emit(event, payload),
    returnToLobby,
  );

  function membersIn(room) {
    return [...membersBySocket.values()].filter(
      (member) => member.room === room,
    );
  }

  function broadcastLobbyState() {
    io.to(LOBBY_ROOM).emit('lobby:state', {
      players: membersIn(LOBBY_ROOM).map((member) => member.player),
    });
  }

  function moveTo(member, room) {
    if (member.room) member.socket.leave(member.room);
    member.room = room;
    if (room) member.socket.join(room);
  }

  function cancelEmptyGame() {
    const switchingPages = [...transfers.values()].some(
      (transfer) => transfer.page === 'game',
    );
    if (rounds.active && !switchingPages && !membersIn(GAME_ROOM).length) {
      rounds.cancel();
    }
  }

  // 새 문서가 소켓을 열 때만 참가자 ID를 이어받을 수 있도록 잠시 예약한다.
  function reserveTransfer(member, page) {
    if (!member.token) return;
    const timer = setTimeout(() => {
      transfers.delete(member.token);
      cancelEmptyGame();
    }, PAGE_TRANSFER_MS);
    transfers.set(member.token, { member, page, timer });
  }

  function beginGame(members) {
    for (const member of members) {
      moveTo(member, GAME_ROOM);
      reserveTransfer(member, 'game');
    }
    rounds.start(members.map((member) => member.player));
    broadcastLobbyState();
  }

  function returnToLobby() {
    const members = membersIn(GAME_ROOM);
    const players = members.map((member) => member.player);
    for (const member of members) {
      if (member.page === 'game') {
        reserveTransfer(member, 'lobby');
        member.socket.emit('lobby:state', { players });
        moveTo(member, null);
      } else {
        moveTo(member, LOBBY_ROOM);
      }
    }
    broadcastLobbyState();
  }

  io.on('connection', (socket) => {
    const auth = socket.handshake.auth;
    const page = auth.page === 'game' ? 'game' : 'lobby';
    const token =
      typeof auth.token === 'string' && /^[a-f0-9]{32}$/.test(auth.token)
        ? auth.token
        : null;

    if (page === 'lobby') {
      socket.join(LOBBY_ROOM);
      socket.emit('lobby:state', {
        players: membersIn(LOBBY_ROOM).map((member) => member.player),
      });
    }

    socket.on('lobby:join', (...args) => {
      const [payload] = args;
      const acknowledge = getReply(args);
      const nickname =
        typeof payload?.nickname === 'string' ? payload.nickname.trim() : '';

      if (!nickname) {
        acknowledge({ ok: false, message: '닉네임을 입력해 주세요.' });
        return;
      }

      const existing = membersBySocket.get(socket.id);
      if (existing) {
        acknowledge({ ok: true, player: existing.player });
        return;
      }

      const transfer = transfers.get(token);
      const canTransfer =
        transfer?.page === page &&
        (page === 'game' ? rounds.roundStart : !rounds.active);
      if (canTransfer) {
        const { member, timer } = transfer;
        clearTimeout(timer);
        transfers.delete(token);
        if (member.socket) {
          membersBySocket.delete(member.socket.id);
          if (member.room) member.socket.leave(member.room);
        }
        member.socket = socket;
        member.page = page;
        member.room = null;
        membersBySocket.set(socket.id, member);
        moveTo(member, page === 'game' ? GAME_ROOM : LOBBY_ROOM);
        acknowledge({ ok: true, player: member.player });
        if (page === 'game') {
          socket.emit('lobby:state', { players: rounds.players });
          socket.emit('round:start', rounds.roundStart);
        } else {
          broadcastLobbyState();
        }
        return;
      }

      if (page === 'game') {
        acknowledge({ ok: false, message: '로비에서 입장해 주세요.' });
        return;
      }
      if (rounds.active) {
        acknowledge({ ok: false, message: '경기가 끝난 뒤 입장해 주세요.' });
        return;
      }

      const members = membersIn(LOBBY_ROOM);
      if (token && members.some((member) => member.token === token)) {
        acknowledge({ ok: false, message: '이미 다른 탭에서 입장했어요.' });
        return;
      }
      const usedColors = new Set(members.map((member) => member.player.color));
      const color =
        PLAYER_COLORS.find((candidate) => !usedColors.has(candidate)) ??
        PLAYER_COLORS[0];
      const player = { playerId: randomUUID(), nickname, color };
      const member = { player, socket, token, page, room: null };

      membersBySocket.set(socket.id, member);
      moveTo(member, LOBBY_ROOM);
      acknowledge({ ok: true, player });
      broadcastLobbyState();
      if (members.length + 1 >= AUTO_START_PLAYERS) {
        beginGame([...members, member]);
      }
    });

    socket.on('game:start', (...args) => {
      const acknowledge = getReply(args);
      const member = membersBySocket.get(socket.id);
      const members = membersIn(LOBBY_ROOM);
      if (rounds.active || member?.room !== LOBBY_ROOM) {
        acknowledge({ ok: false, message: '로비에 입장한 뒤 시작해 주세요.' });
        return;
      }
      if (members.length < MIN_PLAYERS) {
        acknowledge({ ok: false, message: '참가자가 2명 이상 필요해요.' });
        return;
      }
      acknowledge({ ok: true });
      beginGame(members);
    });

    socket.on('round:aim', (...args) => {
      const receivedAt = Date.now();
      const member = membersBySocket.get(socket.id);
      const acknowledge = getReply(args);
      if (member?.room !== GAME_ROOM) {
        acknowledge({ ok: false, message: '경기에 참가한 뒤 조준해 주세요.' });
        return;
      }
      acknowledge(
        rounds.submitAim(member.player.playerId, args[0], receivedAt),
      );
    });

    socket.on('disconnect', () => {
      const member = membersBySocket.get(socket.id);
      if (!member) return;
      membersBySocket.delete(socket.id);
      member.socket = null;
      if (member.room === LOBBY_ROOM) {
        broadcastLobbyState();
      } else if (member.room === GAME_ROOM) {
        rounds.removeAim(member.player.playerId);
        cancelEmptyGame();
      }
    });
  });
}
