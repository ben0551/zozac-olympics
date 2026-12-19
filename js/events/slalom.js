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
import { drawSlalomArt } from './slalom-art.js?v=0.5.0';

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

/** Screen-space projection of the same lane window the simulation scores. */
export function projectSlalom(state, { w, h }) {
  const half = Math.min(w * 0.36, Math.max(w * 0.29, h * 0.66));
  const y = h * 0.32;
  const viewAhead = (h * 0.89 - y) / 30;
  const at = (distance) => y + (distance - state.x) * viewAhead;
  const laneX = (lane) => w / 2 + lane * half * SKIER_LANE_SCALE;
  return {
    at,
    half,
    laneX,
    skier: { x: laneX(state.lane), y },
    gate: ({ side, d }) => {
      const { min, max } = gateLaneWindow(side);
      return { left: laneX(min), right: laneX(max), y: at(d) };
    },
  };
}

function draw(c, state, view) {
  const next = state.gates.find((g) => g.status === 'pending');
  drawSlalomArt(c, state, view, projectSlalom(state, view), COURSE, next, next && inGateWindow(state.lane, next.side));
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