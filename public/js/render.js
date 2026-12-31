// Renderer lintasan balap kuda: langit senja, pegunungan, pohon kelapa,
// lintasan rumput 8 jalur, kuda + joki, partikel, dan konfeti.
import { TEAM_META } from './shared.js';
import {
  TAU,
  clamp,
  lerp,
  hash,
  withAlpha,
  shade,
  drawHorseSprite,
  drawPalm,
} from './art.js';

const FONT_UI = '"Plus Jakarta Sans", system-ui, -apple-system, sans-serif';
const FONT_DISPLAY = '"Bebas Neue", "Arial Narrow", sans-serif';

export function getRaceLayout(W, H) {
  const skyH = clamp(H * 0.19, 74, 152);
  const avail = Math.max(120, H - skyH - 6);
  const laneH = Math.min(78, Math.max(20, avail / 8));
  const trackH = laneH * 8;
  const leftover = Math.max(0, H - skyH - trackH);
  const trackTop = skyH + leftover * 0.22;
  const ppm = clamp(W / 62, 7.4, 20);
  return {
    W,
    H,
    skyH,
    laneH,
    trackH,
    trackTop,
    trackBottom: trackTop + trackH,
    ppm,
  };
}

function rr(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

// ---------- Latar belakang ----------
function drawSky(ctx, L, frame) {
  const { W, skyH, trackTop } = L;
  const time = frame.time;
  const grad = ctx.createLinearGradient(0, 0, 0, trackTop + 20);
  grad.addColorStop(0, '#142f4d');
  grad.addColorStop(0.32, '#4b3f6f');
  grad.addColorStop(0.58, '#b8586a');
  grad.addColorStop(0.78, '#ef8557');
  grad.addColorStop(1, '#ffcd7c');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, trackTop + 30);

  // Matahari senja
  const sunX = W * 0.74;
  const sunY = skyH * 0.58;
  const sunR = Math.max(24, skyH * 0.24);
  const glow = ctx.createRadialGradient(sunX, sunY, sunR * 0.2, sunX, sunY, sunR * 5.2);
  glow.addColorStop(0, 'rgba(255,224,148,0.62)');
  glow.addColorStop(0.32, 'rgba(255,166,96,0.28)');
  glow.addColorStop(1, 'rgba(255,140,90,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, trackTop + 40);

  const sunGrad = ctx.createLinearGradient(0, sunY - sunR, 0, sunY + sunR);
  sunGrad.addColorStop(0, '#fff4c9');
  sunGrad.addColorStop(0.55, '#ffd27a');
  sunGrad.addColorStop(1, '#ff9c58');
  ctx.fillStyle = sunGrad;
  ctx.beginPath();
  ctx.arc(sunX, sunY, sunR, 0, TAU);
  ctx.fill();

  // Awan lembut
  const span = W + 340;
  for (let i = 0; i < 6; i += 1) {
    const speed = 3 + i * 0.8;
    let cx = (i * (span / 5.2) + time * speed) % span;
    if (cx < 0) cx += span;
    cx -= 170;
    const cy = skyH * (0.14 + hash(i * 3.1 + 2) * 0.34);
    const sc = skyH * (0.028 + hash(i * 5.7 + 4) * 0.026);
    const alpha = 0.12 + hash(i + 9) * 0.12;
    ctx.fillStyle = `rgba(255, 228, 205, ${alpha})`;
    ctx.beginPath();
    ctx.ellipse(cx, cy, sc * 4.6, sc * 1.5, 0, 0, TAU);
    ctx.ellipse(cx - sc * 2.2, cy + sc * 0.4, sc * 2.6, sc * 1.15, 0, 0, TAU);
    ctx.ellipse(cx + sc * 1.2, cy - sc * 0.6, sc * 2.8, sc * 1.5, 0, 0, TAU);
    ctx.ellipse(cx + sc * 3.0, cy + sc * 0.3, sc * 2.2, sc, 0, 0, TAU);
    ctx.fill();
  }

  // Burung kecil
  ctx.strokeStyle = 'rgba(30, 36, 56, 0.45)';
  ctx.lineWidth = 1.4;
  ctx.lineCap = 'round';
  for (let i = 0; i < 4; i += 1) {
    const bx = ((i * 173 + time * (6 + i * 2.2) + 90) % (W + 120)) - 60;
    const by = skyH * (0.2 + i * 0.06) + Math.sin(time * 1.1 + i) * 4;
    const wing = 4 + (i % 2) * 1.6;
    ctx.beginPath();
    ctx.moveTo(bx - wing, by);
    ctx.quadraticCurveTo(bx - wing * 0.4, by - wing * 0.65, bx, by);
    ctx.quadraticCurveTo(bx + wing * 0.4, by - wing * 0.65, bx + wing, by);
    ctx.stroke();
  }
}

function drawRidge(ctx, x, off, seed, freq, amp) {
  const h =
    0.48 +
    0.3 * Math.sin((x + off) * freq + seed) +
    0.15 * Math.sin((x + off) * freq * 2.37 + seed * 2.1) +
    0.07 * Math.sin((x + off) * freq * 5.1 + seed * 0.7);
  return clamp(h, 0, 1.1) * amp;
}

function mountainLayer(ctx, L, camPx, opts) {
  const { W, trackTop } = L;
  const { amp, color, parallax, seed, freq, baseLift = 0 } = opts;
  const yBase = trackTop + 6 + baseLift;
  const off = camPx * parallax;
  ctx.beginPath();
  ctx.moveTo(-4, yBase + 40);
  for (let x = -4; x <= W + 14; x += 10) {
    ctx.lineTo(x, yBase - drawRidge(ctx, x, off, seed, freq, amp));
  }
  ctx.lineTo(W + 14, yBase + 40);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
}

function drawPalmLayer(ctx, L, camPx, frame, opts) {
  const { W, trackTop } = L;
  const { spacing, parallax, color, hMin, hMax, seed } = opts;
  const total = camPx * parallax;
  const off = total % spacing;
  const baseIdx = Math.floor(total / spacing);
  const count = Math.ceil(W / spacing) + 3;
  for (let i = -2; i < count; i += 1) {
    const key = baseIdx + i;
    const r = hash(key * 3.71 + seed);
    if (r < 0.26) continue;
    const x = i * spacing - off + hash(key * 7.13 + seed) * spacing * 0.5;
    if (x < -70 || x > W + 70) continue;
    const h = hMin + hash(key * 1.95 + seed * 2) * (hMax - hMin);
    const sway = Math.sin(frame.time * 0.8 + key * 1.3) * h * 0.02;
    drawPalm(ctx, x, trackTop + 5, h, color, sway);
  }
}

function drawBackdrop(ctx, L, frame, camPx, anchorPx) {
  const { W, trackTop, skyH } = L;
  drawSky(ctx, L, frame);

  // Pegunungan berlapis
  mountainLayer(ctx, L, camPx, {
    amp: skyH * 0.36,
    color: '#7a4a6b',
    parallax: 0.08,
    seed: 1.3,
    freq: 0.0042,
  });
  mountainLayer(ctx, L, camPx, {
    amp: skyH * 0.28,
    color: '#4d4566',
    parallax: 0.15,
    seed: 4.2,
    freq: 0.0056,
  });
  mountainLayer(ctx, L, camPx, {
    amp: skyH * 0.17,
    color: '#244a44',
    parallax: 0.26,
    seed: 7.4,
    freq: 0.0082,
  });

  // Kabut hangat di kaki gunung
  const mist = ctx.createLinearGradient(0, trackTop - skyH * 0.34, 0, trackTop + 6);
  mist.addColorStop(0, 'rgba(255, 186, 120, 0)');
  mist.addColorStop(0.7, 'rgba(255, 178, 112, 0.24)');
  mist.addColorStop(1, 'rgba(255, 190, 125, 0.08)');
  ctx.fillStyle = mist;
  ctx.fillRect(0, trackTop - skyH * 0.34, W, skyH * 0.34 + 10);

  // Pohon kelapa jauh & dekat
  drawPalmLayer(ctx, L, camPx, frame, {
    spacing: Math.max(96, W * 0.09),
    parallax: 0.22,
    color: 'rgba(30, 62, 55, 0.84)',
    hMin: skyH * 0.38,
    hMax: skyH * 0.62,
    seed: 11,
  });
  drawPalmLayer(ctx, L, camPx, frame, {
    spacing: Math.max(140, W * 0.135),
    parallax: 0.4,
    color: '#163b34',
    hMin: skyH * 0.55,
    hMax: skyH * 0.92,
    seed: 29,
  });

  // Cakrawala hangat tipis
  const line = ctx.createLinearGradient(0, trackTop - 16, 0, trackTop + 8);
  line.addColorStop(0, 'rgba(255, 205, 135, 0)');
  line.addColorStop(0.75, 'rgba(255, 205, 135, 0.34)');
  line.addColorStop(1, 'rgba(255, 205, 135, 0)');
  ctx.fillStyle = line;
  ctx.fillRect(0, trackTop - 16, W, 24);
}

// ---------- Lintasan ----------
function laneBaseY(L, lane) {
  return L.trackTop + (lane + 0.96) * L.laneH;
}

function worldToX(L, anchorPx, cameraDist, dist) {
  return anchorPx + (dist - cameraDist) * L.ppm;
}

function drawTrack(ctx, L, frame, camPx, anchorPx, localLane) {
  const { W, laneH, trackTop, trackBottom, ppm } = L;
  const camDist = frame.cameraDist;

  // Dasar lintasan
  const base = ctx.createLinearGradient(0, trackTop, 0, trackBottom);
  base.addColorStop(0, '#2d7b53');
  base.addColorStop(1, '#256845');
  ctx.fillStyle = base;
  ctx.fillRect(0, trackTop, W, trackBottom - trackTop);

  // Jalur bergaris & sorotan tim
  for (let lane = 0; lane < 8; lane += 1) {
    const y = trackTop + lane * laneH;
    ctx.fillStyle = lane % 2 === 0 ? 'rgba(255,255,255,0.028)' : 'rgba(0,0,0,0.035)';
    ctx.fillRect(0, y, W, laneH);

    // pita warna tim di sisi kiri
    const team = TEAM_META[Math.floor(lane / 2)];
    ctx.fillStyle = withAlpha(team.color, 0.85);
    ctx.fillRect(0, y + 1, 4, laneH - 2);
  }

  // Pola potong rumput mengikuti dunia
  const leftM = camDist - anchorPx / ppm;
  const rightM = camDist + (W - anchorPx) / ppm;
  const stripeW = 6;
  for (let m = Math.floor(leftM / stripeW) * stripeW; m <= rightM + stripeW; m += stripeW) {
    const idx = Math.round(m / stripeW);
    if (idx % 2 !== 0) continue;
    const x = anchorPx + (m - camDist) * ppm;
    ctx.fillStyle = 'rgba(255,255,255,0.032)';
    ctx.fillRect(x, trackTop, stripeW * ppm, trackBottom - trackTop);
  }

  // Sorotan jalur pemain
  if (Number.isInteger(localLane)) {
    const y = trackTop + localLane * laneH;
    const team = TEAM_META[Math.floor(localLane / 2)];
    const hg = ctx.createLinearGradient(0, y, W, y);
    hg.addColorStop(0, withAlpha(team.color, 0.02));
    hg.addColorStop(0.3, 'rgba(255,222,140,0.13)');
    hg.addColorStop(1, 'rgba(255,222,140,0.05)');
    ctx.fillStyle = hg;
    ctx.fillRect(0, y, W, laneH);
    ctx.strokeStyle = 'rgba(255,224,150,0.55)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, y + 1);
    ctx.lineTo(W, y + 1);
    ctx.moveTo(0, y + laneH - 1);
    ctx.lineTo(W, y + laneH - 1);
    ctx.stroke();
  }

  // Garis pemisah jalur
  for (let i = 0; i <= 8; i += 1) {
    const y = trackTop + i * laneH;
    ctx.strokeStyle = i === 0 || i === 8 ? 'rgba(255,255,255,0.28)' : 'rgba(255,255,255,0.16)';
    ctx.lineWidth = i === 0 || i === 8 ? 1.6 : 1;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(W, y);
    ctx.stroke();
  }

  // Penanda jarak tiap 100 m
  ctx.save();
  for (let m = 100; m < frame.distance; m += 100) {
    const x = worldToX(L, anchorPx, camDist, m);
    if (x < -60 || x > W + 60) continue;
    ctx.strokeStyle = 'rgba(255,255,255,0.2)';
    ctx.lineWidth = 1.4;
    ctx.setLineDash([6, 8]);
    ctx.beginPath();
    ctx.moveTo(x, trackTop);
    ctx.lineTo(x, trackBottom);
    ctx.stroke();
  }
  ctx.restore();

  // Cahaya hangat dari kanan + bayangan dingin dari kiri
  const warm = ctx.createLinearGradient(0, 0, W, 0);
  warm.addColorStop(0, 'rgba(8, 32, 28, 0.24)');
  warm.addColorStop(0.35, 'rgba(8, 32, 28, 0)');
  warm.addColorStop(0.72, 'rgba(255, 183, 98, 0.04)');
  warm.addColorStop(1, 'rgba(255, 183, 98, 0.14)');
  ctx.fillStyle = warm;
  ctx.fillRect(0, trackTop, W, trackBottom - trackTop);

  // Garis start
  const startX = worldToX(L, anchorPx, camDist, 0);
  if (startX > -40 && startX < W + 40) {
    ctx.fillStyle = 'rgba(255,248,232,0.75)';
    ctx.fillRect(startX - 3, trackTop, 6, trackBottom - trackTop);
    ctx.fillStyle = 'rgba(12,34,28,0.35)';
    for (let r = 0; r < 8; r += 1) {
      ctx.fillRect(startX - 3, trackTop + r * (laneH / 2) + (r % 2 ? 0 : laneH / 4), 6, laneH / 4);
    }
  }

  // Garis finis kotak-kotak
  const finishX = worldToX(L, anchorPx, camDist, frame.distance);
  if (finishX > -60 && finishX < W + 60) {
    ctx.fillStyle = 'rgba(8, 22, 18, 0.35)';
    ctx.fillRect(finishX - 15, trackTop, 30, trackBottom - trackTop);
    const cell = Math.max(6, Math.min(10, laneH / 7));
    const cols = 2;
    const rows = Math.ceil((trackBottom - trackTop) / cell);
    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        ctx.fillStyle = (r + c) % 2 === 0 ? '#fff7e6' : '#14201c';
        ctx.fillRect(
          finishX - cell + c * cell,
          trackTop + r * cell,
          cell,
          Math.min(cell, trackBottom - (trackTop + r * cell)),
        );
      }
    }
    if (frame.phase === 'ending' || frame.phase === 'ended') {
      ctx.save();
      ctx.globalAlpha = 0.32 + Math.sin(frame.time * 8) * 0.12;
      ctx.fillStyle = '#ffe7a8';
      ctx.fillRect(finishX - 24, trackTop, 48, trackBottom - trackTop);
      ctx.restore();
    }
  }

  // Rumput depan di bawah lintasan
  if (trackBottom < L.H) {
    const fg = ctx.createLinearGradient(0, trackBottom, 0, L.H);
    fg.addColorStop(0, '#174533');
    fg.addColorStop(1, '#0a231b');
    ctx.fillStyle = fg;
    ctx.fillRect(0, trackBottom, W, L.H - trackBottom);
    // Siluet rumput
    ctx.fillStyle = 'rgba(8, 28, 22, 0.75)';
    const baseY = trackBottom + 3;
    const step = Math.max(18, W / 44);
    for (let x = 0; x < W + step; x += step) {
      const key = Math.floor((x + camPx * 0.6) / step);
      const hgt = 5 + hash(key * 2.3) * Math.min(16, L.H - trackBottom) * 0.7;
      ctx.beginPath();
      ctx.moveTo(x - step * 0.32, baseY);
      ctx.quadraticCurveTo(x - step * 0.1, baseY - hgt * 0.8, x + step * 0.08, baseY - hgt);
      ctx.quadraticCurveTo(x + step * 0.12, baseY - hgt * 0.4, x + step * 0.36, baseY);
      ctx.closePath();
      ctx.fill();
    }
  }
}

function drawRail(ctx, L, frame, camPx, anchorPx) {
  const { W, trackTop, ppm } = L;
  const camDist = frame.cameraDist;
  const leftM = camDist - anchorPx / ppm;
  const rightM = camDist + (W - anchorPx) / ppm;
  const postEvery = 10;

  // Bunting & tali antar tiang
  const startM = Math.floor(leftM / postEvery) * postEvery;
  for (let m = startM; m < rightM + postEvery; m += postEvery) {
    const x0 = worldToX(L, anchorPx, camDist, m);
    const x1 = worldToX(L, anchorPx, camDist, m + postEvery);
    if (x1 < -30 || x0 > W + 30) continue;
    const top = trackTop - 32;
    const gap = x1 - x0;
    const count = clamp(Math.round(gap / 34), 2, 6);
    const sag = 6 + count * 0.8;
    // tali
    ctx.strokeStyle = 'rgba(18, 38, 32, 0.55)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(x0, top);
    ctx.quadraticCurveTo((x0 + x1) / 2, top + sag * 2, x1, top);
    ctx.stroke();
    // bendera
    for (let j = 0; j < count; j += 1) {
      const u = (j + 0.5) / count;
      const fx = lerp(x0, x1, u);
      const fy = top + sag * 2 * 2 * u * (1 - u) * 0.5 + sag * 2 * 0.0;
      // rumus kuadratik Bezier (titik kontrol di tengah + sag*2)
      const cy = top + sag * 2;
      const flagY = (1 - u) * (1 - u) * top + 2 * (1 - u) * u * cy + u * u * top;
      const teamIndex = (((Math.round(m / postEvery) * 3 + j) % 4) + 4) % 4;
      const team = TEAM_META[teamIndex];
      const flip = Math.sin(frame.time * 3.2 + m * 0.7 + j) * 1.4;
      ctx.fillStyle = withAlpha(team.color, 0.95);
      ctx.beginPath();
      ctx.moveTo(fx - 6, flagY);
      ctx.lineTo(fx + 6, flagY);
      ctx.lineTo(fx + flip, flagY + 12);
      ctx.closePath();
      ctx.fill();
    }
  }

  // Tiang pagar
  for (let m = startM; m < rightM + postEvery; m += postEvery) {
    const x = worldToX(L, anchorPx, camDist, m);
    if (x < -12 || x > W + 12) continue;
    ctx.fillStyle = 'rgba(6, 24, 18, 0.35)';
    ctx.fillRect(x + 2, trackTop - 20, 5, 23);
    ctx.fillStyle = '#f2dfbb';
    ctx.fillRect(x - 2, trackTop - 22, 5, 24);
    ctx.fillStyle = '#c8ad82';
    ctx.fillRect(x + 1, trackTop - 22, 2, 24);
    ctx.fillStyle = '#ffe8be';
    rr(ctx, x - 3.5, trackTop - 26, 8, 5, 2);
    ctx.fill();
  }

  // Palang pagar
  ctx.fillStyle = '#ead3a9';
  ctx.fillRect(0, trackTop - 17, W, 4);
  ctx.fillStyle = 'rgba(120, 88, 48, 0.5)';
  ctx.fillRect(0, trackTop - 14, W, 1.4);
  ctx.fillStyle = '#f6e5c4';
  ctx.fillRect(0, trackTop - 8, W, 3);
  ctx.fillStyle = 'rgba(8, 28, 22, 0.25)';
  ctx.fillRect(0, trackTop - 5, W, 2);
}

function drawSign(ctx, x, trackTop, label, accent, W, sub = '') {
  const width = label === 'FINISH' ? 126 : 92;
  const height = 30;
  const y = trackTop - 66;
  if (x < -width || x > W + width) return;
  // tiang
  ctx.fillStyle = '#e8c67e';
  ctx.fillRect(x - width / 2 + 9, y + height, 5, trackTop - (y + height) - 8);
  ctx.fillRect(x + width / 2 - 14, y + height, 5, trackTop - (y + height) - 8);
  // papan
  ctx.fillStyle = '#0e2a22';
  rr(ctx, x - width / 2, y, width, height, 8);
  ctx.fill();
  ctx.strokeStyle = accent;
  ctx.lineWidth = 2;
  rr(ctx, x - width / 2, y, width, height, 8);
  ctx.stroke();
  // bendera kecil
  ctx.fillStyle = accent;
  ctx.beginPath();
  ctx.moveTo(x - width / 2 + 4, y - 8);
  ctx.lineTo(x - width / 2 + 24, y - 8);
  ctx.lineTo(x - width / 2 + 18, y - 1);
  ctx.lineTo(x - width / 2 + 24, y + 4);
  ctx.lineTo(x - width / 2 + 4, y + 4);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#fff7e6';
  ctx.font = `400 ${label === 'FINISH' ? 23 : 19}px ${FONT_DISPLAY}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, x + (sub ? -2 : 0), y + height / 2 + 1.5);
}

function drawRailSigns(ctx, L, frame, anchorPx) {
  const { W, trackTop } = L;
  const camDist = frame.cameraDist;
  for (let m = 100; m < frame.distance; m += 100) {
    const x = worldToX(L, anchorPx, camDist, m);
    if (x < -60 || x > W + 60) continue;
    const label = `${m} m`;
    ctx.font = `700 10px ${FONT_UI}`;
    const tw = ctx.measureText(label).width;
    ctx.fillStyle = 'rgba(10, 34, 28, 0.78)';
    rr(ctx, x - tw / 2 - 8, trackTop - 47, tw + 16, 19, 8);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 226, 160, 0.35)';
    ctx.lineWidth = 1;
    rr(ctx, x - tw / 2 - 8, trackTop - 47, tw + 16, 19, 8);
    ctx.stroke();
    ctx.fillStyle = '#ffe9bb';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, x, trackTop - 37.5);
  }

  const startX = worldToX(L, anchorPx, camDist, 0);
  if (startX > -90 && startX < W + 90) {
    drawSign(ctx, startX, trackTop, 'START', '#f4e2be', W);
  }
  const finishX = worldToX(L, anchorPx, camDist, frame.distance);
  if (finishX > -120 && finishX < W + 120) {
    drawSign(ctx, finishX, trackTop, 'FINISH', '#ffd46e', W);
    // piala kecil di atas papan
    const y = trackTop - 66;
    ctx.fillStyle = '#ffd46e';
    ctx.beginPath();
    ctx.moveTo(finishX + 46, y - 12);
    ctx.lineTo(finishX + 62, y - 12);
    ctx.quadraticCurveTo(finishX + 62, y - 2, finishX + 54, y - 1);
    ctx.quadraticCurveTo(finishX + 46, y - 2, finishX + 46, y - 12);
    ctx.closePath();
    ctx.fill();
    ctx.fillRect(finishX + 51.5, y - 1, 5, 5);
    ctx.fillRect(finishX + 47, y + 4, 14, 3);
  }
}

// ---------- Partikel ----------
function createParticles() {
  return { dust: [], sparks: [], confetti: [], confettiSpawned: false };
}

function updateParticles(parts, frame, L, dt) {
  const { dust, sparks, confetti } = parts;

  for (let i = dust.length - 1; i >= 0; i -= 1) {
    const p = dust[i];
    p.life -= dt;
    if (p.life <= 0) {
      dust.splice(i, 1);
      continue;
    }
    p.worldDist += p.vx * dt;
    p.yOff += p.vy * dt;
    p.vy += 38 * dt;
    p.size += p.grow * dt;
  }

  for (let i = sparks.length - 1; i >= 0; i -= 1) {
    const p = sparks[i];
    p.life -= dt;
    if (p.life <= 0) {
      sparks.splice(i, 1);
      continue;
    }
    p.xOff += p.vx * dt;
    p.yOff += p.vy * dt;
    p.vy += 90 * dt;
  }

  for (let i = confetti.length - 1; i >= 0; i -= 1) {
    const p = confetti[i];
    p.life -= dt;
    if (p.life <= 0) {
      confetti.splice(i, 1);
      continue;
    }
    p.x += p.vx * dt + Math.sin(p.life * 5 + p.seed) * 24 * dt;
    p.y += p.vy * dt;
    p.vy += 130 * dt;
    p.rot += p.vr * dt;
  }

  if ((frame.phase === 'ending' || frame.phase === 'ended') && !parts.confettiSpawned) {
    parts.confettiSpawned = true;
    const colors = ['#FFD46E', '#F0653D', '#3E9BE8', '#35B97B', '#FFF7E8', '#FF9BC2'];
    const count = L.W < 640 ? 80 : 140;
    for (let i = 0; i < count; i += 1) {
      confetti.push({
        x: Math.random() * L.W,
        y: -20 - Math.random() * L.H * 0.6,
        vx: (Math.random() - 0.5) * 90,
        vy: 80 + Math.random() * 190,
        rot: Math.random() * TAU,
        vr: (Math.random() - 0.5) * 9,
        w: 6 + Math.random() * 6,
        h: 9 + Math.random() * 8,
        color: colors[i % colors.length],
        life: 4.5 + Math.random() * 2.5,
        maxLife: 6.5,
        seed: Math.random() * 10,
        shape: i % 4 === 0 ? 'circle' : 'rect',
      });
    }
  }
}

function drawDust(ctx, parts, L, frame, anchorPx) {
  for (const p of parts.dust) {
    const x = worldToX(L, anchorPx, frame.cameraDist, p.worldDist);
    if (x < -40 || x > L.W + 40) continue;
    const y = laneBaseY(L, p.lane) + p.yOff;
    const alpha = clamp(p.life / p.maxLife, 0, 1) * p.alpha;
    ctx.fillStyle = `rgba(242, 220, 175, ${alpha})`;
    ctx.beginPath();
    ctx.arc(x, y, p.size, 0, TAU);
    ctx.fill();
  }
}

function drawSparks(ctx, parts, L, frame, anchorPx) {
  ctx.save();
  for (const p of parts.sparks) {
    const x = worldToX(L, anchorPx, frame.cameraDist, p.worldDist) + p.xOff;
    if (x < -30 || x > L.W + 30) continue;
    const y = laneBaseY(L, p.lane) + p.yOff;
    const k = clamp(p.life / p.maxLife, 0, 1);
    ctx.globalAlpha = k;
    ctx.fillStyle = p.color;
    ctx.beginPath();
    if (p.star) {
      const r = p.size * (0.7 + k * 0.5);
      ctx.moveTo(x, y - r * 1.6);
      ctx.lineTo(x + r * 0.5, y - r * 0.4);
      ctx.lineTo(x + r * 1.7, y);
      ctx.lineTo(x + r * 0.5, y + r * 0.4);
      ctx.lineTo(x, y + r * 1.6);
      ctx.lineTo(x - r * 0.5, y + r * 0.4);
      ctx.lineTo(x - r * 1.7, y);
      ctx.lineTo(x - r * 0.5, y - r * 0.4);
      ctx.closePath();
    } else {
      ctx.arc(x, y, p.size * (0.4 + k * 0.7), 0, TAU);
    }
    ctx.fill();
  }
  ctx.restore();
}

function drawConfetti(ctx, parts) {
  ctx.save();
  for (const p of parts.confetti) {
    if (p.y > ctx.canvas.height + 30) continue;
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.rot);
    ctx.globalAlpha = clamp(p.life / 1.2, 0, 1);
    ctx.fillStyle = p.color;
    if (p.shape === 'circle') {
      ctx.beginPath();
      ctx.arc(0, 0, p.w * 0.45, 0, TAU);
      ctx.fill();
    } else {
      ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h * (0.35 + Math.abs(Math.sin(p.rot * 0.7)) * 0.65));
    }
    ctx.restore();
  }
  ctx.restore();
}

// ---------- Kuda ----------
function drawSpeedLines(ctx, L, frame, x, baseY, horse, team) {
  // Garis kecepatan saat sprint / boost
  if (!horse.boost && !horse.sprinting) return;
  const strength = horse.boost ? 1 : 0.72;
  const count = 6;
  ctx.save();
  ctx.lineCap = 'round';
  for (let k = 0; k < count; k += 1) {
    const frac = (frame.time * (1.9 + k * 0.13) + hash(k * 3.7 + horse.lane) + k * 0.17) % 1;
    const lx = x - L.laneH * 0.52 - frac * L.laneH * 1.55;
    const ly = baseY - L.laneH * (0.16 + hash(k * 5.3 + horse.lane * 1.7) * 0.72);
    const len = L.laneH * (0.32 + hash(k * 2.1 + 4) * 0.45);
    const alpha = (1 - frac) * strength;
    ctx.strokeStyle = horse.boost
      ? withAlpha(team.light, alpha * 0.78)
      : `rgba(255, 249, 232, ${alpha * 0.42})`;
    ctx.lineWidth = horse.boost ? 2.4 : 1.8;
    ctx.beginPath();
    ctx.moveTo(lx, ly);
    ctx.lineTo(lx - len, ly);
    ctx.stroke();
  }
  ctx.restore();
}

function drawBoostAura(ctx, L, frame, x, baseY, horse, team) {
  if (!horse.boost) return;
  const lh = L.laneH;
  const cy = baseY - lh * 0.5;
  const glow = ctx.createRadialGradient(x, cy, 2, x, cy, lh * 1.35);
  glow.addColorStop(0, withAlpha(team.light, 0.4));
  glow.addColorStop(0.5, withAlpha(team.color, 0.22));
  glow.addColorStop(1, withAlpha(team.color, 0));
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.ellipse(x, cy, lh * 1.75, lh * 0.95, 0, 0, TAU);
  ctx.fill();

  ctx.save();
  ctx.lineCap = 'round';
  for (let k = 0; k < 3; k += 1) {
    const y0 = cy + (k - 1) * lh * 0.27;
    const wave = Math.sin(frame.time * 15 + k * 1.7);
    ctx.strokeStyle = withAlpha(k === 1 ? team.light : team.color, 0.5 - k * 0.09);
    ctx.lineWidth = 3.8 - k * 0.8;
    ctx.beginPath();
    ctx.moveTo(x - lh * 0.2, y0);
    ctx.bezierCurveTo(
      x - lh * 0.85,
      y0 + wave * lh * 0.11,
      x - lh * 1.35,
      y0 - wave * lh * 0.12,
      x - lh * (1.85 + k * 0.12),
      y0 + wave * lh * 0.06,
    );
    ctx.stroke();
  }
  ctx.restore();
}

function drawTag(ctx, W, x, y, text, style) {
  ctx.save();
  ctx.font = style.font || `700 11px ${FONT_UI}`;
  const padX = style.padX ?? 8;
  const tw = ctx.measureText(text).width;
  const h = style.height ?? 20;
  const w = tw + padX * 2 + (style.dot ? 12 : 0);
  const bx = clamp(x - w / 2, 5, Math.max(5, W - w - 5));
  const by = y - h / 2;

  if (style.shadow) {
    ctx.fillStyle = 'rgba(4, 18, 14, 0.35)';
    rr(ctx, bx, by + 2, w, h, h / 2);
    ctx.fill();
  }
  ctx.fillStyle = style.bg;
  rr(ctx, bx, by, w, h, h / 2);
  ctx.fill();
  if (style.border) {
    ctx.strokeStyle = style.border;
    ctx.lineWidth = style.borderWidth || 1.4;
    rr(ctx, bx + 0.6, by + 0.6, w - 1.2, h - 1.2, (h - 1.2) / 2);
    ctx.stroke();
  }
  let tx = bx + padX;
  if (style.dot) {
    ctx.fillStyle = style.dot;
    ctx.beginPath();
    ctx.arc(bx + padX + 1, y, 3, 0, TAU);
    ctx.fill();
    tx += 11;
  }
  ctx.fillStyle = style.fg || '#fff7e8';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, tx, y + 0.6);
  ctx.restore();
  return { x: bx, w, y: by, h };
}

function updateAnims(view, L, frame, dt) {
  const { anims, parts } = view;
  const result = [];
  frame.horses.forEach((h, idx) => {
    let a = anims.get(h.id);
    if (!a) {
      a = {
        phase: hash(idx * 7.3 + h.lane * 2.1 + 1) * TAU,
        dustAcc: Math.random(),
        sparkAcc: Math.random(),
        dustIdle: Math.random(),
      };
      anims.set(h.id, a);
    }
    const speed = h.speed || 0;
    const moving = speed > 0.4;
    if (moving) a.phase += dt * (5.6 + speed * 0.36);

    // Emisi debu
    if (moving && frame.phase !== 'countdown') {
      const rate = speed * 0.75 * (h.boost ? 1.7 : 1);
      a.dustAcc += rate * dt;
      while (a.dustAcc >= 1 && parts.dust.length < 280) {
        a.dustAcc -= 1;
        const jitter = (Math.random() - 0.5) * 0.5;
        parts.dust.push({
          worldDist: h.dist - 0.6 - Math.random() * 1.4,
          lane: h.lane + (Math.random() - 0.5) * 0.16,
          yOff: -L.laneH * (0.04 + Math.random() * 0.06),
          vx: -0.6 - Math.random() * 2.6,
          vy: -L.laneH * (0.08 + Math.random() * 0.26),
          size: L.laneH * (0.055 + Math.random() * 0.06),
          grow: L.laneH * 0.24,
          life: 0.45 + Math.random() * 0.4,
          maxLife: 0.85,
          alpha: 0.2 + Math.random() * 0.14 + jitter * 0.1,
        });
      }
      a.dustAcc = Math.min(a.dustAcc, 3);
    }

    // Percikan api saat Serangan Beregu
    if (h.boost && speed > 6) {
      a.sparkAcc += 24 * dt;
      const team = TEAM_META[h.team] || TEAM_META[0];
      while (a.sparkAcc >= 1 && parts.sparks.length < 200) {
        a.sparkAcc -= 1;
        const colors = [team.light, team.color, '#FFF3C4'];
        parts.sparks.push({
          worldDist: h.dist + (Math.random() - 0.5) * 1.6,
          lane: h.lane,
          xOff: (Math.random() - 0.3) * L.laneH * 0.9,
          yOff: -L.laneH * (0.2 + Math.random() * 0.75),
          vx: -30 - Math.random() * 85,
          vy: -18 - Math.random() * 58,
          size: 1.8 + Math.random() * 2.8,
          color: colors[Math.floor(Math.random() * colors.length)],
          life: 0.35 + Math.random() * 0.35,
          maxLife: 0.7,
          star: Math.random() < 0.35,
        });
      }
      a.sparkAcc = Math.min(a.sparkAcc, 4);
    }

    const x = worldToX(L, frame.anchorPx, frame.cameraDist, h.dist);
    const baseY = laneBaseY(L, h.lane);
    const s = (L.laneH * 1.03) / 98;
    result.push({ h, a, x, baseY, s, idx, moving, speed });
  });
  return result;
}

function drawHorses(ctx, L, frame, view, drawn, manager) {
  const { W, laneH } = L;
  const ordered = [...drawn].sort((a, b) => a.h.lane - b.h.lane);

  // Gambar kuda + efek kecepatan
  for (const item of ordered) {
    const { h, a, x, baseY, s, moving, speed } = item;
    if (x < -170 || x > W + 180) continue;
    const team = TEAM_META[h.team] || TEAM_META[0];
    const custom = h.customization || {};
    const number = h.lane + 1;
    const g = moving ? clamp(speed / 15, 0, 1.16) : 0;

    // Bayangan ekstra lembut di jalur
    drawSpeedLines(ctx, L, frame, x, baseY, h, team);
    drawBoostAura(ctx, L, frame, x, baseY, h, team);

    ctx.save();
    ctx.translate(x, baseY);
    ctx.scale(s, s);
    drawHorseSprite(ctx, {
      phase: a.phase,
      gallop: g,
      coat: custom.coat || team.horse,
      mane: custom.mane || team.horseMane,
      teamColor: team.color,
      teamDark: team.dark,
      teamLight: team.light,
      riderColor: custom.shirt || team.color,
      riderDark: custom.shirt ? shade(custom.shirt, -0.35) : team.dark,
      number,
      time: frame.time,
      idle: frame.time + item.idx * 1.7,
    });
    ctx.restore();
  }

  // Label nama di atas kuda
  const labels = [];
  for (const item of ordered) {
    const { h, x, baseY, s } = item;
    if (x < -100 || x > W + 100) continue;
    if (frame.showLabels === false) continue;
    const isLocal = h.id === frame.localId;
    const isPartner = !isLocal && frame.localTeam != null && h.team === frame.localTeam;
    if (!isLocal && !isPartner && frame.showOtherLabels === false) continue;
    const team = TEAM_META[h.team] || TEAM_META[0];
    const y = baseY - 102 * s - 4;
    labels.push({ h, x, y, isLocal, isPartner, team });
  }
  labels.sort((a, b) => Number(a.isLocal) - Number(b.isLocal));
  for (const lb of labels) {
    const { h, x, y, isLocal, isPartner, team } = lb;
    const maxName = W < 520 ? 8 : 12;
    const name = String(h.name).length > maxName ? `${String(h.name).slice(0, maxName - 1)}…` : h.name;
    if (isLocal) {
      const bob = Math.sin(frame.time * 4.4) * 2;
      drawTag(ctx, W, x, y + bob, `KAMU · ${name}`, {
        bg: '#FFD46E',
        fg: '#17251f',
        border: '#fff3cf',
        borderWidth: 1.6,
        height: 22,
        padX: 9,
        shadow: true,
        font: `800 ${W < 520 ? 10 : 11.5}px ${FONT_UI}`,
      });
      // segitiga penunjuk
      const px = x;
      const py = y + bob + 13;
      ctx.fillStyle = '#FFD46E';
      ctx.beginPath();
      ctx.moveTo(px - 6, py - 1);
      ctx.lineTo(px + 6, py - 1);
      ctx.lineTo(px, py + 7);
      ctx.closePath();
      ctx.fill();
    } else if (isPartner) {
      drawTag(ctx, W, x, y, `PARTNER · ${name}`, {
        bg: team.color,
        fg: team.id === 0 ? '#17251f' : '#ffffff',
        border: 'rgba(255,255,255,0.75)',
        borderWidth: 1.3,
        height: 20,
        padX: 8,
        shadow: true,
        font: `700 ${W < 520 ? 9.5 : 11}px ${FONT_UI}`,
      });
    } else {
      drawTag(ctx, W, x, y, `${h.isBot ? 'BOT · ' : ''}${name}`, {
        bg: 'rgba(9, 28, 23, 0.72)',
        fg: '#fff4df',
        border: withAlpha(team.color, 0.72),
        borderWidth: 1.2,
        dot: team.color,
        height: 19,
        padX: 8,
        font: `600 ${W < 520 ? 9 : 10.5}px ${FONT_UI}`,
      });
    }
  }
  manager.localScreenX = null;
}

function drawVignette(ctx, L) {
  const { W, H } = L;
  const g = ctx.createRadialGradient(
    W / 2,
    H / 2,
    Math.min(W, H) * 0.35,
    W / 2,
    H / 2,
    Math.max(W, H) * 0.78,
  );
  g.addColorStop(0, 'rgba(0, 0, 0, 0)');
  g.addColorStop(1, 'rgba(4, 16, 13, 0.36)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
}

// ---------- API publik ----------
export function createRaceView() {
  const view = {
    anims: new Map(),
    parts: createParticles(),
    lastPhase: null,
  };

  return {
    reset() {
      view.anims.clear();
      view.parts = createParticles();
      view.lastPhase = null;
    },

    render(ctx, W, H, frame) {
      const dt = clamp(frame.dt ?? 0.016, 0.001, 0.05);
      const L = getRaceLayout(W, H);
      const anchorPx = frame.anchorPx ?? W * (frame.localId ? 0.34 : 0.44);
      frame.anchorPx = anchorPx;
      const camPx = frame.cameraDist * L.ppm;

      const localHorse = frame.localId
        ? frame.horses.find((h) => h.id === frame.localId)
        : null;
      const localLane = localHorse ? localHorse.lane : null;

      ctx.clearRect(0, 0, W, H);
      drawBackdrop(ctx, L, frame, camPx, anchorPx);
      drawTrack(ctx, L, frame, camPx, anchorPx, localLane);
      drawRail(ctx, L, frame, camPx, anchorPx);
      drawRailSigns(ctx, L, frame, anchorPx);

      const drawn = updateAnims(view, L, frame, dt);
      updateParticles(view.parts, frame, L, dt);
      drawDust(ctx, view.parts, L, frame, anchorPx);

      const manager = {};
      drawHorses(ctx, L, frame, view, drawn, manager);
      drawSparks(ctx, view.parts, L, frame, anchorPx);
      drawConfetti(ctx, view.parts);
      drawVignette(ctx, L);

      if (localHorse) {
        view.lastLocalX = worldToX(L, anchorPx, frame.cameraDist, localHorse.dist);
      }
    },
  };
}
