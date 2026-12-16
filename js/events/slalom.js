// js/events/slalom.js — Downhill Slalom.
//
// Carve through the gates. The course is drawn top-down: you move left and
// right across the piste while the gates come at you.

import {
  advance,
  clamp,
  lowerBetter,
  summariseRounds,
  bands,
  medalFor,
  NO_MEDAL,
} from '../core.js';
import { pill, PALETTE } from '../draw.js?v=0.4.0';
import { dust } from '../fx.js';

const COURSE = 320; // metres of piste
const SPEED = 19; // m/s, plus a little build
const ACCEL = 5;
const STEER_RATE = 1.85; // lane units per second
const GATE_CENTER = 0.55;
const GATE_HALF_HEIGHT = 0.34;
const SKIER_LANE_SCALE = 0.72;
const GATE_PENALTY = 0.9; // seconds added per missed gate
const ROUND_NAMES = ['First run', 'Second run', 'The final'];

// Convert the rendered opening into lane coordinates. Keep collision and
// player guidance tied to the same screen-space geometry as draw().
export function gateLaneWindow(side) {
  const centre = side * GATE_CENTER / SKIER_LANE_SCALE;
  const radius = GATE_HALF_HEIGHT / SKIER_LANE_SCALE;
  return { min: centre - radius, max: centre + radius };
}

function inGateWindow(lane, side) {
  const { min, max } = gateLaneWindow(side);
  return lane >= min && lane <= max;
}

function gateLayout(round) {
  const n = ROUND_NAMES.length;
  const k = n > 1 ? round / (n - 1) : 0;
  const spacing = 30 - 8 * k; // gates get closer together
  const count = Math.floor((COURSE - 40) / spacing);
  return Array.from({ length: count }, (_, i) => ({
    d: 30 + i * spacing,
    side: i % 2 === 0 ? -1 : 1,
    status: 'pending',
  }));
}

function create({ round, difficulty }) {
  return {
    kind: 'slalom',
    actions: { press: 0, held: false, since: 0, until: null, steer: 0 },
    pressSeen: 0,
    phase: 'run',
    t: 0,
    x: 0,
    v: SPEED * 0.7,
    lane: 0,
    gates: gateLayout(round),
    clean: 0,
    missed: 0,
    pad: 0, // seconds of penalties
    flash: 0,
    done: false,
    finishTime: null,
    difficulty,
  };
}

function step(state, dt) {
  if (state.done) return;
  const steer = clamp(state.actions.steer ?? 0, -1, 1);
  advance(state, dt, (s, h) => {
    s.t += h;
    s.flash = Math.max(0, s.flash - h * 3);
    s.v = Math.min(SPEED + 6, s.v + ACCEL * h);
    s.lane = clamp(s.lane + steer * STEER_RATE * h, -1, 1);
    const prev = s.x;
    s.x += s.v * h;

    for (const g of s.gates) {
      if (g.status !== 'pending' || prev >= g.d || s.x < g.d) continue;
      const through = inGateWindow(s.lane, g.side);
      if (through) {
        g.status = 'clean';
        s.clean += 1;
      } else {
        g.status = 'missed';
        s.missed += 1;
        s.pad += GATE_PENALTY;
        s.v *= 0.88;
        s.flash = 1;
      }
    }

    if (s.x >= COURSE) {
      s.finishTime = s.t - (s.x - COURSE) / s.v;
      s.x = COURSE;
      s.done = true;
    }
  });
}

function score(state) {
  const raw = Number.isFinite(state.finishTime) ? state.finishTime : 40;
  const total = raw + state.pad;
  const points = lowerBetter(total, 42, 55);
  const notes = [];
  if (!state.missed) notes.push(`All ${state.gates.length} gates clean.`);
  else notes.push(`${state.missed} gate${state.missed > 1 ? 's' : ''} missed — ${state.pad.toFixed(1)} s added.`);
  return {
    done: state.done,
    total: points,
    headline: `${total.toFixed(2)} s`,
    verdict: notes.join(' '),
    notes,
    rows: [
      ['Run time', `${raw.toFixed(2)} s`],
      ['Gate penalties', `+${state.pad.toFixed(1)} s`],
      ['Gates clean', `${state.clean} of ${state.gates.length}`],
      ['Run points', points, true],
    ],
  };
}

function draw(c, state, view) {
  const { w, h, fx } = view;

  // Use the canvas' vertical axis as the downhill, including short landscape canvases.
  const top = h * 0.025;
  const bottom = h * 0.98;
  const runnerY = h * 0.77;
  const half = Math.min(w * 0.43, Math.max(w * 0.31, h * 0.78));
  const left = w / 2 - half;
  const right = w / 2 + half;
  const coursePpm = (runnerY - top) / 30;

  // --- snowfield ----------------------------------------------------------
  const sky = c.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#101c33');
  sky.addColorStop(1, '#1a2b4a');
  c.fillStyle = sky;
  c.fillRect(0, 0, w, h);

  // Snow-laden firs line both sides of the downhill, not its horizon.
  c.fillStyle = '#102039'; c.fillRect(0, 0, w, h);
  for (let side = 0; side < 2; side += 1) {
    const edge = side ? right : left;
    for (let i = 0; i < 14; i += 1) {
      const y = top + i * (bottom - top) / 13;
      const size = Math.max(9, Math.min(23, h * 0.07)) * (0.72 + (i % 3) * 0.12);
      const x = edge + (side ? 1 : -1) * (size * 0.62);
      c.fillStyle = i % 2 ? '#19384d' : '#244b60';
      c.beginPath(); c.moveTo(x-size*.55,y+size*.45); c.lineTo(x,y-size*.65); c.lineTo(x+size*.55,y+size*.45); c.closePath(); c.fill();
      c.fillStyle = 'rgba(225,244,255,.58)'; c.beginPath(); c.moveTo(x-size*.28,y+size*.05); c.lineTo(x,y-size*.65); c.lineTo(x+size*.1,y+size*.08); c.closePath(); c.fill();
    }
  }

  const snow = c.createLinearGradient(0, top, 0, bottom);
  snow.addColorStop(0, '#eaf5ff');
  snow.addColorStop(0.5, '#c9e1f5');
  snow.addColorStop(1, '#a9c9e4');
  c.fillStyle = snow;
  c.beginPath(); c.roundRect(left, top, right - left, bottom - top, 26); c.fill();
  c.save(); c.beginPath(); c.roundRect(left, top, right - left, bottom - top, 26); c.clip();
  const sheen = c.createLinearGradient(left, 0, right, 0);
  sheen.addColorStop(0, 'rgba(52,93,128,.15)'); sheen.addColorStop(.5, 'rgba(255,255,255,.23)'); sheen.addColorStop(1, 'rgba(52,93,128,.15)');
  c.fillStyle = sheen; c.fillRect(left, top, right-left, bottom-top);
  // Grooming marks stream toward the skier as the course advances.
  c.strokeStyle = 'rgba(105,145,177,.22)'; c.lineWidth = 1;
  const phase = (state.x * coursePpm) % Math.max(12, h * 0.12);
  for (let y = top - 34 + phase; y < bottom; y += 34) {
    c.beginPath(); c.moveTo(left, y); c.lineTo(right, y); c.stroke();
  }
  c.restore();
  c.strokeStyle = 'rgba(255,255,255,.65)'; c.lineWidth = 4;
  c.beginPath(); c.moveTo(left, top + 20); c.lineTo(left, bottom - 20); c.moveTo(right, top + 20); c.lineTo(right, bottom - 20); c.stroke();

  // --- gates --------------------------------------------------------------
  for (const g of state.gates) {
    const y = runnerY - (g.d - state.x) * coursePpm;
    if (y < top - 40 || y > bottom + 40) continue;
    const centreX = w / 2 + g.side * half * 0.55;
    const openingHalf = half * 0.34;

    const panel =
      g.status === 'clean' ? '#4ecb8d' : g.status === 'missed' ? '#e2564f' : g.side > 0 ? '#e2564f' : '#3d7be0';
    const shade = g.status === 'clean' ? '#2f9c69' : g.status === 'missed' ? '#a83a34' : g.side > 0 ? '#b03a34' : '#2b5cae';

    // Gate bar runs across the slope; the opening is on the required side.
    const gateTop = y - 9, gateBottom = y + 9;
    const gapLeft = centreX - openingHalf, gapRight = centreX + openingHalf;
    c.fillStyle = 'rgba(17,35,58,.24)'; c.fillRect(left + 8, gateTop + 5, right-left-16, 18);
    c.fillStyle = panel; c.fillRect(left + 8, gateTop, Math.max(0, gapLeft-left-8), 14); c.fillRect(gapRight, gateTop, Math.max(0, right-gapRight-8), 14);
    c.fillStyle = shade; c.fillRect(left + 8, gateTop, Math.max(0, gapLeft-left-8), 4); c.fillRect(gapRight, gateTop, Math.max(0, right-gapRight-8), 4);
    c.fillStyle = '#fff'; c.fillRect(gapLeft - 3, gateTop - 5, 6, 24); c.fillRect(gapRight - 3, gateTop - 5, 6, 24);
    if (g.status === 'pending') { c.fillStyle = 'rgba(94,224,160,.18)'; c.fillRect(gapLeft, gateTop, gapRight-gapLeft, 14); }
  }

  // --- skier --------------------------------------------------------------
  const skierX = w / 2 + state.lane * half * SKIER_LANE_SCALE;
  const y = runnerY;
  const tilt = clamp((state.actions.steer ?? 0) * 0.16, -0.16, 0.16);
  const size = Math.max(16, Math.min(h * 0.13, (right - left) * 0.14));
  const skiLen = size * 1.55;
  const skiGap = size * 0.42;

  // Custom overhead racer: twin vertical skis, boots, helmet and poles.
  c.save(); c.translate(skierX, y); c.rotate(tilt);
  c.lineCap = 'round';
  for (const sx of [-skiGap, skiGap]) {
    c.strokeStyle = 'rgba(25,48,70,.34)'; c.lineWidth = size * .16;
    c.beginPath(); c.moveTo(sx + 2, -skiLen*.52 + 2); c.lineTo(sx + 2, skiLen*.52 + 2); c.stroke();
    c.strokeStyle = sx < 0 ? '#18a8d5' : '#176eaa'; c.lineWidth = size * .13;
    c.beginPath(); c.moveTo(sx, -skiLen*.52); c.lineTo(sx, skiLen*.52); c.stroke();
    c.strokeStyle = 'rgba(255,255,255,.88)'; c.lineWidth = size * .035;
    c.beginPath(); c.moveTo(sx-size*.035, -skiLen*.42); c.lineTo(sx-size*.035, skiLen*.4); c.stroke();
    c.fillStyle = '#17283c'; c.beginPath(); c.roundRect(sx-size*.18, -size*.12, size*.36, size*.48, size*.1); c.fill();
  }
  c.strokeStyle = '#f2fbff'; c.lineWidth = size * .055;
  for (const sx of [-1, 1]) { c.beginPath(); c.moveTo(sx*size*.37, -size*.1); c.lineTo(sx*size*.73, size*.48); c.stroke(); }
  c.fillStyle = '#f0a33c'; c.beginPath(); c.ellipse(0, -size*.38, size*.25, size*.31, 0, 0, Math.PI*2); c.fill();
  c.fillStyle = '#e9f6ff'; c.beginPath(); c.ellipse(0, -size*.39, size*.19, size*.23, 0, Math.PI, Math.PI*2); c.fill();
  c.fillStyle = '#15283c'; c.fillRect(-size*.17, -size*.4, size*.34, size*.055);
  c.restore();
  const nextGate = state.gates.find((g) => g.status === 'pending');
  if (nextGate) {
    const ready = inGateWindow(state.lane, nextGate.side);
    pill(c, `${ready ? 'HOLD' : 'CARVE'} ${nextGate.side < 0 ? '← LEFT' : 'RIGHT →'}`, skierX, y - size * 1.05, {
      fill: ready ? PALETTE.good : PALETTE.accent,
      ink: '#101827',
      size: 12,
    });
  }

  // Spindrift off the edges at speed.
  if (!view.reduced) {
    state._sprayT = (state._sprayT ?? 0) + 0.016;
    if (state._sprayT > 0.05) {
      state._sprayT = 0;
      dust(fx, skierX, y + size * 0.55, {
        n: 2,
        colour: 'rgba(255,255,255,0.75)',
        speed: 34,
        size: size * 0.09,
        up: 26,
      });
    }
  }

  if (state.flash > 0 && !view.reduced) {
    c.fillStyle = `rgba(255,107,107,${state.flash * 0.18})`;
    c.fillRect(0, 0, w, h);
  }

  // Progress
  c.fillStyle = 'rgba(12,20,38,0.6)';
  c.fillRect(w * 0.1, h * 0.045, w * 0.8, 7);
  c.fillStyle = PALETTE.accent;
  c.fillRect(w * 0.1, h * 0.045, w * 0.8 * clamp(state.x / COURSE, 0, 1), 7);

  if (state.done) pill(c, 'FINISH', w / 2, h * 0.16, { fill: PALETTE.good, size: 15 });
}

function hud(state) {
  const next = state.gates.find((g) => g.status === 'pending');
  const ready = next && inGateWindow(state.lane, next.side);
  return {
    primary: state.t.toFixed(2),
    secondary: `${state.clean}/${state.gates.length}`,
    guidance: next ? `${ready ? 'HOLD' : 'CARVE'} ${next.side < 0 ? 'LEFT' : 'RIGHT'}` : 'FINISH',
    hot: state.missed === 0,
    pips: state.gates.map((g) => g.status),
  };
}

const medalBands = bands(1550, 1450, 1300);

export default {
  id: 'winter-slalom',
  name: 'Downhill Slalom',
  seasonId: 'winter',
  icon: '⋀',
  blurb: 'Carve through every gate.',
  input: 'steer',
  controlHint: 'Arrow keys, A/D, or tap the left or right of the piste',
  rounds: ROUND_NAMES.length,
  roundName: (i) => ROUND_NAMES[i] ?? `Run ${i + 1}`,
  medals: medalBands,
  create,
  step,
  score,
  draw,
  hud,
  scoreEvent: summariseRounds,
  medalFor: (s) => medalFor(s, medalBands) ?? NO_MEDAL,
  scroll: false,
  background: 'custom',
};
