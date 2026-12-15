// js/draw.js — shared canvas scenery.
//
// Every event draws the same stadium so they feel like one game. Events add
// their own props on top.

export const PALETTE = {
  sky: ['#0b1330', '#122048', '#1b2a54'],
  track: ['#20305c', '#101a35'],
  accent: '#ffb703',
  accentDeep: '#fb8500',
  good: '#5ee0a0',
  danger: '#ff6b6b',
  ink: '#f4f6fc',
  limb: '#c9d4ee',
  dim: 'rgba(255,255,255,0.16)',
};

/** Sky, floodlights and the track band. Returns the ground line in px. */
export function stadium(c, view, { groundRatio = 0.72, surface = 'track' } = {}) {
  const { w, h } = view;
  const groundY = h * groundRatio;

  const sky = c.createLinearGradient(0, 0, 0, groundY);
  sky.addColorStop(0, PALETTE.sky[0]);
  sky.addColorStop(0.55, PALETTE.sky[1]);
  sky.addColorStop(1, PALETTE.sky[2]);
  c.fillStyle = sky;
  c.fillRect(0, 0, w, groundY);

  // Grandstand. A dark band with abstract crowd so the pitch is not empty sky.
  const standTop = groundY * 0.28;
  const standH = groundY * 0.34;
  const stands = c.createLinearGradient(0, standTop, 0, standTop + standH);
  stands.addColorStop(0, 'rgba(8, 12, 26, 0.0)');
  stands.addColorStop(0.35, 'rgba(10, 16, 34, 0.85)');
  stands.addColorStop(1, 'rgba(16, 24, 48, 0.95)');
  c.fillStyle = stands;
  c.fillRect(0, standTop, w, standH);

  const rows = 5;
  const dotR = Math.max(1.4, h * 0.006);
  for (let r = 0; r < rows; r += 1) {
    const y = standTop + standH * (0.34 + (r / rows) * 0.62);
    const step = dotR * 4.2;
    for (let x = (r % 2) * step * 0.5; x < w; x += step) {
      // Deterministic speckle: same crowd every frame, no per-frame flicker.
      const k = (Math.sin(x * 12.9898 + r * 78.233) * 43758.5453) % 1;
      c.fillStyle = k > 0.72 ? 'rgba(255,183,3,0.30)' : 'rgba(160,180,220,0.16)';
      c.beginPath();
      c.arc(x, y + (Math.abs(k) - 0.5) * dotR * 2, dotR, 0, Math.PI * 2);
      c.fill();
    }
  }

  for (const fx of [0.16, 0.5, 0.84]) {
    const g = c.createRadialGradient(
      w * fx,
      groundY - h * 0.34,
      0,
      w * fx,
      groundY - h * 0.34,
      w * 0.22,
    );
    g.addColorStop(0, 'rgba(255, 226, 160, 0.16)');
    g.addColorStop(1, 'rgba(255, 226, 160, 0)');
    c.fillStyle = g;
    c.fillRect(0, 0, w, groundY);
  }

  const band = c.createLinearGradient(0, groundY, 0, h);
  if (surface === 'snow') {
    band.addColorStop(0, '#dfe9f6');
    band.addColorStop(0.35, '#c3d3e8');
    band.addColorStop(1, '#9fb2cc');
  } else if (surface === 'ice') {
    band.addColorStop(0, '#2a4a63');
    band.addColorStop(1, '#132a3b');
  } else {
    band.addColorStop(0, PALETTE.track[0]);
    band.addColorStop(1, PALETTE.track[1]);
  }
  c.fillStyle = band;
  c.fillRect(0, groundY, w, h - groundY);

  if (surface !== 'snow') {
    c.strokeStyle = PALETTE.dim;
    c.lineWidth = 1.5;
    c.beginPath();
    c.moveTo(0, groundY + 0.5);
    c.lineTo(w, groundY + 0.5);
    c.stroke();
  }

  return groundY;
}

/** Ground texture: a vertical line every `every` metres. */
export function groundLines(c, view, groundY, { every = 1, from = 0, muted = 0.05 } = {}) {
  const { w, h, camX, ppm } = view;
  c.strokeStyle = `rgba(255,255,255,${muted})`;
  c.lineWidth = 1;
  const first = Math.ceil(camX / every);
  for (let m = first * every; m < camX + w / ppm; m += every) {
    const x = m * ppm - camX * ppm;
    c.beginPath();
    c.moveTo(x, groundY);
    c.lineTo(x, h);
    c.stroke();
  }
}

/** Metre markers along the ground. */
export function metreMarks(c, view, groundY, { every = 10, total = 110 } = {}) {
  const { w, h, camX, ppm } = view;
  c.fillStyle = 'rgba(255,255,255,0.24)';
  c.font = `600 ${Math.max(9, Math.round(h * 0.035))}px ui-monospace, monospace`;
  c.textAlign = 'center';
  c.textBaseline = 'top';
  for (let m = every; m < total + every; m += every) {
    const x = (m - camX) * ppm;
    if (x < -20 || x > w + 20) continue;
    c.fillText(String(m), x, groundY + h * 0.03);
  }
}

/** Checked finish strip. */
export function finishLine(c, view, groundY, worldMetres) {
  const { w, h, camX, ppm } = view;
  const x = (worldMetres - camX) * ppm;
  if (x < -20 || x > w + 20) return;
  const band = h - groundY;
  const stripes = 8;
  for (let i = 0; i < stripes; i += 1) {
    c.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.9)' : 'rgba(20,25,45,0.9)';
    c.fillRect(x - 6, groundY + (band / stripes) * i, 12, band / stripes);
  }
}

/**
 * A stick athlete.
 * pose: { lean, legFront, legBack, armFront, armBack, tuck, colour }
 * Angles are -1..1 radians-ish multipliers, so a walk cycle is sin().
 */
export function figure(c, x, y, scale, pose = {}) {
  const {
    lean = 0,
    legFront = 0,
    legBack = 0,
    armFront = 0,
    armBack = 0,
    tuck = 0,
    colour = PALETTE.accent,
    angle = 0,
  } = pose;

  c.save();
  c.translate(x, y);
  if (angle) c.rotate(angle);

  const hipY = -0.9 * scale;
  const shoulderY = -1.4 * scale;
  const headY = -1.62 * scale;

  c.lineCap = 'round';
  c.lineJoin = 'round';

  // Shadow stays on the ground line, so draw it before rotating.
  c.strokeStyle = PALETTE.ink;
  c.lineWidth = Math.max(2, 0.1 * scale);

  const sx = lean * 0.25 * scale;

  c.beginPath();
  c.moveTo(0, hipY);
  c.lineTo(sx, shoulderY);
  c.stroke();

  for (const s of [legFront, legBack]) {
    c.beginPath();
    c.moveTo(0, hipY);
    c.lineTo(s * 0.3 * scale, hipY + (0.42 - tuck * 0.25) * scale);
    c.lineTo(s * 0.58 * scale, (tuck > 0.5 ? hipY + 0.1 * scale : -Math.abs(s) * 0.14 * scale));
    c.stroke();
  }

  c.strokeStyle = PALETTE.limb;
  for (const s of [armFront, armBack]) {
    c.beginPath();
    c.moveTo(sx, shoulderY);
    c.lineTo(sx + s * 0.26 * scale, shoulderY + 0.22 * scale);
    c.lineTo(sx + s * 0.44 * scale, shoulderY + 0.42 * scale);
    c.stroke();
  }

  c.fillStyle = colour;
  c.beginPath();
  c.moveTo(sx - 0.14 * scale, shoulderY + 0.02 * scale);
  c.lineTo(sx + 0.14 * scale, shoulderY + 0.02 * scale);
  c.lineTo(0.11 * scale, hipY - 0.02 * scale);
  c.lineTo(-0.11 * scale, hipY - 0.02 * scale);
  c.closePath();
  c.fill();

  c.fillStyle = PALETTE.ink;
  c.beginPath();
  c.arc(sx, headY, 0.11 * scale, 0, Math.PI * 2);
  c.fill();

  c.restore();
}

/** Soft ground shadow that fades as the athlete rises. */
export function shadow(c, x, y, scale, lift = 0) {
  c.save();
  c.globalAlpha = Math.max(0.08, 0.42 - lift * 0.9);
  c.fillStyle = '#000';
  c.beginPath();
  c.ellipse(x, y + 2, 0.4 * scale, 0.085 * scale, 0, 0, Math.PI * 2);
  c.fill();
  c.restore();
}

/** Rounded pill with text — used for power meters and prompts. */
export function pill(c, text, x, y, { fill = PALETTE.accent, ink = '#14100a', size = 13 } = {}) {
  c.font = `800 ${size}px ui-sans-serif, system-ui, sans-serif`;
  const padX = size * 0.8;
  const wgt = c.measureText(text).width + padX * 2;
  const hgt = size * 1.9;
  c.fillStyle = fill;
  c.beginPath();
  c.roundRect(x - wgt / 2, y - hgt / 2, wgt, hgt, hgt / 2);
  c.fill();
  c.fillStyle = ink;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText(text, x, y + 0.5);
}

/** Horizontal meter, 0..1. */
export function meter(c, x, y, w, hgt, value, { fill = PALETTE.accent, track = 'rgba(255,255,255,0.12)' } = {}) {
  c.fillStyle = track;
  c.beginPath();
  c.roundRect(x, y, w, hgt, hgt / 2);
  c.fill();
  const v = Math.max(0, Math.min(1, value));
  if (v > 0) {
    c.fillStyle = fill;
    c.beginPath();
    c.roundRect(x, y, Math.max(hgt, w * v), hgt, hgt / 2);
    c.fill();
  }
}
