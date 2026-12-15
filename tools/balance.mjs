// tools/balance.mjs — headless calibration harness.
//
// Plays the full eight-round event at four modelled skill levels and prints the
// score distribution, so the medal bands in js/event.js are set from measured
// numbers instead of from feel.
//
//   node tools/balance.mjs

import { createRace, step, jump, DISTANCE } from '../js/engine.js';
import { roundConfig, scoreRace, summariseEvent, ROUND_COUNT, MEDALS } from '../js/event.js';

const DT = 1 / 120;
const IDEAL_LEAD = 0.23; // seconds before the hurdle crossing to leave the ground

// Deterministic PRNG so a given skill level always produces the same numbers.
function mulberry32(a) {
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// A bot that jumps `lead` seconds before each hurdle, with gaussian jitter.
function runRace(cfg, { jitter, seed }) {
  const rand = mulberry32(seed);
  const race = createRace({ hurdles: cfg.hurdles, seed });
  let next = 0;
  while (!race.finished && race.t < 60) {
    const hu = race.hurdles[next];
    if (hu) {
      const timeToHurdle = (hu.d - race.x) / Math.max(race.v, 0.001);
      // Box-Muller for a normal deviate.
      const u1 = Math.max(rand(), 1e-9);
      const u2 = rand();
      const gauss = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
      const lead = IDEAL_LEAD + gauss * jitter;
      if (!race.airborne && timeToHurdle <= lead && timeToHurdle > 0) jump(race);
    }
    step(race, DT);
    while (next < race.hurdles.length && race.hurdles[next].status !== 'pending') next += 1;
    if (race.x >= DISTANCE) break;
  }
  step(race, DT); // let the finish interpolate
  return race;
}

const SKILLS = [
  { id: 'perfect', label: 'Perfect timing', jitter: 0.0 },
  { id: 'good', label: 'Good timing', jitter: 0.045 },
  { id: 'average', label: 'Average timing', jitter: 0.085 },
  { id: 'poor', label: 'Poor timing', jitter: 0.14 },
  { id: 'spam', label: 'Random tapping', jitter: 0.35 },
];

function percentiles(values) {
  const s = [...values].sort((a, b) => a - b);
  const at = (p) => s[Math.min(s.length - 1, Math.max(0, Math.round((p / 100) * (s.length - 1))))];
  return { min: s[0], p25: at(25), median: at(50), p75: at(75), max: s[s.length - 1] };
}

const results = [];
const SEEDS = 40;

for (const skill of SKILLS) {
  const eventScores = [];
  const times = [];
  let cleanTotal = 0;
  for (let seed = 1; seed <= SEEDS; seed += 1) {
    const roundScores = [];
    for (let r = 0; r < ROUND_COUNT; r += 1) {
      const race = runRace(roundConfig(r), { jitter: skill.jitter, seed: seed * 31 + r });
      const score = scoreRace(race);
      roundScores.push(score);
      times.push(score.time);
      cleanTotal += score.clean;
    }
    const summary = summariseEvent(roundScores);
    if (summary) eventScores.push(summary.score);
  }
  results.push({
    skill: skill.label,
    eventScore: percentiles(eventScores),
    raceTime: percentiles(times),
    cleanPerRace: (cleanTotal / (SEEDS * ROUND_COUNT)).toFixed(2),
    medal: MEDALS.find((m) => eventScores[0] >= m.min)?.label ?? 'None',
  });
}

console.log(`\nHurdles — ${ROUND_COUNT} rounds, ${SEEDS} seeds per skill level\n`);
console.log(
  ['Skill', 'Race time s (p25/med/p75)', 'Event score (p25/med/p75)', 'Clean/race', 'Medal(median)']
    .join(' | '),
);
console.log('-'.repeat(96));
for (const r of results) {
  const t = r.raceTime;
  const e = r.eventScore;
  const medianMedal = (MEDALS.find((m) => e.median >= m.min) ?? MEDALS[MEDALS.length - 1]).label;
  console.log(
    [
      r.skill.padEnd(16),
      `${t.p25.toFixed(2)} / ${t.median.toFixed(2)} / ${t.p75.toFixed(2)}`.padEnd(24),
      `${e.p25} / ${e.median} / ${e.p75}`.padEnd(24),
      r.cleanPerRace.padStart(10),
      medianMedal,
    ].join(' | '),
  );
}

console.log('\nEvent score range by skill (min..max):');
for (const r of results) console.log(`  ${r.skill.padEnd(16)} ${r.eventScore.min} .. ${r.eventScore.max}`);
console.log('\nCurrent medal bands:', MEDALS.map((m) => `${m.label}>=${m.min}`).join(', '), '\n');
