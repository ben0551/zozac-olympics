// js/events/hurdles.js — 110 m Hurdles.
//
// Run automatically, jump the ten hurdles, keep the rhythm. One button.

import { coastTrack, coastRunner, hurdleRail, hurdleArrow, trackCue } from './track-art.js?v=0.5.1';
import { dust, spark, shards, ring, pop, addShake, flash, confetti } from '../fx.js';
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
  'Semi-final',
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

/** Screen-space anchor for effects, captured by the last draw. */
function anchor(state) {
  const vw = state.vw;
  if (!vw) return null;
  return { fx: state.fx, x: vw.runnerX, ground: vw.groundY, visual: vw.visual };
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
      const a = anchor(state);
      if (a) {
        dust(a.fx, a.x, a.ground, { n: 7, colour: 'rgba(206,222,255,0.5)', speed: 46, size: a.visual * 0.028 });
        ring(a.fx, a.x, a.ground, { r0: 3, r1: a.visual * 0.42, colour: '214,226,255', life: 0.3, width: 2 });
      }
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
    const a = anchor(state);
    if (result === 'clean') {
      state.clean += 1;
      state.combo += 1;
      state.maxCombo = Math.max(state.maxCombo, state.combo);
      state.v = Math.min(V_MAX, state.v + CLEAN_BOOST);
      state.cheer = 1;
      if (a) {
        spark(a.fx, a.x, a.ground - state.height * a.visual * 0.8, { n: 9, colour: '255,214,120', speed: 130, size: a.visual * 0.014 });
        ring(a.fx, a.x, a.ground - a.visual * 0.5, { r0: 6, r1: a.visual * 0.55, colour: '255,183,3', life: 0.36, width: 2.5 });
        if (state.combo >= 2) {
          pop(a.fx, a.x + a.visual * 0.5, a.ground - a.visual * 1.5, `×${state.combo}`, {
            colour: '#ffd166',
            size: Math.round(a.visual * 0.13),
            life: 0.8,
          });
        }
        addShake(a.fx, 0.16);
      }
    } else if (result === 'scraped') {
      state.scraped += 1;
      state.combo = 0;
      state.v *= 0.85;
      state.flinch = 1;
      if (a) {
        shards(a.fx, a.x + a.visual * 0.3, a.ground - state.height * a.visual, { n: 6, colour: '255,183,3', speed: 130, size: a.visual * 0.02 });
        addShake(a.fx, 0.3);
        pop(a.fx, a.x + a.visual * 0.45, a.ground - a.visual * 1.5, 'CLIP', { colour: '#ffb703', size: Math.round(a.visual * 0.11) });
      }
    } else {
      state.stumbled += 1;
      state.combo = 0;
      state.v *= 0.55;
      state.stumbleTimer = STUMBLE_TIME;
      state.flinch = 1;
      if (a) {
        shards(a.fx, a.x + a.visual * 0.3, a.ground - a.visual * 0.5, { n: 10, colour: '255,107,107', speed: 190, size: a.visual * 0.024 });
        addShake(a.fx, 0.8);
        flash(a.fx, 0.5, '255,107,107');
        pop(a.fx, a.x + a.visual * 0.5, a.ground - a.visual * 1.55, 'STUMBLE', { colour: '#ff6b6b', size: Math.round(a.visual * 0.12) });
      }
    }
  }

  // Footfall dust: one small puff per stride, so the ground reacts to the runner.
  if (!state.airborne && state.stumbleTimer <= 0) {
    state._dustT = (state._dustT ?? 0) + h;
    if (state._dustT > 0.115) {
      state._dustT = 0;
      const a = anchor(state);
      if (a) dust(a.fx, a.x - a.visual * 0.1, a.ground, { n: 2, colour: 'rgba(200,216,248,0.32)', speed: 26, size: a.visual * 0.016, up: -14 });
    }
  }

  state.cheer = Math.max(0, (state.cheer ?? 0) - h * 1.6);

  if (state.x >= DISTANCE) {
    const overshoot = state.x - DISTANCE;
    state.finishTime = Math.max(0, state.t - (state.v > 0 ? overshoot / state.v : 0));
    state.x = DISTANCE;
    if (!state.finishedAt) {
      state.finishedAt = state.t;
      const a = anchor(state);
      if (a) {
        confetti(a.fx, a.x + a.visual * 0.25, a.ground - a.visual * 1.1, { n: 34 });
        flash(a.fx, 0.4, '255,240,200');
        addShake(a.fx, 0.2);
      }
    }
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
  if (!state.stumbled && !state.scraped && state.clean >= HURDLE_COUNT) {
    notes.push('Ten clean hurdles. That is the run.');
  } else if (state.clean > 0) {
    notes.push(`${state.clean} of ${HURDLE_COUNT} clean.`);
  }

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

function draw(c, state, view) {
  coastTrack(c, view, DISTANCE, '110 M HURDLES');
  const next = state.hurdles.find((hu) => hu.status === 'pending');
  const eta = next ? (next.d - state.x) / Math.max(0.1, state.v) : Infinity;
  // Pressing starts an airborne step immediately; speed stays constant until landing.
  const hot = !state.airborne && jumpHeight(eta) >= CLEAR_HEIGHT;
  const { camX, ppm, w } = view;
  const pose = state.flinch > .27 || state.stumbleTimer > .52 ? 'stumble'
    : state.airborne ? (state.airT >= JUMP_DURATION * .71 ? 'land' : 'jump') : 'run';
  for (const hu of state.hurdles) {
    const x = (hu.d - camX) * ppm;
    if (x > -36 && x < w + 36 && hu.d <= state.x) hurdleRail(c, view, hu, false);
  }
  const runner = coastRunner(c, view, state, pose);
  for (const hu of state.hurdles) {
    const x = (hu.d - camX) * ppm;
    if (x > -36 && x < w + 36 && hu.d > state.x) hurdleRail(c, view, hu, hu === next && hot);
  }
  if (state.done) return;
  if (next && eta < .95) hurdleArrow(c, view, (next.d - camX) * ppm, hot);
  if (state.flinch > .27) trackCue(c, view, runner.x, state.stumbleTimer > 0 ? 'STUMBLE' : 'CLIPPED', 'miss');
  else if (hot) trackCue(c, view, runner.x, 'JUMP', 'hot');
  else if (state.airborne && state.cheer > .55) trackCue(c, view, runner.x, 'CLEAR', 'hit');
  else if (next && eta < .95 && !state.airborne) trackCue(c, view, runner.x, 'GET READY', 'dark');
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
  blurb: 'Three rounds, ten hurdles, one rhythm.',
  input: 'press',
  controlHint: 'Space or tap — jump',
  buttonLabel: 'JUMP',
  rounds: ROUND_NAMES.length,
  roundName: (i) => ROUND_NAMES[i] ?? `Round ${i + 1}`,
  speedHint: (s) => Math.max(0, Math.min(1, (s.v - 6.8) / 3.2)),
  medals: bands(1900, 1350, 780),
  create,
  step,
  score,
  draw,
  background: 'custom',
  trackArcade: true,
  flightFxAnchor: true,
  hud,
  scoreEvent: summariseRounds,
  medalFor: (score) => medalFor(score, bands(1900, 1350, 780)) ?? NO_MEDAL,
};