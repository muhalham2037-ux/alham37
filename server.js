import express from 'express';
import http from 'node:http';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { Server } from 'socket.io';
import {
  DISTANCE,
  TEAM_META,
  TEAM_SIZE,
  MAX_PLAYERS,
  DIFFICULTY,
  BOT_NAMES,
  cleanName,
  laneOf,
} from './public/js/shared.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 3000;
const TICK_MS = 1000 / 30;
const COUNTDOWN_MS = 4200;
const ENDING_MS = 1900;

// ---------- Fisika balapan ----------
const BASE_CAP = 22.2; // m/s
const SPRINT_MULT = 1.2;
const BOOST_MULT = 1.15;
const BOOST_DURATION = 3.6;
const STRIDE_IMPULSE = 1.8;
const AUTO_RUN_SPEED = 17.2;
const RHYTHM_BOOST_DURATION = 0.8;
const SPRINT_ACCEL = 2.2;
const SPRINT_DRAIN = 20;
const STAMINA_REGEN = 8.5;
const EXHAUST_TIME = 1.5;
const DRAG_BASE = 1.85;
const DRAG_COEF = 0.026;
const SYNERGY_GAIN = 9;
const SYNERGY_DECAY = 1.8;
const SYNERGY_RANGE = 14;
const TEAMMATE_BOT_CAP = 0.962;
const MAX_RACE_TIME = 85;
const DNF_GRACE = 15;

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  pingInterval: 10000,
  pingTimeout: 8000,
});

app.use(
  express.static(path.join(__dirname, 'public'), {
    extensions: ['html'],
    maxAge: process.env.NODE_ENV === 'production' ? '1h' : 0,
  }),
);
app.get('/healthz', (_req, res) => res.json({ ok: true, rooms: rooms.size }));

const rooms = new Map();
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ';

// ---------- Util room ----------
function generateRoomCode() {
  for (let attempt = 0; attempt < 50; attempt += 1) {
    let code = '';
    for (let i = 0; i < 4; i += 1) {
      code += CODE_ALPHABET[crypto.randomInt(0, CODE_ALPHABET.length)];
    }
    if (!rooms.has(code)) return code;
  }
  throw new Error('Tidak bisa membuat kode room unik');
}

function getRoom(socket) {
  const code = socket.data?.roomCode;
  return code ? rooms.get(code) : null;
}

function roomState(room) {
  const teams = TEAM_META.map((meta) => {
    const players = [...room.players.values()]
      .filter((p) => p.team === meta.id)
      .sort((a, b) => a.slot - b.slot)
      .map((p) => ({
        id: p.id,
        name: p.name,
        slot: p.slot,
        isHost: p.id === room.hostId,
      }));
    return { id: meta.id, players };
  });
  return {
    code: room.code,
    state: room.state,
    hostId: room.hostId,
    settings: { ...room.settings },
    teams,
    maxPlayers: MAX_PLAYERS,
    teamSize: TEAM_SIZE,
  };
}

function emitRoom(room) {
  io.to(room.code).emit('room:state', roomState(room));
}

function findSlot(room, teamId) {
  const used = new Set(
    [...room.players.values()].filter((p) => p.team === teamId).map((p) => p.slot),
  );
  for (let slot = 0; slot < TEAM_SIZE; slot += 1) {
    if (!used.has(slot)) return slot;
  }
  return null;
}

// Isi tim berpasangan lebih dulu (Tim Kencana, lalu Samudra, Rimba, Merapi)
// supaya dua teman pertama yang bergabung otomatis menjadi partner satu tim.
function pickTeamForNewPlayer(room) {
  for (const meta of TEAM_META) {
    const count = [...room.players.values()].filter((p) => p.team === meta.id).length;
    if (count < TEAM_SIZE) return meta.id;
  }
  return null;
}

function addPlayer(room, socket, name, preferredTeam = null) {
  if (room.players.size >= MAX_PLAYERS) return null;
  let teamId = null;
  if (
    Number.isInteger(preferredTeam) &&
    preferredTeam >= 0 &&
    preferredTeam < TEAM_META.length &&
    findSlot(room, preferredTeam) !== null
  ) {
    teamId = preferredTeam;
  } else {
    teamId = pickTeamForNewPlayer(room);
  }
  if (teamId === null) return null;
  const slot = findSlot(room, teamId);
  const player = {
    id: socket.id,
    name: cleanName(name),
    team: teamId,
    slot,
  };
  room.players.set(player.id, player);
  socket.join(room.code);
  socket.data.roomCode = room.code;
  return player;
}

function destroyRoom(room) {
  if (room.timer) {
    clearInterval(room.timer);
    room.timer = null;
  }
  rooms.delete(room.code);
}

function leaveRoom(socket) {
  const room = getRoom(socket);
  if (!room) {
    socket.data.roomCode = null;
    return;
  }
  const id = socket.id;
  socket.data.roomCode = null;
  socket.leave(room.code);
  if (!room.players.has(id)) return;

  room.players.delete(id);
  if (room.race) botifyHorse(room, id);
  if (room.hostId === id) {
    room.hostId = room.players.keys().next().value ?? null;
  }

  if (room.players.size === 0) {
    destroyRoom(room);
    return;
  }
  emitRoom(room);
}

// ---------- Balapan ----------
function pickBotNames(count) {
  const pool = [...BOT_NAMES].sort(() => Math.random() - 0.5);
  return pool.slice(0, count);
}

function makeHorse({
  id,
  name,
  team,
  slot,
  lane,
  isBot,
  speedFactor,
  botCadence,
}) {
  return {
    id,
    name,
    team,
    slot,
    lane,
    isBot,
    dist: 0,
    speed: 0,
    stamina: 100,
    sprinting: false,
    sprintHeld: false,
    sprintBlocked: false,
    boostUntil: 0,
    rhythmBoostUntil: 0,
    lastSide: null,
    strideLockUntil: 0,
    exhaustedUntil: 0,
    lastSprintAt: -10,
    lastStrideAt: -10,
    strides: 0,
    fumbles: 0,
    finished: false,
    finishTime: null,
    place: null,
    finalPlace: null,
    dnf: false,
    speedFactor,
    botCadence,
    botStrideClock: Math.random() * 0.35,
    botSide: 0,
    botSprintState: false,
    botSprintHeld: false,
  };
}

function startRace(room) {
  if (room.timer) {
    clearInterval(room.timer);
    room.timer = null;
  }
  const diff = DIFFICULTY[room.settings.difficulty] || DIFFICULTY.seimbang;
  const now = Date.now();
  const goAt = now + COUNTDOWN_MS;
  const botCount = Math.max(0, TEAM_META.length * TEAM_SIZE - room.players.size);
  const botNames = pickBotNames(botCount + 4);
  let botNameIndex = 0;

  const horses = [];
  for (const meta of TEAM_META) {
    for (let slot = 0; slot < TEAM_SIZE; slot += 1) {
      const lane = laneOf(meta.id, slot);
      const human = [...room.players.values()].find(
        (p) => p.team === meta.id && p.slot === slot,
      );
      if (human) {
        horses.push(
          makeHorse({
            id: human.id,
            name: human.name,
            team: meta.id,
            slot,
            lane,
            isBot: false,
            speedFactor: 1,
            botCadence: diff.botCadence,
          }),
        );
      } else {
        const cadenceJitter = (Math.random() - 0.5) * 0.18;
        horses.push(
          makeHorse({
            id: `bot-${meta.id}-${slot}`,
            name: botNames[botNameIndex++] || 'Bot',
            team: meta.id,
            slot,
            lane,
            isBot: true,
            speedFactor: diff.botCap,
            botCadence: diff.botCadence + cadenceJitter,
          }),
        );
      }
    }
  }

  const race = {
    phase: 'countdown',
    goAt,
    goTime: null,
    endAt: null,
    t: 0,
    lastTick: now,
    distance: DISTANCE,
    diff,
    horses,
    teams: TEAM_META.map((meta) => ({
      id: meta.id,
      synergy: 0,
      boostUntil: 0,
      readyAnnounced: false,
      aiBoostAt: null,
    })),
    finishCount: 0,
    firstFinishAt: null,
    seq: 0,
  };

  room.race = race;
  room.state = 'countdown';

  io.to(room.code).emit('race:starting', {
    goAt,
    distance: DISTANCE,
    serverNow: now,
    room: roomState(room),
  });
  broadcastSnapshot(room, now);

  room.timer = setInterval(() => tick(room), TICK_MS);
}

function botifyHorse(room, horseId) {
  const race = room.race;
  if (!race) return;
  const horse = race.horses.find((h) => h.id === horseId);
  if (!horse || horse.isBot) return;
  const diff = race.diff;
  horse.isBot = true;
  horse.speedFactor = diff.botCap;
  horse.botCadence = diff.botCadence + (Math.random() - 0.5) * 0.15;
  horse.botStrideClock = Math.random() * 0.3;
  horse.botSprintState = false;
  horse.botSprintHeld = false;
  horse.sprintHeld = false;
  horse.sprintBlocked = false;
}

function getCap(race, horse, t) {
  let cap = BASE_CAP * horse.speedFactor;
  // Pemain mendapat sedikit keunggulan agar input mengetik terasa sepadan
  // dengan ritme bot yang konsisten.
  if (!horse.isBot) cap *= 1.06;
  if (t < horse.rhythmBoostUntil) cap *= 1.05;
  if (horse.sprinting) cap *= SPRINT_MULT;
  if (t < horse.boostUntil) cap *= BOOST_MULT;
  return cap;
}

function emitRaceEvent(room, payload) {
  io.to(room.code).emit('race:event', payload);
}

function applyStride(race, horse, side, silent = false, room = null, wordLength = 0) {
  if (race.phase !== 'racing' || horse.finished) return false;
  const t = race.t;
  if (t < horse.strideLockUntil) return false;
  if (horse.lastSide === side) {
    horse.speed *= 0.86;
    horse.strideLockUntil = t + 0.3;
    horse.fumbles += 1;
    if (!silent && room && !horse.isBot) {
      emitRaceEvent(room, {
        type: 'fumble',
        playerId: horse.id,
        teamId: horse.team,
      });
    }
    return false;
  }
  const cap = getCap(race, horse, t);
  const targetMax = Math.max(horse.speed, cap + 0.35);
  const speedRatio = Math.max(0, Math.min(1, horse.speed / (BASE_CAP * 1.06)));
  const lengthBoost = wordLength
    ? 1 + Math.min(0.55, Math.max(0, wordLength - 4) * 0.07)
    : 1;
  const adaptiveImpulse = STRIDE_IMPULSE * (1.35 - speedRatio * 0.45) * lengthBoost;
  horse.speed = Math.min(targetMax, horse.speed + adaptiveImpulse);
  horse.lastSide = side;
  horse.lastStrideAt = t;
  // Setiap kata benar menyalakan dorongan ritme singkat.
  horse.rhythmBoostUntil = t + RHYTHM_BOOST_DURATION + (1 - speedRatio) * 0.35;
  horse.strides += 1;
  return true;
}

function activateTeamBoost(race, team, t, byId = null, room = null) {
  if (t < team.boostUntil) return false;
  team.boostUntil = t + BOOST_DURATION;
  team.synergy = 0;
  team.readyAnnounced = false;
  team.aiBoostAt = null;
  const horses = race.horses.filter((h) => h.team === team.id);
  for (const h of horses) {
    h.boostUntil = team.boostUntil;
    if (!h.finished) {
      const boostCap = BASE_CAP * h.speedFactor * BOOST_MULT;
      h.speed = Math.min(Math.max(h.speed + 2.3, 0), Math.max(boostCap, h.speed));
      h.stamina = Math.min(100, h.stamina + 12);
    }
  }
  if (room) {
    emitRaceEvent(room, {
      type: 'team_boost',
      teamId: team.id,
      by: byId,
      byName: byId ? race.horses.find((h) => h.id === byId)?.name || null : null,
    });
  }
  return true;
}

function updateTeams(room, race, dt, t) {
  for (const team of race.teams) {
    const horses = race.horses.filter((h) => h.team === team.id);
    const [a, b] = horses;
    const boostActive = t < team.boostUntil;

    if (race.phase === 'racing' && !boostActive) {
      const canSync =
        !a.finished &&
        !b.finished &&
        a.dist > 8 &&
        b.dist > 8 &&
        Math.abs(a.dist - b.dist) <= SYNERGY_RANGE &&
        a.speed > 6 &&
        b.speed > 6;
      if (canSync) {
        team.synergy = Math.min(100, team.synergy + SYNERGY_GAIN * dt);
      } else {
        team.synergy = Math.max(0, team.synergy - SYNERGY_DECAY * dt);
      }
    }

    if (team.synergy >= 100 && !boostActive && !team.readyAnnounced) {
      team.readyAnnounced = true;
      emitRaceEvent(room, { type: 'synergy_ready', teamId: team.id });
    } else if (team.synergy < 92) {
      team.readyAnnounced = false;
    }

    // Serangan Beregu kini otomatis saat Sinergi penuh.
    if (race.phase === 'racing' && team.synergy >= 100 && !boostActive) {
      activateTeamBoost(race, team, t, null, room);
      continue;
    }

    const hasHuman = horses.some((h) => !h.isBot);
    const allUnfinished = horses.every((h) => !h.finished);
    if (
      race.phase === 'racing' &&
      !hasHuman &&
      allUnfinished &&
      team.synergy >= 100 &&
      !boostActive
    ) {
      if (team.aiBoostAt == null) {
        team.aiBoostAt = t + race.diff.botBoostDelay * (0.85 + Math.random() * 0.35);
      } else if (t >= team.aiBoostAt) {
        activateTeamBoost(race, team, t, null, room);
      }
    } else if (team.synergy < 100) {
      team.aiBoostAt = null;
    }
  }
}

function simulateBot(race, horse, dt, t) {
  const diff = race.diff;
  if (horse.sprintBlocked && t >= horse.exhaustedUntil) horse.sprintBlocked = false;

  const teamMates = race.horses.filter((h) => h.team === horse.team);
  const humanMate = teamMates.find((h) => !h.isBot);
  const partnerActive =
    Boolean(humanMate) &&
    !humanMate.finished &&
    !(humanMate.dist < 2 && t > 6);

  let cadence = horse.botCadence;
  let wantSprint = false;

  if (partnerActive) {
    const gap = horse.dist - humanMate.dist;
    if (gap > 7) cadence *= 0.4;
    else if (gap > 4) cadence *= 0.76;
    else if (gap < -7) cadence *= 1.18;
    else if (gap < -3.5) cadence *= 1.08;

    if (gap < -5 && horse.stamina > 26) wantSprint = true;
    else if (humanMate.sprinting && horse.stamina > 18 && gap < 2.5) wantSprint = true;
    else wantSprint = false;
  } else {
    if (horse.botSprintState) {
      if (horse.stamina <= diff.botSprintOff) horse.botSprintState = false;
    } else if (horse.stamina >= diff.botSprintOn) {
      horse.botSprintState = true;
    }
    wantSprint = horse.botSprintState;
    cadence *= 1 + Math.sin(t * 0.9 + horse.slot * 2 + horse.team) * 0.02;
  }

  horse.botSprintHeld = wantSprint && !horse.sprintBlocked;
  horse.botStrideClock += dt * Math.max(0.2, cadence);
  while (horse.botStrideClock >= 1) {
    horse.botStrideClock -= 1;
    horse.botSide = horse.botSide === 0 ? 1 : 0;
    applyStride(race, horse, horse.botSide, true);
  }
}

function simulateHorse(room, race, horse, dt, t) {
  const active = race.phase === 'racing' && !horse.finished;

  if (active && horse.isBot) {
    simulateBot(race, horse, dt, t);
  }

  let sprinting = false;
  if (active) {
    const wantsSprint = horse.isBot ? horse.botSprintHeld : horse.sprintHeld;
    if (
      wantsSprint &&
      !horse.sprintBlocked &&
      horse.stamina > 0 &&
      t >= horse.exhaustedUntil
    ) {
      sprinting = true;
    }
  }

  if (active && sprinting) {
    horse.stamina -= SPRINT_DRAIN * dt;
    horse.lastSprintAt = t;
    if (horse.stamina <= 0) {
      horse.stamina = 0;
      horse.sprinting = false;
      sprinting = false;
      horse.exhaustedUntil = t + EXHAUST_TIME;
      if (horse.isBot) {
        horse.botSprintState = false;
        horse.botSprintHeld = false;
        horse.sprintBlocked = true;
      } else {
        horse.sprintHeld = false;
        horse.sprintBlocked = true;
        emitRaceEvent(room, {
          type: 'exhausted',
          playerId: horse.id,
          teamId: horse.team,
        });
      }
    }
  }

  if (!sprinting) {
    const canRegen =
      race.phase === 'countdown' ||
      (active && t - horse.lastSprintAt > 0.45) ||
      race.phase === 'ending' ||
      horse.finished;
    if (canRegen && horse.stamina < 100) {
      horse.stamina = Math.min(100, horse.stamina + STAMINA_REGEN * dt);
    }
  }
  horse.sprinting = sprinting;

  if (race.phase === 'countdown') {
    horse.speed = 0;
    return;
  }

  if (active) {
    let cap = BASE_CAP * horse.speedFactor;
    if (sprinting) cap *= SPRINT_MULT;
    if (t < horse.boostUntil) cap *= BOOST_MULT;

    horse.speed -= (DRAG_BASE + DRAG_COEF * horse.speed) * dt;
    if (!horse.isBot && !sprinting) {
      // Kuda pemain tetap berlari otomatis; mengetik kata memberi dorongan
      // tambahan, bukan menjadi satu-satunya cara untuk bergerak.
      horse.speed += (AUTO_RUN_SPEED - horse.speed) * Math.min(1, 2.2 * dt);
    }
    if (sprinting) {
      horse.speed = Math.min(cap, horse.speed + SPRINT_ACCEL * dt);
    }
    if (horse.speed > cap) {
      horse.speed += (cap - horse.speed) * Math.min(1, 2.4 * dt);
    }
    horse.speed = Math.max(0, horse.speed);
    horse.dist += horse.speed * dt;
  } else {
    // Sudah finis atau balapan sedang berakhir: kuda melambat dan berhenti.
    horse.speed -= (1.8 + 0.055 * horse.speed) * dt;
    horse.speed = Math.max(0, horse.speed);
    horse.dist += horse.speed * dt;
  }
}

function broadcastSnapshot(room, now) {
  const race = room.race;
  if (!race) return;
  race.seq += 1;
  const snapshot = {
    seq: race.seq,
    serverNow: now,
    phase: race.phase,
    t: Math.round(race.t * 1000) / 1000,
    goAt: race.goAt,
    distance: race.distance,
    horses: race.horses.map((h) => ({
      id: h.id,
      name: h.name,
      team: h.team,
      slot: h.slot,
      lane: h.lane,
      isBot: h.isBot,
      dist: Math.round(h.dist * 100) / 100,
      speed: Math.round(h.speed * 100) / 100,
      stamina: Math.round(h.stamina * 10) / 10,
      sprinting: h.sprinting,
      boost: race.t < h.boostUntil,
      finished: h.finished,
      place: h.place ?? h.finalPlace ?? null,
      dnf: Boolean(h.dnf),
    })),
    teams: race.teams.map((team) => ({
      id: team.id,
      synergy: Math.round(team.synergy * 10) / 10,
      boost: race.t < team.boostUntil,
      ready: team.synergy >= 100 && race.t >= team.boostUntil,
    })),
  };
  io.to(room.code).emit('race:snapshot', snapshot);
}

function finishRaceOnTimeout(race) {
  const unfinished = race.horses
    .filter((h) => !h.finished)
    .sort((a, b) => b.dist - a.dist);
  for (const h of unfinished) {
    race.finishCount += 1;
    h.finalPlace = race.finishCount;
    h.place = h.finalPlace;
    h.dnf = true;
  }
}

function endRace(race, t, room = null) {
  finishRaceOnTimeout(race);
  race.phase = 'ending';
  race.endAt = Date.now() + ENDING_MS;
  race.endT = t;
  if (room) room.state = 'ending';
}

function finishRace(room) {
  const race = room.race;
  if (!race) return;
  if (room.timer) {
    clearInterval(room.timer);
    room.timer = null;
  }
  race.phase = 'ended';
  room.state = 'finished';

  const teams = TEAM_META.map((meta) => {
    const allHorses = race.horses
      .filter((h) => h.team === meta.id)
      .map((h) => ({
        id: h.id,
        name: h.name,
        slot: h.slot,
        isBot: h.isBot,
        place: h.place ?? h.finalPlace ?? 8,
        finishTime: h.finishTime,
        dnf: Boolean(h.dnf),
      }))
      .sort((a, b) => a.place - b.place);
    return {
      teamId: meta.id,
      points: allHorses.reduce((sum, h) => sum + h.place, 0),
      bestPlace: allHorses[0]?.place ?? 8,
      horses: allHorses,
    };
  });
  teams.sort(
    (a, b) =>
      a.points - b.points ||
      a.bestPlace - b.bestPlace ||
      a.teamId - b.teamId,
  );
  teams.forEach((team, index) => {
    team.rank = index + 1;
  });

  const horses = race.horses
    .map((h) => ({
      id: h.id,
      name: h.name,
      team: h.team,
      slot: h.slot,
      isBot: h.isBot,
      place: h.place ?? h.finalPlace ?? 8,
      finishTime: h.finishTime,
      dnf: Boolean(h.dnf),
    }))
    .sort((a, b) => a.place - b.place);

  const duration = Math.max(
    ...race.horses.map((h) => h.finishTime ?? race.t),
    race.t,
  );

  io.to(room.code).emit('race:finished', {
    results: {
      teams,
      horses,
      distance: race.distance,
      duration,
    },
  });
}

function tick(room) {
  if (!rooms.has(room.code) || !room.race) return;
  const race = room.race;
  const now = Date.now();

  if (race.phase === 'countdown') {
    if (now >= race.goAt) {
      race.phase = 'racing';
      race.goTime = race.goAt;
      race.t = 0;
      race.lastTick = now;
      room.state = 'racing';
    }
    broadcastSnapshot(room, now);
    return;
  }

  if (race.phase === 'ended') return;

  const dt = Math.min(0.05, Math.max(0.001, (now - race.lastTick) / 1000));
  race.lastTick = now;
  race.t = Math.max(0, (now - race.goTime) / 1000);
  const t = race.t;

  if (race.phase === 'racing') {
    updateTeams(room, race, dt, t);
  }

  for (const horse of race.horses) {
    simulateHorse(room, race, horse, dt, t);
  }

  if (race.phase === 'racing') {
    const finishers = [];
    for (const horse of race.horses) {
      if (!horse.finished && horse.dist >= race.distance) {
        const over = Math.max(0, horse.dist - race.distance);
        const overTime = over / Math.max(horse.speed, 1);
        finishers.push({ horse, overTime });
      }
    }
    finishers.sort((a, b) => a.overTime - b.overTime);
    for (const { horse, overTime } of finishers) {
      race.finishCount += 1;
      horse.finished = true;
      horse.place = race.finishCount;
      horse.finishTime = Math.max(0, t - overTime);
      if (race.firstFinishAt == null) race.firstFinishAt = horse.finishTime;
      emitRaceEvent(room, {
        type: 'finish',
        playerId: horse.id,
        teamId: horse.team,
        place: horse.place,
        name: horse.name,
      });
    }

    const allFinished = race.horses.every((h) => h.finished);
    const timedOut =
      (race.firstFinishAt != null && t > race.firstFinishAt + DNF_GRACE) ||
      t > MAX_RACE_TIME;
    if (allFinished || timedOut) {
      endRace(race, t, room);
    }
  }

  const shouldFinish = race.phase === 'ending' && now >= race.endAt;
  broadcastSnapshot(room, now);

  if (shouldFinish) {
    finishRace(room);
  }
}

// ---------- Socket.IO ----------
io.on('connection', (socket) => {
  socket.data.roomCode = null;

  const safe = (handler) => (payload, ack) => {
    if (typeof payload === 'function') {
      ack = payload;
      payload = {};
    }
    const reply = typeof ack === 'function' ? ack : () => {};
    try {
      handler(payload || {}, reply);
    } catch (error) {
      console.error('[socket] handler error:', error);
      reply({ ok: false, error: 'Terjadi kesalahan di server.' });
    }
  };

  socket.on(
    'room:create',
    safe((payload, reply) => {
      if (getRoom(socket)) leaveRoom(socket);
      const code = generateRoomCode();
      const room = {
        code,
        state: 'lobby',
        hostId: null,
        players: new Map(),
        settings: { difficulty: 'seimbang' },
        race: null,
        timer: null,
        createdAt: Date.now(),
      };
      rooms.set(code, room);
      const player = addPlayer(room, socket, cleanName(payload.name), 0);
      if (!player) {
        rooms.delete(code);
        reply({ ok: false, error: 'Gagal membuat room.' });
        return;
      }
      room.hostId = player.id;
      emitRoom(room);
      reply({ ok: true, code });
    }),
  );

  socket.on(
    'room:join',
    safe((payload, reply) => {
      const code = String(payload.code || '')
        .toUpperCase()
        .replace(/[^A-Z]/g, '')
        .slice(0, 4);
      if (code.length !== 4) {
        reply({ ok: false, error: 'Kode room harus 4 huruf.' });
        return;
      }
      const room = rooms.get(code);
      if (!room) {
        reply({ ok: false, error: 'Room tidak ditemukan. Periksa lagi kodenya, ya!' });
        return;
      }
      if (room.state !== 'lobby') {
        reply({
          ok: false,
          error:
            room.state === 'finished'
              ? 'Balapan baru saja selesai. Minta host kembali ke lobby dulu.'
              : 'Balapan sedang berlangsung. Tunggu sampai selesai, ya!',
        });
        return;
      }
      if (room.players.size >= MAX_PLAYERS) {
        reply({ ok: false, error: 'Room sudah penuh (maksimal 8 pemain).' });
        return;
      }
      if (getRoom(socket)) leaveRoom(socket);
      const player = addPlayer(
        room,
        socket,
        cleanName(payload.name),
        Number.isInteger(payload.team) ? payload.team : null,
      );
      if (!player) {
        reply({ ok: false, error: 'Room sudah penuh. Coba room lain.' });
        return;
      }
      emitRoom(room);
      reply({ ok: true, code });
    }),
  );

  socket.on(
    'room:switchTeam',
    safe((payload, reply) => {
      const room = getRoom(socket);
      if (!room) {
        reply({ ok: false, error: 'Kamu tidak sedang berada di room.' });
        return;
      }
      if (room.state !== 'lobby') {
        reply({ ok: false, error: 'Tim hanya bisa diganti di ruang tunggu.' });
        return;
      }
      const player = room.players.get(socket.id);
      const target = Number(payload.team);
      if (!player || !Number.isInteger(target) || target < 0 || target >= TEAM_META.length) {
        reply({ ok: false, error: 'Tim tidak valid.' });
        return;
      }
      if (player.team === target) {
        reply({ ok: true });
        return;
      }
      const slot = findSlot(room, target);
      if (slot === null) {
        reply({
          ok: false,
          error: `${TEAM_META[target].fullName} sudah penuh (2 pemain).`,
        });
        return;
      }
      player.team = target;
      player.slot = slot;
      emitRoom(room);
      reply({ ok: true });
    }),
  );

  socket.on(
    'room:settings',
    safe((payload, reply) => {
      const room = getRoom(socket);
      if (!room) {
        reply({ ok: false, error: 'Kamu tidak sedang berada di room.' });
        return;
      }
      if (room.hostId !== socket.id) {
        reply({ ok: false, error: 'Hanya host yang bisa mengubah pengaturan.' });
        return;
      }
      if (room.state !== 'lobby') {
        reply({ ok: false, error: 'Pengaturan hanya bisa diubah di ruang tunggu.' });
        return;
      }
      const difficulty = String(payload.difficulty || '');
      if (!DIFFICULTY[difficulty]) {
        reply({ ok: false, error: 'Tingkat kesulitan tidak dikenal.' });
        return;
      }
      room.settings.difficulty = difficulty;
      emitRoom(room);
      reply({ ok: true });
    }),
  );

  socket.on(
    'room:start',
    safe((_payload, reply) => {
      const room = getRoom(socket);
      if (!room) {
        reply({ ok: false, error: 'Kamu tidak sedang berada di room.' });
        return;
      }
      if (room.hostId !== socket.id) {
        reply({ ok: false, error: 'Hanya host yang bisa memulai balapan.' });
        return;
      }
      if (room.state !== 'lobby') {
        reply({ ok: false, error: 'Balapan sudah dimulai.' });
        return;
      }
      reply({ ok: true });
      startRace(room);
    }),
  );

  socket.on(
    'room:rematch',
    safe((_payload, reply) => {
      const room = getRoom(socket);
      if (!room) {
        reply({ ok: false, error: 'Kamu tidak sedang berada di room.' });
        return;
      }
      if (room.state !== 'finished') {
        reply({ ok: false, error: 'Balapan belum selesai.' });
        return;
      }
      reply({ ok: true });
      startRace(room);
    }),
  );

  socket.on(
    'room:lobby',
    safe((_payload, reply) => {
      const room = getRoom(socket);
      if (!room) {
        reply({ ok: false, error: 'Kamu tidak sedang berada di room.' });
        return;
      }
      if (room.state === 'lobby') {
        reply({ ok: true });
        return;
      }
      if (room.state !== 'finished') {
        reply({ ok: false, error: 'Balapan sedang berlangsung.' });
        return;
      }
      if (room.timer) {
        clearInterval(room.timer);
        room.timer = null;
      }
      room.race = null;
      room.state = 'lobby';
      emitRoom(room);
      reply({ ok: true });
    }),
  );

  socket.on(
    'room:leave',
    safe((_payload, reply) => {
      leaveRoom(socket);
      reply({ ok: true });
    }),
  );

  socket.on(
    'race:stride',
    safe((payload) => {
      const room = getRoom(socket);
      const race = room?.race;
      if (!room || !race || race.phase !== 'racing') return;
      const horse = race.horses.find((h) => h.id === socket.id);
      if (!horse || horse.isBot) return;
      const side = payload.side === 0 ? 0 : 1;
      applyStride(race, horse, side, false, room, Number(payload.wordLength) || 0);
    }),
  );

  socket.on(
    'race:mistake',
    safe(() => {
      const room = getRoom(socket);
      const race = room?.race;
      if (!room || !race || race.phase !== 'racing') return;
      const horse = race.horses.find((h) => h.id === socket.id);
      if (!horse || horse.isBot || horse.finished) return;
      horse.speed *= 0.72;
      horse.strideLockUntil = race.t + 0.45;
      emitRaceEvent(room, {
        type: 'fumble',
        playerId: horse.id,
        teamId: horse.team,
        reason: 'typing_mistake',
      });
    }),
  );

  socket.on(
    'race:sprint',
    safe((payload) => {
      const room = getRoom(socket);
      const race = room?.race;
      if (!race || race.phase === 'ended') return;
      const horse = race.horses.find((h) => h.id === socket.id);
      if (!horse || horse.isBot) return;
      const active = Boolean(payload.active);
      if (active) {
        horse.sprintBlocked = false;
        horse.sprintHeld = true;
      } else {
        horse.sprintHeld = false;
      }
    }),
  );

  socket.on(
    'race:boost',
    safe(() => {
      const room = getRoom(socket);
      const race = room?.race;
      if (!room || !race || race.phase !== 'racing') return;
      const horse = race.horses.find((h) => h.id === socket.id);
      if (!horse || horse.isBot || horse.finished) return;
      const team = race.teams[horse.team];
      if (!team) return;
      if (team.synergy >= 100 && race.t >= team.boostUntil) {
        activateTeamBoost(race, team, race.t, horse.id, room);
      }
    }),
  );

  socket.on('disconnect', () => {
    leaveRoom(socket);
  });
});

// Bersihkan room yang sudah tidak terpakai (pengaman tambahan).
setInterval(() => {
  const cutoff = Date.now() - 1000 * 60 * 60 * 6;
  for (const room of rooms.values()) {
    if (room.players.size === 0 && room.createdAt < cutoff) {
      destroyRoom(room);
    }
  }
}, 1000 * 60 * 30).unref();

server.listen(PORT, () => {
  console.log(`🐎 Pacu Kuda siap di http://localhost:${PORT}`);
});
