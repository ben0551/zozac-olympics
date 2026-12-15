// js/event.js — the Hurdles event: programme, scoring and medals.
//
// One scoring module, one rounding rule. Everything downstream (round result,
// event result, medal, season total, overall total) is derived from the numbers
// produced here — never recomputed with a different formula.

import { DISTANCE } from './engine.js';

export const EVENT_ID = 'hurdles-110m';
export const SEASON_ID = 'summer';

// Eight races, tightening. Hurdle count is constant; the spacing shrinks, so
// the jump rhythm gets faster each round instead of the arc changing.
const HURDLE_COUNT = 10;
const FIRST_HURDLE = 15;
const SPACING_START = 10.0;
const SPACING_END = 7.8;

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

/** Hurdle positions for round index 0..7. */
export function hurdleLayout(roundIndex) {
  const n = ROUND_NAMES.length;
  const k = n > 1 ? roundIndex / (n - 1) : 0;
  const spacing = SPACING_START + (SPACING_END - SPACING_START) * k;
  const out = [];
  for (let i = 0; i < HURDLE_COUNT; i += 1) out.push(FIRST_HURDLE + i * spacing);
  if (out[out.length - 1] > DISTANCE - 8) {
    // Never place a hurdle in the run-in; compress instead.
    const usable = DISTANCE - 8 - FIRST_HURDLE;
    const step = usable / (HURDLE_COUNT - 1);
    return Array.from({ length: HURDLE_COUNT }, (_, i) => FIRST_HURDLE + i * step);
  }
  return out;
}

export function roundConfig(roundIndex) {
  return {
    round: roundIndex + 1,
    total: ROUND_NAMES.length,
    name: ROUND_NAMES[roundIndex] ?? `Round ${roundIndex + 1}`,
    hurdles: hurdleLayout(roundIndex),
    difficulty: roundIndex / Math.max(1, ROUND_NAMES.length - 1),
  };
}

export const ROUND_COUNT = ROUND_NAMES.length;

// ---------------------------------------------------------------------------
// Scoring
// ---------------------------------------------------------------------------

// A finish slower than this scores nothing on time. Calibrated from
// tools/balance.mjs: a competent run is ~13-15 s, a poor one ~19 s.
export const TIME_REFERENCE = 22;

export const POINTS = {
  perSecondUnderReference: 120,
  perCleanHurdle: 80,
  perCombo: 40,
};

/** Score one finished race. Pure function of the race state from engine.js. */
export function scoreRace(race) {
  const time = Number.isFinite(race.finishTime) ? race.finishTime : TIME_REFERENCE;
  const timePoints = Math.max(0, Math.round((TIME_REFERENCE - time) * POINTS.perSecondUnderReference));
  const cleanPoints = race.clean * POINTS.perCleanHurdle;
  const comboBonus = race.maxCombo * POINTS.perCombo;
  return {
    time,
    timePoints,
    cleanPoints,
    comboBonus,
    total: timePoints + cleanPoints + comboBonus,
    clean: race.clean,
    scraped: race.scraped,
    stumbled: race.stumbled,
    jumps: race.jumps,
    maxCombo: race.maxCombo,
  };
}

// Medal bands apply to the event total (best of the eight rounds is NOT used —
// see docs/decisions.md: the event total is the mean of every completed round,
// so a single lucky race cannot carry the whole event).
export const MEDALS = [
  { id: 'gold', label: 'Gold', min: 1900 },
  { id: 'silver', label: 'Silver', min: 1350 },
  { id: 'bronze', label: 'Bronze', min: 780 },
  { id: 'none', label: 'No medal', min: 0 },
];

export function medalFor(eventScore) {
  return MEDALS.find((m) => eventScore >= m.min) ?? MEDALS[MEDALS.length - 1];
}

/** Aggregate the per-round scores into one event result. */
export function summariseEvent(roundScores) {
  const completed = roundScores.filter((s) => Number.isFinite(s?.total));
  if (!completed.length) return null;
  const sum = completed.reduce((a, s) => a + s.total, 0);
  const score = Math.round(sum / completed.length);
  return {
    eventId: EVENT_ID,
    seasonId: SEASON_ID,
    rounds: completed.length,
    roundScores: completed.map((s) => s.total),
    bestRound: Math.max(...completed.map((s) => s.total)),
    totalTime: Math.round(completed.reduce((a, s) => a + s.time, 0) * 100) / 100,
    clean: completed.reduce((a, s) => a + s.clean, 0),
    stumbled: completed.reduce((a, s) => a + s.stumbled, 0),
    score,
    medal: medalFor(score).id,
  };
}
