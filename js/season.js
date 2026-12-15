// js/season.js — the season and event catalogue.
//
// Slice 1/2 ships one fully playable event. The rest of the roster is listed so
// the shape of the games is visible, but every unbuilt event is explicitly
// marked `playable: false` and the UI says "coming soon" rather than pretending
// to work. docs/decisions.md records why that is deliberate.

import { EVENT_ID as HURDLES, SEASON_ID as HURDLES_SEASON } from './event.js';

export const SEASONS = [
  {
    id: 'summer',
    name: 'Summer Games',
    tagline: 'Track. Field. Water. Sun.',
    events: [
      {
        id: HURDLES,
        name: '110 m Hurdles',
        icon: '▮',
        blurb: 'Eight races, ten hurdles, one rhythm.',
        playable: true,
      },
      { id: 'summer-100m', name: '100 m Dash', icon: '◆', blurb: 'Pure speed off the blocks.', playable: false },
      { id: 'summer-longjump', name: 'Long Jump', icon: '→', blurb: 'Run up, take off, fly.', playable: false },
      { id: 'summer-javelin', name: 'Javelin', icon: '↗', blurb: 'Angle, power, release.', playable: false },
      { id: 'summer-highjump', name: 'High Jump', icon: '⌒', blurb: 'Curve in, arch over.', playable: false },
      { id: 'summer-shotput', name: 'Shot Put', icon: '●', blurb: 'Heave it as far as it goes.', playable: false },
      { id: 'summer-discus', name: 'Discus', icon: '◎', blurb: 'Spin, release, watch it sail.', playable: false },
      { id: 'summer-swim', name: '50 m Freestyle', icon: '≈', blurb: 'One length, no breaths wasted.', playable: false },
      { id: 'summer-relay', name: '4 × 100 m Relay', icon: '⇄', blurb: 'Handover timing is everything.', playable: false },
      { id: 'summer-vault', name: 'Pole Vault', icon: '⌇', blurb: 'Plant, swing, clear.', playable: false },
    ],
  },
  {
    id: 'winter',
    name: 'Winter Games',
    tagline: 'Snow. Ice. Speed. Cold.',
    events: [
      { id: 'winter-slalom', name: 'Downhill Slalom', icon: '⋀', blurb: 'Carve every gate clean.', playable: false },
      { id: 'winter-skating', name: 'Speed Skating', icon: '∘', blurb: 'Long strides, low tuck.', playable: false },
      { id: 'winter-skijump', name: 'Ski Jump', icon: '△', blurb: 'Timing on the take-off table.', playable: false },
      { id: 'winter-bobsleigh', name: 'Bobsleigh', icon: '▤', blurb: 'Steer the chute at 130 km/h.', playable: false },
      { id: 'winter-boardercross', name: 'Snowboard Cross', icon: '⌁', blurb: 'Bumps, banks and big air.', playable: false },
      { id: 'winter-curling', name: 'Curling', icon: '◍', blurb: 'Weight, line and sweep.', playable: false },
      { id: 'winter-luge', name: 'Luge', icon: '≋', blurb: 'Feet first, no brakes.', playable: false },
      { id: 'winter-biathlon', name: 'Biathlon', icon: '⊕', blurb: 'Ski hard, then breathe and shoot.', playable: false },
      { id: 'winter-figure', name: 'Figure Skating', icon: '✳', blurb: 'Land the jumps clean.', playable: false },
      { id: 'winter-hockey', name: 'Hockey Shootout', icon: '⬟', blurb: 'Five shots, one keeper.', playable: false },
    ],
  },
];

const BY_ID = new Map();
for (const season of SEASONS) {
  for (const event of season.events) {
    BY_ID.set(event.id, { ...event, seasonId: season.id, seasonName: season.name });
  }
}

export const EVENT_IDS = new Set(BY_ID.keys());

export function event(id) {
  return BY_ID.get(id) ?? null;
}

export function season(id) {
  return SEASONS.find((s) => s.id === id) ?? null;
}

/** The whole catalogue as a lookup, for the storage layer. */
export const catalogue = { event, season, ids: EVENT_IDS, seasons: SEASONS };

export const PLAYABLE_EVENT_ID = HURDLES;
export const PLAYABLE_SEASON_ID = HURDLES_SEASON;
