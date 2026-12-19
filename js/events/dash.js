// js/events/dash.js — 100 m Dash.
//
// Get set, react to the gun, then keep the stride rhythm. Reacting early is a
// false start; tapping out of time bleeds speed.

import {
  advance,
  consumePress,
  clamp,
  lowerBetter,
  summariseRounds,
  bands,
  medalFor,
  NO_MEDAL,
  mulberry32,
} from '../core.js';
import { coastTrack, coastRunner, trackCue } from './track-art.js?v=0.5.1';

const DISTANCE = 100;
const V_MAX = 11.4;
const ACCEL = 3.2;
const V_START = 4.6;
const BEAT = 0.54; // seconds per stride
const WINDOW = 0.11; // seconds before the beat boundary

const TIME_REFERENCE = 17;
const POINTS = { perSecond: 110, reaction: 320, rhythm: 620 };

const ROUND_NAMES = ['Opening heat', 'Semi-final', 'The final'];

function create({ round, difficulty, seed = 1 }) {
  const rand = mulberry32(seed * 7919 + round * 104729);
  return {
    kind: 'dash',
    actions: { press: 0, held: false, since: 0, until: null },
    pressSeen: 0,
    phase: 'set', // 'set' | 'run'
    t: 0,
    gunAt: 1.4 + rand() * 0.9,
    reaction: null,
    runStart: null,
    falseStart: false,
    x: 0,
    v: 0,
    rhythm: 0.55,
    presses: 0,
    beats: 0,
    hits: 0,
    pressThisBeat: false,
    nextBeat: 0,
    done: false,
    finishTime: null,
    startFlash: 0,
    difficulty,
  };
}

function inBeatWindow(state) {
  return state.t <= state.nextBeat + 1e-9 && Math.abs(state.t - state.nextBeat) <= WINDOW;
}

function step(state, dt) {
  if (state.done) return;
  const pressed = consumePress(state);

  if (state.phase === 'set') {
    if (pressed && state.t < state.gunAt) {
      // Jumped the gun. One false start only: the clock restarts and the race
      // costs you half a second, but repeated presses cannot re-trigger it.
      if (!state.falseStart) {
        state.falseStart = true;
        state.reaction = -(state.gunAt - state.t);
        state.gunAt = state.t + 0.4;
      }
    } else if (pressed) {
      state.reaction = state.t - state.gunAt;
      state.runStart = state.t;
      state.phase = 'run';
      state.nextBeat = state.t + BEAT * 0.5;
      state.startFlash = 1;
    }
    if (state.phase === 'set' && state.t >= state.gunAt + 0.9) {
      // Never moved: a slow start rather than an endless wait.
      state.reaction = 0.9;
      state.runStart = state.t;
      state.phase = 'run';
      state.nextBeat = state.t + BEAT * 0.5;
    }
  } else if (pressed) {
    state.presses += 1;
    // A press only pays if it lands on the beat; a flurry of taps breaks the
    // rhythm instead of gaming it.
    // Only the upcoming beat is eligible. A late press after its boundary
    // must not be retroactively credited when the tick resolves that beat.
    if (inBeatWindow(state)) state.pressThisBeat = true;
    else state.rhythm = Math.max(0, state.rhythm * 0.93);
  }

  advance(state, dt, tick);
  state.startFlash = Math.max(0, state.startFlash - dt * 3);
}

function tick(state, h) {
  state.t += h;
  if (state.phase !== 'run') return;

  if (state.t >= state.nextBeat) {
    state.beats += 1;
    if (state.pressThisBeat) {
      state.hits += 1;
      state.rhythm = clamp(state.rhythm + (1 - state.rhythm) * 0.3, 0, 1);
    } else {
      state.rhythm = Math.max(0, state.rhythm * 0.86);
    }
    state.pressThisBeat = false;
    state.nextBeat += BEAT;
  }

  state.v = Math.min(V_MAX, state.v + ACCEL * h);
  state.x += state.v * (0.68 + 0.32 * state.rhythm) * h;

  if (state.x >= DISTANCE) {
    state.finishTime =
      state.t - (state.runStart ?? 0) - (state.x - DISTANCE) / Math.max(state.v, 0.1);
    state.x = DISTANCE;
    state.done = true;
  }
}

function score(state) {
  const raw = Number.isFinite(state.finishTime) ? state.finishTime : TIME_REFERENCE;
  const time = raw + (state.falseStart ? 0.5 : 0);
  const timePoints = lowerBetter(time, TIME_REFERENCE, POINTS.perSecond);
  const reaction = Math.max(0, state.reaction ?? 0.9);
  const reactionPoints = Math.round(POINTS.reaction * clamp((0.65 - reaction) / 0.5, 0, 1));
  const rhythmPoints = Math.round(POINTS.rhythm * state.rhythm);
  const total = timePoints + reactionPoints + rhythmPoints;

  const notes = [];
  if (state.falseStart) notes.push('False start — half a second gone.');
  else if (reaction < 0.2) notes.push(`Lightning reaction: ${reaction.toFixed(2)} s.`);
  else notes.push(`Reaction ${reaction.toFixed(2)} s.`);
  notes.push(`On beat ${state.hits} of ${state.beats}.`);

  return {
    done: state.done,
    total,
    headline: `${time.toFixed(2)} s`,
    verdict: notes.join(' '),
    notes,
    rows: [
      ['Race time', `${time.toFixed(2)} s`],
      ['Time points', timePoints],
      ['Reaction', `${reaction.toFixed(2)} s → ${reactionPoints}`],
      ['Stride rhythm', `${Math.round(state.rhythm * 100)}% → ${rhythmPoints}`],
      ['Race total', total, true],
    ],
  };
}

function draw(c, state, view) {
  coastTrack(c, view, DISTANCE, '100 M DASH');
  const set = state.phase === 'set';
  const runner = coastRunner(c, view, state, set ? 'ready' : state.x < 2.6 ? 'launch' : 'run');
  if (state.done) return;
  if (set) {
    const go = state.t >= state.gunAt;
    trackCue(c, view, runner.x, go ? 'GO!' : state.falseStart ? 'FALSE START' : 'GET SET', go ? 'hot' : state.falseStart ? 'miss' : 'dark');
  } else {
    const hot = inBeatWindow(state);
    const landed = state.pressThisBeat && hot;
    const progress = clamp(1 - (state.nextBeat - state.t) / BEAT, 0, 1);
    trackCue(c, view, runner.x, landed ? 'ON BEAT' : hot ? 'TAP' : 'RHYTHM', landed ? 'hit' : hot ? 'hot' : 'dark', progress, hot);
  }
}

function hud(state) {
  const elapsed = state.runStart === null ? 0 : state.t - state.runStart;
  return {
    primary: state.phase === 'set' ? '—' : elapsed.toFixed(2),
    secondary: `⚡${Math.round(state.rhythm * 100)}%`,
    hot: state.rhythm > 0.75,
    pips: [],
  };
}

const medalBands = bands(1560, 1400, 1200);

export default {
  id: 'summer-100m',
  name: '100 m Dash',
  seasonId: 'summer',
  icon: '◆',
  blurb: 'React to the gun, then hold the beat.',
  input: 'press',
  controlHint: 'Space or tap — react, then keep the beat',
  buttonLabel: 'GO',
  rounds: ROUND_NAMES.length,
  roundName: (i) => ROUND_NAMES[i] ?? `Heat ${i + 1}`,
  medals: medalBands,
  create,
  step,
  score,
  draw,
  hud,
  scoreEvent: summariseRounds,
  medalFor: (s) => medalFor(s, medalBands) ?? NO_MEDAL,
  background: 'custom',
  trackArcade: true,
};