// =========================================================
// PACU KUDA — aplikasi klien
// Mengatur navigasi layar, lobby, balapan real-time, input,
// HUD, hasil akhir, dan demo latar beranda.
// =========================================================
import {
  TEAM_META,
  TEAM_SIZE,
  DIFFICULTY,
  DISTANCE,
  formatTime,
  cleanName,
  BOT_NAMES,
  laneOf,
} from './shared.js';
import { clamp, withAlpha } from './art.js';
import { createRaceView } from './render.js';
import { audio } from './audio.js';
import { createHeroDemo } from './hero.js';
import { WORD_BANK } from '../words/words.js';
import { CHARACTER_DEFAULTS } from '../customization/customization.js';

const $ = (id) => document.getElementById(id);
const NAME_KEY = 'pacu-kuda-nickname';
const CUSTOM_KEY = 'pacu-kuda-customization';
const INTERP_DELAY_MS = 90;
const TYPING_WORDS = WORD_BANK;

const els = {
  screenHome: $('screen-home'),
  screenLobby: $('screen-lobby'),
  screenRace: $('screen-race'),
  heroCanvas: $('hero-canvas'),
  nickname: $('nickname'),
  joinCode: $('join-code'),
  playCard: $('play-card'),
  btnCreate: $('btn-create'),
  btnSingle: $('btn-single'),
  customCoat: $('custom-coat'),
  customMane: $('custom-mane'),
  customShirt: $('custom-shirt'),
  singleDifficulty: $('single-difficulty'),
  singleDifficultyDesc: $('single-difficulty-desc'),
  btnJoin: $('btn-join'),
  btnHowtoCreate: $('btn-howto-create'),
  toastStack: $('toast-stack'),
  footerYear: $('footer-year'),

  lobbyCode: $('lobby-code'),
  btnCopyCode: $('btn-copy-code'),
  btnCopyLink: $('btn-copy-link'),
  btnShare: $('btn-share'),
  teamsGrid: $('teams-grid'),
  hostBadge: $('host-badge'),
  difficultyControl: $('difficulty-control'),
  difficultyDesc: $('difficulty-desc'),
  lobbyPlayers: $('lobby-players'),
  btnStart: $('btn-start'),
  lobbyWaiting: $('lobby-waiting'),
  btnLeaveLobby: $('btn-leave-lobby'),
  btnLobbyHowto: $('lobby-howto'),
  btnLobbyBrand: $('lobby-brand'),

  raceStage: $('race-stage'),
  raceCanvas: $('race-canvas'),
  raceTeamCrest: $('race-team-crest'),
  raceTeamName: $('race-team-name'),
  raceDistance: $('race-distance'),
  raceDistanceTotal: $('race-distance-total'),
  raceProgressFill: $('race-progress-fill'),
  raceMarkers: $('race-markers'),
  raceTime: $('race-time'),
  racePlace: $('race-place'),
  btnLeaveRace: $('btn-leave-race'),
  standingsList: $('standings-list'),
  countdown: $('countdown'),
  countdownSub: $('countdown-sub'),
  countdownNum: $('countdown-num'),
  countdownTip: $('countdown-tip'),
  finishFlash: $('finish-flash'),
  boostBanner: $('boost-banner'),
  boostBannerText: $('boost-banner-text'),
  raceFeed: $('race-feed'),
  typingPanel: $('typing-panel'),
  typingWord: $('typing-word'),
  wordInput: $('word-input'),
  dockSelf: document.querySelector('.dock-self'),
  dockTeam: $('dock-team'),
  dockNumber: $('dock-number'),
  dockName: $('dock-name'),
  dockPartner: $('dock-partner'),
  staminaFill: $('stamina-fill'),
  staminaText: $('stamina-text'),
  speedFill: $('speed-fill'),
  speedText: $('speed-text'),
  synergyPercent: $('synergy-percent'),
  synergyGap: $('synergy-gap'),
  synergyFill: $('synergy-fill'),
  synergyHint: $('synergy-hint'),
  btnLeft: $('btn-left'),
  btnRight: $('btn-right'),
  btnSprint: $('btn-sprint'),
  btnBoost: $('btn-boost'),

  resultsOverlay: $('results-overlay'),
  confettiLayer: $('confetti-layer'),
  resultsTitle: $('results-title'),
  resultsSubtitle: $('results-subtitle'),
  resultsPodium: $('results-podium'),
  btnRematch: $('btn-rematch'),
  btnLobby: $('btn-lobby'),
  btnCopyResult: $('btn-copy-result'),

  howtoModal: $('howto-modal'),
  leaveModal: $('leave-modal'),
  leaveTitle: $('leave-title'),
  leaveText: $('leave-text'),
  btnCancelLeave: $('btn-cancel-leave'),
  btnConfirmLeave: $('btn-confirm-leave'),
};

const state = {
  screen: 'home',
  name: '',
  customization: { ...CHARACTER_DEFAULTS },
  singleDifficulty: 'seimbang',
  room: null,
  race: null,
  lastResults: null,
  starting: false,
  leaving: false,
  leaveContext: 'lobby',
};

const input = {
  sprintKey: false,
  sprintPointer: false,
  sprintBlocked: false,
  sprintSent: false,
};

const flags = {
  createBusy: false,
  joinBusy: false,
  switchBusy: false,
  settingsBusy: false,
  resultsBusy: false,
};

const pulseTimers = new WeakMap();
const feed = { count: 0 };
let hero = null;
let raceView = null;
let raceCtx = null;
let raceCssW = 0;
let raceCssH = 0;
let raceDpr = 1;
let raceLastNow = 0;
let raceViewTime = 0;
let hudAccumulator = 0;
let countdownKey = null;
let boostBannerTimer = null;
let finishFlashTimer = null;
let sprintPointerId = null;
let typingIndex = 0;
let typingSide = 0;
let typingAcceptedLength = 0;
let typingLockedUntil = 0;
let connectionToastShown = false;
let everConnected = false;

const socket = io({ reconnection: true, reconnectionAttempts: Infinity });

// ---------- Util umum ----------
function esc(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function modalOpen() {
  return (
    !els.leaveModal.classList.contains('hidden') ||
    !els.howtoModal.classList.contains('hidden')
  );
}

function openModal(node) {
  node.classList.remove('hidden');
}

function closeModal(node) {
  node.classList.add('hidden');
}

function toast(message, tone = '') {
  const stack = els.toastStack;
  if (!stack) return;
  while (stack.children.length >= 4) stack.firstElementChild.remove();
  const item = document.createElement('div');
  item.className = `toast${tone ? ` is-${tone}` : ''}`;
  item.textContent = message;
  stack.appendChild(item);
  setTimeout(() => {
    item.classList.add('is-leaving');
    setTimeout(() => item.remove(), 300);
  }, 3400);
}

function pulseClass(node, cls, ms = 120) {
  if (!node) return;
  let map = pulseTimers.get(node);
  if (!map) {
    map = new Map();
    pulseTimers.set(node, map);
  }
  const prev = map.get(cls);
  if (prev) clearTimeout(prev);
  node.classList.remove(cls);
  void node.offsetWidth;
  node.classList.add(cls);
  map.set(
    cls,
    setTimeout(() => {
      node.classList.remove(cls);
      map.delete(cls);
    }, ms),
  );
}

function ackError(err) {
  if (err && err.message === 'offline') return 'Kamu sedang terputus dari server.';
  if (err && /timeout|timed out/i.test(String(err.message || ''))) {
    return 'Server tidak merespons. Coba lagi sebentar, ya.';
  }
  return 'Gagal terhubung ke server. Coba lagi.';
}

function emitAck(event, payload = {}, timeout = 7000) {
  return new Promise((resolve, reject) => {
    if (!socket.connected) {
      reject(new Error('offline'));
      return;
    }
    socket.timeout(timeout).emit(event, payload, (err, res) => {
      if (err) reject(err);
      else resolve(res || { ok: false, error: 'Server tidak memberi jawaban.' });
    });
  });
}

function normalizeCode(raw) {
  return String(raw ?? '')
    .toUpperCase()
    .replace(/[^A-Z]/g, '')
    .slice(0, 4);
}

function roomLink(code) {
  const url = new URL(window.location.href);
  url.hash = '';
  url.search = '';
  url.searchParams.set('room', code);
  return url.toString();
}

function setRoomParam(code) {
  try {
    const url = new URL(window.location.href);
    url.hash = '';
    url.searchParams.set('room', code);
    window.history.replaceState(null, '', url.toString());
  } catch {
    /* abaikan */
  }
}

function clearRoomParam() {
  try {
    const url = new URL(window.location.href);
    url.hash = '';
    url.searchParams.delete('room');
    window.history.replaceState(null, '', `${url.pathname}${url.search}`);
  } catch {
    /* abaikan */
  }
}

async function copyToClipboard(text) {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    /* coba cara lama */
  }
  try {
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.opacity = '0';
    area.style.pointerEvents = 'none';
    document.body.appendChild(area);
    area.select();
    area.setSelectionRange(0, area.value.length);
    const ok = document.execCommand('copy');
    area.remove();
    return ok;
  } catch {
    return false;
  }
}

async function copyWithFeedback(text, message, button) {
  const ok = await copyToClipboard(text);
  if (!ok) {
    toast('Gagal menyalin otomatis. Salin secara manual, ya.', 'error');
    return;
  }
  toast(message, 'success');
  audio.click();
  if (button) pulseClass(button, 'is-copied', 1500);
}

// ---------- Suara ----------
function syncSoundUI() {
  const muted = !audio.enabled;
  document.querySelectorAll('.sound-toggle').forEach((btn) => {
    btn.classList.toggle('is-muted', muted);
    btn.setAttribute('aria-pressed', String(!muted));
    btn.setAttribute('aria-label', audio.enabled ? 'Matikan suara' : 'Nyalakan suara');
  });
}

function toggleSound() {
  audio.setEnabled(!audio.enabled);
  if (audio.enabled) {
    audio.click();
    if (state.screen !== 'home') audio.startMusic();
  }
  syncSoundUI();
}

// ---------- Layar ----------
function showScreen(name) {
  if (state.screen === name) return;
  state.screen = name;
  els.screenHome.classList.toggle('hidden', name !== 'home');
  els.screenLobby.classList.toggle('hidden', name !== 'lobby');
  els.screenRace.classList.toggle('hidden', name !== 'race');
  document.body.classList.toggle('in-race', name === 'race');
  closeModal(els.leaveModal);
  if (name === 'race') closeModal(els.howtoModal);
  window.scrollTo(0, 0);
  if (name === 'race') {
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  }
}

function loadSavedName() {
  let saved = '';
  try {
    saved = localStorage.getItem(NAME_KEY) || '';
  } catch {
    saved = '';
  }
  if (saved) {
    state.name = saved;
    els.nickname.value = saved;
  }
}

function loadCustomization() {
  let saved = null;
  try {
    saved = JSON.parse(localStorage.getItem(CUSTOM_KEY) || 'null');
  } catch {
    saved = null;
  }
  state.customization = {
    ...CHARACTER_DEFAULTS,
    ...(saved && typeof saved === 'object' ? saved : {}),
  };
  if (els.customCoat) els.customCoat.value = state.customization.coat;
  if (els.customMane) els.customMane.value = state.customization.mane;
  if (els.customShirt) els.customShirt.value = state.customization.shirt;
}

function saveCustomization() {
  state.customization = {
    coat: els.customCoat?.value || CHARACTER_DEFAULTS.coat,
    mane: els.customMane?.value || CHARACTER_DEFAULTS.mane,
    shirt: els.customShirt?.value || CHARACTER_DEFAULTS.shirt,
  };
  try {
    localStorage.setItem(CUSTOM_KEY, JSON.stringify(state.customization));
  } catch {
    /* abaikan */
  }
}

function readName() {
  const cleaned = cleanName(els.nickname.value, '');
  if (!cleaned) {
    toast('Isi nama joki dulu, ya!', 'error');
    audio.error();
    els.nickname.focus();
    els.playCard.scrollIntoView({ behavior: 'smooth', block: 'center' });
    return null;
  }
  state.name = cleaned;
  els.nickname.value = cleaned;
  try {
    localStorage.setItem(NAME_KEY, cleaned);
  } catch {
    /* abaikan */
  }
  return cleaned;
}

function updateHomeButtons() {
  const busy = flags.createBusy || flags.joinBusy;
  els.btnCreate.disabled = busy;
  els.btnJoin.disabled = busy;
  els.btnHowtoCreate.disabled = busy;
}

// ---------- Beranda: buat & gabung room ----------
async function createRoom() {
  if (flags.createBusy || flags.joinBusy) return;
  audio.ensure();
  const name = readName();
  if (!name) return;
  flags.createBusy = true;
  updateHomeButtons();
  try {
    const res = await emitAck('room:create', { name });
    if (!res.ok) {
      toast(res.error || 'Gagal membuat room.', 'error');
      audio.error();
    } else if (res.code && state.screen === 'home') {
      // Jaga-jaga bila room:state belum tiba.
      toast(`Room ${res.code} dibuat. Menyiapkan lobby...`, 'success');
    }
  } catch (err) {
    toast(ackError(err), 'error');
    audio.error();
  } finally {
    flags.createBusy = false;
    updateHomeButtons();
  }
}

async function joinRoom() {
  if (flags.createBusy || flags.joinBusy) return;
  audio.ensure();
  const code = normalizeCode(els.joinCode.value);
  els.joinCode.value = code;
  if (code.length !== 4) {
    toast('Kode room terdiri dari 4 huruf. Contoh: KUD4.', 'error');
    audio.error();
    els.joinCode.focus();
    return;
  }
  const name = readName();
  if (!name) return;
  flags.joinBusy = true;
  updateHomeButtons();
  try {
    const res = await emitAck('room:join', { code, name });
    if (!res.ok) {
      toast(res.error || 'Gagal bergabung ke room.', 'error');
      audio.error();
      els.joinCode.focus();
    }
  } catch (err) {
    toast(ackError(err), 'error');
    audio.error();
  } finally {
    flags.joinBusy = false;
    updateHomeButtons();
  }
}

// ---------- Lobby ----------
function enterLobby(room) {
  state.room = room;
  state.starting = false;
  cleanupRace();
  renderLobby(room);
  showScreen('lobby');
  setRoomParam(room.code);
  audio.startMusic();
}

function teamCardHtml(room, team, meId) {
  const meta = TEAM_META[team.id] || TEAM_META[0];
  const mine = team.players.some((p) => p.id === meId);
  const full = team.players.length >= room.teamSize;
  const canSwitch = !mine && !full;
  let tag = 'KOSONG';
  if (mine) tag = 'TIM KAMU';
  else if (full) tag = 'PENUH';
  else if (team.players.length > 0) tag = `${team.players.length}/${room.teamSize} TERISI`;

  const slots = [];
  for (let slot = 0; slot < room.teamSize; slot += 1) {
    const player = team.players.find((p) => p.slot === slot);
    if (!player) {
      slots.push(
        '<div class="slot is-empty"><span class="slot-empty-ico">+</span><span>Slot kosong — diisi bot saat balapan dimulai</span></div>',
      );
      continue;
    }
    const badges = [];
    if (player.id === meId) badges.push('<span class="slot-badge badge-you">KAMU</span>');
    if (player.isHost) badges.push('<span class="slot-badge">HOST</span>');
    const initial = esc(player.name.slice(0, 1).toUpperCase() || '?');
    slots.push(
      `<div class="slot">` +
        `<span class="slot-avatar">${initial}</span>` +
        `<span class="slot-info"><strong>${esc(player.name)}</strong><small>Kuda #${team.id * TEAM_SIZE + slot + 1} · ${esc(meta.tagline)}</small></span>` +
        `${badges.join('')}` +
        `</div>`,
    );
  }

  const actionLabel = mine
    ? `Tim kamu, Tim ${meta.name}`
    : full
      ? `Tim ${meta.name} sudah penuh`
      : `Pindah ke Tim ${meta.name}`;

  return (
    `<button type="button" class="team-card${mine ? ' is-mine' : ''}${full ? ' is-full' : ''}" ` +
    `data-team="${team.id}" style="--team:${meta.color};--team-glow:${withAlpha(meta.color, 0.24)}" ` +
    `${canSwitch ? '' : 'disabled'} aria-label="${esc(actionLabel)}">` +
    `<span class="team-head">` +
    `<span class="team-crest">${esc(meta.name.slice(0, 1))}</span>` +
    `<span class="team-title"><h3>Tim ${esc(meta.name)}</h3><p>${esc(meta.tagline)} · ${team.players.length}/${room.teamSize} joki</p></span>` +
    `<span class="team-tag${mine ? '' : ' tag-muted'}">${esc(tag)}</span>` +
    `</span>` +
    `<span class="team-slots">${slots.join('')}</span>` +
    `</button>`
  );
}

function renderLobby(room) {
  state.room = room;
  const meId = socket.id;
  const isHost = room.hostId === meId;
  els.lobbyCode.textContent = room.code;
  els.hostBadge.classList.toggle('hidden', !isHost);

  const totalPlayers = room.teams.reduce((sum, team) => sum + team.players.length, 0);
  els.lobbyPlayers.textContent = `${totalPlayers} / ${room.maxPlayers}`;

  const diffKey = DIFFICULTY[room.settings?.difficulty] ? room.settings.difficulty : 'seimbang';
  els.difficultyControl.querySelectorAll('button[data-diff]').forEach((btn) => {
    const active = btn.dataset.diff === diffKey;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-checked', String(active));
    btn.disabled = !isHost;
  });
  els.difficultyDesc.textContent = DIFFICULTY[diffKey].description;

  els.teamsGrid.innerHTML = room.teams
    .map((team) => teamCardHtml(room, team, meId))
    .join('');

  els.btnStart.classList.toggle('hidden', !isHost);
  els.btnStart.disabled = !isHost || state.starting;
  els.lobbyWaiting.classList.toggle('hidden', isHost);
}

function renderLobbyIfVisible() {
  if (state.screen === 'lobby' && state.room && state.room.state === 'lobby') {
    renderLobby(state.room);
  }
}

async function switchTeam(teamId) {
  if (flags.switchBusy) return;
  const room = state.room;
  if (!room || room.state !== 'lobby' || !Number.isInteger(teamId)) return;
  flags.switchBusy = true;
  try {
    const res = await emitAck('room:switchTeam', { team: teamId });
    if (!res.ok) {
      toast(res.error || 'Tidak bisa pindah tim.', 'error');
      audio.error();
    } else {
      audio.click();
    }
  } catch (err) {
    toast(ackError(err), 'error');
    audio.error();
  } finally {
    flags.switchBusy = false;
  }
}

async function changeDifficulty(difficulty) {
  if (flags.settingsBusy) return;
  const room = state.room;
  if (!room || room.state !== 'lobby' || room.hostId !== socket.id) return;
  if (room.settings?.difficulty === difficulty || !DIFFICULTY[difficulty]) return;
  flags.settingsBusy = true;
  try {
    const res = await emitAck('room:settings', { difficulty });
    if (!res.ok) {
      toast(res.error || 'Gagal mengubah kesulitan.', 'error');
      audio.error();
    } else {
      audio.click();
    }
  } catch (err) {
    toast(ackError(err), 'error');
    audio.error();
  } finally {
    flags.settingsBusy = false;
  }
}

async function startRaceFromLobby() {
  const room = state.room;
  if (!room || room.state !== 'lobby' || room.hostId !== socket.id) return;
  if (state.starting) return;
  audio.ensure();
  state.starting = true;
  els.btnStart.disabled = true;
  try {
    const res = await emitAck('room:start', {});
    if (!res.ok) {
      state.starting = false;
      toast(res.error || 'Tidak bisa memulai balapan.', 'error');
      audio.error();
      renderLobbyIfVisible();
    }
  } catch (err) {
    state.starting = false;
    toast(ackError(err), 'error');
    audio.error();
    renderLobbyIfVisible();
  }
}

async function copyRoomCode() {
  const code = state.room?.code;
  if (!code) return;
  await copyWithFeedback(code, `Kode room ${code} disalin!`, els.btnCopyCode);
}

async function copyRoomLink() {
  const code = state.room?.code;
  if (!code) return;
  await copyWithFeedback(roomLink(code), 'Tautan room disalin!', els.btnCopyLink);
}

async function shareRoom() {
  const code = state.room?.code;
  if (!code) return;
  const url = roomLink(code);
  const data = {
    title: 'Pacu Kuda — Lintasan Nusantara',
    text: `Ayo ikut balapan kuda co-op di room ${code}!`,
    url,
  };
  if (typeof navigator.share === 'function') {
    try {
      await navigator.share(data);
      return;
    } catch (err) {
      if (err && err.name === 'AbortError') return;
    }
  }
  await copyWithFeedback(url, 'Tautan room disalin!', els.btnShare);
}

// ---------- Keluar room ----------
function openLeaveModal(context) {
  const room = state.room;
  state.leaveContext = context === 'race' ? 'race' : 'lobby';
  if (state.leaveContext === 'race') {
    els.leaveTitle.textContent = 'Keluar dari balapan?';
    els.leaveText.textContent =
      'Kuda kamu akan dilanjutkan oleh bot sampai garis finis. Kamu bisa bergabung lagi setelah balapan selesai.';
    els.btnCancelLeave.textContent = 'Tetap Balapan';
  } else {
    els.leaveTitle.textContent = 'Keluar dari room?';
    els.leaveText.textContent = room
      ? `Kamu akan keluar dari room ${room.code}. Kalau masih ada pemain lain, host akan dialihkan otomatis.`
      : 'Kamu akan keluar dari room.';
    els.btnCancelLeave.textContent = 'Batal';
  }
  els.btnConfirmLeave.textContent = 'Ya, Keluar';
  els.btnConfirmLeave.disabled = false;

  // Hentikan sprint yang sedang ditahan supaya kuda tidak terus melaju.
  input.sprintKey = false;
  input.sprintPointer = false;
  sprintPointerId = null;
  els.btnSprint.classList.remove('is-held', 'is-pressed');
  if (state.race) syncSprint();

  if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  openModal(els.leaveModal);
  els.btnCancelLeave.focus({ preventScroll: true });
}

function closeLeaveModal() {
  closeModal(els.leaveModal);
  if (state.race) syncSprint();
}

async function confirmLeave() {
  if (state.leaving) return;
  state.leaving = true;
  els.btnConfirmLeave.disabled = true;
  try {
    await emitAck('room:leave', {}, 3500);
  } catch {
    /* tetap keluar secara lokal */
  }
  state.leaving = false;
  els.btnConfirmLeave.disabled = false;
  closeModal(els.leaveModal);
  goHomeFromRoom();
}

function goHomeFromRoom() {
  audio.stopMusic();
  cleanupRace();
  state.room = null;
  state.starting = false;
  closeModal(els.leaveModal);
  clearRoomParam();
  els.joinCode.value = '';
  showScreen('home');
}

// ---------- Input balapan ----------
function latestSnapshot(r = state.race) {
  if (!r || r.buffer.length === 0) return null;
  return r.buffer[r.buffer.length - 1];
}

function raceControlsAvailable() {
  const r = state.race;
  return state.screen === 'race' && Boolean(r) && !r.ended && !modalOpen();
}

function nextTypingWord() {
  typingIndex = (typingIndex + 1) % TYPING_WORDS.length;
  if (els.typingWord) els.typingWord.textContent = TYPING_WORDS[typingIndex];
}

function initTypingControls() {
  typingIndex = Math.floor(Math.random() * TYPING_WORDS.length);
  typingSide = 0;
  typingAcceptedLength = 0;
  typingLockedUntil = 0;
  if (els.typingWord) els.typingWord.textContent = TYPING_WORDS[typingIndex];
  if (els.wordInput) {
    els.wordInput.value = '';
    els.wordInput.disabled = false;
    els.wordInput.classList.remove('is-wrong', 'is-correct');
  }
  els.typingPanel?.classList.remove('hidden');
}

function handleTypedWord() {
  const r = state.race;
  if (!raceControlsAvailable() || !r || r.phase === 'countdown') return;
  if (performance.now() < typingLockedUntil) return;
  const typed = els.wordInput.value.trim().toUpperCase();
  const target = TYPING_WORDS[typingIndex];
  if (typed.length < typingAcceptedLength) typingAcceptedLength = typed.length;
  // Boost diberikan saat satu kata selesai diketik.
  if (target.startsWith(typed)) {
    typingAcceptedLength = typed.length;
    if (typed.length === target.length) {
      const wordFactor = 1 + Math.min(0.55, Math.max(0, target.length - 4) * 0.07);
      pressStride(typingSide, typingSide === 0 ? els.btnLeft : els.btnRight, wordFactor);
      typingSide = typingSide === 0 ? 1 : 0;
      els.wordInput.value = '';
      typingAcceptedLength = 0;
      pulseClass(els.wordInput, 'is-correct', 180);
      els.typingPanel?.classList.add('is-boost');
      setTimeout(() => els.typingPanel?.classList.remove('is-boost'), 420);
      nextTypingWord();
    }
    return;
  }
  if (typed.length > 0) {
    els.wordInput.value = '';
    typingAcceptedLength = 0;
    typingLockedUntil = performance.now() + 500;
    if (r.single) {
      const horse = r.singleHorses.find((h) => h.id === r.localId);
      if (horse) {
        horse.speed *= 0.72;
        horse.rhythmBoostUntil = 0;
      }
      pushFeed('Salah ketik! Kuda kehilangan ritme.', 'warn', 1800);
    } else {
      socket.emit('race:mistake');
    }
    pulseClass(els.wordInput, 'is-wrong', 300);
    audio.fumble();
  }
}

function pressStride(side, button, wordFactor = 1) {
  const r = state.race;
  if (!raceControlsAvailable()) return;
  const snap = latestSnapshot(r);
  if (!snap || snap.phase !== 'racing') return;
  const me = snap.horses.find((h) => h.id === r.localId);
  if (!me || me.finished) return;
  r.lastSide = side;
  if (r.single) {
    const horse = r.singleHorses.find((h) => h.id === r.localId);
    if (horse && horse.lastSide !== side) {
      const speedRatio = Math.max(0, Math.min(1, horse.speed / 25.4));
      const adaptiveImpulse = 1.8 * (1.35 - speedRatio * 0.45) * wordFactor;
      horse.speed = Math.min(29, horse.speed + adaptiveImpulse);
      horse.dist += 0.05;
      horse.rhythmBoostUntil = r.singleClock + 0.8 + (1 - speedRatio) * 0.35;
      horse.lastSide = side;
    } else if (horse) {
      horse.speed *= 0.86;
      pulseClass(button || (side === 0 ? els.btnLeft : els.btnRight), 'is-wrong', 320);
    }
    audio.hoof();
    pulseClass(button || (side === 0 ? els.btnLeft : els.btnRight), 'is-pressed', 110);
    return;
  }
  socket.emit('race:stride', {
    side,
    wordLength: wordFactor > 1 ? Math.round(4 + (wordFactor - 1) / 0.07) : 0,
  });
  audio.hoof();
  pulseClass(button || (side === 0 ? els.btnLeft : els.btnRight), 'is-pressed', 110);
}

function syncSprint() {
  const r = state.race;
  if (!r) {
    input.sprintSent = false;
    els.btnSprint.classList.remove('is-held');
    return;
  }
  const want =
    !r.ended &&
    !modalOpen() &&
    !input.sprintBlocked &&
    (input.sprintKey || input.sprintPointer);
  if (want !== input.sprintSent) {
    input.sprintSent = want;
    if (!r.single && socket.connected) socket.emit('race:sprint', { active: want });
  }
  els.btnSprint.classList.toggle('is-held', want);
}

function setSprintSource(source, down) {
  if (!down) {
    input[source] = false;
    if (state.race) syncSprint();
    return;
  }
  if (input[source]) return;
  const r = state.race;
  if (!r || r.ended || state.screen !== 'race' || modalOpen()) return;
  input[source] = true;
  // Tekanan baru selalu membuka kunci setelah kehabisan napas.
  if (input.sprintBlocked) input.sprintBlocked = false;
  syncSprint();
}

function onLocalExhausted() {
  input.sprintBlocked = true;
  input.sprintSent = false;
  input.sprintKey = false;
  input.sprintPointer = false;
  sprintPointerId = null;
  els.btnSprint.classList.remove('is-held', 'is-pressed');
  els.btnSprint.classList.add('is-empty');
}

function triggerBoost() {
  const r = state.race;
  if (!raceControlsAvailable()) return;
  const snap = latestSnapshot(r);
  if (!snap || snap.phase !== 'racing') return;
  const me = snap.horses.find((h) => h.id === r.localId);
  const team = snap.teams.find((t) => t.id === r.localTeam);
  if (!team || !team.ready || !me || me.finished) return;
  if (r.single) {
    const now = r.singleClock;
    const own = r.singleHorses.filter((h) => h.team === r.localTeam);
    r.singleSynergy[r.localTeam] = 0;
    own.forEach((h) => {
      h.boostUntil = now + 3.6;
      h.speed += 2.3;
      h.stamina = Math.min(100, h.stamina + 12);
    });
    showBoostBanner(r.localTeam);
    audio.boost();
    return;
  }
  socket.emit('race:boost');
  pulseClass(els.btnBoost, 'is-pressed', 140);
}

function resetInputs() {
  input.sprintKey = false;
  input.sprintPointer = false;
  input.sprintBlocked = false;
  input.sprintSent = false;
  sprintPointerId = null;
  if (els.btnSprint) els.btnSprint.classList.remove('is-held', 'is-pressed', 'is-empty');
  if (els.btnLeft) els.btnLeft.classList.remove('is-pressed', 'is-wrong');
  if (els.btnRight) els.btnRight.classList.remove('is-pressed', 'is-wrong');
}

// ---------- Siklus hidup balapan ----------
function cleanupRace() {
  if (boostBannerTimer) clearTimeout(boostBannerTimer);
  if (finishFlashTimer) clearTimeout(finishFlashTimer);
  boostBannerTimer = null;
  finishFlashTimer = null;
  state.race = null;
  state.lastResults = null;
  countdownKey = null;
  flags.resultsBusy = false;
  if (els.countdown) els.countdown.classList.add('hidden');
  if (els.finishFlash) els.finishFlash.classList.add('hidden');
  if (els.boostBanner) els.boostBanner.classList.add('hidden');
  if (els.resultsOverlay) els.resultsOverlay.classList.add('hidden');
  if (els.confettiLayer) els.confettiLayer.innerHTML = '';
  if (els.raceFeed) els.raceFeed.innerHTML = '';
  els.typingPanel?.classList.add('hidden');
  if (els.wordInput) els.wordInput.value = '';
  if (els.standingsList) els.standingsList.innerHTML = '';
  if (els.raceMarkers) els.raceMarkers.innerHTML = '';
  if (els.btnRematch) els.btnRematch.disabled = false;
  if (els.btnLobby) els.btnLobby.disabled = false;
  if (els.btnCopyResult) els.btnCopyResult.disabled = false;
  if (els.btnBoost) {
    els.btnBoost.disabled = true;
    els.btnBoost.classList.remove('is-ready', 'is-pressed');
  }
  if (els.dockTeam) els.dockTeam.classList.remove('is-ready', 'is-boost');
  resetInputs();
}

function startRaceSession(payload) {
  if (!payload || !payload.room) return;
  audio.ensure();
  cleanupRace();
  state.starting = false;

  const room = payload.room;
  state.room = room;
  const meId = socket.id;
  let localTeam = null;
  let localSlot = null;
  let localName = state.name || 'Joki';
  for (const team of room.teams || []) {
    for (const player of team.players || []) {
      if (player.id === meId) {
        localTeam = team.id;
        localSlot = player.slot;
        localName = player.name;
      }
    }
  }
  if (localTeam === null) {
    localTeam = 0;
    localSlot = 0;
  }
  const meta = TEAM_META[localTeam] || TEAM_META[0];
  const goAt = Number(payload.goAt) || Date.now() + 4200;
  const distance = Number(payload.distance) || DISTANCE;
  const offset = (Number(payload.serverNow) || Date.now()) - Date.now();

  const r = {
    goAt,
    distance,
    offset,
    buffer: [],
    lastSeq: 0,
    phase: 'countdown',
    t: 0,
    localId: meId,
    localTeam,
    localSlot,
    localName,
    ended: false,
    resultsShown: false,
    lastPhaseSeen: null,
    lastSide: null,
    markers: [],
    standingsRows: {},
    hint: '',
  finalDuration: null,
  single: false,
};
  state.race = r;

  raceView.reset();
  raceLastNow = 0;
  raceViewTime = 0;
  hudAccumulator = 1;

  // HUD statis
  els.screenRace.style.setProperty('--team', meta.color);
  els.screenRace.style.setProperty('--team-light', meta.light);
  els.raceTeamName.textContent = meta.fullName;
  els.raceTeamCrest.textContent = meta.name.slice(0, 1);
  els.raceTeamCrest.style.background = meta.color;
  els.raceTeamCrest.style.color = '#15251f';
  els.raceDistanceTotal.textContent = `${distance} m`;
  els.raceDistance.textContent = '0';
  els.raceProgressFill.style.width = '0%';
  els.raceTime.textContent = '00:00.0';
  els.racePlace.textContent = '#-';
  els.dockNumber.textContent = String(localTeam * TEAM_SIZE + localSlot + 1);
  els.dockName.textContent = localName;
  els.dockPartner.textContent = 'Partner: mencari...';
  els.staminaFill.style.width = '100%';
  els.staminaText.textContent = '100';
  els.speedFill.style.width = '0%';
  els.speedText.textContent = '0 km/j';
  els.synergyFill.style.width = '0%';
  els.synergyPercent.textContent = '0%';
  els.synergyGap.textContent = 'Jarak partner: -- m';
  els.synergyHint.textContent =
    'Berkuda berdekatan (maks. 14 m) dengan partner untuk mengisi Sinergi.';
  els.dockSelf.style.setProperty('--team', meta.color);
  els.dockTeam.style.setProperty('--team', meta.color);
  els.dockTeam.style.setProperty('--team-light', meta.light);
  els.dockTeam.classList.remove('is-ready', 'is-boost');
  els.raceFeed.innerHTML = '';

  // Titik posisi kuda di bilah kemajuan
  els.raceMarkers.innerHTML = Array.from({ length: 8 }, (_, lane) => {
    const dotMeta = TEAM_META[Math.floor(lane / TEAM_SIZE)] || TEAM_META[0];
    const mine = lane === localTeam * TEAM_SIZE + localSlot ? ' is-mine' : '';
    return `<i class="progress-dot${mine}" data-lane="${lane}" style="background:${dotMeta.color}"></i>`;
  }).join('');
  r.markers = Array.from(els.raceMarkers.querySelectorAll('.progress-dot'));

  // Baris klasemen tim
  els.standingsList.innerHTML = '';
  for (const tm of TEAM_META) {
    const li = document.createElement('li');
    li.className = 'standing-row';
    li.dataset.team = String(tm.id);
    li.innerHTML =
      `<span class="standing-rank">-</span>` +
      `<span class="standing-dot" style="background:${tm.color}"></span>` +
      `<span class="standing-name">${esc(tm.fullName)}</span>` +
      `<span class="standing-pts"><b>0</b><small>poin</small></span>`;
    els.standingsList.appendChild(li);
    r.standingsRows[tm.id] = {
      li,
      rankEl: li.querySelector('.standing-rank'),
      ptsEl: li.querySelector('.standing-pts b'),
    };
  }

  showScreen('race');
  setRoomParam(room.code);
  audio.startMusic();
  initTypingControls();
  updateCountdown(r);
}

// ---------- Mode solo (offline, lawan bot) ----------
function startSingleRace() {
  audio.ensure();
  const soloId = socket.id || 'solo-player';
  const room = {
    code: 'SOLO',
    state: 'countdown',
    hostId: soloId,
    settings: { difficulty: 'seimbang' },
    maxPlayers: 1,
    teamSize: TEAM_SIZE,
    teams: TEAM_META.map((meta, id) => ({
      id,
      players: id === 0
        ? [{ id: soloId, name: state.name || 'Joki', slot: 0, isHost: true }]
        : [],
    })),
  };
  startRaceSession({
    goAt: Date.now() + 4200,
    distance: DISTANCE,
    serverNow: Date.now(),
    room,
  });
  const r = state.race;
  r.singleDifficulty = DIFFICULTY[state.singleDifficulty] || DIFFICULTY.seimbang;
  r.single = true;
  r.singleClock = 0;
  r.singlePlace = 0;
  r.singleSynergy = [0, 0, 0, 0];
  r.singleHorses = Array.from({ length: 8 }, (_, i) => {
    const team = Math.floor(i / TEAM_SIZE);
    const slot = i % TEAM_SIZE;
    return {
      id: i === 0 ? soloId : `solo-bot-${i}`,
      name: i === 0 ? state.name || 'Joki' : BOT_NAMES[i - 1] || `Bot ${i}`,
      team,
      slot,
      lane: laneOf(team, slot),
      isBot: i !== 0,
      dist: 0,
      speed: 0,
      stamina: 100,
      sprinting: false,
      boost: false,
      finished: false,
      place: null,
      dnf: false,
      customization: i === 0 ? { ...state.customization } : undefined,
      lastSide: null,
      boostUntil: 0,
      rhythmBoostUntil: 0,
      phase: i * 0.7,
      base: 15 + r.singleDifficulty.botCap * 4 + (i % 4) * 0.35,
    };
  });
  r.buffer = [];
  input.sprintBlocked = false;
  pushFeed('Mode solo dimulai! Kalahkan semua bot di lintasan.', 'gold', 4000);
}

function singleSnapshot(r) {
  return {
    seq: ++r.lastSeq,
    serverNow: Date.now(),
    phase: r.phase,
    t: r.singleClock,
    goAt: r.goAt,
    distance: r.distance,
    horses: r.singleHorses.map((h) => ({ ...h })),
    teams: TEAM_META.map((meta) => {
      const own = r.singleHorses.filter((h) => h.team === meta.id);
      const partner = own.find((h) => h.id !== r.localId);
      const local = own.find((h) => h.id === r.localId);
      const gap = local && partner ? Math.abs(local.dist - partner.dist) : 999;
      const synergy = r.singleSynergy?.[meta.id] || 0;
      return {
        id: meta.id,
        synergy,
        ready: synergy >= 100,
        boost: own.some((h) => h.boostUntil > r.singleClock),
        gap,
      };
    }),
  };
}

function finishSingleRace(r) {
  const teams = TEAM_META.map((meta) => {
    const horses = r.singleHorses
      .filter((h) => h.team === meta.id)
      .sort((a, b) => (a.place || 99) - (b.place || 99))
      .map((h) => ({
        id: h.id,
        name: h.name,
        slot: h.slot,
        isBot: h.isBot,
        place: h.place || 8,
        finishTime: h.finishTime || r.singleClock,
        dnf: false,
      }));
    return {
      teamId: meta.id,
      points: horses.reduce((sum, h) => sum + h.place, 0),
      bestPlace: horses[0]?.place || 8,
      horses,
    };
  }).sort((a, b) => a.points - b.points || a.bestPlace - b.bestPlace || a.teamId - b.teamId);
  teams.forEach((team, index) => { team.rank = index + 1; });
  showResults({
    teams,
    horses: r.singleHorses.map((h) => ({
      id: h.id,
      name: h.name,
      team: h.team,
      slot: h.slot,
      isBot: h.isBot,
      place: h.place,
      finishTime: h.finishTime,
      dnf: false,
    })).sort((a, b) => a.place - b.place),
    distance: r.distance,
    duration: r.singleClock,
  }, r);
}

function stepSingleRace(dt) {
  const r = state.race;
  if (!r?.single || r.ended) return;
  const now = Date.now();
  if (now < r.goAt) {
    r.phase = 'countdown';
    r.buffer = [singleSnapshot(r)];
    return;
  }
  r.phase = 'racing';
  r.singleClock += dt;
  r.singleSynergy ||= [0, 0, 0, 0];
  const local = r.singleHorses.find((h) => h.id === r.localId);
  const lead = Math.max(...r.singleHorses.map((h) => h.dist));
  for (const h of r.singleHorses) {
    if (h.finished) continue;
    if (h.isBot) {
      const target = h.base + Math.sin(r.singleClock * 0.8 + h.phase) * 1.1
        + Math.min(1.1, Math.max(0, lead - h.dist) * 0.04);
      h.speed += (target - h.speed) * Math.min(1, dt * 2.2);
      h.sprinting = h.speed > 20.5;
      h.stamina = Math.min(100, h.stamina + 8.5 * dt);
    } else {
      h.sprinting = input.sprintSent && h.stamina > 0;
      if (h.sprinting) h.stamina = Math.max(0, h.stamina - 20 * dt);
      else h.stamina = Math.min(100, h.stamina + 8.5 * dt);
      const cap = h.sprinting ? 29.5 : 25.4;
      if (r.singleClock < h.rhythmBoostUntil) h.speed = Math.min(cap * 1.1, h.speed + 0.25);
      if (!h.sprinting) {
        h.speed += (17.2 - h.speed) * Math.min(1, dt * 2.2);
      }
      h.speed -= (1.85 + h.speed * 0.026) * dt;
      if (h.speed > cap) h.speed += (cap - h.speed) * Math.min(1, dt * 2);
    }
    if (r.singleClock < h.boostUntil) h.speed = Math.min(29, h.speed + 0.3 * dt);
    h.speed = Math.max(0, h.speed);
    h.dist += h.speed * dt;
    if (h.dist >= r.distance) {
      h.dist = r.distance;
      h.finished = true;
      h.place = ++r.singlePlace;
      h.finishTime = r.singleClock;
      if (h.id === r.localId) showFinishFlash();
    }
  }
  const partner = r.singleHorses.find((h) => h.team === local?.team && h.id !== local.id);
  if (local && partner && Math.abs(local.dist - partner.dist) <= 14 && local.speed > 6 && partner.speed > 6) {
    r.singleSynergy[local.team] = Math.min(100, r.singleSynergy[local.team] + 9 * dt);
  } else if (local) {
    r.singleSynergy[local.team] = Math.max(0, r.singleSynergy[local.team] - 1.8 * dt);
  }
  if (r.singlePlace >= 8) {
    r.phase = 'ended';
    r.buffer = [singleSnapshot(r)];
    finishSingleRace(r);
    return;
  }
  r.buffer = [singleSnapshot(r)];
}

// ---------- Countdown, banner, umpan berita ----------
const COUNTDOWN_COPY = {
  siap: {
    sub: 'SIAPKAN RITMEMU',
    num: 'SIAP',
    tip: 'Ketik kata yang muncul secepat mungkin setelah GO!',
    cls: ' is-word',
  },
  '3': { sub: 'HITUNG MUNDUR', num: '3', tip: 'Siapkan jempolmu...', cls: '' },
  '2': {
    sub: 'HITUNG MUNDUR',
    num: '2',
    tip: 'Jaga jarak dengan partner, ya!',
    cls: '',
  },
  '1': {
    sub: 'HITUNG MUNDUR',
    num: '1',
    tip: 'Ketik kata dengan tepat untuk memacu kuda!',
    cls: '',
  },
  go: {
    sub: 'AYO GAS!',
    num: 'GO!',
    tip: 'Ketik cepat, tahan SPASI untuk sprint!',
    cls: ' is-go',
  },
};

function updateCountdown(r) {
  if (!r || r.ended) {
    if (countdownKey !== null) {
      countdownKey = null;
      els.countdown.classList.add('hidden');
    }
    return;
  }
  const serverNow = Date.now() + r.offset;
  const remaining = (r.goAt - serverNow) / 1000;
  let key = null;
  if (remaining > 0) {
    key = remaining > 3.0 ? 'siap' : String(clamp(Math.ceil(remaining), 1, 3));
  } else if (-remaining < 0.95) {
    key = 'go';
  }
  if (key === countdownKey) return;
  countdownKey = key;
  if (!key) {
    els.countdown.classList.add('hidden');
    return;
  }
  const copy = COUNTDOWN_COPY[key];
  if (!copy) return;
  els.countdownSub.textContent = copy.sub;
  els.countdownNum.textContent = copy.num;
  els.countdownNum.className = `countdown-num${copy.cls}`;
  pulseClass(els.countdownNum, 'pop', 480);
  els.countdownTip.textContent = copy.tip;
  els.countdown.classList.remove('hidden');
  if (key === 'siap') audio.ready();
  else if (key === 'go') {
    audio.beep(true);
    els.wordInput?.focus({ preventScroll: true });
  }
  else audio.beep(false);
}

function showFinishFlash() {
  if (finishFlashTimer) clearTimeout(finishFlashTimer);
  els.finishFlash.classList.add('hidden');
  void els.finishFlash.offsetWidth;
  els.finishFlash.classList.remove('hidden');
  audio.finish();
  finishFlashTimer = setTimeout(() => {
    els.finishFlash.classList.add('hidden');
  }, 1550);
}

function hideFinishFlash() {
  if (finishFlashTimer) clearTimeout(finishFlashTimer);
  finishFlashTimer = null;
  els.finishFlash.classList.add('hidden');
}

function showBoostBanner(teamId) {
  const meta = TEAM_META[teamId];
  if (!meta) return;
  els.boostBannerText.textContent = `${meta.fullName} melesat!`;
  if (boostBannerTimer) clearTimeout(boostBannerTimer);
  els.boostBanner.classList.add('hidden');
  void els.boostBanner.offsetWidth;
  els.boostBanner.classList.remove('hidden');
  boostBannerTimer = setTimeout(() => {
    els.boostBanner.classList.add('hidden');
  }, 2600);
}

function pushFeed(text, tone = '', ttl = 3300) {
  if (state.screen !== 'race') return;
  const box = els.raceFeed;
  while (box.children.length >= 4) box.firstElementChild.remove();
  const item = document.createElement('div');
  item.className = `feed-item${tone ? ` is-${tone}` : ''}`;
  item.textContent = text;
  box.appendChild(item);
  feed.count += 1;
  setTimeout(() => {
    if (!item.isConnected) return;
    item.classList.add('is-leaving');
    setTimeout(() => item.remove(), 320);
  }, ttl);
}

// ---------- Sinkronisasi snapshot ----------
function handleSnapshot(snap) {
  const r = state.race;
  if (!r || !snap || !Array.isArray(snap.horses) || r.ended) return;
  if (Number(snap.seq) <= r.lastSeq) return;
  r.lastSeq = Number(snap.seq);

  // Perkiraan selisih jam server–klien; ambil sampel terbaik (latensi terkecil).
  const sample = Number(snap.serverNow) - Date.now();
  if (Number.isFinite(sample) && sample > r.offset) {
    r.offset += (sample - r.offset) * 0.35;
  }

  r.buffer.push(snap);
  if (r.buffer.length > 40) r.buffer.splice(0, r.buffer.length - 40);
}

function buildInterpolatedFrame(r, latest, renderServerNow) {
  const buf = r.buffer;
  let a = null;
  let b = null;
  let alpha = 0;
  let extrapMs = 0;

  if (r.ended) {
    a = latest;
    b = latest;
  } else if (renderServerNow >= latest.serverNow) {
    a = latest;
    b = latest;
    extrapMs = clamp(renderServerNow - latest.serverNow, 0, 140);
  } else if (renderServerNow <= buf[0].serverNow) {
    a = buf[0];
    b = buf[0];
  } else {
    for (let i = buf.length - 2; i >= 0; i -= 1) {
      if (buf[i].serverNow <= renderServerNow && renderServerNow <= buf[i + 1].serverNow) {
        a = buf[i];
        b = buf[i + 1];
        alpha = clamp(
          (renderServerNow - a.serverNow) / Math.max(1, b.serverNow - a.serverNow),
          0,
          1,
        );
        break;
      }
    }
    if (!a) {
      a = latest;
      b = latest;
      extrapMs = clamp(renderServerNow - latest.serverNow, 0, 140);
    }
  }

  const same = a === b || alpha === 0;
  const horses = latest.horses.map((hb) => {
    const ha = same ? hb : a.horses.find((h) => h.id === hb.id) || hb;
    let dist = same ? hb.dist : ha.dist + (hb.dist - ha.dist) * alpha;
    const speed = same ? hb.speed : ha.speed + (hb.speed - ha.speed) * alpha;
    const stamina = same ? hb.stamina : ha.stamina + (hb.stamina - ha.stamina) * alpha;
    if (extrapMs > 0) dist += speed * (extrapMs / 1000);
    return {
      id: hb.id,
      name: hb.name,
      team: hb.team,
      slot: hb.slot,
      lane: hb.lane,
      isBot: hb.isBot,
      dist,
      speed,
      stamina,
      sprinting: hb.sprinting,
      boost: hb.boost,
      finished: hb.finished,
      place: hb.place ?? ha.place ?? null,
      dnf: Boolean(hb.dnf),
      customization: hb.id === r.localId ? { ...state.customization } : undefined,
    };
  });

  let t = Number(latest.t) || 0;
  if (!r.ended && (latest.phase === 'racing' || latest.phase === 'ending')) {
    const extra = clamp((renderServerNow - latest.serverNow) / 1000, 0, 0.25);
    t += extra;
  }
  if (r.ended && r.finalDuration != null) t = r.finalDuration;

  return {
    horses,
    t,
    phase: r.ended ? 'ended' : latest.phase,
    teamStates: latest.teams || [],
  };
}

// ---------- Render & HUD balapan ----------
function resizeRaceCanvas() {
  const rect = els.raceCanvas.getBoundingClientRect();
  const w = Math.round(rect.width);
  const h = Math.round(rect.height);
  if (w <= 0 || h <= 0) return false;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  if (w !== raceCssW || h !== raceCssH || dpr !== raceDpr) {
    raceCssW = w;
    raceCssH = h;
    raceDpr = dpr;
    els.raceCanvas.width = Math.max(1, Math.round(w * dpr));
    els.raceCanvas.height = Math.max(1, Math.round(h * dpr));
  }
  return true;
}

function computeLiveStandings(horses) {
  const ordered = [...horses].sort((a, b) => {
    const af = a.finished ? a.place ?? 99 : 999;
    const bf = b.finished ? b.place ?? 99 : 999;
    if (af !== bf) return af - bf;
    if (af === 999) {
      const diff = b.dist - a.dist;
      if (Math.abs(diff) > 1e-6) return diff;
    }
    return a.lane - b.lane;
  });

  const placeById = new Map();
  ordered.forEach((h, idx) => {
    placeById.set(h.id, h.finished && h.place ? h.place : idx + 1);
  });

  const teams = TEAM_META.map((meta) => {
    const own = horses.filter((h) => h.team === meta.id);
    const places = own.map((h) => placeById.get(h.id) ?? 8);
    const points = places.reduce((sum, p) => sum + p, 0);
    return {
      teamId: meta.id,
      points,
      bestPlace: places.length ? Math.min(...places) : 8,
    };
  }).sort(
    (a, b) =>
      a.points - b.points ||
      a.bestPlace - b.bestPlace ||
      a.teamId - b.teamId,
  );
  teams.forEach((team, index) => {
    team.rank = index + 1;
  });
  return { teams, placeById };
}

function setText(node, text) {
  if (node && node.textContent !== text) node.textContent = text;
}

function renderRace(now) {
  const r = state.race;
  if (!r) return;
  const dt = raceLastNow ? clamp((now - raceLastNow) / 1000, 0.001, 0.05) : 1 / 60;
  raceLastNow = now;

  if (!resizeRaceCanvas()) return;
  raceCtx.setTransform(raceDpr, 0, 0, raceDpr, 0, 0);
  if (r.buffer.length === 0) {
    raceCtx.clearRect(0, 0, raceCssW, raceCssH);
    return;
  }

  const latest = latestSnapshot(r);
  const renderServerNow = Date.now() + r.offset - INTERP_DELAY_MS;
  const data = buildInterpolatedFrame(r, latest, renderServerNow);
  const local = data.horses.find((h) => h.id === r.localId) || null;

  let leadDist = 0;
  for (const h of data.horses) if (h.dist > leadDist) leadDist = h.dist;
  const worldFocus = local
    ? Math.min(local.dist, r.distance)
    : Math.min(leadDist, r.distance);
  const cameraDist = Math.max(0, worldFocus - 4.2);

  const frame = {
    time: raceViewTime,
    dt,
    phase: data.phase,
    distance: r.distance,
    cameraDist,
    localId: r.localId,
    localTeam: local ? local.team : r.localTeam,
    showLabels: true,
    showOtherLabels: data.phase !== 'countdown' && data.t > 1.1,
    horses: data.horses,
    teams: data.teamStates,
  };
  raceViewTime += dt;

  if (r.lastPhaseSeen !== latest.phase) {
    const prev = r.lastPhaseSeen;
    r.lastPhaseSeen = latest.phase;
    if (prev && latest.phase === 'ending' && !r.ended) showFinishFlash();
  }

  raceView.render(raceCtx, raceCssW, raceCssH, frame);

  if (!r.ended) updateCountdown(r);

  if (!r.resultsShown) {
    hudAccumulator += dt;
    if (hudAccumulator >= 0.07) {
      hudAccumulator = 0;
      updateRaceHud(r, data, local, latest);
    }
  }
}

function updateRaceHud(r, data, local, latest) {
  // Titik kuda di bilah kemajuan
  for (const h of data.horses) {
    const dot = r.markers[h.lane];
    if (!dot) continue;
    const pct = clamp((h.dist / r.distance) * 100, 0, 100);
    dot.style.left = `${pct.toFixed(2)}%`;
  }

  // Klasemen tim langsung
  const live = computeLiveStandings(data.horses);
  const desired = live.teams
    .map((t) => r.standingsRows[t.teamId]?.li)
    .filter(Boolean);
  const list = els.standingsList;
  let reorder = desired.length !== list.children.length;
  if (!reorder) {
    for (let i = 0; i < desired.length; i += 1) {
      if (list.children[i] !== desired[i]) {
        reorder = true;
        break;
      }
    }
  }
  if (reorder) {
    for (const li of desired) list.appendChild(li);
  }
  live.teams.forEach((t, idx) => {
    const row = r.standingsRows[t.teamId];
    if (!row) return;
    setText(row.rankEl, String(idx + 1));
    setText(row.ptsEl, String(t.points));
    row.li.classList.toggle('is-mine', t.teamId === r.localTeam);
  });

  const partner = local
    ? data.horses.find((h) => h.team === local.team && h.id !== local.id) || null
    : null;

  if (local) {
    const place = live.placeById.get(local.id) ?? 1;
    setText(els.racePlace, data.phase === 'countdown' ? '#-' : `#${place}`);
    setText(els.raceDistance, String(Math.floor(clamp(local.dist, 0, r.distance))));
    els.raceProgressFill.style.width = `${clamp((local.dist / r.distance) * 100, 0, 100).toFixed(2)}%`;

    setText(els.dockName, local.name);
    setText(
      els.dockPartner,
      partner
        ? `Partner: ${partner.name}${partner.isBot ? ' (bot)' : ''}`
        : 'Partner: —',
    );

    const stamina = clamp(local.stamina, 0, 100);
    els.staminaFill.style.width = `${stamina.toFixed(1)}%`;
    setText(els.staminaText, String(Math.round(stamina)));
    const staminaRow = els.staminaFill.closest('.meter-row');
    if (staminaRow) {
      staminaRow.classList.toggle(
        'is-low',
        stamina <= 28 && data.phase === 'racing' && !r.ended,
      );
    }

    const kmh = Math.max(0, local.speed * 3.6);
    els.speedFill.style.width = `${clamp((local.speed / 31) * 100, 0, 100).toFixed(1)}%`;
    setText(els.speedText, `${Math.round(kmh)} km/j`);
    const speedRow = els.speedFill.closest('.meter-row');
    if (speedRow) {
      speedRow.classList.toggle('is-sprinting', Boolean(local.sprinting) && !r.ended);
    }

    els.btnSprint.classList.toggle('is-empty', stamina <= 0.5 || input.sprintBlocked);
  }

  setText(els.raceTime, formatTime(data.t));

  // Status tim: Sinergi & Serangan Beregu
  const teamState =
    (latest.teams || []).find((t) => t.id === r.localTeam) || {
      synergy: 0,
      boost: false,
      ready: false,
    };
  const racing = latest.phase === 'racing' && !r.ended;
  const localFinished = Boolean(local && local.finished);
  const canBoost = racing && Boolean(teamState.ready) && !localFinished;
  const boostActive = Boolean(teamState.boost) && !r.ended;
  const synergyVal = clamp(Number(teamState.synergy) || 0, 0, 100);
  const synergyShown = teamState.ready || synergyVal >= 100 ? 100 : Math.floor(synergyVal);

  els.synergyFill.style.width = `${synergyVal.toFixed(1)}%`;
  setText(els.synergyPercent, `${synergyShown}%`);

  let gap = null;
  if (local && partner && !local.finished && !partner.finished) {
    gap = Math.abs(local.dist - partner.dist);
  }
  let gapText;
  if (!local || !partner) gapText = 'Partner: —';
  else if (local.finished && partner.finished) gapText = 'Kedua kuda sudah finis';
  else if (local.finished) gapText = 'Kamu sudah finis';
  else if (partner.finished) gapText = 'Partner sudah finis';
  else gapText = `Jarak partner: ${Math.round(gap)} m`;
  setText(els.synergyGap, gapText);

  els.dockTeam.classList.toggle('is-ready', canBoost);
  els.dockTeam.classList.toggle('is-boost', boostActive);
  els.btnBoost.disabled = !canBoost;
  els.btnBoost.classList.toggle('is-ready', canBoost);

  let hint;
  if (boostActive) {
    hint = 'Serangan Beregu aktif! Kedua kuda melesat bersama.';
  } else if (canBoost) {
    hint = 'Sinergi penuh! Serangan Beregu aktif otomatis!';
  } else if (!local || !partner) {
    hint = 'Tunggu partner bergabung...';
  } else if (local.finished || partner.finished) {
    hint = 'Sinergi tidak terisi setelah kuda finis.';
  } else if (gap != null && gap <= 14 && latest.phase === 'racing') {
    hint = 'Mantap! Jaga jarak dengan partner agar Sinergi cepat penuh.';
  } else {
    hint = 'Berkuda berdekatan (maks. 14 m) dengan partner untuk mengisi Sinergi.';
  }
  if (hint !== r.hint) {
    r.hint = hint;
    els.synergyHint.textContent = hint;
  }
}

// ---------- Hasil akhir ----------
function spawnDomConfetti() {
  els.confettiLayer.innerHTML = '';
  const colors = ['#FFD46E', '#F0653D', '#3E9BE8', '#35B97B', '#FFF7E8', '#FF9BC2', '#F5B942'];
  const count = window.innerWidth < 640 ? 46 : 80;
  const frag = document.createDocumentFragment();
  for (let i = 0; i < count; i += 1) {
    const s = document.createElement('span');
    s.className = 'dom-confetti';
    const round = i % 4 === 0;
    s.style.setProperty('--x', `${(Math.random() * 100).toFixed(1)}%`);
    s.style.setProperty('--w', `${(round ? 7 + Math.random() * 5 : 6 + Math.random() * 6).toFixed(1)}px`);
    s.style.setProperty('--h', `${(round ? 7 + Math.random() * 5 : 10 + Math.random() * 9).toFixed(1)}px`);
    s.style.setProperty('--radius', round ? '50%' : '2px');
    s.style.setProperty('--c', colors[i % colors.length]);
    s.style.setProperty('--delay', `${(Math.random() * 1.8).toFixed(2)}s`);
    s.style.setProperty('--dur', `${(2.8 + Math.random() * 2.2).toFixed(2)}s`);
    s.style.setProperty('--drift', `${(Math.random() * 160 - 80).toFixed(0)}px`);
    s.style.setProperty('--rot', `${(Math.random() * 900 + 360).toFixed(0)}deg`);
    frag.appendChild(s);
  }
  els.confettiLayer.appendChild(frag);
}

function podiumCardHtml(team, r) {
  const meta = TEAM_META[team.teamId] || TEAM_META[0];
  const isMine = team.teamId === r.localTeam;
  const horsesHtml = (team.horses || [])
    .map((h) => {
      const isMe = h.id === r.localId;
      const who = isMe ? 'Kamu' : h.isBot ? 'Bot' : 'Pemain';
      const timeHtml = h.dnf
        ? '<span class="dnf-tag">DNF</span>'
        : `<span>${formatTime(h.finishTime)}</span>`;
      return (
        `<div class="podium-horse${isMe ? ' is-me' : ''}">` +
        `<span class="ph-place">#${Number(h.place) || 8}</span>` +
        `<span class="ph-info"><strong>${esc(h.name)}</strong>` +
        `<small>${who} · ${timeHtml}</small></span>` +
        `</div>`
      );
    })
    .join('');
  return (
    `<article class="podium-card rank-${team.rank}${isMine ? ' is-mine' : ''}" ` +
    `style="--team:${meta.color};--team-light:${meta.light}">` +
    `<div class="podium-top">` +
    `<div class="podium-rank"><span class="podium-medal">${team.rank}</span></div>` +
    `<div class="podium-team"><span class="podium-crest">${esc(meta.name.slice(0, 1))}</span>` +
    `<div><strong>Tim ${esc(meta.name)}</strong>` +
    `<small>${esc(meta.tagline)}${isMine ? ' · <span class="you-mark">TIM KAMU</span>' : ''}</small></div></div>` +
    `<div class="podium-points"><b>${team.points}</b><small>poin</small></div>` +
    `</div>` +
    `<div class="podium-horses">${horsesHtml}</div>` +
    `</article>`
  );
}

function buildResultShareText(results, r) {
  const lines = ['🐎 PACU KUDA — Hasil Balapan'];
  results.teams.forEach((team) => {
    const meta = TEAM_META[team.teamId] || TEAM_META[0];
    const horses = (team.horses || [])
      .map((h) => {
        const mark = h.id === r.localId ? ' (kamu)' : h.isBot ? ' (bot)' : '';
        const dnf = h.dnf ? ', DNF' : '';
        return `#${h.place} ${h.name}${mark}${dnf}`;
      })
      .join(' · ');
    const mine = team.teamId === r.localTeam ? ' ← tim kamu' : '';
    lines.push(`${team.rank}. ${meta.fullName} — ${team.points} poin [${horses}]${mine}`);
  });
  lines.push(`Jarak: ${results.distance} m · Durasi: ${formatTime(results.duration)}`);
  return lines.join('\n');
}

function setResultsBusy(busy) {
  flags.resultsBusy = busy;
  els.btnRematch.disabled = busy;
  els.btnLobby.disabled = busy;
}

function showResults(results, r) {
  r.ended = true;
  r.resultsShown = true;
  r.finalDuration = results.duration ?? null;
  state.lastResults = results;

  input.sprintKey = false;
  input.sprintPointer = false;
  input.sprintBlocked = false;
  input.sprintSent = false;
  sprintPointerId = null;
  els.btnSprint.classList.remove('is-held', 'is-pressed', 'is-empty');
  els.btnBoost.disabled = true;
  els.btnBoost.classList.remove('is-ready', 'is-pressed');
  els.dockTeam.classList.remove('is-ready');

  hideFinishFlash();
  if (countdownKey !== null) {
    countdownKey = null;
    els.countdown.classList.add('hidden');
  }
  els.boostBanner.classList.add('hidden');

  const myTeam = results.teams.find((t) => t.teamId === r.localTeam) || null;
  const champ = results.teams[0] || null;
  const champMeta = TEAM_META[champ?.teamId] || TEAM_META[0];

  if (myTeam && myTeam.rank === 1) {
    els.resultsTitle.innerHTML = `Tim ${esc(champMeta.name)} <em>Juara!</em>`;
  } else {
    els.resultsTitle.innerHTML = `Tim <em>${esc(champMeta.name)}</em> Juara!`;
  }

  if (myTeam) {
    if (myTeam.rank === 1) {
      els.resultsSubtitle.innerHTML =
        `Selamat! Tim kamu finis di puncak dengan <strong>${myTeam.points} poin</strong>. ` +
        `Balapan tuntas dalam ${formatTime(results.duration)}.`;
    } else {
      els.resultsSubtitle.innerHTML =
        `Tim kamu finis di peringkat <strong>#${myTeam.rank}</strong> dengan ` +
        `<strong>${myTeam.points} poin</strong>. Masih ada balapan berikutnya!`;
    }
  } else {
    els.resultsSubtitle.textContent =
      `${champMeta.fullName} mengumpulkan poin terkecil dan keluar sebagai juara.`;
  }

  els.resultsPodium.innerHTML = results.teams
    .map((team) => podiumCardHtml(team, r))
    .join('');

  setResultsBusy(false);
  spawnDomConfetti();
  els.resultsOverlay.classList.remove('hidden');

  if (myTeam && myTeam.rank === 1) audio.fanfare();
  try {
    els.btnRematch.focus({ preventScroll: true });
  } catch {
    /* abaikan */
  }
  if (els.resultsOverlay.scrollTop > 0) els.resultsOverlay.scrollTop = 0;
}

async function requestRematch() {
  if (flags.resultsBusy) return;
  const r = state.race;
  if (!r || !r.ended) return;
  if (r.single) {
    closeModal(els.leaveModal);
    startSingleRace();
    return;
  }
  audio.ensure();
  setResultsBusy(true);
  try {
    const res = await emitAck('room:rematch', {});
    if (!res.ok) {
      if (state.race && state.race.ended) setResultsBusy(false);
      toast(res.error || 'Belum bisa memulai balapan baru.', 'error');
      audio.error();
    }
  } catch (err) {
    if (state.race && state.race.ended) setResultsBusy(false);
    toast(ackError(err), 'error');
    audio.error();
  }
}

async function requestBackToLobby() {
  if (flags.resultsBusy) return;
  const r = state.race;
  if (!r || !r.ended) return;
  if (r.single) {
    cleanupRace();
    state.room = null;
    clearRoomParam();
    showScreen('home');
    return;
  }
  audio.ensure();
  setResultsBusy(true);
  try {
    const res = await emitAck('room:lobby', {});
    if (!res.ok) {
      if (state.race && state.race.ended) setResultsBusy(false);
      toast(res.error || 'Belum bisa kembali ke lobby.', 'error');
      audio.error();
      return;
    }
    // Biasanya room:state(lobby) sudah lebih dulu tiba dan membersihkan overlay.
    setTimeout(() => {
      if (state.race && state.race.ended && flags.resultsBusy) setResultsBusy(false);
    }, 900);
  } catch (err) {
    if (state.race && state.race.ended) setResultsBusy(false);
    toast(ackError(err), 'error');
    audio.error();
  }
}

async function copyResults() {
  const r = state.race;
  const results = state.lastResults;
  if (!r || !results) return;
  const text = buildResultShareText(results, r);
  await copyWithFeedback(text, 'Hasil balapan disalin!', els.btnCopyResult);
}

// ---------- Event jaringan ----------
function handleRaceEvent(ev) {
  const r = state.race;
  if (!r || !ev) return;
  switch (ev.type) {
    case 'fumble': {
      if (ev.playerId === r.localId) {
        const side = r.lastSide === 1 ? 1 : 0;
        pulseClass(side === 0 ? els.btnLeft : els.btnRight, 'is-wrong', 320);
        audio.fumble();
        pushFeed('Keseleo! Jangan tekan sisi yang sama dua kali.', 'warn', 2800);
      } else if (ev.teamId === r.localTeam) {
        pushFeed('Partner keseleo! Tetap jaga ritme.', 'warn', 2500);
      }
      break;
    }
    case 'synergy_ready': {
      if (ev.teamId === r.localTeam) {
        audio.ready();
        pushFeed('Sinergi penuh! Serangan Beregu akan aktif otomatis.', 'gold', 3000);
      }
      break;
    }
    case 'team_boost': {
      if (ev.teamId === r.localTeam) {
        audio.boost();
        showBoostBanner(ev.teamId);
        pushFeed(
          ev.by === r.localId
            ? 'Serangan Beregu! Kamu dan partner melesat!'
            : 'Serangan Beregu! Partner memicu sprint emas tim!',
          'gold',
          3300,
        );
      } else {
        const other = TEAM_META[ev.teamId];
        if (other) {
          pushFeed(`${other.fullName} melesat dengan Serangan Beregu!`, '', 2400);
        }
      }
      break;
    }
    case 'exhausted': {
      if (ev.playerId === r.localId) {
        audio.exhaust();
        onLocalExhausted();
        pushFeed('Stamina habis! Lepas SPASI, tarik napas, lalu tekan lagi.', 'warn', 3600);
      } else if (ev.teamId === r.localTeam) {
        pushFeed('Partner kehabisan napas!', 'warn', 2400);
      }
      break;
    }
    case 'finish': {
      if (ev.playerId === r.localId) {
        audio.finish();
        pushFeed(`Kamu finis di posisi #${ev.place}!`, 'good', 3600);
      } else if (ev.teamId === r.localTeam) {
        pushFeed(`Partner finis di posisi #${ev.place}!`, 'gold', 3000);
      }
      break;
    }
    default:
      break;
  }
}

function bindSocketEvents() {
  socket.on('connect', () => {
    connectionToastShown = false;
    if (everConnected) toast('Terhubung kembali ke server.', 'success');
    everConnected = true;
  });

  socket.on('connect_error', () => {
    if (!connectionToastShown) {
      connectionToastShown = true;
      toast('Tidak dapat terhubung ke server. Mencoba lagi...', 'error');
    }
  });

  socket.on('disconnect', (reason) => {
    if (reason === 'io client disconnect') return;
    if (state.screen !== 'home' || state.room) {
      state.leaving = false;
      goHomeFromRoom();
      toast('Koneksi terputus. Kamu keluar dari room.', 'error');
    }
  });

  socket.on('room:state', (room) => {
    if (!room || typeof room.code !== 'string') return;
    state.room = room;
    if (room.state === 'lobby') {
      enterLobby(room);
    }
  });

  socket.on('race:starting', (payload) => {
    startRaceSession(payload);
  });

  socket.on('race:snapshot', (snap) => {
    handleSnapshot(snap);
  });

  socket.on('race:event', (ev) => {
    handleRaceEvent(ev);
  });

  socket.on('race:finished', (payload) => {
    const r = state.race;
    if (!r || !payload || !payload.results) return;
    if (state.room) state.room.state = 'finished';
    r.ended = true;
    r.finalDuration = payload.results.duration ?? null;
    showResults(payload.results, r);
  });
}

// ---------- Input keyboard, pointer, sentuh ----------
function releaseSprintOnBlur() {
  if (!state.race) {
    input.sprintKey = false;
    input.sprintPointer = false;
    sprintPointerId = null;
    return;
  }
  input.sprintKey = false;
  input.sprintPointer = false;
  sprintPointerId = null;
  els.btnSprint.classList.remove('is-held', 'is-pressed');
  syncSprint();
}

function bindStrideButton(btn, side) {
  let lastPointerAt = -10000;
  if (window.PointerEvent) {
    btn.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      e.preventDefault();
      lastPointerAt = performance.now();
      pressStride(side, btn);
    });
  }
  btn.addEventListener('click', (e) => {
    // Klik dari keyboard/teknologi bantu (detail 0) atau peramban tanpa PointerEvent.
    if (window.PointerEvent) {
      if (e.detail > 0) return;
      if (performance.now() - lastPointerAt < 900) return;
    }
    pressStride(side, btn);
  });
}

function bindSprintButton() {
  const btn = els.btnSprint;
  if (window.PointerEvent) {
    btn.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      if (sprintPointerId !== null) return;
      e.preventDefault();
      sprintPointerId = e.pointerId;
      try {
        btn.setPointerCapture(e.pointerId);
      } catch {
        /* abaikan */
      }
      setSprintSource('sprintPointer', true);
      if (input.sprintPointer) btn.classList.add('is-pressed');
    });
    const release = (e) => {
      if (sprintPointerId === null) return;
      if (e && e.pointerId !== undefined && e.pointerId !== sprintPointerId) return;
      sprintPointerId = null;
      btn.classList.remove('is-pressed');
      setSprintSource('sprintPointer', false);
    };
    btn.addEventListener('pointerup', release);
    btn.addEventListener('pointercancel', release);
    btn.addEventListener('lostpointercapture', release);
  } else {
    btn.addEventListener('mousedown', (e) => {
      if (e.button !== 0) return;
      e.preventDefault();
      setSprintSource('sprintPointer', true);
      btn.classList.add('is-pressed');
    });
    const end = () => {
      btn.classList.remove('is-pressed');
      setSprintSource('sprintPointer', false);
    };
    window.addEventListener('mouseup', end);
    btn.addEventListener('touchstart', (e) => {
      e.preventDefault();
      setSprintSource('sprintPointer', true);
      btn.classList.add('is-pressed');
    }, { passive: false });
    btn.addEventListener('touchend', end);
    btn.addEventListener('touchcancel', end);
  }
}

function bindKeyboard() {
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (!els.leaveModal.classList.contains('hidden')) {
        closeLeaveModal();
        e.preventDefault();
        return;
      }
      if (!els.howtoModal.classList.contains('hidden')) {
        closeModal(els.howtoModal);
        e.preventDefault();
        return;
      }
      if (state.screen === 'race' && state.race && !state.race.ended) {
        openLeaveModal('race');
        e.preventDefault();
      }
      return;
    }

    const r = state.race;
    if (state.screen !== 'race' || !r || r.ended || modalOpen()) return;
    const tag = e.target && e.target.tagName ? e.target.tagName.toLowerCase() : '';
    if (tag === 'input' || tag === 'textarea' || e.ctrlKey || e.metaKey || e.altKey) return;

    switch (e.code) {
      case 'Space':
        e.preventDefault();
        if (!e.repeat) setSprintSource('sprintKey', true);
        break;
      default:
        break;
    }
  });

  window.addEventListener('keyup', (e) => {
    if (e.code === 'Space') {
      if (state.screen === 'race' && state.race && !state.race.ended) e.preventDefault();
      setSprintSource('sprintKey', false);
    }
  });
}

// ---------- Pemasangan event DOM ----------
function bindDomEvents() {
  document.querySelectorAll('.sound-toggle').forEach((btn) => {
    btn.addEventListener('click', toggleSound);
  });

  els.btnCreate.addEventListener('click', createRoom);
  els.btnSingle.addEventListener('click', () => {
    audio.ensure();
    if (!readName()) return;
    startSingleRace();
  });
  els.btnHowtoCreate.addEventListener('click', createRoom);
  els.btnJoin.addEventListener('click', joinRoom);

  [els.customCoat, els.customMane, els.customShirt].forEach((input) => {
    input?.addEventListener('input', saveCustomization);
  });

  els.singleDifficulty?.addEventListener('click', (event) => {
    const button = event.target.closest('button[data-single-diff]');
    if (!button || !DIFFICULTY[button.dataset.singleDiff]) return;
    state.singleDifficulty = button.dataset.singleDiff;
    els.singleDifficulty.querySelectorAll('button').forEach((item) => {
      item.classList.toggle('is-active', item === button);
    });
    if (els.singleDifficultyDesc) {
      els.singleDifficultyDesc.textContent = DIFFICULTY[state.singleDifficulty].description;
    }
  });

  els.nickname.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      createRoom();
    }
  });

  els.wordInput.addEventListener('input', handleTypedWord);
  els.wordInput.addEventListener('keydown', (e) => {
    if (e.key === ' ' || e.key === 'Enter') e.preventDefault();
  });

  els.joinCode.addEventListener('input', () => {
    const raw = els.joinCode.value;
    const next = normalizeCode(raw);
    if (next !== raw) {
      const pos = Math.min(els.joinCode.selectionStart ?? next.length, next.length);
      els.joinCode.value = next;
      try {
        els.joinCode.setSelectionRange(pos, pos);
      } catch {
        /* abaikan */
      }
    }
  });

  els.joinCode.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      joinRoom();
    }
  });

  // Lobby
  els.btnCopyCode.addEventListener('click', copyRoomCode);
  els.btnCopyLink.addEventListener('click', copyRoomLink);
  els.btnShare.addEventListener('click', shareRoom);
  els.btnStart.addEventListener('click', startRaceFromLobby);
  els.btnLeaveLobby.addEventListener('click', () => openLeaveModal('lobby'));
  els.btnLobbyBrand.addEventListener('click', () => openLeaveModal('lobby'));
  els.btnLobbyHowto.addEventListener('click', () => openModal(els.howtoModal));

  els.teamsGrid.addEventListener('click', (e) => {
    const card = e.target.closest('.team-card');
    if (!card || card.disabled) return;
    const teamId = Number(card.dataset.team);
    if (!Number.isInteger(teamId)) return;
    switchTeam(teamId);
  });

  els.difficultyControl.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-diff]');
    if (!btn || btn.disabled) return;
    changeDifficulty(btn.dataset.diff);
  });

  // Modal
  document.querySelectorAll('[data-close-modal]').forEach((node) => {
    node.addEventListener('click', () => closeModal(els.howtoModal));
  });
  document.querySelectorAll('[data-close-leave]').forEach((node) => {
    node.addEventListener('click', closeLeaveModal);
  });
  els.btnCancelLeave.addEventListener('click', closeLeaveModal);
  els.btnConfirmLeave.addEventListener('click', confirmLeave);

  // Balapan
  els.btnLeaveRace.addEventListener('click', () => openLeaveModal('race'));
  els.btnBoost.addEventListener('click', triggerBoost);
  els.btnRematch.addEventListener('click', requestRematch);
  els.btnLobby.addEventListener('click', requestBackToLobby);
  els.btnCopyResult.addEventListener('click', copyResults);

  bindStrideButton(els.btnLeft, 0);
  bindStrideButton(els.btnRight, 1);
  bindSprintButton();
  bindKeyboard();

  window.addEventListener('blur', releaseSprintOnBlur);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) releaseSprintOnBlur();
  });

  // Sentuhan pertama membuka izin audio Web Audio.
  document.addEventListener(
    'pointerdown',
    () => {
      audio.ensure();
    },
    { passive: true },
  );
  document.addEventListener(
    'keydown',
    () => {
      audio.ensure();
    },
    { passive: true },
  );
}

// ---------- Loop render ----------
function frameLoop(now) {
  requestAnimationFrame(frameLoop);
  if (document.hidden) return;
  if (state.screen === 'home') {
    if (hero) hero.render(now);
  } else if (state.screen === 'race' && state.race) {
    stepSingleRace(state.race.single ? (raceLastNow ? clamp((now - raceLastNow) / 1000, 0.001, 0.05) : 1 / 60) : 0);
    renderRace(now);
  }
}

function prefillRoomFromUrl() {
  try {
    const params = new URLSearchParams(window.location.search);
    const code = normalizeCode(params.get('room'));
    if (code.length === 4) {
      els.joinCode.value = code;
      if (window.innerWidth <= 900) {
        setTimeout(() => {
          els.playCard.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }, 250);
      }
    }
  } catch {
    /* abaikan */
  }
}

function init() {
  loadSavedName();
  loadCustomization();
  els.footerYear.textContent = String(new Date().getFullYear());
  syncSoundUI();
  updateHomeButtons();
  prefillRoomFromUrl();

  hero = createHeroDemo(els.heroCanvas);
  raceView = createRaceView();
  raceCtx = els.raceCanvas.getContext('2d');

  bindDomEvents();
  bindSocketEvents();
  requestAnimationFrame(frameLoop);
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init, { once: true });
} else {
  init();
}
