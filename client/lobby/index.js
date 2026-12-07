import {
  joinLobby,
  onDisconnect,
  onLobby,
  onRoundStart,
  startGame,
} from '../net/index.js';

/**
 * 지정한 요소에 로비 화면을 표시하고, 화면을 제거할 때 호출할 함수를 반환한다.
 */
export function mountLobby(root, { initialNickname, onGameStart } = {}) {
  const lobby = document.createElement('section');
  lobby.className = 'lobby';
  lobby.innerHTML = `
    <h1>펭귄 게임 로비</h1>
    <form class="lobby-form">
      <label>
        닉네임
        <input name="nickname" autocomplete="nickname" required>
      </label>
      <button type="submit">입장</button>
    </form>
    <p class="lobby-status" role="status"></p>
    <h2>참가자 <span class="lobby-count">0명</span></h2>
    <p class="lobby-empty">아직 입장한 참가자가 없어요.</p>
    <ul class="lobby-players" aria-label="참가자 목록"></ul>
    <p>2명부터 시작할 수 있어요. 4명이 모이면 자동으로 시작해요.</p>
    <button class="lobby-start" type="button" hidden disabled>게임 시작</button>
  `;

  const form = lobby.querySelector('form');
  const nickname = form.elements.namedItem('nickname');
  const submit = form.querySelector('button');
  const status = lobby.querySelector('.lobby-status');
  const empty = lobby.querySelector('.lobby-empty');
  const list = lobby.querySelector('.lobby-players');
  const count = lobby.querySelector('.lobby-count');
  const start = lobby.querySelector('.lobby-start');
  let currentPlayer = null;
  let playerCount = 0;
  let requestingStart = false;
  let roundStarted = false;

  function updateStartButton() {
    start.hidden = !currentPlayer;
    start.disabled =
      !currentPlayer || playerCount < 2 || requestingStart || roundStarted;
  }

  // 입장 요청보다 먼저 목록을 구독해 첫 목록 갱신도 반영한다.
  const stopWatchingLobby = onLobby(({ players }) => {
    playerCount = players.length;
    count.textContent = `${playerCount}명`;
    const rows = players.map((player) => {
      const item = document.createElement('li');
      const swatch = document.createElement('span');
      swatch.className = 'lobby-player-color';
      swatch.style.backgroundColor = player.color;
      swatch.setAttribute('aria-hidden', 'true');
      item.append(swatch, player.nickname);
      return item;
    });

    list.replaceChildren(...rows);
    empty.hidden = rows.length > 0;
    updateStartButton();
  });

  const stopWatchingRound = onRoundStart(() => {
    roundStarted = true;
    updateStartButton();
    // 자동 시작 때 입장 응답과 첫 라운드가 한 번에 도착할 수 있다.
    if (currentPlayer) onGameStart?.(currentPlayer);
  });

  const stopWatchingDisconnect = onDisconnect(() => {
    currentPlayer = null;
    playerCount = 0;
    roundStarted = false;
    count.textContent = '0명';
    form.hidden = false;
    list.replaceChildren();
    empty.hidden = false;
    status.textContent = '연결이 끊겼어요. 다시 입장해 주세요.';
    updateStartButton();
  });

  async function join() {
    if (submit.disabled || form.hidden) return;

    submit.disabled = true;
    status.textContent = '입장 중이에요.';

    try {
      const result = await joinLobby(nickname.value);
      if (result.ok) {
        currentPlayer = result.player;
        form.hidden = true;
        status.textContent = `${currentPlayer.nickname}님, 입장했어요.`;
        updateStartButton();
        if (roundStarted) onGameStart?.(currentPlayer);
      } else {
        status.textContent = result.message;
      }
    } catch {
      status.textContent = '서버 응답을 받지 못했어요. 다시 시도해 주세요.';
    } finally {
      submit.disabled = false;
    }
  }

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    void join();
  });

  start.addEventListener('click', async () => {
    if (start.disabled) return;
    requestingStart = true;
    updateStartButton();
    try {
      const result = await startGame();
      if (!result.ok) status.textContent = result.message;
    } catch {
      status.textContent = '시작 요청을 보내지 못했어요. 다시 시도해 주세요.';
    } finally {
      requestingStart = false;
      updateStartButton();
    }
  });

  root.append(lobby);
  if (initialNickname) {
    nickname.value = initialNickname;
    void join();
  }

  return () => {
    stopWatchingLobby();
    stopWatchingRound();
    stopWatchingDisconnect();
    lobby.remove();
  };
}
