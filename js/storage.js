// js/storage.js — device-local persistence.
//
// Everything here is untrusted input on the way back in: a save is validated and
// repaired field by field rather than cast. The nickname is a display label, not
// an identity, and nothing personal is stored beyond it.

export const SAVE_KEY = 'zozac-olympics/v1';
export const SCHEMA_VERSION = 1;
export const NICKNAME_MAX = 14;

/** The save shape used when there is nothing on the device. */
export function defaultState() {
  return {
    schemaVersion: SCHEMA_VERSION,
    nickname: '',
    results: {}, // eventId -> best event result
    settings: { reducedMotion: null, sound: false },
  };
}

function storage() {
  try {
    // Private-mode Safari and some embedded webviews throw on access.
    const s = globalThis.localStorage;
    if (!s) return null;
    const probe = '__zozac_probe__';
    s.setItem(probe, '1');
    s.removeItem(probe);
    return s;
  } catch {
    return null;
  }
}

/** Clean a nickname: trim, collapse whitespace, clamp length, drop control chars. */
export function sanitiseNickname(value) {
  if (typeof value !== 'string') return '';
  return value
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, NICKNAME_MAX);
}

const MEDAL_IDS = new Set(['gold', 'silver', 'bronze', 'none']);

function num(value, fallback = 0) {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function cleanResult(raw, knownEventIds) {
  if (!raw || typeof raw !== 'object') return null;
  const eventId = typeof raw.eventId === 'string' ? raw.eventId : '';
  if (!knownEventIds.has(eventId)) return null;
  const score = Math.max(0, Math.round(num(raw.score)));
  if (!score) return null;
  return {
    eventId,
    seasonId: typeof raw.seasonId === 'string' ? raw.seasonId : '',
    score,
    medal: MEDAL_IDS.has(raw.medal) ? raw.medal : 'none',
    rounds: Math.max(0, Math.round(num(raw.rounds))),
    bestRound: Math.max(0, Math.round(num(raw.bestRound))),
    at: Math.max(0, Math.round(num(raw.at))),
  };
}

/**
 * Validate and repair a parsed save against the current event catalogue.
 * Unknown events are dropped; a changed roster never leaves stale records behind.
 * @param {unknown} raw
 * @param {Set<string>} knownEventIds
 */
export function migrate(raw, knownEventIds) {
  const state = defaultState();
  if (!raw || typeof raw !== 'object') return state;

  state.nickname = sanitiseNickname(raw.nickname);

  const results = raw.results && typeof raw.results === 'object' ? raw.results : {};
  for (const key of Object.keys(results)) {
    const cleaned = cleanResult(results[key], knownEventIds);
    if (!cleaned) continue;
    const existing = state.results[cleaned.eventId];
    // Keep the better run; results are best-per-event so a bad night cannot
    // erase a good one.
    if (!existing || cleaned.score > existing.score) state.results[cleaned.eventId] = cleaned;
  }

  const settings = raw.settings && typeof raw.settings === 'object' ? raw.settings : {};
  state.settings.reducedMotion =
    typeof settings.reducedMotion === 'boolean' ? settings.reducedMotion : null;
  state.settings.sound = settings.sound === true;

  return state;
}

export function load(knownEventIds, store = storage()) {
  if (!store) return defaultState();
  try {
    const text = store.getItem(SAVE_KEY);
    if (!text) return defaultState();
    return migrate(JSON.parse(text), knownEventIds);
  } catch {
    // A corrupted save is not a reason to refuse to play.
    return defaultState();
  }
}

export function save(state, store = storage()) {
  if (!store) return false;
  try {
    store.setItem(SAVE_KEY, JSON.stringify({ ...state, schemaVersion: SCHEMA_VERSION }));
    return true;
  } catch {
    return false;
  }
}

export function clear(store = storage()) {
  try {
    store?.removeItem(SAVE_KEY);
    return true;
  } catch {
    return false;
  }
}

/** Record an event result, keeping the best score for that event. */
export function recordResult(state, result) {
  const existing = state.results[result.eventId];
  if (!existing || result.score > existing.score) {
    state.results[result.eventId] = { ...result, at: Date.now() };
    return { improved: true, previous: existing ?? null };
  }
  return { improved: false, previous: existing };
}

/** Sum of best scores for a season (0 when the season has no results yet). */
export function seasonTotal(state, seasonId, catalogue) {
  let total = 0;
  for (const eventId of Object.keys(state.results)) {
    if (catalogue.event(eventId)?.seasonId === seasonId) total += state.results[eventId].score;
  }
  return total;
}

export function overallTotal(state) {
  return Object.values(state.results).reduce((sum, r) => sum + r.score, 0);
}

export function medalCount(state, medalId) {
  return Object.values(state.results).filter((r) => r.medal === medalId).length;
}
