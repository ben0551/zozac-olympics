// js/draw.js — the world.
//
// One stadium, drawn in depth: sky, distant skyline, floodlight towers, the far
// stand with its crowd, the near stand, then the track itself. Layers move at
// different rates with the camera, which is the whole trick behind depth.
//
// Everything static is rendered once into an offscreen canvas and blitted, so a
// crowd of thousands costs one drawImage per frame instead of thousands of arcs.

import { athlete as drawAthlete } from './athlete.js?v=0.4.0';

export const PALETTE = {
  sky: ['#42c9ff', '#78dcff', '#b5efff', '#fff1c7'],
  track: ['#ff5b72', '#d72d62'],
  infield: ['#57cf72', '#258d5a'],
  accent: '#ffb703',
  accentDeep: '#fb8500',
  good: '#5ee0a0',
  danger: '#ff6b6b',
  ink: '#f4f6fc',
  limb: '#c9d4ee',
  dim: 'rgba(255,255,255,0.16)',
  ice: '#6ec6ff',
};

// ---------------------------------------------------------------------------
// Cached layers
// ---------------------------------------------------------------------------

const cache = new Map();

function layer(key, w, h, build) {
  if (typeof document === 'undefined') return null;
  const k = `${key}:${w}:${h}`;
  let cv = cache.get(k);
  if (!cv) {
    cv = document.createElement('canvas');
    cv.width = Math.max(1, Math.round(w));
    cv.height = Math.max(1, Math.round(h));
    build(cv.getContext('2d'), cv.width, cv.height);
    if (cache.size > 6) cache.delete(cache.keys().next().value);
    cache.set(k, cv);
  }
  return cv;
}

export function clearLayerCache() {
  cache.clear();
}

// ---------------------------------------------------------------------------
// Sky
// ---------------------------------------------------------------------------

function drawSky(c, w, h, groundY) {
  const sky = c.createLinearGradient(0, 0, 0, groundY);
  sky.addColorStop(0, PALETTE.sky[0]);
  sky.addColorStop(0.45, PALETTE.sky[1]);
  sky.addColorStop(0.78, PALETTE.sky[2]);
  sky.addColorStop(1, PALETTE.sky[3]);
  c.fillStyle = sky;
  c.fillRect(0, 0, w, groundY);

  // Big sunny-day glow and soft cloud puffs establish a playful outdoor venue.
  const sunY = groundY * 0.22;
  const sunX = w * 0.78;
  const glow = c.createRadialGradient(sunX, sunY, 0, sunX, sunY, w * 0.28);
  glow.addColorStop(0, 'rgba(255,255,218,0.7)');
  glow.addColorStop(1, 'rgba(255,255,218,0)');
  c.fillStyle = glow;
  c.fillRect(sunX - w * 0.28, sunY - w * 0.28, w * 0.56, w * 0.56);
  c.fillStyle = '#fff6bd';
  c.beginPath(); c.arc(sunX, sunY, Math.max(15, h * 0.055), 0, Math.PI * 2); c.fill();
  c.fillStyle = 'rgba(255,255,255,0.52)';
  for (const [cx, cy, r] of [[0.18,0.23,0.035],[0.43,0.13,0.025],[0.61,0.32,0.03]]) {
    c.beginPath();
    c.arc(w*cx, groundY*cy, h*r, Math.PI, 0);
    c.arc(w*cx+h*r*0.8, groundY*cy, h*r*0.72, Math.PI, 0);
    c.lineTo(w*cx+h*r*1.8, groundY*cy+h*r*0.35);
    c.lineTo(w*cx-h*r*0.2, groundY*cy+h*r*0.35);
    c.closePath(); c.fill();
  }

  // A few tiny sparkle accents, fixed seed so they never flicker.
  c.fillStyle = 'rgba(255,255,255,0.5)';
  for (let i = 0; i < 12; i += 1) {
    const k = Math.sin(i * 127.1) * 43758.5453;
    const fx = (k - Math.floor(k)) * w;
    const k2 = Math.sin(i * 311.7) * 24634.6345;
    const fy = (k2 - Math.floor(k2)) * groundY * 0.45;
    const r = 0.6 + ((Math.abs(k2) * 100) % 1) * 0.9;
    c.globalAlpha = 0.25 + ((Math.abs(k) * 100) % 1) * 0.5;
    c.beginPath();
    c.arc(fx, fy, r, 0, Math.PI * 2);
    c.fill();
  }
  c.globalAlpha = 1;
}

/** Distant skyline: roofline, towers, floodlights. Cheap enough per frame. */
function drawSkyline(c, w, h, groundY, camX, ppm) {
  const shift = -((camX * ppm) % (w * 0.5)) * 0.04;
  const baseY = groundY * 0.86;
  c.save();
  c.translate(shift, 0);

  c.fillStyle = 'rgba(9, 16, 36, 0.85)';
  c.beginPath();
  c.moveTo(-w, baseY);
  for (let i = -2; i < 14; i += 1) {
    const x = (i / 12) * w;
    const k = Math.sin(i * 12.9898) * 43758.5453;
    const t = Math.abs(k - Math.floor(k));
    const bh = h * (0.05 + t * 0.11);
    const bw = w * 0.055;
    c.lineTo(x, baseY - bh);
    c.lineTo(x + bw, baseY - bh);
    c.lineTo(x + bw, baseY);
  }
  c.lineTo(w * 2, baseY);
  c.lineTo(w * 2, groundY);
  c.lineTo(-w, groundY);
  c.closePath();
  c.fill();

  // Floodlight towers, with the lamps themselves blown out.
  const towers = [0.18, 0.52, 0.88];
  for (const t of towers) {
    const tx = w * t;
    const ty = baseY - h * 0.1;
    c.strokeStyle = 'rgba(90, 120, 170, 0.5)';
    c.lineWidth = Math.max(1, h * 0.004);
    c.beginPath();
    c.moveTo(tx, baseY);
    c.lineTo(tx, ty);
    c.stroke();
    c.fillStyle = 'rgba(120, 150, 200, 0.55)';
    c.fillRect(tx - w * 0.02, ty - h * 0.012, w * 0.04, h * 0.012);
    const lg = c.createRadialGradient(tx, ty - h * 0.02, 0, tx, ty - h * 0.02, w * 0.07);
    lg.addColorStop(0, 'rgba(255, 240, 200, 0.5)');
    lg.addColorStop(1, 'rgba(255, 240, 200, 0)');
    c.fillStyle = lg;
    c.fillRect(tx - w * 0.08, ty - h * 0.09, w * 0.16, h * 0.16);
  }
  c.restore();
}

// ---------------------------------------------------------------------------
// Crowd
// ---------------------------------------------------------------------------

/**
 * The far stand. Rendered once into a cache at 2x width so it can scroll
 * seamlessly, then blitted with a parallax offset.
 */
function crowdLayer(w, h, standTop, standH) {
  return layer('crowd', w * 2, Math.ceil(standH), (c, cw, ch) => {
    const g = c.createLinearGradient(0, 0, 0, ch);
    g.addColorStop(0, 'rgba(10, 16, 34, 0.96)');
    g.addColorStop(0.55, 'rgba(14, 22, 44, 0.98)');
    g.addColorStop(1, 'rgba(7, 11, 24, 1)');
    c.fillStyle = g;
    c.fillRect(0, 0, cw, ch);

    const rows = 6;
    const dotR = Math.max(1.5, h * 0.0062);
    for (let r = 0; r < rows; r += 1) {
      const y = ch * (0.24 + (r / rows) * 0.72);
      const step = dotR * 3.6;
      // Nearer rows are bigger and brighter: depth without a second layer.
      const depth = 0.55 + (r / rows) * 0.75;
      for (let x = (r % 2) * step * 0.5; x < cw; x += step) {
        const k = Math.sin(x * 12.9898 + r * 78.233) * 43758.5453;
        const t = Math.abs(k - Math.floor(k));
        const warm = t > 0.82;
        c.globalAlpha = (warm ? 0.38 : 0.2) * depth;
        c.fillStyle = warm ? '#ffc861' : '#93a8cc';
        c.beginPath();
        c.arc(x, y + (t - 0.5) * dotR * 1.6, dotR * depth * 0.82, 0, Math.PI * 2);
        c.fill();
      }
    }
    c.globalAlpha = 1;

    // Tier rails.
    c.strokeStyle = 'rgba(140, 170, 220, 0.13)';
    c.lineWidth = 1;
    for (let r = 1; r < rows; r += 1) {
      const y = ch * (0.24 + (r / rows) * 0.72) - dotR * 1.7;
      c.beginPath();
      c.moveTo(0, y);
      c.lineTo(cw, y);
      c.stroke();
    }
  });
}

// ---------------------------------------------------------------------------
// Track
// ---------------------------------------------------------------------------

function drawTrack(c, w, h, groundY, camX, ppm, surface) {
  const bandH = h - groundY;

  if (surface === 'snow') {
    const s = c.createLinearGradient(0, groundY, 0, h);
    s.addColorStop(0, '#f2f7ff');
    s.addColorStop(0.4, '#d7e4f5');
    s.addColorStop(1, '#a8bcd8');
    c.fillStyle = s;
    c.fillRect(0, groundY, w, bandH);
    // Snow grain
    c.fillStyle = 'rgba(255,255,255,0.75)';
    for (let i = 0; i < 70; i += 1) {
      const k = Math.sin(i * 91.7 + 3) * 43758.5453;
      const x = (k - Math.floor(k)) * w;
      const k2 = Math.sin(i * 17.3 + 9) * 24634.6345;
      const y = groundY + (Math.abs(k2 - Math.floor(k2)) * bandH);
      c.globalAlpha = 0.25 + Math.abs(k2 % 1) * 0.4;
      c.beginPath();
      c.arc(x, y, 1 + (Math.abs(k) % 1) * 1.6, 0, Math.PI * 2);
      c.fill();
    }
    c.globalAlpha = 1;
    return;
  }

  if (surface === 'ice') {
    const s = c.createLinearGradient(0, groundY, 0, h);
    s.addColorStop(0, '#3d6b8f');
    s.addColorStop(0.5, '#22455f');
    s.addColorStop(1, '#122c3f');
    c.fillStyle = s;
    c.fillRect(0, groundY, w, bandH);
    c.strokeStyle = 'rgba(255,255,255,0.14)';
    c.lineWidth = 2;
    for (let i = 0; i < 5; i += 1) {
      const y = groundY + bandH * (0.2 + i * 0.2);
      c.beginPath();
      c.moveTo(0, y);
      c.lineTo(w, y);
      c.stroke();
    }
    return;
  }

  // Running track: dark tarmac lane receding to the camera with a bright kerb.
  const g = c.createLinearGradient(0, groundY, 0, h);
  g.addColorStop(0, '#ff9cbd');
  g.addColorStop(0.12, '#fb668f');
  g.addColorStop(1, '#c92e68');
  c.fillStyle = g;
  c.fillRect(0, groundY, w, bandH);

  // Grass verge above the track, so the kerb has something to sit against.
  const vergeH = Math.max(3, bandH * 0.055);
  const inf = c.createLinearGradient(0, groundY - vergeH, 0, groundY);
  inf.addColorStop(0, 'rgba(20,42,32,0.9)');
  inf.addColorStop(1, 'rgba(30,60,44,0.95)');
  c.fillStyle = inf;
  c.fillRect(0, groundY - vergeH, w, vergeH);

  // Kerb: the bright line the athlete runs along.
  c.strokeStyle = 'rgba(226, 238, 255, 0.85)';
  c.lineWidth = Math.max(1.5, h * 0.005);
  c.beginPath();
  c.moveTo(0, groundY + 0.5);
  c.lineTo(w, groundY + 0.5);
  c.stroke();

  // Foreground shadow: the near edge of the frame falls away, which stops the
  // bottom third reading as an empty slab.
  const fg = c.createLinearGradient(0, h - bandH * 0.55, 0, h);
  fg.addColorStop(0, 'rgba(4,8,20,0)');
  fg.addColorStop(1, 'rgba(4,8,20,0.55)');
  c.fillStyle = fg;
  c.fillRect(0, h - bandH * 0.55, w, bandH * 0.55);

  // Perspective lane lines: evenly spaced in world metres, compressed by depth.
  const lanes = 3;
  for (let i = 1; i <= lanes; i += 1) {
    const y = groundY + bandH * (i / (lanes + 1)) ** 1.5;
    c.strokeStyle = `rgba(255,255,255,${0.16 - i * 0.035})`;
    c.lineWidth = Math.max(1, bandH * 0.012 * (1 + i * 0.35));
    c.beginPath();
    c.moveTo(0, y);
    c.lineTo(w, y);
    c.stroke();
  }

  // Dashes every 8 m, so speed reads against the ground.
  c.strokeStyle = 'rgba(255,255,255,0.13)';
  c.lineWidth = Math.max(1, bandH * 0.02);
  const every = 8;
  const first = Math.ceil(camX / every) * every;
  for (let mtr = first; mtr < camX + w / ppm + every; mtr += every) {
    const x = (mtr - camX) * ppm;
    c.beginPath();
    c.moveTo(x, groundY + bandH * 0.18);
    c.lineTo(x, h);
    c.stroke();
  }
}

// ---------------------------------------------------------------------------
// Public: the stadium
// ---------------------------------------------------------------------------

/** Sky, stands, crowd, track. Returns the ground line in px. */
export function stadium(c, view, { groundRatio = 0.72, surface = 'track' } = {}) {
  const { w, h, camX = 0, ppm = 40 } = view;
  const groundY = view.groundY ?? h * groundRatio;

  drawSky(c, w, h, groundY);
  drawSkyline(c, w, h, groundY, camX, ppm);

  // Stadium light cones and a low atmospheric bloom give the venue a lit,
  // televised-night silhouette instead of a flat painted backdrop.
  c.save();
  c.globalCompositeOperation = 'screen';
  for (const [lx, lean] of [[w * 0.08, 0.12], [w * 0.92, -0.12]]) {
    const beam = c.createLinearGradient(lx, 0, lx + lean * w, groundY * 0.8);
    beam.addColorStop(0, 'rgba(185,211,255,0.15)');
    beam.addColorStop(1, 'rgba(185,211,255,0)');
    c.fillStyle = beam;
    c.beginPath();
    c.moveTo(lx - w * 0.025, 0);
    c.lineTo(lx + w * 0.025, 0);
    c.lineTo(lx + lean * w + w * 0.22, groundY);
    c.lineTo(lx + lean * w - w * 0.22, groundY);
    c.closePath();
    c.fill();
  }
  c.restore();

  const standTop = groundY * 0.54;
  const standH = groundY * 0.3;
  const crowd = crowdLayer(w, h, standTop, standH);
  if (crowd) {
    const scroll = -(((camX * ppm) % (w * 2)) * 0.16);
    c.save();
    c.globalAlpha = 0.95;
    c.drawImage(crowd, scroll, standTop, w * 2, standH);
    c.restore();

    // A cheering crowd brightens. Cheap stand-in for thousands of animated fans.
    const cheer = Math.max(0, Math.min(1, view.cheer ?? 0));
    if (cheer > 0.01) {
      c.save();
      c.globalCompositeOperation = 'lighter';
      c.globalAlpha = 0.1 + cheer * 0.22;
      c.drawImage(crowd, scroll, standTop, w * 2, standH);
      c.restore();
      // A scatter of flashes from the stands, seeded on time so they twinkle.
      const t0 = view.time ?? 0;
      for (let i = 0; i < 22; i += 1) {
        const k = Math.abs(Math.sin(i * 45.3 + t0 * 2.1) % 1);
        if (k > cheer) continue;
        const fx2 = ((Math.sin(i * 12.9) * 43758.5) % 1 + 1) % 1;
        c.globalAlpha = 0.5 * cheer * k;
        c.fillStyle = '#fff6d8';
        c.fillRect(w * fx2, standTop + standH * (0.2 + k * 0.7), 2.5, 2.5);
      }
      c.globalAlpha = 1;
    }
    // Fade the top of the stand into the sky rather than cutting it off.
    const fade = c.createLinearGradient(0, standTop, 0, standTop + standH * 0.4);
    fade.addColorStop(0, 'rgba(6, 11, 26, 0.95)');
    fade.addColorStop(1, 'rgba(6, 11, 26, 0)');
    c.fillStyle = fade;
    c.fillRect(0, standTop, w, standH * 0.4);
  } else {
    c.fillStyle = '#0b1226';
    c.fillRect(0, standTop, w, standH);
  }

  // Near stand wall: a solid dark band with a sponsor rail.
  const wallH = Math.max(6, groundY * 0.07);
  const wallY = groundY - wallH;
  const wall = c.createLinearGradient(0, wallY, 0, groundY);
  wall.addColorStop(0, '#131c36');
  wall.addColorStop(1, '#0a1125');
  c.fillStyle = wall;
  c.fillRect(0, wallY, w, wallH);
  c.fillStyle = 'rgba(255,183,3,0.5)';
  c.fillRect(0, wallY + wallH * 0.45, w, Math.max(1, wallH * 0.1));
  // Repeating luminous sponsor panels break up the wall and add trackside scale.
  const panelW = Math.max(38, w * 0.105);
  const shift = -((camX * ppm) % (panelW * 2));
  for (let x = shift; x < w + panelW; x += panelW * 2) {
    c.fillStyle = 'rgba(255,183,3,0.13)';
    c.fillRect(x, wallY + wallH * 0.13, panelW, wallH * 0.7);
    c.strokeStyle = 'rgba(210,226,255,0.16)';
    c.lineWidth = 1;
    c.strokeRect(x + 2, wallY + wallH * 0.17, panelW - 4, wallH * 0.62);
  }

  drawTrack(c, w, h, groundY, camX, ppm, surface);

  return groundY;
}

/** Ground texture: a vertical line every `every` metres. */
export function groundLines(c, view, groundY, { every = 1, from = 0, muted = 0.05 } = {}) {
  const { w, h, camX, ppm } = view;
  c.strokeStyle = `rgba(255,255,255,${muted})`;
  c.lineWidth = 1;
  const first = Math.ceil(camX / every) * every;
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
  c.fillStyle = 'rgba(255,255,255,0.28)';
  c.font = `700 ${Math.max(9, Math.round(h * 0.033))}px ui-monospace, monospace`;
  c.textAlign = 'center';
  c.textBaseline = 'top';
  for (let m = every; m < total + every; m += every) {
    const x = (m - camX) * ppm;
    if (x < -20 || x > w + 20) continue;
    c.fillText(String(m), x, groundY + h * 0.028);
  }
}

/** Checked finish strip, drawn in perspective. */
export function finishLine(c, view, groundY, worldMetres) {
  const { w, h, camX, ppm } = view;
  const x = (worldMetres - camX) * ppm;
  if (x < -20 || x > w + 20) return;
  const band = h - groundY;
  const stripes = 8;
  for (let i = 0; i < stripes; i += 1) {
    const top = groundY + (band / stripes) * i;
    const wid = 6 + i * 1.6;
    c.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.92)' : 'rgba(16,22,42,0.92)';
    c.fillRect(x - wid / 2, top, wid, band / stripes);
  }
}

// ---------------------------------------------------------------------------
// Character (re-exported so events import one place)
// ---------------------------------------------------------------------------

/**
 * Legacy pose adapter. New code should call `athlete()` directly with a phase.
 * pose: { lean, legFront, legBack, armFront, armBack, tuck, colour, angle }
 */
export function figure(c, x, y, S, pose = {}) {
  const { legFront = 0, tuck = 0, colour = PALETTE.accent, angle = 0, lean = 0.3, phase } = pose;
  const gait =
    phase !== undefined && phase !== null
      ? phase
      : (Math.asin(Math.max(-0.999, Math.min(0.999, legFront))) / (Math.PI * 2) + 0.25) % 1;
  drawAthlete(c, x, y, S, {
    phase: tuck > 0.5 ? null : gait,
    lean,
    tuck,
    colour,
    tilt: angle,
    shorts: '#141c33',
    arms: tuck > 0.5 ? 'up' : 'run',
  });
}

export { drawAthlete as athlete };

/** Soft ground shadow that fades as the athlete rises. */
export function shadow(c, x, y, scale, lift = 0) {
  c.save();
  c.globalAlpha = Math.max(0.05, 0.34 - lift * 1.1);
  const g = c.createRadialGradient(x, y + 2, 0, x, y + 2, 0.46 * scale);
  g.addColorStop(0, 'rgba(0,0,0,0.7)');
  g.addColorStop(0.5, 'rgba(0,0,0,0.28)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  c.fillStyle = g;
  c.beginPath();
  c.ellipse(x, y + 2, 0.46 * scale, 0.1 * scale, 0, 0, Math.PI * 2);
  c.fill();
  c.restore();
}

/** Speed streaks: horizontal lines that sell velocity without a blur filter. */
export function speedLines(c, view, strength = 1) {
  if (view.reduced || strength <= 0.02) return;
  const { w, h, groundY } = view;
  const n = Math.round(9 * Math.min(1, strength));
  c.save();
  c.lineCap = 'round';
  for (let i = 0; i < n; i += 1) {
    const seed = (view.time ?? 0) * 3.1 + i * 7.7;
    const k = Math.abs(Math.sin(seed * 12.9898) * 43758.5453) % 1;
    const y = groundY * (0.15 + k * 0.78);
    const len = w * (0.05 + (1 - k) * 0.16) * strength;
    const x = w * (((seed * 0.37) % 1) + 0.02) - len;
    c.globalAlpha = 0.1 + k * 0.22 * strength;
    c.strokeStyle = 'rgba(226,238,255,0.9)';
    c.lineWidth = 1 + k * 1.6;
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(x + len, y);
    c.stroke();
  }
  c.restore();
}

/** Vignette + a whisper of grain: the cheapest way to stop canvas looking flat. */
export function finishFrame(c, w, h) {
  const v = c.createRadialGradient(w * 0.5, h * 0.5, Math.min(w, h) * 0.32, w * 0.5, h * 0.5, Math.max(w, h) * 0.78);
  v.addColorStop(0, 'rgba(0,0,0,0)');
  v.addColorStop(1, 'rgba(0,0,0,0.42)');
  c.fillStyle = v;
  c.fillRect(0, 0, w, h);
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
