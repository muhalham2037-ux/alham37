// Alat gambar & sprite kuda untuk renderer Canvas.
// Semua gambar dibuat prosedural supaya situs ringan dan tetap tajam di semua ukuran layar.

export const TAU = Math.PI * 2;

export const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
export const lerp = (a, b, t) => a + (b - a) * t;

export function hash(n) {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

export function hexToRgb(hex) {
  let h = String(hex || '#F5B942').replace('#', '');
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  const num = parseInt(h, 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

export function withAlpha(hex, alpha) {
  const [r, g, b] = hexToRgb(hex);
  return `rgba(${r},${g},${b},${alpha})`;
}

export function shade(hex, amount) {
  const [r, g, b] = hexToRgb(hex);
  const target = amount >= 0 ? 255 : 0;
  const p = Math.abs(amount);
  const mix = (c) => Math.round(c + (target - c) * p);
  return `rgb(${mix(r)},${mix(g)},${mix(b)})`;
}

export function textColorOn(hex) {
  const [r, g, b] = hexToRgb(hex);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.62 ? '#15251f' : '#fffaf0';
}

/** Sudut & titik lutut kaki kuda untuk satu fase gallop. */
function legGeometry(hipX, hipY, phaseOffset, isFront, gallop, phase) {
  const swing = Math.sin(phase + phaseOffset);
  const base = isFront ? -0.06 : 0.08;
  const amp = (isFront ? 0.62 : 0.68) * gallop;
  const upper = base + swing * amp;
  const forwardness = Math.max(0, -swing);
  const flex = (isFront ? 1.0 : 0.72) * forwardness * gallop;
  const knee = 0.08 + flex;
  const lower = upper + knee;
  const L1 = 20;
  const L2 = 20;
  const kx = hipX - Math.sin(upper) * L1;
  const ky = hipY + Math.cos(upper) * L1;
  const fx = kx - Math.sin(lower) * L2;
  const fy = ky + Math.cos(lower) * L2;
  return { kx, ky, fx, fy, lower };
}

function drawLeg(ctx, hipX, hipY, phaseOffset, isFront, gallop, phase, color, far) {
  const { kx, ky, fx, fy, lower } = legGeometry(
    hipX, hipY, phaseOffset, isFront, gallop, phase,
  );
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Paha / lengan atas
  ctx.strokeStyle = color;
  ctx.lineWidth = far ? 7.4 : 8.6;
  ctx.beginPath();
  ctx.moveTo(hipX, hipY);
  ctx.lineTo(kx, ky);
  ctx.stroke();

  // Betis
  ctx.lineWidth = far ? 5.0 : 5.8;
  ctx.beginPath();
  ctx.moveTo(kx, ky);
  ctx.lineTo(fx, fy);
  ctx.stroke();

  // Kaki bawah sedikit lebih gelap supaya sendi terbaca
  if (!far) {
    ctx.strokeStyle = shade(color, -0.14);
    ctx.lineWidth = 5.0;
    const mx = lerp(kx, fx, 0.55);
    const my = lerp(ky, fy, 0.55);
    ctx.beginPath();
    ctx.moveTo(mx, my);
    ctx.lineTo(fx, fy);
    ctx.stroke();
  }

  // Kuku
  const ux = -Math.sin(lower);
  const uy = Math.cos(lower);
  ctx.strokeStyle = '#2a1a12';
  ctx.lineWidth = far ? 5.8 : 6.4;
  ctx.beginPath();
  ctx.moveTo(fx - ux * 5.5, fy - uy * 5.5);
  ctx.lineTo(fx + ux * 0.5, fy + uy * 0.5);
  ctx.stroke();
}

/**
 * Menggambar kuda + joki. Origin (0,0) = tanah di bawah perut kuda.
 * Arah hadap ke kanan. Tinggi sketsa sekitar 98 unit.
 */
export function drawHorseSprite(ctx, opts) {
  const {
    phase = 0,
    gallop = 0,
    coat,
    mane,
    teamColor,
    teamDark,
    teamLight,
    riderColor = teamColor,
    riderDark = teamDark,
    number = 1,
    time = 0,
    idle = 0,
  } = opts;

  const g = clamp(gallop, 0, 1.15);
  const p = phase;
  const dark = shade(coat, -0.3);
  const farCoat = shade(coat, -0.4);
  const lightCoat = shade(coat, 0.18);
  const onColor = textColorOn(teamColor);
  const bob = g > 0.04
    ? -Math.abs(Math.sin(p)) * 3.2 * g - 0.6
    : Math.sin(idle * 2.1) * 0.8;

  // Bayangan di tanah
  ctx.save();
  ctx.fillStyle = 'rgba(6, 22, 15, 0.30)';
  ctx.beginPath();
  ctx.ellipse(0, 1.5, 39 + 5 * g, 6.8, 0, 0, TAU);
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.translate(0, bob);
  if (g > 0.04) ctx.rotate(Math.sin(p + 0.4) * 0.032 * g);

  // ---------- EKOR ----------
  const tailSway = Math.sin(p * 0.95 + 0.4) * (3 + 4 * g);
  ctx.strokeStyle = mane;
  ctx.lineWidth = 7.4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-29, -55);
  ctx.bezierCurveTo(-43, -69 + tailSway * 0.4, -59, -57 + tailSway, -56, -31 + tailSway * 1.2);
  ctx.stroke();
  ctx.strokeStyle = shade(mane, 0.22);
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(-33, -60);
  ctx.bezierCurveTo(-45, -68 + tailSway * 0.4, -56, -55 + tailSway, -54, -36 + tailSway * 1.1);
  ctx.stroke();

  // ---------- KAKI SEBELAH JAUH ----------
  const gaitOffsets = {
    backFar: 0.0,
    backNear: 0.82,
    frontFar: Math.PI * 0.96,
    frontNear: Math.PI * 0.96 + 0.82,
  };
  drawLeg(ctx, -25, -40, gaitOffsets.backFar, false, g, p, farCoat, true);
  drawLeg(ctx, 21, -40, gaitOffsets.frontFar, true, g, p, farCoat, true);

  // ---------- BADAN ----------
  ctx.fillStyle = coat;
  ctx.beginPath();
  ctx.moveTo(-32, -49);
  ctx.bezierCurveTo(-34, -62, -22, -67.5, -8, -65.5);
  ctx.bezierCurveTo(4, -64, 18, -65, 27, -59);
  ctx.bezierCurveTo(35, -54, 35.5, -42, 28, -37);
  ctx.bezierCurveTo(20, -31, 10, -33, 1, -34);
  ctx.bezierCurveTo(-12, -33, -24, -36, -30, -40);
  ctx.bezierCurveTo(-33, -43, -33, -46, -32, -49);
  ctx.closePath();
  ctx.fill();

  // Kilau & bayangan perut
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(-32, -49);
  ctx.bezierCurveTo(-34, -62, -22, -67.5, -8, -65.5);
  ctx.bezierCurveTo(4, -64, 18, -65, 27, -59);
  ctx.bezierCurveTo(35, -54, 35.5, -42, 28, -37);
  ctx.bezierCurveTo(20, -31, 10, -33, 1, -34);
  ctx.bezierCurveTo(-12, -33, -24, -36, -30, -40);
  ctx.bezierCurveTo(-33, -43, -33, -46, -32, -49);
  ctx.closePath();
  ctx.clip();
  ctx.fillStyle = lightCoat;
  ctx.globalAlpha = 0.55;
  ctx.beginPath();
  ctx.ellipse(-5, -58.5, 24, 6.5, -0.1, 0, TAU);
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.fillStyle = 'rgba(0,0,0,0.16)';
  ctx.beginPath();
  ctx.ellipse(-2, -34, 27, 6.5, 0, 0, TAU);
  ctx.fill();
  ctx.restore();

  // ---------- LEHER ----------
  ctx.fillStyle = coat;
  ctx.beginPath();
  ctx.moveTo(5, -59);
  ctx.quadraticCurveTo(15, -73, 28, -87.5);
  ctx.lineTo(40.5, -80);
  ctx.quadraticCurveTo(35.5, -69, 35, -52);
  ctx.quadraticCurveTo(28, -45, 18, -42);
  ctx.closePath();
  ctx.fill();
  // Highlight sisi leher
  ctx.strokeStyle = lightCoat;
  ctx.globalAlpha = 0.4;
  ctx.lineWidth = 2.4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(13, -64);
  ctx.quadraticCurveTo(20, -72, 30, -83);
  ctx.stroke();
  ctx.globalAlpha = 1;

  // ---------- KEPALA ----------
  ctx.save();
  ctx.translate(42.5, -79);
  ctx.rotate(0.5);
  // tengkorak
  ctx.fillStyle = coat;
  ctx.beginPath();
  ctx.ellipse(0, 0, 15, 9.4, 0, 0, TAU);
  ctx.fill();
  // moncong
  ctx.beginPath();
  ctx.ellipse(13.5, 1.2, 7.4, 6.2, 0, 0, TAU);
  ctx.fill();
  // rahang lebih gelap
  ctx.fillStyle = 'rgba(0,0,0,0.13)';
  ctx.beginPath();
  ctx.ellipse(2.5, 5.4, 10.5, 4, 0, 0, TAU);
  ctx.fill();
  // telinga
  ctx.fillStyle = coat;
  ctx.beginPath();
  ctx.moveTo(-7.5, -7);
  ctx.lineTo(-11.5, -20.5);
  ctx.lineTo(-0.5, -9.5);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = dark;
  ctx.beginPath();
  ctx.moveTo(-7.5, -9);
  ctx.lineTo(-9.6, -17);
  ctx.lineTo(-3.6, -10.5);
  ctx.closePath();
  ctx.fill();
  // mata
  ctx.fillStyle = '#fff8e8';
  ctx.beginPath();
  ctx.ellipse(-1.6, -4.5, 2.7, 2.2, 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = '#1a110c';
  ctx.beginPath();
  ctx.ellipse(-0.8, -4.4, 1.55, 1.65, 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.beginPath();
  ctx.arc(-0.2, -5.2, 0.58, 0, TAU);
  ctx.fill();
  // lubang hidung
  ctx.fillStyle = '#2b1a13';
  ctx.beginPath();
  ctx.ellipse(16.4, 1.1, 1.7, 1.25, 0.3, 0, TAU);
  ctx.fill();
  // garis mulut
  ctx.strokeStyle = 'rgba(45,24,15,0.55)';
  ctx.lineWidth = 0.9;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(13.5, 5.4);
  ctx.quadraticCurveTo(17, 5.6, 19, 4.4);
  ctx.stroke();
  // tali kekang
  ctx.strokeStyle = teamDark;
  ctx.lineWidth = 1.7;
  ctx.beginPath();
  ctx.moveTo(10.5, -7.6);
  ctx.lineTo(11.8, 6.8);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(3, -8.3);
  ctx.lineTo(8.5, 5.6);
  ctx.stroke();
  ctx.restore();

  // ---------- SUAI ----------
  ctx.fillStyle = mane;
  ctx.strokeStyle = mane;
  ctx.lineCap = 'round';
  ctx.lineWidth = 6.4;
  ctx.beginPath();
  ctx.moveTo(8.5, -62);
  ctx.quadraticCurveTo(18, -74.5, 31.5, -88);
  ctx.stroke();
  for (let i = 0; i < 5; i += 1) {
    const u = (i + 0.55) / 5.4;
    const bx = 8.5 + (31.5 - 8.5) * u + 1.5;
    const by = -62 - 26 * u + 1.5;
    const wave = Math.sin(p * 1.05 + i * 0.9) * 2.4 * g;
    const len = 11.5 + (i === 1 ? 2.5 : 0) - i * 0.6;
    ctx.beginPath();
    ctx.moveTo(bx - 1.5, by - 2.2);
    ctx.quadraticCurveTo(bx - len * 0.55, by - 5 + wave * 0.5, bx - len - 1.5 * g, by + 2 + wave);
    ctx.quadraticCurveTo(bx - len * 0.5, by + 4.5, bx - 0.8, by + 3);
    ctx.closePath();
    ctx.fill();
  }
  // poni
  ctx.beginPath();
  ctx.moveTo(33, -88);
  ctx.quadraticCurveTo(41, -88 + Math.sin(p) * 1.5 * g, 44.5, -81.5);
  ctx.quadraticCurveTo(38.5, -83.5, 34.5, -84.5);
  ctx.closePath();
  ctx.fill();

  // ---------- KAKI SEBELAH DEKAT ----------
  drawLeg(ctx, -24, -40, gaitOffsets.backNear, false, g, p, coat, false);

  // ---------- KAIN PELANA ----------
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(-18.5, -64);
  ctx.lineTo(8.5, -64);
  ctx.quadraticCurveTo(10.5, -56, 9.5, -48.5);
  ctx.quadraticCurveTo(-4, -45.2, -17.5, -49.2);
  ctx.quadraticCurveTo(-20.5, -56, -18.5, -64);
  ctx.closePath();
  ctx.fillStyle = teamColor;
  ctx.fill();
  ctx.strokeStyle = teamDark;
  ctx.lineWidth = 1.6;
  ctx.stroke();
  // strip putih
  ctx.strokeStyle = 'rgba(255,255,255,0.62)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(-16.8, -51.2);
  ctx.quadraticCurveTo(-4, -47.8, 8, -50.2);
  ctx.stroke();
  // nomor kuda
  ctx.fillStyle = onColor;
  ctx.font = '700 11px "Bebas Neue", "Arial Narrow", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(number), -4.5, -56.5);
  ctx.restore();

  // ---------- JOKI ----------
  // Kaki joki
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#f3e6d0';
  ctx.lineWidth = 5.8;
  ctx.beginPath();
  ctx.moveTo(-9, -62);
  ctx.lineTo(2.5, -56.5);
  ctx.lineTo(5.5, -46);
  ctx.stroke();
  ctx.strokeStyle = '#2a1a13';
  ctx.lineWidth = 6.2;
  ctx.beginPath();
  ctx.moveTo(5.4, -47);
  ctx.lineTo(8, -40.5);
  ctx.lineTo(12.5, -40);
  ctx.stroke();

  // Badan (membungkuk ke depan)
  ctx.strokeStyle = riderDark;
  ctx.lineWidth = 13.2;
  ctx.beginPath();
  ctx.moveTo(-10, -64);
  ctx.lineTo(2, -77);
  ctx.stroke();
  ctx.strokeStyle = riderColor;
  ctx.lineWidth = 10.2;
  ctx.beginPath();
  ctx.moveTo(-10, -64);
  ctx.lineTo(2, -77);
  ctx.stroke();
  // sabuk / aksen putih di punggung
  ctx.strokeStyle = 'rgba(255,255,255,0.78)';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(-8.5, -68.4);
  ctx.lineTo(0.8, -76.3);
  ctx.stroke();

  // Lengan
  ctx.strokeStyle = riderDark;
  ctx.lineWidth = 6.6;
  ctx.beginPath();
  ctx.moveTo(2, -76);
  ctx.lineTo(10.5, -70.5);
  ctx.lineTo(18.5, -71.5);
  ctx.stroke();
  ctx.strokeStyle = riderColor;
  ctx.lineWidth = 4.6;
  ctx.beginPath();
  ctx.moveTo(2, -76);
  ctx.lineTo(10.5, -70.5);
  ctx.lineTo(18.5, -71.5);
  ctx.stroke();
  // tangan
  ctx.fillStyle = '#e6b181';
  ctx.beginPath();
  ctx.arc(19.2, -71.4, 2.6, 0, TAU);
  ctx.fill();

  // Wajah + kacamata
  ctx.fillStyle = '#e7b283';
  ctx.strokeStyle = '#b37a50';
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.arc(8.4, -83, 4.7, 0, TAU);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#1d2932';
  ctx.beginPath();
  ctx.ellipse(11.2, -83.4, 3.1, 2.15, 0.18, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  ctx.ellipse(11.2, -83.4, 3.1, 2.15, 0.18, 0, TAU);
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.beginPath();
  ctx.arc(12.2, -84, 0.6, 0, TAU);
  ctx.fill();
  // tali kacamata
  ctx.strokeStyle = 'rgba(30,40,48,0.9)';
  ctx.lineWidth = 1.25;
  ctx.beginPath();
  ctx.moveTo(8.2, -83.8);
  ctx.lineTo(3.2, -85.5);
  ctx.stroke();

  // Helm
  ctx.fillStyle = riderColor;
  ctx.strokeStyle = riderDark;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(6, -88, 7.4, Math.PI * 0.86, Math.PI * 2.06);
  ctx.quadraticCurveTo(11, -84.5, 6, -84.5);
  ctx.quadraticCurveTo(0.5, -84.5, -0.6, -89.5);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // strip helm
  ctx.strokeStyle = 'rgba(255,255,255,0.86)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(1.2, -91.8);
  ctx.quadraticCurveTo(6, -95.2, 10.8, -91.2);
  ctx.stroke();
  // visor
  ctx.fillStyle = riderDark;
  ctx.beginPath();
  ctx.moveTo(11.5, -87.2);
  ctx.quadraticCurveTo(17, -85.8, 18, -83.2);
  ctx.quadraticCurveTo(13.5, -83.6, 10.5, -85.2);
  ctx.closePath();
  ctx.fill();

  // ---------- KAKI DEPAN DEKAT ----------
  drawLeg(ctx, 20, -40, gaitOffsets.frontNear, true, g, p, coat, false);

  // ---------- TALI KEKANG ----------
  ctx.strokeStyle = '#3a2319';
  ctx.lineWidth = 1.6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(19.5, -71);
  ctx.quadraticCurveTo(36, -61.5, 51.8, -67.6);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.lineWidth = 0.7;
  ctx.beginPath();
  ctx.moveTo(21, -72.2);
  ctx.quadraticCurveTo(36.5, -63.2, 51.4, -68.7);
  ctx.stroke();

  // Cambuk kecil
  ctx.strokeStyle = '#583924';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(18.8, -70.8);
  ctx.lineTo(22.5, -60.8);
  ctx.stroke();
  ctx.strokeStyle = '#f7e7c6';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(22.5, -60.8);
  ctx.lineTo(24.2, -57);
  ctx.stroke();

  ctx.restore();
}

/** Pohon kelapa siluet untuk latar belakang. */
export function drawPalm(ctx, x, baseY, height, color, sway = 0) {
  const topX = x + height * 0.14 + sway;
  const topY = baseY - height;
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineCap = 'round';

  // Batang melengkung
  ctx.lineWidth = Math.max(2.2, height * 0.055);
  ctx.beginPath();
  ctx.moveTo(x, baseY);
  ctx.quadraticCurveTo(x - height * 0.05, baseY - height * 0.55, topX, topY);
  ctx.stroke();

  // Daun
  const fronds = [
    [-1.0, 0.32, 0.42],
    [-0.72, 0.42, 0.34],
    [-0.42, 0.46, 0.28],
    [-0.1, 0.42, 0.34],
    [0.22, 0.38, 0.38],
    [0.55, 0.32, 0.44],
    [0.86, 0.24, 0.46],
    [-1.28, 0.2, 0.46],
  ];
  ctx.lineWidth = Math.max(1.6, height * 0.032);
  for (const [angle, reach, droop] of fronds) {
    const len = height * reach;
    const ex = topX + Math.sin(angle) * len * 0.95;
    const ey = topY - Math.cos(angle) * len * 0.18 + len * droop * 0.55;
    const cx = topX + Math.sin(angle) * len * 0.55;
    const cy = topY - len * 0.16 - Math.cos(angle) * len * 0.06;
    ctx.beginPath();
    ctx.moveTo(topX, topY);
    ctx.quadraticCurveTo(cx, cy, ex, ey);
    ctx.stroke();
    // Helai daun
    ctx.lineWidth = Math.max(1.2, height * 0.022);
    const midX = (topX + ex) / 2;
    const midY = (topY + 2 * cy + ey) / 4;
    ctx.beginPath();
    ctx.moveTo(midX, midY);
    ctx.lineTo(midX + Math.sin(angle) * len * 0.12, midY + len * 0.2);
    ctx.stroke();
  }
  ctx.restore();
}
