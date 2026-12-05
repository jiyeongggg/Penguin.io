import { joinLobby, onDisconnect, onLobby } from '../net/index.js';

/** 지정한 요소에 로비 화면을 표시하고, 화면을 제거할 때 호출할 함수를 반환한다. */
export function mountLobby(root) {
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
    <h2>참가자</h2>
    <p class="lobby-empty">입장하면 참가자 목록을 볼 수 있어요.</p>
    <ul class="lobby-players" aria-label="참가자 목록"></ul>
  `;

  const form = lobby.querySelector('form');
  const nickname = form.elements.namedItem('nickname');
  const submit = form.querySelector('button');
  const status = lobby.querySelector('.lobby-status');
  const empty = lobby.querySelector('.lobby-empty');
  const list = lobby.querySelector('.lobby-players');

  // 입장 요청보다 먼저 목록을 구독해 첫 목록 갱신도 반영한다.
  const stopWatchingLobby = onLobby(({ players }) => {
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
  });

  const stopWatchingDisconnect = onDisconnect(() => {
    form.hidden = false;
    list.replaceChildren();
    empty.hidden = false;
    status.textContent = '연결이 끊겼어요. 다시 입장해 주세요.';
  });

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (submit.disabled || form.hidden) return;

    submit.disabled = true;
    status.textContent = '입장 중이에요.';

    try {
      const result = await joinLobby(nickname.value);
      if (result.ok) {
        form.hidden = true;
        status.textContent = `${result.player.nickname}님, 입장했어요.`;
      } else {
        status.textContent = result.message;
      }
    } catch {
      status.textContent = '서버 응답을 받지 못했어요. 다시 시도해 주세요.';
    } finally {
      submit.disabled = false;
    }
  });

  root.append(lobby);

  return () => {
    stopWatchingLobby();
    stopWatchingDisconnect();
    lobby.remove();
  };
}
