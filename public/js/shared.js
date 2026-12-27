// Konstanta & metadata yang dipakai bersama oleh server dan browser.
// File ini sengaja bebas dari API Node maupun DOM.

export const GAME_TITLE = 'Pacu Kuda';

export const DISTANCE = 900; // meter
export const TEAM_SIZE = 2;
export const MAX_PLAYERS = 8;

export const TEAM_META = [
  {
    id: 0,
    name: 'Kencana',
    fullName: 'Tim Kencana',
    tagline: 'Emas',
    color: '#F5B942',
    dark: '#9A6414',
    light: '#FFE3A1',
    horse: '#B86A32',
    horseMane: '#5C3318',
  },
  {
    id: 1,
    name: 'Samudra',
    fullName: 'Tim Samudra',
    tagline: 'Biru',
    color: '#3E9BE8',
    dark: '#175A95',
    light: '#B5DEFF',
    horse: '#6A4A36',
    horseMane: '#2F211A',
  },
  {
    id: 2,
    name: 'Rimba',
    fullName: 'Tim Rimba',
    tagline: 'Hijau',
    color: '#35B97B',
    dark: '#136847',
    light: '#A5EFC9',
    horse: '#C98A41',
    horseMane: '#6B4520',
  },
  {
    id: 3,
    name: 'Merapi',
    fullName: 'Tim Merapi',
    tagline: 'Merah',
    color: '#F0653D',
    dark: '#93301A',
    light: '#FFC0A8',
    horse: '#45332E',
    horseMane: '#1D1412',
  },
];

export const DIFFICULTY = {
  santai: {
    id: 'santai',
    label: 'Santai',
    description: 'Bot lebih lambat & jarang sprint. Cocok untuk pemanasan.',
    botCap: 0.925,
    botCadence: 3.95,
    botSprintOn: 78,
    botSprintOff: 38,
    botBoostDelay: 1.3,
  },
  seimbang: {
    id: 'seimbang',
    label: 'Seimbang',
    description: 'Bot cukup lincah. Andalkan kerja sama tim untuk menang.',
    botCap: 0.972,
    botCadence: 4.75,
    botSprintOn: 58,
    botSprintOff: 18,
    botBoostDelay: 0.55,
  },
  lincah: {
    id: 'lincah',
    label: 'Lincah',
    description: 'Bot cepat, sprint rapi, dan sigap pakai Serangan Beregu.',
    botCap: 1.008,
    botCadence: 5.5,
    botSprintOn: 44,
    botSprintOff: 6,
    botBoostDelay: 0.22,
  },
};

export const BOT_NAMES = [
  'Kilat', 'Badai', 'Senja', 'Mutiara', 'Guntur', 'Melati', 'Arjuna', 'Dewi',
  'Bagas', 'Sekar', 'Bayu', 'Lestari', 'Raka', 'Kartika', 'Danu', 'Asmara',
  'Bara', 'Wulan', 'Satria', 'Purnama', 'Elang', 'Kenanga', 'Tirta', 'Gempa',
  'Hiu', 'Cendana', 'Angkasa', 'Permata', 'Jaka', 'Srikandi', 'Topan', 'Kirana',
];

export const HORSE_NUMBERS = [1, 2, 3, 4, 5, 6, 7, 8];

export function laneOf(teamId, slot) {
  return teamId * TEAM_SIZE + slot;
}

export function teamColor(teamId) {
  return TEAM_META[teamId]?.color || '#F5B942';
}

export function cleanName(raw, fallback = 'Joki Baru') {
  const text = String(raw ?? '')
    .replace(/[\u0000-\u001f\u007f<>]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 16);
  return text || fallback;
}

export function formatTime(seconds) {
  if (seconds == null || Number.isNaN(seconds)) return '--:--';
  const s = Math.max(0, Number(seconds));
  const minutes = Math.floor(s / 60);
  const secs = Math.floor(s % 60);
  const tenths = Math.floor((s * 10) % 10);
  return `${String(minutes).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${tenths}`;
}

export function ordinalId(n) {
  return `#${n}`;
}
