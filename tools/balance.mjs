// tools/balance.mjs — headless calibration for every event.
//
// Machines a player at five skill levels, plays every round of every event, and
// prints the score distribution the medal bands should be set from.
//
//   node tools/balance.mjs
//   node tools/balance.mjs javelin

import { notePress, noteRelease, mulberry32 } from '../js/core.js';
import hurdles from '../js/events/hurdles.js';
import dash from '../js/events/dash.js';
import javelin from '../js/events/javelin.js';
import skijump from '../js/events/skijump.js';
import slalom from '../js/events/slalom.js';

const ALL = [hurdles, dash, javelin, skijump, slalom];
const DT = 1 / 120;
const SEEDS = 12;

const SKILLS = [
  { id: 'perfect', label: 'Perfect', jitter: 0.0 },
  { id: 'good', label: 'Good', jitter: 0.25 },
  { id: 'average', label: 'Average', jitter: 0.5 },
  { id: 'poor', label: 'Poor', jitter: 0.85 },
  { id: 'mash', label: 'Mashing', jitter: 1.6 },
];

function wobble(rand, jitter) {
  return (rand() * 2 - 1) * jitter;
}

function policyFor(desc, jitter, rand) {
  switch (desc.id) {
    case 'hurdles-110m':
      return (s) => {
        if (s.airborne) return;
        const next = s.hurdles.find((h) => h.status === 'pending');
        if (!next) return;
        const tth = (next.d - s.x) / s.v;
        const lead = 0.23 + wobble(rand, jitter) * 0.12;
        if (tth > 0 && tth <= lead) notePress(s.actions, s.t);
      };
    case 'summer-100m':
      return (s) => {
        if (s.phase === 'set') {
          const gun = s.gunAt + wobble(rand, jitter) * 0.35;
          if (s.t >= gun) notePress(s.actions, s.t);
          return;
        }
        const toBeat = s.nextBeat - s.t;
        const aim = wobble(rand, jitter) * 0.2;
        if (toBeat < 0.02 + aim && toBeat > -0.05) notePress(s.actions, s.t);
      };
    case 'summer-javelin':
      return (s) => {
        if (s.phase !== 'charge') return;
        // The optimum is exactly full power; jitter lands either side of it.
        const target = 1.0 + wobble(rand, jitter) * 0.18;
        if (s.charge < target && !s.actions.held) notePress(s.actions, s.t);
        if (s.charge >= target && s.actions.held) noteRelease(s.actions, s.t);
      };
    case 'winter-skijump':
      return (s) => {
        if (s.phase === 'inrun' && s.quality === 0) {
          const toLip = (26 - s.x) / 24;
          if (toLip <= 0.02 + wobble(rand, jitter) * 0.12) notePress(s.actions, s.t);
        }
        if (s.phase === 'flight') {
          const band = 0.05 + jitter * 0.3;
          if (s.pitch > band && !s.actions.held) notePress(s.actions, s.t);
          if (s.pitch < -band && s.actions.held) noteRelease(s.actions, s.t);
        }
      };
    case 'winter-slalom':
      return (s) => {
        const next = s.gates.find((g) => g.status === 'pending');
        if (!next) return;
        // A sloppier player reacts late and can pick the wrong side.
        s.actions.steer = rand() < jitter * 0.5 ? -next.side : next.side;
        if (Math.abs(s.lane) > 0.9 && Math.sign(s.lane) === next.side) s.actions.steer = 0;
      };
    default:
      return () => {};
  }
}

function playRound(desc, round, jitter, seed) {
  const rand = mulberry32(seed);
  const s = desc.create({ round, difficulty: 0, seed });
  if (!s.actions) s.actions = { press: 0, held: false, since: 0, until: null };
  const policy = policyFor(desc, jitter, rand);
  let guard = 0;
  while (!s.done && guard < 200000) {
    guard += 1;
    policy(s, DT);
    desc.step(s, DT);
  }
  return desc.score(s);
}

function percentile(values, p) {
  const s = [...values].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.max(0, Math.round((p / 100) * (s.length - 1))))];
}

const only = process.argv[2];
const events = only ? ALL.filter((d) => d.id.includes(only)) : ALL;

for (const desc of events) {
  console.log(`\n${desc.name}  (${desc.id}) — ${desc.rounds} rounds, ${SEEDS} seeds\n`);
  console.log('skill     | event score p25 / med / p75 | min..max  | medal(median)');
  console.log('-'.repeat(80));

  const rows = [];
  for (const skill of SKILLS) {
    const scores = [];
    for (let seed = 1; seed <= SEEDS; seed += 1) {
      const rounds = [];
      for (let r = 0; r < desc.rounds; r += 1) {
        rounds.push(playRound(desc, r, skill.jitter, seed * 31 + r));
      }
      const summary = desc.scoreEvent(rounds);
      if (summary) scores.push(summary.score);
    }
    const med = percentile(scores, 50);
    rows.push({ skill, med });
    console.log(
      `${skill.label.padEnd(9)} | ${String(percentile(scores, 25)).padStart(5)} / ${String(med).padStart(
        5,
      )} / ${String(percentile(scores, 75)).padStart(5)}      | ${String(Math.min(...scores)).padStart(
        4,
      )}..${String(Math.max(...scores)).padEnd(6)} | ${desc.medalFor(med).label}`,
    );
  }

  const good = rows.find((r) => r.skill.id === 'good').med;
  const average = rows.find((r) => r.skill.id === 'average').med;
  const suggest = { gold: good, silver: Math.round((good + average) / 2), bronze: average };
  const current = desc.medals.filter((m) => m.id !== 'none').map((m) => m.min);
  console.log(
    `\n  bands now: gold ${current[0]} / silver ${current[1]} / bronze ${current[2]}` +
      `\n  suggested: gold ${suggest.gold} / silver ${suggest.silver} / bronze ${suggest.bronze}`,
  );
}
console.log('');
