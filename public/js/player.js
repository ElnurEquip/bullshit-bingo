const PHRASES = [
  'В рамках поручения Главы государства',
  'Мы работаем в штатном режиме',
  'Будут приняты соответствующие меры',
  'Цифровая трансформация',
  'Прозрачность и подотчётность',
  'Мемлекеттік қолдау',
  'Жастар — біздің болашағымыз',
  'Системный подход',
  'Во взаимодействии с уполномоченными органами',
  'По поручению акима',
  'Инфраструктурное развитие',
  'Эффективное использование бюджетных средств',
  'Жергілікті атқарушы орган',
  'Халыққа қызмет',
  'Инновациялық даму',
  'Социальная ответственность бизнеса',
  'Устойчивое развитие',
  'Диджитализация',
  'Кешенді шешім',
  'Бәсекеге қабілетті',
  'Экономический рост',
  'Привлечение инвестиций',
  'Модернизация сознания',
  'Болашаққа бағдар',
  'Нұрлы жол',
];

const params = new URLSearchParams(window.location.search);
const code   = params.get('code');
const name   = params.get('name');

if (!code || !name) { window.location.href = '/'; }

const socket = io();

// State
let selectedPhrases = new Set();
let customPhrases   = [];
let myCard          = [];
let markedCells     = new Set();
let bingoDeclared   = false;

// DOM
const connectingState  = document.getElementById('connectingState');
const errorState       = document.getElementById('errorState');
const lobbyState       = document.getElementById('lobbyState');
const waitingState     = document.getElementById('waitingState');
const gameStateEl      = document.getElementById('gameState');
const errorText        = document.getElementById('errorText');
const playerNickname   = document.getElementById('playerNickname');
const gameNickname     = document.getElementById('gameNickname');
const lobbyCode        = document.getElementById('lobbyCode');
const selectedCountEl  = document.getElementById('selectedCount');
const phraseBank       = document.getElementById('phraseBank');
const customInput      = document.getElementById('customInput');
const addCustomBtn     = document.getElementById('addCustomBtn');
const customTags       = document.getElementById('customTags');
const noCustomMsg      = document.getElementById('noCustomMsg');
const readyBtn         = document.getElementById('readyBtn');
const bingoGrid        = document.getElementById('bingoGrid');
const bingoBtn         = document.getElementById('bingoBtn');
const calledCountEl    = document.getElementById('calledCountPlayer');
const winnerOverlay    = document.getElementById('winnerOverlay');
const winnerEmoji      = document.getElementById('winnerEmoji');
const winnerTitle      = document.getElementById('winnerTitle');
const winnerNameEl     = document.getElementById('winnerName');
const winnerTimeEl     = document.getElementById('winnerTime');
const shareBox         = document.getElementById('shareBox');
const shareText        = document.getElementById('shareText');
const copyShareBtn     = document.getElementById('copyShareBtn');

// ── Socket events ──

socket.on('connect', () => {
  socket.emit('join-room', { code, nickname: name });
});

socket.on('joined', () => {
  playerNickname.textContent = name;
  gameNickname.textContent   = name;
  lobbyCode.textContent      = code;
  hide(connectingState);
  show(lobbyState);
  renderPhraseBank();
});

socket.on('join-error', ({ message }) => {
  errorText.textContent = message;
  hide(connectingState);
  show(errorState);
});

socket.on('game-started', ({ card }) => {
  myCard = card;
  hide(lobbyState);
  hide(waitingState);
  show(gameStateEl);
  renderCard();
});

socket.on('phrase-called', ({ phrase, calledPhrases }) => {
  calledCountEl.textContent = calledPhrases.length;
  myCard.forEach((cellPhrase, i) => {
    if (cellPhrase === phrase && !markedCells.has(i)) {
      const cell = bingoGrid.querySelector(`[data-i="${i}"]`);
      if (cell) {
        cell.classList.add('available', 'pulse');
        setTimeout(() => cell.classList.remove('pulse'), 500);
      }
    }
  });
});

socket.on('bingo-winner', ({ nickname, time, seconds }) => {
  const isMe = nickname === name;
  winnerEmoji.textContent = isMe ? '🏆' : '🎉';
  winnerTitle.textContent = isMe ? 'Ты победил!' : 'Победитель!';
  winnerNameEl.textContent = nickname;
  winnerTimeEl.textContent = `За ${time}`;

  if (isMe) {
    const m = Math.floor(seconds / 60);
    const t = m > 0 ? `${m} мин` : `${seconds} сек`;
    shareText.textContent = `Я выиграл в Bullshit Bingo за ${t}! 🎉 ${window.location.origin}`;
    shareBox.classList.remove('hidden');
  }

  show(winnerOverlay);
});

socket.on('invalid-bingo', () => {
  bingoDeclared = false;
  bingoBtn.disabled = false;
  showToast('Бинго не засчитано — проверь карточку', 'error');
});

socket.on('host-disconnected', () => {
  errorText.textContent = 'Ведущий отключился';
  hide(connectingState);
  hide(lobbyState);
  hide(waitingState);
  hide(gameStateEl);
  show(errorState);
});

// ── Phrase bank ──

function renderPhraseBank() {
  phraseBank.innerHTML = PHRASES.map((phrase, i) => `
    <label class="phrase-check" for="ph-${i}">
      <input type="checkbox" id="ph-${i}" data-index="${i}">
      <label for="ph-${i}">${esc(phrase)}</label>
    </label>`
  ).join('');

  phraseBank.addEventListener('change', (e) => {
    if (e.target.type !== 'checkbox') return;
    const phrase = PHRASES[parseInt(e.target.dataset.index, 10)];
    if (e.target.checked) {
      selectedPhrases.add(phrase);
      e.target.closest('.phrase-check').classList.add('selected');
    } else {
      selectedPhrases.delete(phrase);
      e.target.closest('.phrase-check').classList.remove('selected');
    }
    updateCount();
  });
}

// ── Custom phrases ──

addCustomBtn.addEventListener('click', addCustom);
customInput.addEventListener('keypress', e => { if (e.key === 'Enter') addCustom(); });

function addCustom() {
  const val = customInput.value.trim();
  if (!val || customPhrases.includes(val)) { customInput.value = ''; return; }
  customPhrases.push(val);
  customInput.value = '';
  renderTags();
  updateCount();
}

function renderTags() {
  if (customPhrases.length === 0) {
    customTags.innerHTML = '<p class="text-dim" style="font-size: 0.8rem;">Нет своих фраз</p>';
    return;
  }
  customTags.innerHTML = customPhrases
    .map((p, i) => `
      <div class="tag">
        <span>${esc(p)}</span>
        <span class="remove-tag" data-i="${i}">×</span>
      </div>`)
    .join('');
  customTags.querySelectorAll('.remove-tag').forEach(btn => {
    btn.addEventListener('click', () => {
      customPhrases.splice(parseInt(btn.dataset.i, 10), 1);
      renderTags();
      updateCount();
    });
  });
}

function updateCount() {
  selectedCountEl.textContent = selectedPhrases.size + customPhrases.length;
}

// ── Ready ──

readyBtn.addEventListener('click', () => {
  socket.emit('player-ready', { phrases: [...selectedPhrases, ...customPhrases] });
  hide(lobbyState);
  show(waitingState);
});

// ── Bingo card ──

function renderCard() {
  bingoGrid.innerHTML = myCard
    .map((phrase, i) => `<div class="bingo-cell" data-i="${i}">${esc(phrase)}</div>`)
    .join('');

  bingoGrid.addEventListener('click', (e) => {
    const cell = e.target.closest('.bingo-cell');
    if (!cell) return;
    const i = parseInt(cell.dataset.i, 10);

    if (cell.classList.contains('available')) {
      cell.classList.remove('available');
      cell.classList.add('marked', 'pulse');
      setTimeout(() => cell.classList.remove('pulse'), 500);
      markedCells.add(i);
      checkBingo();
    } else if (cell.classList.contains('marked') && !bingoDeclared) {
      cell.classList.remove('marked', 'winning');
      cell.classList.add('available');
      markedCells.delete(i);
      checkBingo();
    }
  });
}

function checkBingo() {
  const lines = [
    [0,1,2,3,4],[5,6,7,8,9],[10,11,12,13,14],[15,16,17,18,19],[20,21,22,23,24],
    [0,5,10,15,20],[1,6,11,16,21],[2,7,12,17,22],[3,8,13,18,23],[4,9,14,19,24],
    [0,6,12,18,24],[4,8,12,16,20],
  ];

  let winLine = null;
  for (const line of lines) {
    if (line.every(i => markedCells.has(i))) { winLine = line; break; }
  }

  if (winLine && bingoBtn.disabled && !bingoDeclared) {
    bingoBtn.disabled = false;
    winLine.forEach(i => {
      bingoGrid.querySelector(`[data-i="${i}"]`)?.classList.add('winning');
    });
  }
}

bingoBtn.addEventListener('click', () => {
  if (bingoDeclared) return;
  bingoDeclared = true;
  bingoBtn.disabled = true;
  socket.emit('claim-bingo', { markedIndices: [...markedCells] });
});

// ── Share ──

copyShareBtn.addEventListener('click', () => {
  navigator.clipboard.writeText(shareText.textContent).then(() => {
    copyShareBtn.textContent = 'Скопировано!';
    setTimeout(() => { copyShareBtn.textContent = 'Скопировать'; }, 2000);
  });
});

// ── Helpers ──

function show(el) { el.classList.remove('hidden'); }
function hide(el) { el.classList.add('hidden'); }

function esc(str) {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function showToast(msg, type = '') {
  const t = document.createElement('div');
  t.className = `toast ${type}`;
  t.textContent = msg;
  document.body.appendChild(t);
  setTimeout(() => t.remove(), 3000);
}
