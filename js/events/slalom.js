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
import { pill, PALETTE, shadow, athlete } from '../draw.js';
import { dust } from '../fx.js';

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
  const { w, h, runnerX, ppm, fx } = view;

  // Corridor: keep the piste roughly as wide as it is deep so the carve reads
  // the same on a phone as on a desktop.
  const corridorH = Math.min(h * 0.88, Math.max(h * 0.5, w * 0.8));
  const top = (h - corridorH) / 2;
  const bottom = top + corridorH;
  const mid = (top + bottom) / 2;
  const half = corridorH / 2;

  // --- snowfield ----------------------------------------------------------
  const sky = c.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#101c33');
  sky.addColorStop(1, '#1a2b4a');
  c.fillStyle = sky;
  c.fillRect(0, 0, w, h);

  const snow = c.createLinearGradient(0, top, 0, bottom);
  snow.addColorStop(0, '#dbe6f5');
  snow.addColorStop(0.45, '#c9d8ec');
  snow.addColorStop(1, '#aec2dc');
  c.fillStyle = snow;
  c.fillRect(0, top, w, bottom - top);

  // Shaded piste edges — the bowl the course runs through.
  const edgeGrad = c.createLinearGradient(0, top, 0, top + corridorH * 0.16);
  edgeGrad.addColorStop(0, 'rgba(28,44,72,0.9)');
  edgeGrad.addColorStop(1, 'rgba(28,44,72,0)');
  c.fillStyle = edgeGrad;
  c.fillRect(0, top, w, corridorH * 0.16);
  const edgeGrad2 = c.createLinearGradient(0, bottom - corridorH * 0.16, 0, bottom);
  edgeGrad2.addColorStop(0, 'rgba(28,44,72,0)');
  edgeGrad2.addColorStop(1, 'rgba(28,44,72,0.9)');
  c.fillStyle = edgeGrad2;
  c.fillRect(0, bottom - corridorH * 0.16, w, corridorH * 0.16);

  const camX = Math.max(0, state.x - runnerX / ppm);

  // Corduroy, moving with the course.
  c.strokeStyle = 'rgba(120,148,182,0.28)';
  c.lineWidth = 1;
  const first = Math.floor(camX / 3) * 3;
  for (let m = first; m < camX + w / ppm + 3; m += 3) {
    const x = (m - camX) * ppm;
    c.beginPath();
    c.moveTo(x, top);
    c.lineTo(x, bottom);
    c.stroke();
  }

  // --- gates --------------------------------------------------------------
  for (const g of state.gates) {
    const x = (g.d - camX) * ppm;
    if (x < -90 || x > w + 90) continue;
    const openY = mid + g.side * half * 0.55;
    const openH = half * 0.34;

    const panel =
      g.status === 'clean' ? '#4ecb8d' : g.status === 'missed' ? '#e2564f' : g.side > 0 ? '#e2564f' : '#3d7be0';
    const shade = g.status === 'clean' ? '#2f9c69' : g.status === 'missed' ? '#a83a34' : g.side > 0 ? '#b03a34' : '#2b5cae';

    // Two barrier panels with the gate gap between them.
    const drawPanel = (y0, y1) => {
      if (y1 - y0 < 4) return;
      c.fillStyle = 'rgba(20,32,56,0.25)';
      c.fillRect(x - 9, y0 + 4, 18, y1 - y0);
      c.fillStyle = panel;
      c.fillRect(x - 7, y0, 14, y1 - y0);
      c.fillStyle = shade;
      c.fillRect(x - 7, y0, 5, y1 - y0);
    };
    drawPanel(top + corridorH * 0.1, openY - openH);
    drawPanel(openY + openH, bottom - corridorH * 0.1);

    // Poles either side of the gap.
    c.fillStyle = '#f4f8ff';
    c.fillRect(x - 3, openY - openH - 4, 6, 8);
    c.fillRect(x - 3, openY + openH - 4, 6, 8);

    if (g.status === 'pending') {
      c.fillStyle = 'rgba(94,224,160,0.18)';
      c.fillRect(x - 7, openY - openH, 14, openH * 2);
    }
  }

  // --- skier --------------------------------------------------------------
  const y = mid + state.lane * half * 0.72;
  const tilt = clamp((state.actions.steer ?? 0) * 0.22, -0.22, 0.22);
  const scale = Math.max(44, Math.min(half * 0.64, h * 0.36));
  const speed = clamp(state.v / (state.vMax || 14), 0, 1);

  shadow(c, runnerX, y - scale * 0.05, scale * 0.8, 0);
  athlete(c, runnerX, y, scale, {
    phase: 0.5,
    lean: 0.4,
    tilt: tilt * 0.35,
    colour: '#6ec6ff',
    shorts: '#12203c',
    arms: 'balance',
    air: 'ski',
    prop: 'ski',
  });

  // Spindrift off the edges at speed.
  if (!view.reduced) {
    state._sprayT = (state._sprayT ?? 0) + 0.016;
    if (state._sprayT > 0.05) {
      state._sprayT = 0;
      dust(fx, runnerX - scale * 0.42, y - scale * 0.02, {
        n: 2,
        colour: 'rgba(255,255,255,0.75)',
        speed: 34,
        size: scale * 0.05,
        up: -26,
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
