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
import { figure, pill, PALETTE } from '../draw.js';

const COURSE = 320; // metres of piste
const SPEED = 19; // m/s, plus a little build
const ACCEL = 5;
const STEER_RATE = 1.85; // lane units per second
const GATE_PENALTY = 0.9; // seconds added per missed gate
const ROUND_NAMES = ['Practice run', 'First run', 'Second run', 'Semi-final', 'Championship', 'The final'];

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
      const through = Math.sign(s.lane) === g.side && Math.abs(s.lane) > 0.18;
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
  const { w, h } = view;
  // Keep the piste roughly as wide as it is deep, so the corridor reads the
  // same on a portrait phone as on a desktop stage.
  const corridorH = Math.min(h * 0.86, Math.max(h * 0.45, w * 0.78));
  const top = (h - corridorH) / 2;
  const bottom = top + corridorH;
  const mid = (top + bottom) / 2;
  const half = corridorH / 2;
  const runnerX = w * 0.34;
  const ppm = w / 46;

  // Piste
  const snow = c.createLinearGradient(0, 0, 0, h);
  snow.addColorStop(0, '#16223d');
  snow.addColorStop(0.5, '#233b5c');
  snow.addColorStop(1, '#16223d');
  c.fillStyle = snow;
  c.fillRect(0, 0, w, h);

  c.fillStyle = 'rgba(223,233,246,0.9)';
  c.fillRect(0, top, w, bottom - top);

  // Corduroy lines
  c.strokeStyle = 'rgba(140,165,195,0.35)';
  c.lineWidth = 1;
  for (let y = top; y <= bottom; y += 14) {
    c.beginPath();
    c.moveTo(0, y);
    c.lineTo(w, y);
    c.stroke();
  }

  const camX = Math.max(0, state.x - runnerX / ppm);

  // Gates
  for (const g of state.gates) {
    const x = (g.d - camX) * ppm;
    if (x < -80 || x > w + 80) continue;
    const openY = mid + g.side * half * 0.55;
    const openH = half * 0.42;

    c.fillStyle =
      g.status === 'clean'
        ? 'rgba(94,224,160,0.95)'
        : g.status === 'missed'
          ? 'rgba(255,107,107,0.95)'
          : '#ff5a3c';

    // Two posts, with a clear gap on the side you must pass.
    c.fillRect(x - 6, top, 12, Math.max(6, openY - openH - top));
    c.fillRect(x - 6, openY + openH, 12, Math.max(6, bottom - (openY + openH)));

    if (g.status === 'pending') {
      c.fillStyle = 'rgba(94,224,160,0.22)';
      c.fillRect(x - 6, openY - openH, 12, openH * 2);
    }
  }

  // Skier — upright, tilting into the carve.
  const y = mid + state.lane * half * 0.72;
  const tilt = clamp((state.actions.steer ?? 0) * 0.22, -0.22, 0.22);
  const scale = Math.max(26, Math.min(view.visual * 0.72, half * 0.8));

  // Skis
  c.strokeStyle = '#f4f6fc';
  c.lineWidth = Math.max(3, scale * 0.07);
  c.beginPath();
  c.moveTo(runnerX - scale * 0.5, y - scale * 0.38);
  c.lineTo(runnerX + scale * 0.5, y - scale * 0.38);
  c.stroke();

  figure(c, runnerX, y - scale * 0.34, scale, {
    lean: 0.45,
    legFront: 0.32,
    legBack: -0.28,
    armFront: -0.45,
    armBack: 0.3,
    angle: tilt,
    colour: '#6ec6ff',
  });

  // Obstacle feedback
  if (state.flash > 0 && !view.reduced) {
    c.fillStyle = `rgba(255,107,107,${state.flash * 0.18})`;
    c.fillRect(0, 0, w, h);
  }

  // Progress
  c.fillStyle = 'rgba(20,26,45,0.55)';
  c.fillRect(w * 0.1, h * 0.08, w * 0.8, 8);
  c.fillStyle = PALETTE.accent;
  c.fillRect(w * 0.1, h * 0.08, w * 0.8 * clamp(state.x / COURSE, 0, 1), 8);

  if (state.done) pill(c, 'FINISH', w / 2, h * 0.2, { fill: PALETTE.good, size: 16 });
}

function hud(state) {
  return {
    primary: state.t.toFixed(2),
    secondary: `${state.clean}/${state.gates.length}`,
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
