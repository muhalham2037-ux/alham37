// Demo balapan untuk latar belakang halaman beranda.
// Disimulasikan sepenuhnya di klien memakai renderer dan fisika ringan.
import { createRaceView } from './render.js';
import { TEAM_META, BOT_NAMES, DISTANCE, laneOf } from './shared.js';
import { TAU, clamp, hash } from './art.js';

const HORSE_COUNT = 8;
const PREROLL_SECONDS = 2.6;

export function createHeroDemo(canvas) {
  const ctx = canvas.getContext('2d');
  const view = createRaceView();

  let cssW = 0;
  let cssH = 0;
  let dpr = 1;
  let lastNow = 0;
  let renderTime = 0;
  let clock = 0;
  let phase = 'racing';
  let cameraDist = 0;
  let finishOrder = 0;
  let firstFinishAt = null;
  let endingTime = 0;

  const horses = Array.from({ length: HORSE_COUNT }, (_, i) => {
    const team = Math.floor(i / 2);
    const slot = i % 2;
    return {
      id: `demo-${i}`,
      name: BOT_NAMES[i],
      team,
      slot,
      lane: laneOf(team, slot),
      isBot: true,
      dist: 0,
      speed: 0,
      stamina: 100,
      sprinting: false,
      boost: false,
      finished: false,
      place: null,
      dnf: false,
      base: 19.3 + hash(i * 4.3 + 1) * 2.0,
      phaseOff: hash(i * 7.31 + 2) * TAU,
      surgePeriod: 6.2 + hash(i + 13) * 4.8,
      surgeCenter: hash(i * 2.17 + 7) * TAU,
      surgeWidth: 1.0 + hash(i + 5) * 0.55,
    };
  });

  function resetRace() {
    clock = 0;
    phase = 'racing';
    cameraDist = 0;
    finishOrder = 0;
    firstFinishAt = null;
    endingTime = 0;
    for (const h of horses) {
      h.dist = 0;
      h.speed = 0;
      h.finished = false;
      h.place = null;
      h.sprinting = false;
      h.boost = false;
      h.dnf = false;
    }
    view.reset();
  }

  function step(dt) {
    clock += dt;

    if (phase === 'ending') {
      endingTime += dt;
      for (const h of horses) {
        h.sprinting = false;
        h.boost = false;
        h.speed += (0 - h.speed) * Math.min(1, dt * 0.95);
        h.dist += h.speed * dt;
      }
      if (endingTime > 3.1) resetRace();
      return;
    }

    let lead = 0;
    for (const h of horses) if (h.dist > lead) lead = h.dist;

    for (const h of horses) {
      if (h.finished) {
        h.sprinting = false;
        h.boost = false;
        h.speed += (0 - h.speed) * Math.min(1, dt * 1.25);
        h.dist += h.speed * dt;
        continue;
      }

      const wave =
        Math.sin((clock * TAU) / h.surgePeriod + h.surgeCenter) * 0.5 + 0.5;
      const surge = Math.pow(Math.max(0, wave), 7);
      const wobble =
        Math.sin(clock * 0.62 + h.phaseOff) * 0.72 +
        Math.sin(clock * 0.27 + h.phaseOff * 1.9) * 0.45;
      const behind = clamp(lead - h.dist, 0, 40);
      let target = h.base + wobble + surge * 2.2 + clamp(behind * 0.042, 0, 1.15);

      // Kuda paling depan sedikit ditahan agar rombongan tetap seru ditonton.
      if (h.dist >= lead - 0.2) target -= 0.5;

      h.speed += (target - h.speed) * Math.min(1, dt * 2.1);
      h.dist += h.speed * dt;
      h.sprinting = target > 20.55;
      h.boost = surge > 0.58 && h.speed > 15;

      if (h.dist >= DISTANCE) {
        h.finished = true;
        h.place = ++finishOrder;
        h.sprinting = false;
        if (firstFinishAt === null) firstFinishAt = clock;
      }
    }

    const allFinished = finishOrder === HORSE_COUNT;
    if (allFinished || (firstFinishAt !== null && clock - firstFinishAt > 2.6)) {
      phase = 'ending';
      endingTime = 0;
      for (const h of horses) {
        if (!h.finished) {
          finishOrder += 1;
          h.place = finishOrder;
        }
        h.sprinting = false;
        h.boost = false;
      }
    }

    const camTarget = clamp(lead - 5.2, 0, DISTANCE - 5.2);
    cameraDist += (camTarget - cameraDist) * Math.min(1, dt * 2.4);
    if (cameraDist < 0) cameraDist = 0;
  }

  function resize() {
    const rect = canvas.getBoundingClientRect();
    const w = Math.round(rect.width);
    const h = Math.round(rect.height);
    if (w <= 0 || h <= 0) {
      cssW = 0;
      cssH = 0;
      return false;
    }
    const nextDpr = Math.min(window.devicePixelRatio || 1, 2);
    if (w !== cssW || h !== cssH || nextDpr !== dpr) {
      cssW = w;
      cssH = h;
      dpr = nextDpr;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    return true;
  }

  function render(now) {
    const dt = lastNow ? clamp((now - lastNow) / 1000, 0.001, 0.05) : 1 / 60;
    lastNow = now;
    if (!resize()) return;

    step(dt);
    renderTime += dt;

    const frame = {
      time: renderTime,
      dt,
      phase,
      distance: DISTANCE,
      cameraDist,
      localId: null,
      localTeam: null,
      showLabels: false,
      showOtherLabels: false,
      horses,
      teams: [],
    };

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    view.render(ctx, cssW, cssH, frame);
  }

  // Pre-roll singkat supaya hero langsung menampilkan kuda-kuda berlari.
  const prerollSteps = Math.round(PREROLL_SECONDS * 60);
  for (let i = 0; i < prerollSteps; i += 1) step(1 / 60);
  renderTime = PREROLL_SECONDS;

  return { render };
}
