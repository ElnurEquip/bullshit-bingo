const socket = io();

let hostPhrases = [];
let calledSet = new Set();

const connectingState = document.getElementById('connectingState');
const lobbyState      = document.getElementById('lobbyState');
const gameStateEl     = document.getElementById('gameState');
const roomCodeEl      = document.getElementById('roomCode');
const gamecodeEl      = document.getElementById('gameCode');
const playerListEl    = document.getElementById('playerList');
const playerCountEl   = document.getElementById('playerCount');
const startBtn        = document.getElementById('startBtn');
const copyCodeBtn     = document.getElementById('copyCodeBtn');
const phraseListEl    = document.getElementById('phraseList');
const calledCountEl   = document.getElementById('calledCount');
const winnerOverlay   = document.getElementById('winnerOverlay');
const winnerNameEl    = document.getElementById('winnerName');
const winnerTimeEl    = document.getElementById('winnerTime');

socket.on('connect', () => {
  socket.emit('create-room');
});

socket.on('room-created', ({ code }) => {
  roomCodeEl.textContent = code;
  gamecodeEl.textContent = code;
  show(lobbyState);
  hide(connectingState);
});

socket.on('player-joined', ({ players }) => {
  renderPlayers(players);
  startBtn.disabled = players.length === 0;
  const n = players.length;
  playerCountEl.textContent = `${n} ${plural(n, 'игрок', 'игрока', 'игроков')}`;
});

socket.on('game-started-host', ({ phrases }) => {
  hostPhrases = phrases;
  hide(lobbyState);
  show(gameStateEl);
  renderPhrases();
});

socket.on('phrase-called', ({ phrase, calledPhrases }) => {
  calledSet = new Set(calledPhrases);
  calledCountEl.textContent = calledPhrases.length;
  const idx = hostPhrases.indexOf(phrase);
  if (idx !== -1) {
    const item = phraseListEl.children[idx];
    if (item) {
      item.classList.add('called');
      item.querySelector('.btn-call').disabled = true;
    }
  }
});

socket.on('bingo-winner', ({ nickname, time }) => {
  winnerNameEl.textContent = nickname;
  winnerTimeEl.textContent = `За ${time}`;
  show(winnerOverlay);
});

socket.on('host-error', ({ message }) => showToast(message, 'error'));

startBtn.addEventListener('click', () => socket.emit('start-game'));

copyCodeBtn.addEventListener('click', () => {
  const code = roomCodeEl.textContent;
  navigator.clipboard.writeText(code).then(() => {
    copyCodeBtn.textContent = 'Скопировано!';
    setTimeout(() => { copyCodeBtn.textContent = 'Скопировать код'; }, 2000);
  });
});

phraseListEl.addEventListener('click', (e) => {
  const btn = e.target.closest('.btn-call');
  if (!btn || btn.disabled) return;
  const item = btn.closest('.host-phrase-item');
  const idx = parseInt(item.dataset.index, 10);
  const phrase = hostPhrases[idx];
  if (phrase) socket.emit('call-phrase', { phrase });
});

function renderPlayers(players) {
  if (players.length === 0) {
    playerListEl.innerHTML = '<p class="text-dim" style="font-size: 0.85rem;">Ждём игроков...</p>';
    return;
  }
  playerListEl.innerHTML = players
    .map(p => `<div class="player-chip">${esc(p.nickname)}</div>`)
    .join('');
}

function renderPhrases() {
  phraseListEl.innerHTML = hostPhrases
    .map((phrase, i) => `
      <div class="host-phrase-item" data-index="${i}">
        <span class="phrase-text">${esc(phrase)}</span>
        <button class="btn-call">Прозвучало!</button>
      </div>`)
    .join('');
}

function show(el) { el.classList.remove('hidden'); }
function hide(el) { el.classList.add('hidden'); }

function esc(str) {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function plural(n, one, few, many) {
  const mod10 = n % 10, mod100 = n % 100;
  if (mod10 === 1 && mod100 !== 11) return one;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 10 || mod100 >= 20)) return few;
  return many;
}

function showToast(msg, type = '') {
  const t = document.createElement('div');
  t.className = `toast ${type}`;
  t.textContent = msg;
  document.body.appendChild(t);
  setTimeout(() => t.remove(), 3000);
}
