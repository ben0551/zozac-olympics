// js/events/hurdles.js — 110 m Hurdles.
//
// Run automatically, jump the ten hurdles, keep the rhythm. One button.

import {
  advance,
  consumePress,
  lowerBetter,
  summariseRounds,
  bands,
  medalFor,
  NO_MEDAL,
} from '../core.js';

const DISTANCE = 110;

const JUMP_DURATION = 0.46;
const JUMP_HEIGHT = 0.95;
const CLEAR_HEIGHT = 0.88; // ~0.12 s window: timing matters, mashing does not
const SCRAPE_HEIGHT = 0.42;

const V_START = 6.0;
const V_MAX = 10.2;
const ACCEL = 1.55;
const STUMBLE_TIME = 0.9;
const CLEAN_BOOST = 0.12;

const HURDLE_COUNT = 10;
const FIRST_HURDLE = 15;
const SPACING_START = 10.0;
const SPACING_END = 7.8;

const TIME_REFERENCE = 22;
const POINTS = { perSecond: 120, perClean: 80, perCombo: 40 };

export const ROUND_NAMES = [
  'Opening heat',
  'Second heat',
  'Quarter-final',
  'Semi-final A',
  'Semi-final B',
  'Consolation',
  'Championship',
  'The final',
];

export function hurdleLayout(roundIndex) {
  const n = ROUND_NAMES.length;
  const k = n > 1 ? roundIndex / (n - 1) : 0;
  const spacing = SPACING_START + (SPACING_END - SPACING_START) * k;
  const out = [];
  for (let i = 0; i < HURDLE_COUNT; i += 1) out.push(FIRST_HURDLE + i * spacing);
  if (out[out.length - 1] > DISTANCE - 8) {
    const usable = DISTANCE - 8 - FIRST_HURDLE;
    const step = usable / (HURDLE_COUNT - 1);
    return Array.from({ length: HURDLE_COUNT }, (_, i) => FIRST_HURDLE + i * step);
  }
  return out;
}

export function jumpHeight(airT) {
  if (airT < 0 || airT > JUMP_DURATION) return 0;
  const u = airT / JUMP_DURATION;
  return 4 * JUMP_HEIGHT * u * (1 - u);
}

function create({ round, difficulty }) {
  return {
    kind: 'hurdles',
    actions: { press: 0, held: false, since: 0, until: null },
    pressSeen: 0,
    t: 0,
    x: 0,
    v: V_START,
    airborne: false,
    airT: 0,
    height: 0,
    stumbleTimer: 0,
    hurdles: hurdleLayout(round).map((d) => ({ d, status: 'pending' })),
    clean: 0,
    scraped: 0,
    stumbled: 0,
    jumps: 0,
    combo: 0,
    maxCombo: 0,
    flinch: 0,
    done: false,
    finishTime: null,
    distance: DISTANCE,
    difficulty,
  };
}

function step(state, dt) {
  if (state.done) return;
  if (consumePress(state) && !state.airborne) {
    state.airborne = true;
    state.airT = 0;
    state.jumps += 1;
  }
  advance(state, dt, tick);
}

function tick(state, h) {
  state.t += h;
  state.flinch = Math.max(0, state.flinch - h * 4);

  if (state.airborne) {
    state.airT += h;
    if (state.airT >= JUMP_DURATION) {
      state.airborne = false;
      state.airT = 0;
      state.height = 0;
    } else {
      state.height = jumpHeight(state.airT);
    }
  } else {
    state.height = 0;
    if (state.stumbleTimer > 0) state.stumbleTimer = Math.max(0, state.stumbleTimer - h);
    else if (state.v < V_MAX) state.v = Math.min(V_MAX, state.v + ACCEL * h);
  }

  const prevX = state.x;
  state.x += state.v * h;

  for (const hu of state.hurdles) {
    if (hu.status !== 'pending' || prevX >= hu.d || state.x < hu.d) continue;
    const result = !state.airborne
      ? 'stumble'
      : state.height >= CLEAR_HEIGHT
        ? 'clean'
        : state.height >= SCRAPE_HEIGHT
          ? 'scraped'
          : 'stumble';

    hu.status = result;
    if (result === 'clean') {
      state.clean += 1;
      state.combo += 1;
      state.maxCombo = Math.max(state.maxCombo, state.combo);
      state.v = Math.min(V_MAX, state.v + CLEAN_BOOST);
    } else if (result === 'scraped') {
      state.scraped += 1;
      state.combo = 0;
      state.v *= 0.85;
      state.flinch = 1;
    } else {
      state.stumbled += 1;
      state.combo = 0;
      state.v *= 0.55;
      state.stumbleTimer = STUMBLE_TIME;
      state.flinch = 1;
    }
  }

  if (state.x >= DISTANCE) {
    const overshoot = state.x - DISTANCE;
    state.finishTime = Math.max(0, state.t - (state.v > 0 ? overshoot / state.v : 0));
    state.x = DISTANCE;
    state.done = true;
  }
}

function score(state) {
  const time = Number.isFinite(state.finishTime) ? state.finishTime : TIME_REFERENCE;
  const timePoints = lowerBetter(time, TIME_REFERENCE, POINTS.perSecond);
  const cleanPoints = state.clean * POINTS.perClean;
  const comboBonus = state.maxCombo * POINTS.perCombo;
  const total = timePoints + cleanPoints + comboBonus;

  const notes = [];
  if (state.stumbled) notes.push(`${state.stumbled} stumble${state.stumbled > 1 ? 's' : ''} cost you speed.`);
  if (state.scraped) notes.push(`${state.scraped} hurdle${state.scraped > 1 ? 's' : ''} clipped.`);
  if (!state.stumbled && !state.scraped) notes.push('Ten clean hurdles. That is the run.');

  return {
    done: state.done,
    total,
    headline: `${time.toFixed(2)} s`,
    verdict: notes.join(' '),
    notes,
    rows: [
      ['Race time', `${time.toFixed(2)} s`],
      ['Time points', timePoints],
      ['Clean hurdles', `${state.clean} × ${POINTS.perClean} = ${cleanPoints}`],
      ['Best combo', `${state.maxCombo} × ${POINTS.perCombo} = ${comboBonus}`],
      ['Race total', total, true],
    ],
  };
}

// ---------------------------------------------------------------------------
// Drawing
// ---------------------------------------------------------------------------

function draw(c, state, view) {
  const { w, h, groundY, runnerX, camX, ppm, visual } = view;

  const finishX = (DISTANCE - camX) * ppm;
  if (finishX > -20 && finishX < w + 20) {
    const band = h - groundY;
    const stripes = 8;
    for (let i = 0; i < stripes; i += 1) {
      c.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.9)' : 'rgba(20,25,45,0.9)';
      c.fillRect(finishX - 6, groundY + (band / stripes) * i, 12, band / stripes);
    }
  }

  const shakeX = state.flinch > 0 && !view.reduced ? (Math.random() - 0.5) * 6 * state.flinch : 0;

  for (const hu of state.hurdles) {
    const x = (hu.d - camX) * ppm + shakeX;
    if (x < -60 || x > w + 60) continue;
    const heightPx = 0.84 * visual;
    const postW = Math.max(3, heightPx * 0.07);
    c.fillStyle =
      hu.status === 'clean'
        ? 'rgba(94, 224, 160, 0.85)'
        : hu.status === 'stumble'
          ? 'rgba(255, 107, 107, 0.9)'
          : '#ffb703';
    c.fillRect(x - postW / 2, groundY - heightPx, postW, heightPx);
    c.fillRect(x + postW * 3 - postW / 2, groundY - heightPx, postW, heightPx);
    c.fillRect(x - postW / 2, groundY - heightPx, postW * 4, postW * 1.6);
  }

  drawRunner(c, runnerX + shakeX, groundY - state.height * visual, visual, state);
}

function drawRunner(c, x, y, scale, state) {
  const shadow = c.createRadialGradient(x, y, 0, x, y, 0.5 * scale);
  shadow.addColorStop(0, 'rgba(0,0,0,0.45)');
  shadow.addColorStop(1, 'rgba(0,0,0,0)');
  c.save();
  c.globalAlpha = Math.max(0.15, 0.5 - state.height * 0.35);
  c.fillStyle = shadow;
  c.beginPath();
  c.ellipse(x, y + 2, 0.42 * scale, 0.09 * scale, 0, 0, Math.PI * 2);
  c.fill();
  c.restore();

  const hipY = y - 0.92 * scale;
  const shoulderY = y - 1.42 * scale;
  const headY = y - 1.64 * scale;

  const phase = (state.x * 2.2) % (Math.PI * 2);
  const stride = state.airborne ? 0.35 : Math.sin(phase);
  const stride2 = state.airborne ? -0.75 : Math.sin(phase + Math.PI);

  c.lineCap = 'round';
  c.lineJoin = 'round';

  c.strokeStyle = '#f4f6fc';
  c.lineWidth = Math.max(2, 0.1 * scale);
  c.beginPath();
  c.moveTo(x, hipY);
  c.lineTo(x, shoulderY);
  c.stroke();

  for (const s of [stride, stride2]) {
    c.beginPath();
    c.moveTo(x, hipY);
    c.lineTo(x + s * 0.3 * scale, hipY + 0.42 * scale);
    c.lineTo(x + s * 0.58 * scale, y - Math.abs(s) * 0.14 * scale);
    c.stroke();
  }

  c.strokeStyle = '#c9d4ee';
  for (const s of [-stride, -stride2]) {
    c.beginPath();
    c.moveTo(x, shoulderY);
    c.lineTo(x + s * 0.26 * scale, shoulderY + 0.22 * scale);
    c.lineTo(x + s * 0.44 * scale, shoulderY + 0.42 * scale);
    c.stroke();
  }

  c.fillStyle = '#ffb703';
  c.beginPath();
  c.moveTo(x - 0.14 * scale, shoulderY + 0.02 * scale);
  c.lineTo(x + 0.14 * scale, shoulderY + 0.02 * scale);
  c.lineTo(x + 0.11 * scale, hipY - 0.02 * scale);
  c.lineTo(x - 0.11 * scale, hipY - 0.02 * scale);
  c.closePath();
  c.fill();

  c.fillStyle = '#f4f6fc';
  c.beginPath();
  c.arc(x, headY, 0.11 * scale, 0, Math.PI * 2);
  c.fill();
}

function hud(state) {
  return {
    primary: state.t.toFixed(2),
    secondary: `×${state.combo}`,
    hot: state.combo > 0,
    pips: state.hurdles.map((hu) => hu.status),
  };
}

export default {
  id: 'hurdles-110m',
  name: '110 m Hurdles',
  seasonId: 'summer',
  icon: '▮',
  blurb: 'Eight races, ten hurdles, one rhythm.',
  input: 'press',
  controlHint: 'Space or tap — jump',
  buttonLabel: 'JUMP',
  rounds: ROUND_NAMES.length,
  roundName: (i) => ROUND_NAMES[i] ?? `Round ${i + 1}`,
  medals: bands(1900, 1350, 780),
  create,
  step,
  score,
  draw,
  hud,
  scoreEvent: summariseRounds,
  medalFor: (score) => medalFor(score, bands(1900, 1350, 780)) ?? NO_MEDAL,
};
