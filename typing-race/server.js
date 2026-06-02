const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');
const os = require('os');

const app = express();
const server = http.createServer(app);
const io = new Server(server);

app.use(express.static(path.join(__dirname, 'public')));

// ── Game texts ────────────────────────────────────────────────────────────────
const TEXTS = {
  easy: {
    animals: "Pes a kočka jsou kamarádi. Spí spolu na gauči každý večer.",
    space:   "Měsíc svítí v noci. Hvězdy jsou daleko od nás ve vesmíru.",
    games:   "Fotbal je super sport. Hrajeme ho každý den po škole venku.",
    food:    "Pizza je moje oblíbené jídlo. Dám si ji každý pátek večer.",
  },
  medium: {
    animals: "Slon je největší suchozemské zvíře na světě. Žije v Africe i v Asii a dokáže pít až dvě stě litrů vody denně.",
    space:   "Sluneční soustava má osm planet. Nejblíže ke Slunci je Merkur a nejdále je Neptun. Mars je červená planeta.",
    games:   "Minecraft je hra, ve které můžeš stavět cokoliv chceš. Hráči tráví hodiny budováním domů, hradů i celých měst.",
    food:    "Čokoláda se vyrábí z kakaových bobů, které rostou v tropech. Existuje tmavá, mléčná a bílá čokoláda.",
  },
  hard: {
    animals: "Velryba keporkak je známá svými dlouhými písněmi, které dokáží cestovat tisíce kilometrů pod vodou. Každý jedinec má svůj jedinečný zpěv.",
    space:   "Černá díra je oblast vesmíru, kde je gravitace tak silná, že z ní nemůže uniknout ani světlo. Největší černé díry mají hmotnost miliard Sluncí.",
    games:   "Šachy jsou jednou z nejstarších deskových her na světě. Vznikly v Indii přibližně před patnácti sty lety a dnes je hrají miliony lidí.",
    food:    "Sushi je japonské jídlo z vařené rýže ochucené octem, které se kombinuje s rybami nebo zeleninou. Příprava sushi je umění, které se kuchaři učí mnoho let.",
  }
};

// ── Game state ────────────────────────────────────────────────────────────────
let state = {
  status: 'lobby',   // lobby | countdown | playing | finished
  players: {},       // id → { name, progress, wpm, accuracy, finishTime, finished }
  text: '',
  difficulty: 'medium',
  topic: 'animals',
  startedAt: null,
  countdown: 3,
};

function resetGame() {
  state.status = 'lobby';
  state.text = '';
  state.startedAt = null;
  for (const id in state.players) {
    state.players[id].progress = 0;
    state.players[id].wpm = 0;
    state.players[id].accuracy = 100;
    state.players[id].finishTime = null;
    state.players[id].finished = false;
    state.players[id].rank = null;
  }
}

let finishRank = 0;

// ── Socket.io ─────────────────────────────────────────────────────────────────
io.on('connection', (socket) => {
  console.log(`Připojeno: ${socket.id}`);

  // Send current state to new client
  socket.emit('state', state);

  // Player joins with a name
  socket.on('join', (name) => {
    const safeName = String(name).trim().slice(0, 20) || 'Hráč';
    state.players[socket.id] = {
      id: socket.id,
      name: safeName,
      progress: 0,
      wpm: 0,
      accuracy: 100,
      finishTime: null,
      finished: false,
      rank: null,
    };
    console.log(`Hráč "${safeName}" se připojil`);
    io.emit('players', state.players);
    socket.emit('joined', { id: socket.id });
  });

  // Host starts game
  socket.on('start', ({ difficulty, topic }) => {
    if (state.status !== 'lobby') return;
    state.difficulty = difficulty || 'medium';
    state.topic = topic || 'animals';
    state.text = TEXTS[state.difficulty]?.[state.topic] || TEXTS.medium.animals;
    finishRank = 0;

    // Reset player progress
    for (const id in state.players) {
      state.players[id].progress = 0;
      state.players[id].wpm = 0;
      state.players[id].accuracy = 100;
      state.players[id].finishTime = null;
      state.players[id].finished = false;
      state.players[id].rank = null;
    }

    state.status = 'countdown';
    io.emit('countdown_start', { text: state.text, players: state.players });

    let count = 3;
    const interval = setInterval(() => {
      io.emit('countdown_tick', count);
      count--;
      if (count < 0) {
        clearInterval(interval);
        state.status = 'playing';
        state.startedAt = Date.now();
        io.emit('game_start', { text: state.text, startedAt: state.startedAt });
      }
    }, 1000);
  });

  // Player sends progress update
  socket.on('progress', ({ progress, wpm, accuracy }) => {
    if (!state.players[socket.id]) return;
    state.players[socket.id].progress = progress;
    state.players[socket.id].wpm = wpm;
    state.players[socket.id].accuracy = accuracy;
    io.emit('player_progress', {
      id: socket.id,
      progress,
      wpm,
      accuracy,
    });
  });

  // Player finished
  socket.on('finished', ({ wpm, accuracy, time }) => {
    if (!state.players[socket.id] || state.players[socket.id].finished) return;
    finishRank++;
    state.players[socket.id].finished = true;
    state.players[socket.id].finishTime = time;
    state.players[socket.id].wpm = wpm;
    state.players[socket.id].accuracy = accuracy;
    state.players[socket.id].progress = 100;
    state.players[socket.id].rank = finishRank;

    io.emit('player_finished', {
      id: socket.id,
      name: state.players[socket.id].name,
      rank: finishRank,
      wpm,
      accuracy,
      time,
    });

    // Check if all finished
    const all = Object.values(state.players);
    if (all.length > 0 && all.every(p => p.finished)) {
      state.status = 'finished';
      io.emit('game_over', { players: state.players });
    }
  });

  // Host resets game
  socket.on('reset', () => {
    resetGame();
    io.emit('game_reset', state);
    io.emit('players', state.players);
  });

  // Custom text from host
  socket.on('custom_text', (text) => {
    if (typeof text === 'string' && text.trim().length > 5) {
      state.text = text.trim().slice(0, 300);
    }
  });

  socket.on('disconnect', () => {
    const name = state.players[socket.id]?.name;
    delete state.players[socket.id];
    if (name) console.log(`Hráč "${name}" se odpojil`);
    io.emit('players', state.players);
  });
});

// ── Start server ──────────────────────────────────────────────────────────────
const PORT = process.env.PORT || 3000;
server.listen(PORT, '0.0.0.0', () => {
  const interfaces = os.networkInterfaces();
  console.log('\n🏁 Závodní psaní spuštěno!\n');
  console.log(`   Lokální:  http://localhost:${PORT}`);
  console.log(`   Hostitel: http://localhost:${PORT}?host=true\n`);
  for (const name of Object.keys(interfaces)) {
    for (const iface of interfaces[name]) {
      if (iface.family === 'IPv4' && !iface.internal) {
        console.log(`   Síť:      http://${iface.address}:${PORT}  ← pošli žákům tuto adresu`);
        console.log(`   Hostitel: http://${iface.address}:${PORT}?host=true\n`);
      }
    }
  }
});
