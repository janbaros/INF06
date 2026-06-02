const express = require('express');
const http    = require('http');
const { Server } = require('socket.io');
const path = require('path');
const os   = require('os');

const app    = express();
const server = http.createServer(app);
const io     = new Server(server);

app.use(express.static(path.join(__dirname, 'public')));

// ── State ─────────────────────────────────────────────────────────────────────
let state = {
  status:  'lobby',   // lobby | countdown | playing
  players: {},        // id → { id, name, systemsDone, finished, score }
};
let leaderboard = [];
let finishRank  = 0;

function broadcastPlayers() {
  io.emit('players', state.players);
}

function fullReset() {
  state.status  = 'lobby';
  state.players = {};
  leaderboard   = [];
  finishRank    = 0;
}

// ── Socket.io ─────────────────────────────────────────────────────────────────
const hostSockets = new Set();

io.on('connection', (socket) => {
  // Ensure all existing players have timeBonus field (for backward compatibility)
  for (const id in state.players) {
    if (state.players[id].timeBonus === undefined) {
      state.players[id].timeBonus = 0;
    }
  }

  // New connection: send current state
  socket.emit('state', { status: state.status, players: state.players });
  socket.emit('leaderboard', leaderboard);

  // ── Host registers itself ─────────────────────────────────────────────────
  socket.on('register_host', () => {
    hostSockets.add(socket.id);
  });

  // ── Player joins lobby ────────────────────────────────────────────────────
  socket.on('join', (rawName) => {
    if (state.status !== 'lobby') {
      socket.emit('game_in_progress');
      return;
    }
    const name = String(rawName).trim().slice(0, 20) || 'Kosmonaut';
    state.players[socket.id] = {
      id: socket.id, name,
      systemsDone: 0, finished: false, score: null,
      timeBonus: 0,  // seconds to subtract from final time
    };
    console.log(`[join] "${name}"`);
    socket.emit('joined', { id: socket.id, name });
    broadcastPlayers();
  });

  // ── Host sets time bonus for a player ─────────────────────────────────────
  socket.on('set_bonus', ({ playerId, bonus }) => {
    if (!hostSockets.has(socket.id)) return;  // Only hosts can set bonuses
    if (state.status !== 'lobby') return;
    if (!state.players[playerId]) return;
    const bonusNum = parseInt(bonus, 10) || 0;
    state.players[playerId].timeBonus = Math.max(-120, Math.min(120, bonusNum));
    broadcastPlayers();
  });

  // ── Host starts the mission ───────────────────────────────────────────────
  socket.on('start', () => {
    if (state.status !== 'lobby') return;
    if (!Object.keys(state.players).length) return;

    // Reset progress for all players
    finishRank = 0;
    for (const id in state.players) {
      state.players[id].systemsDone = 0;
      state.players[id].finished    = false;
      state.players[id].score       = null;
    }

    state.status = 'countdown';
    io.emit('countdown_start');

    let count = 3;
    const iv = setInterval(() => {
      io.emit('countdown_tick', count);
      count--;
      if (count < 0) {
        clearInterval(iv);
        state.status = 'playing';
        io.emit('game_start');
      }
    }, 1000);
  });

  // ── Student sends progress (systems repaired) ─────────────────────────────
  socket.on('progress', ({ systemsDone }) => {
    if (!state.players[socket.id]) return;
    state.players[socket.id].systemsDone = systemsDone;
    io.emit('player_progress', { id: socket.id, systemsDone });
  });

  // ── Student finished all 9 systems ────────────────────────────────────────
  socket.on('submit_score', ({ name, time, hints }) => {
    finishRank++;
    const timeBonus = state.players[socket.id]?.timeBonus || 0;
    const adjusted = Math.max(0, time + hints * 20 - timeBonus);
    const rating =
      adjusted < 90  ? { label: 'Velitel',   icon: '🌟' } :
      adjusted < 150 ? { label: 'Navigátor', icon: '🥇' } :
      adjusted < 240 ? { label: 'Pilot',     icon: '🥈' } :
                       { label: 'Nováček',   icon: '🥉' };

    if (state.players[socket.id]) {
      state.players[socket.id].finished    = true;
      state.players[socket.id].systemsDone = 9;
      state.players[socket.id].score       = { time, hints, adjusted, rank: finishRank, ...rating };
    }

    leaderboard = leaderboard.filter(e => e.name !== name);
    leaderboard.push({ name, time, hints, timeBonus, adjusted, rank: finishRank, ts: Date.now(), ...rating });
    leaderboard.sort((a, b) => a.adjusted - b.adjusted);

    io.emit('leaderboard', leaderboard);
    io.emit('player_finished_event', { id: socket.id, rank: finishRank, time, hints, adjusted, ...rating });
    socket.emit('score_saved', { ...rating, adjusted });
  });

  // ── Host resets everything ────────────────────────────────────────────────
  socket.on('reset', () => {
    fullReset();
    io.emit('game_reset');
    io.emit('leaderboard', leaderboard);
    broadcastPlayers();
  });

  socket.on('disconnect', () => {
    hostSockets.delete(socket.id);
    const name = state.players[socket.id]?.name;
    delete state.players[socket.id];
    if (name) console.log(`[odejit] "${name}"`);
    broadcastPlayers();
  });
});

// ── Start ─────────────────────────────────────────────────────────────────────
const PORT = process.env.PORT || 3001;
server.listen(PORT, '0.0.0.0', () => {
  const ifaces = os.networkInterfaces();
  console.log('\n🚀 Kód Vesmíru spuštěno!\n');
  console.log(`   Hráč:     http://localhost:${PORT}`);
  console.log(`   Učitel:   http://localhost:${PORT}?host=true\n`);
  for (const n of Object.keys(ifaces)) {
    for (const iface of ifaces[n]) {
      if (iface.family === 'IPv4' && !iface.internal) {
        console.log(`   Síť hráč: http://${iface.address}:${PORT}  ← pošli žákům`);
        console.log(`   Síť učit: http://${iface.address}:${PORT}?host=true\n`);
      }
    }
  }
});
