const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');

const app = express();
const server = http.createServer(app);
const io = new Server(server);

app.use(express.static(path.join(__dirname, 'public')));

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

const rooms = {};

function generateCode() {
  let code;
  do {
    code = Math.floor(1000 + Math.random() * 9000).toString();
  } while (rooms[code]);
  return code;
}

function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function buildCard(selected) {
  let pool = [...selected];
  if (pool.length < 25) {
    const rest = shuffle(PHRASES.filter(p => !pool.includes(p)));
    pool = [...pool, ...rest.slice(0, 25 - pool.length)];
  }
  return shuffle(pool).slice(0, 25);
}

function hasBingo(markedIndices, card, calledPhrases) {
  const marked = new Set(markedIndices);
  // All manually marked cells must correspond to actually called phrases
  for (const i of marked) {
    if (!calledPhrases.includes(card[i])) return false;
  }
  const lines = [
    [0,1,2,3,4],[5,6,7,8,9],[10,11,12,13,14],[15,16,17,18,19],[20,21,22,23,24],
    [0,5,10,15,20],[1,6,11,16,21],[2,7,12,17,22],[3,8,13,18,23],[4,9,14,19,24],
    [0,6,12,18,24],[4,8,12,16,20],
  ];
  return lines.some(line => line.every(i => marked.has(i)));
}

io.on('connection', (socket) => {

  socket.on('create-room', () => {
    const code = generateCode();
    rooms[code] = {
      hostId: socket.id,
      players: [],
      calledPhrases: [],
      startTime: null,
      started: false,
      winnerDeclared: false,
    };
    socket.join(code);
    socket.roomCode = code;
    socket.emit('room-created', { code });
  });

  socket.on('join-room', ({ code, nickname }) => {
    const room = rooms[code];
    if (!room) { socket.emit('join-error', { message: 'Комната не найдена' }); return; }
    if (room.started) { socket.emit('join-error', { message: 'Игра уже началась' }); return; }
    if (room.players.find(p => p.nickname === nickname)) {
      socket.emit('join-error', { message: 'Никнейм уже занят' }); return;
    }

    room.players.push({ id: socket.id, nickname, phrases: [] });
    socket.join(code);
    socket.roomCode = code;
    socket.nickname = nickname;

    socket.emit('joined', { code, nickname });
    io.to(room.hostId).emit('player-joined', {
      players: room.players.map(p => ({ id: p.id, nickname: p.nickname })),
    });
  });

  socket.on('player-ready', ({ phrases }) => {
    const room = rooms[socket.roomCode];
    if (!room) return;
    const player = room.players.find(p => p.id === socket.id);
    if (player) player.phrases = phrases;
  });

  socket.on('start-game', () => {
    const room = rooms[socket.roomCode];
    if (!room || room.hostId !== socket.id) return;
    if (room.players.length === 0) {
      socket.emit('host-error', { message: 'Нет игроков' }); return;
    }

    room.started = true;
    room.startTime = Date.now();

    room.players.forEach(player => {
      player.card = buildCard(player.phrases);
      io.to(player.id).emit('game-started', { card: player.card });
    });

    socket.emit('game-started-host', { phrases: PHRASES });
  });

  socket.on('call-phrase', ({ phrase }) => {
    const room = rooms[socket.roomCode];
    if (!room || room.hostId !== socket.id) return;
    if (!room.calledPhrases.includes(phrase)) room.calledPhrases.push(phrase);
    io.to(socket.roomCode).emit('phrase-called', { phrase, calledPhrases: room.calledPhrases });
  });

  socket.on('claim-bingo', ({ markedIndices = [] } = {}) => {
    const room = rooms[socket.roomCode];
    if (!room || room.winnerDeclared) return;

    const player = room.players.find(p => p.id === socket.id);
    if (!player || !player.card) return;

    if (!hasBingo(markedIndices, player.card, room.calledPhrases)) {
      socket.emit('invalid-bingo'); return;
    }

    room.winnerDeclared = true;
    const elapsed = Math.round((Date.now() - room.startTime) / 1000);
    const m = Math.floor(elapsed / 60);
    const s = elapsed % 60;
    const time = m > 0 ? `${m} мин ${s} сек` : `${s} сек`;

    io.to(socket.roomCode).emit('bingo-winner', {
      nickname: player.nickname,
      time,
      seconds: elapsed,
    });
  });

  socket.on('disconnect', () => {
    const code = socket.roomCode;
    if (!code || !rooms[code]) return;
    const room = rooms[code];

    if (room.hostId === socket.id) {
      io.to(code).emit('host-disconnected');
      delete rooms[code];
    } else {
      room.players = room.players.filter(p => p.id !== socket.id);
      io.to(room.hostId).emit('player-joined', {
        players: room.players.map(p => ({ id: p.id, nickname: p.nickname })),
      });
    }
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => console.log(`Bullshit Bingo → http://localhost:${PORT}`));
