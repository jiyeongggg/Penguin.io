const ACK_TIMEOUT_MS = 5000;
const TRANSFER_KEY = 'penguin:page-transfer';

const transfer = JSON.parse(sessionStorage.getItem(TRANSFER_KEY) ?? 'null');
sessionStorage.removeItem(TRANSFER_KEY);

export const transferredPlayer = transfer?.player;
const token =
  transfer?.token ??
  Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) =>
    byte.toString(16).padStart(2, '0'),
  ).join('');
const page =
  document.documentElement.dataset.page === 'game' ? 'game' : 'lobby';

// 페이지를 이동하는 탭이 직전 연결의 참가자 ID를 이어받는다.
const socket = globalThis.io({
  auth: { page, token },
  reconnection: page === 'lobby',
});

export function savePageTransfer(player) {
  sessionStorage.setItem(TRANSFER_KEY, JSON.stringify({ token, player }));
}

function subscribe(event, callback) {
  const listener = (...args) => callback(...args);
  socket.on(event, listener);

  return () => {
    socket.off(event, listener);
  };
}

/** 닉네임으로 입장을 요청하고 서버의 응답을 Promise로 반환한다. */
export function joinLobby(nickname) {
  return socket.timeout(ACK_TIMEOUT_MS).emitWithAck('lobby:join', { nickname });
}

export function startGame() {
  return socket.timeout(ACK_TIMEOUT_MS).emitWithAck('game:start');
}

/** 로비 목록을 구독하고 이 구독만 해제하는 함수를 반환한다. */
export function onLobby(callback) {
  return subscribe('lobby:state', callback);
}

/** 연결이 끊기면 화면에서 이전 로비 상태를 정리할 수 있도록 알린다. */
export function onDisconnect(callback) {
  return subscribe('disconnect', callback);
}

export function onRoundStart(callback) {
  return subscribe('round:start', callback);
}

export function onFrames(callback) {
  return subscribe('round:frames', callback);
}

export function onRoundResult(callback) {
  return subscribe('round:result', callback);
}

/** 조준을 제출하고 서버의 응답을 Promise로 반환한다. */
export function sendAim(aim) {
  return socket.timeout(ACK_TIMEOUT_MS).emitWithAck('round:aim', aim);
}
