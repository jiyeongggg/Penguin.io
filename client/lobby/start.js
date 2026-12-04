import { mountLobby } from './index.js';

const stylesheet = document.createElement('link');
stylesheet.rel = 'stylesheet';
stylesheet.href = new URL('./lobby.css', import.meta.url).href;
document.head.append(stylesheet);

mountLobby(document.querySelector('[data-lobby]') ?? document.body);
