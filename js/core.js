// js/core.js — shared primitives for every event.
//
// Physics integration, input bookkeeping and scoring helpers live here so the
// six events stay small and behave identically where they should. Nothing in
// this file touches the DOM.

export const DT = 1 / 120;
const SUBSTEP = 0.004;
const EPS = 1e-9;

export function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

/** Deterministic PRNG so a given seed always replays the same run. */
export function mulberry32(seed) {
  let a = seed | 0;
  return function next() {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Advance a state with a fixed sub-step, whatever frame time the browser hands
 * us. Keeps a race identical at 30 fps, 60 fps or after a tab hitch.
 */
export function advance(state, dt, stepFn) {
  if (!(dt > 0)) return state;
  let remaining = Math.min(dt, 1);
  while (remaining > EPS) {
    const h = Math.min(remaining, SUBSTEP);
    remaining -= h;
    stepFn(state, h);
    if (state.done) break;
  }
  return state;
}

// ---------------------------------------------------------------------------
// Input bookkeeping
//
// The UI records what the player did; events decide what it means. A press is a
// monotonic counter so an event can consume one edge per frame without missing
// a tap that happened between frames.
// ---------------------------------------------------------------------------

export function createActions() {
  return { press: 0, held: false, since: 0, until: null };
}

export function notePress(actions, t) {
  actions.press += 1;
  actions.held = true;
  actions.since = t;
  actions.until = null;
}

export function noteRelease(actions, t) {
  if (!actions.held) return;
  actions.held = false;
  actions.until = t;
}

/** How long the current (or last) hold lasted at time `t`. */
export function holdDuration(actions, t) {
  const end = actions.held ? t : actions.until;
  if (end === null || end === undefined) return 0;
  return Math.max(0, end - actions.since);
}

/** True exactly once per press. */
export function consumePress(state) {
  if (state.actions.press > (state.pressSeen ?? 0)) {
    state.pressSeen = state.actions.press;
    return true;
  }
  return false;
}

// ---------------------------------------------------------------------------
// Scoring primitives
// ---------------------------------------------------------------------------

/** Points for a lower-is-better result (a time). Never negative. */
export function lowerBetter(value, reference, perUnit) {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.round((reference - value) * perUnit));
}

/** Points for a higher-is-better result (a distance or height). */
export function higherBetter(value, base, perUnit) {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.round((value - base) * perUnit));
}

/**
 * Event score from the rounds played: the mean, rounded once.
 * A missed round is excluded rather than scored as zero — otherwise a crash
 * would be indistinguishable from playing badly.
 */
export function summariseRounds(rounds) {
  const completed = rounds.filter((s) => s && Number.isFinite(s.total));
  if (!completed.length) return null;
  const score = Math.round(completed.reduce((a, s) => a + s.total, 0) / completed.length);
  return {
    rounds: completed.length,
    score,
    bestRound: Math.max(...completed.map((s) => s.total)),
    roundScores: completed.map((s) => s.total),
  };
}

/** First medal band whose minimum the score reaches. Bands must be descending. */
export function medalFor(score, bands) {
  return bands.find((m) => score >= m.min) ?? bands[bands.length - 1];
}

export const NO_MEDAL = { id: 'none', label: 'No medal', min: 0 };

export function bands(gold, silver, bronze) {
  return [
    { id: 'gold', label: 'Gold', min: gold },
    { id: 'silver', label: 'Silver', min: silver },
    { id: 'bronze', label: 'Bronze', min: bronze },
    NO_MEDAL,
  ];
}
