const JOIN_TIMEOUT_MS = 5000;

// HTML에서 불러온 Socket.IO 클라이언트로 탭당 연결 하나를 연다.
const socket = globalThis.io();

function subscribe(event, callback) {
  const listener = (...args) => callback(...args);
  socket.on(event, listener);

  return () => {
    socket.off(event, listener);
  };
}

/** 닉네임으로 입장을 요청하고 서버의 응답을 Promise로 반환한다. */
export function joinLobby(nickname) {
  return socket
    .timeout(JOIN_TIMEOUT_MS)
    .emitWithAck('lobby:join', { nickname });
}

/** 로비 목록을 구독하고 이 구독만 해제하는 함수를 반환한다. */
export function onLobby(callback) {
  return subscribe('lobby:state', callback);
}

/** 연결이 끊기면 화면에서 이전 로비 상태를 정리할 수 있도록 알린다. */
export function onDisconnect(callback) {
  return subscribe('disconnect', callback);
}
