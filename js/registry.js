// js/registry.js — the event catalogue.
//
// Built events are descriptors imported from js/events/. Unbuilt events are
// listed with `playable: false` so the roster shows the shape of the games
// without pretending to work.

import hurdles from './events/hurdles.js?v=0.4.0';
import dash from './events/dash.js?v=0.4.0';
import javelin from './events/javelin.js?v=0.4.0';
import skijump from './events/skijump.js?v=0.4.0';
import slalom from './events/slalom.js?v=0.5.0';
import halfpipe from './events/halfpipe.js?v=0.5.0';
import footbag from './events/footbag.js?v=0.5.0';
import surfing from './events/surfing.js?v=0.5.0';

const CALIFORNIA = [halfpipe, footbag, { ...surfing, steerLabels: ['LOWER', 'HIGHER'] }];
const LOCAL_ONLY = new Set(CALIFORNIA.map((e) => e.id));
const PLAYABLE = [hurdles, dash, javelin, skijump, slalom, ...CALIFORNIA];
const BY_ID = new Map(PLAYABLE.map((e) => [e.id, e]));

// Everything the roster promises, built or not. Order is the display order.
const ROSTER = {
  summer: [
    ...CALIFORNIA.map((e) => e.id),
    'hurdles-110m',
    'summer-100m',
    'summer-longjump',
    'summer-javelin',
    'summer-highjump',
    'summer-shotput',
    'summer-discus',
    'summer-swim',
    'summer-relay',
    'summer-vault',
  ],
  winter: [
    'winter-slalom',
    'winter-skating',
    'winter-skijump',
    'winter-bobsleigh',
    'winter-boardercross',
    'winter-curling',
    'winter-luge',
    'winter-biathlon',
    'winter-figure',
    'winter-hockey',
  ],
};

const SOON = {
  'summer-longjump': ['Long Jump', '→', 'Run up, hit the board, fly.'],
  'summer-highjump': ['High Jump', '⌒', 'Curve in, arch over.'],
  'summer-shotput': ['Shot Put', '●', 'Heave it as far as it goes.'],
  'summer-discus': ['Discus', '◎', 'Spin, release, watch it sail.'],
  'summer-swim': ['50 m Freestyle', '≈', 'One length, no breaths wasted.'],
  'summer-relay': ['4 × 100 m Relay', '⇄', 'Handover timing is everything.'],
  'summer-vault': ['Pole Vault', '⌇', 'Plant, swing, clear.'],
  'winter-skating': ['Speed Skating', '∘', 'Long strides, low tuck.'],
  'winter-bobsleigh': ['Bobsleigh', '▤', 'Steer the chute at 130 km/h.'],
  'winter-boardercross': ['Snowboard Cross', '⌁', 'Bumps, banks and big air.'],
  'winter-curling': ['Curling', '◍', 'Weight, line and sweep.'],
  'winter-luge': ['Luge', '≋', 'Feet first, no brakes.'],
  'winter-biathlon': ['Biathlon', '⊕', 'Ski hard, then breathe and shoot.'],
  'winter-figure': ['Figure Skating', '✳', 'Land the jumps clean.'],
  'winter-hockey': ['Hockey Shootout', '⬟', 'Five shots, one keeper.'],
};

const SEASON_META = {
  summer: { name: 'Summer Games', tagline: 'Track. Field. Coast.' },
  winter: { name: 'Winter Games', tagline: 'Snow. Ice. Speed. Cold.' },
};

export const SEASONS = Object.entries(SEASON_META).map(([id, meta]) => ({
  id,
  name: meta.name,
  tagline: meta.tagline,
  events: ROSTER[id].map((eventId) => describe(eventId, id)),
}));

function describe(eventId, seasonId) {
  const built = BY_ID.get(eventId);
  if (built) {
    return {
      id: built.id,
      name: built.name,
      icon: built.icon,
      blurb: built.blurb,
      playable: true,
      localOnly: LOCAL_ONLY.has(built.id),
      rounds: built.rounds,
      seasonId,
      seasonName: SEASON_META[seasonId].name,
      descriptor: built,
    };
  }
  const [name, icon, blurb] = SOON[eventId] ?? [eventId, '◇', 'Not built yet.'];
  return {
    id: eventId,
    name,
    icon,
    blurb,
    playable: false,
    seasonId,
    seasonName: SEASON_META[seasonId].name,
    descriptor: null,
  };
}

export const EVENT_IDS = new Set(Object.values(ROSTER).flat());

export function event(id) {
  for (const season of Object.keys(ROSTER)) {
    if (ROSTER[season].includes(id)) return describe(id, season);
  }
  return null;
}

export function descriptor(id) {
  return BY_ID.get(id) ?? null;
}

export function season(id) {
  return SEASONS.find((s) => s.id === id) ?? null;
}

export const PLAYABLE_COUNT = PLAYABLE.length;
export const ROSTER_COUNT = EVENT_IDS.size;

/** Storage layer only needs the id set and the season lookup. */
export const catalogue = { event, season, ids: EVENT_IDS, seasons: SEASONS };
