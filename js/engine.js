// js/engine.js — pure hurdle-race simulation.
//
// No DOM, no globals, no timers: every function is deterministic in its inputs,
// so the same script replays identically in the browser, in Node tests and in
// the balance harness. The UI owns rendering and input; this owns the physics.

export const DISTANCE = 110; // metres, the standard short hurdles race

// Jump arc. One tap = one jump; you cannot jump again while airborne.
export const JUMP_DURATION = 0.46; // seconds off the ground
export const JUMP_HEIGHT = 0.95; // metres at the apex of the arc
export const CLEAR_HEIGHT = 0.88; // apex-band height that clears cleanly (~0.12 s window)
export const SCRAPE_HEIGHT = 0.42; // below this you hit the hurdle

// Running model. Speed only builds while your feet are on the track, so every
// jump costs momentum and every stumble costs a lot more.
export const V_START = 6.0; // m/s leaving the blocks
export const V_MAX = 10.2; // m/s flat out
export const ACCEL = 1.55; // m/s^2 while grounded
export const STUMBLE_TIME = 0.9; // seconds of no acceleration after a hit
export const CLEAN_BOOST = 0.12; // m/s per clean clearance, capped at V_MAX

const EPS = 1e-9;
const SUBSTEP = 0.004; // fixed integration step: deterministic across frame rates

/** Height of the athlete's feet above the track at airborne time `airT`. */
export function jumpHeight(airT) {
  if (airT < 0 || airT > JUMP_DURATION) return 0;
  const u = airT / JUMP_DURATION;
  return 4 * JUMP_HEIGHT * u * (1 - u);
}

/**
 * Create a race.
 * @param {{ hurdles?: number[], seed?: number }} opts hurdle positions in metres
 */
export function createRace({ hurdles = [], seed = 1 } = {}) {
  return {
    t: 0,
    x: 0,
    v: V_START,
    airborne: false,
    airT: 0,
    height: 0,
    stumbleTimer: 0,
    hurdles: hurdles.map((d) => ({ d, status: 'pending', at: null })),
    events: [],
    jumps: 0,
    clean: 0,
    scraped: 0,
    stumbled: 0,
    combo: 0,
    maxCombo: 0,
    finished: false,
    finishTime: null,
    seed,
  };
}

/** Attempt a jump. Returns true if the athlete actually left the ground. */
export function jump(state) {
  if (state.finished || state.airborne) return false;
  state.airborne = true;
  state.airT = 0;
  state.height = 0;
  state.jumps += 1;
  return true;
}

/** Advance the simulation by `dt` seconds (any size; it is sub-stepped). */
export function step(state, dt) {
  if (state.finished || !(dt > 0)) return state;
  let remaining = Math.min(dt, 1); // never integrate a huge tab-restore in one go
  while (remaining > EPS && !state.finished) {
    const h = Math.min(remaining, SUBSTEP);
    remaining -= h;
    advance(state, h);
  }
  return state;
}

function advance(state, h) {
  state.t += h;

  if (state.airborne) {
    state.airT += h;
    if (state.airT >= JUMP_DURATION - EPS) {
      state.airborne = false;
      state.airT = 0;
      state.height = 0;
    } else {
      state.height = jumpHeight(state.airT);
    }
  } else {
    state.height = 0;
    if (state.stumbleTimer > 0) {
      state.stumbleTimer = Math.max(0, state.stumbleTimer - h);
    } else if (state.v < V_MAX) {
      state.v = Math.min(V_MAX, state.v + ACCEL * h);
    }
  }

  const prevX = state.x;
  state.x += state.v * h;

  for (let i = 0; i < state.hurdles.length; i += 1) {
    const hu = state.hurdles[i];
    if (hu.status !== 'pending') continue;
    if (prevX < hu.d && state.x >= hu.d) {
      resolveHurdle(state, hu, i);
    }
  }

  if (state.x >= DISTANCE) {
    // Interpolate the exact crossing point so finish time does not wobble with
    // the substep size.
    const overshoot = state.x - DISTANCE;
    state.finishTime = Math.max(0, state.t - (state.v > 0 ? overshoot / state.v : 0));
    state.x = DISTANCE;
    state.finished = true;
    state.airborne = false;
    state.airT = 0;
    state.height = 0;
  }
}

function resolveHurdle(state, hu, index) {
  let result;
  if (!state.airborne) result = 'stumble';
  else if (state.height >= CLEAR_HEIGHT) result = 'clean';
  else if (state.height >= SCRAPE_HEIGHT) result = 'scraped';
  else result = 'stumble';

  hu.status = result;
  hu.at = state.t;

  if (result === 'clean') {
    state.clean += 1;
    state.combo += 1;
    state.maxCombo = Math.max(state.maxCombo, state.combo);
    state.v = Math.min(V_MAX, state.v + CLEAN_BOOST);
  } else if (result === 'scraped') {
    state.scraped += 1;
    state.combo = 0;
    state.v *= 0.85;
  } else {
    state.stumbled += 1;
    state.combo = 0;
    state.v *= 0.55;
    state.stumbleTimer = STUMBLE_TIME;
  }

  state.events.push({ type: 'hurdle', index, d: hu.d, result, t: hu.at, combo: state.combo });
}
