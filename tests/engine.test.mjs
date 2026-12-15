// tests/engine.test.mjs — headless checks for the pure game logic.
//
//   node --test tests/
//
// No dependencies: node:test + node:assert only, so this runs in CI with nothing
// installed beyond Node itself.

import test from 'node:test';
import assert from 'node:assert/strict';

import {
  DISTANCE,
  JUMP_DURATION,
  JUMP_HEIGHT,
  CLEAR_HEIGHT,
  V_MAX,
  createRace,
  jump,
  step,
  jumpHeight,
} from '../js/engine.js';

import {
  roundConfig,
  hurdleLayout,
  scoreRace,
  medalFor,
  summariseEvent,
  ROUND_COUNT,
  MEDALS,
  TIME_REFERENCE,
  POINTS,
} from '../js/event.js';

const DT = 1 / 120;

/** Run a race with a bot that jumps `lead` seconds before each hurdle. */
function runRace(cfg, lead = 0.23) {
  const race = createRace({ hurdles: cfg.hurdles });
  let next = 0;
  let guard = 0;
  while (!race.finished && guard < 200000) {
    guard += 1;
    const hu = race.hurdles[next];
    if (hu) {
      const tth = (hu.d - race.x) / Math.max(race.v, 1e-6);
      if (!race.airborne && tth > 0 && tth <= lead) jump(race);
    }
    step(race, DT);
    while (next < race.hurdles.length && race.hurdles[next].status !== 'pending') next += 1;
  }
  return race;
}

test('jump arc starts and ends on the ground and peaks at JUMP_HEIGHT', () => {
  assert.equal(jumpHeight(0), 0);
  assert.equal(jumpHeight(JUMP_DURATION), 0);
  assert.ok(Math.abs(jumpHeight(JUMP_DURATION / 2) - JUMP_HEIGHT) < 1e-9);
  // The clean-clearance window is symmetric around the apex.
  const a = jumpHeight(JUMP_DURATION / 4);
  const b = jumpHeight((JUMP_DURATION * 3) / 4);
  assert.ok(Math.abs(a - b) < 1e-9);
});
test('a jump cannot be re-triggered mid-air', () => {
  const race = createRace({ hurdles: [] });
  assert.equal(jump(race), true);
  assert.equal(jump(race), false);
  assert.equal(race.jumps, 1);
  step(race, JUMP_DURATION + 0.02);
  assert.equal(race.airborne, false);
  assert.equal(jump(race), true);
  assert.equal(race.jumps, 2);
});

test('a jump timed to the apex clears the hurdle cleanly', () => {
  const race = createRace({ hurdles: [20] });
  let guard = 0;
  while (race.hurdles[0].status === 'pending' && guard < 100000) {
    guard += 1;
    const tth = (20 - race.x) / race.v;
    if (!race.airborne && tth > 0 && tth <= 0.23) jump(race);
    step(race, DT);
  }
  assert.equal(race.hurdles[0].status, 'clean');
  assert.equal(race.clean, 1);
  assert.equal(race.stumbled, 0);
});

test('running through the hurdle without jumping is a stumble', () => {
  const clean = createRace({ hurdles: [] });
  let guard = 0;
  while (!clean.finished && guard < 100000) {
    guard += 1;
    step(clean, DT);
  }

  const race = createRace({ hurdles: [20] });
  guard = 0;
  while (!race.finished && guard < 100000) {
    guard += 1;
    step(race, DT);
  }
  assert.equal(race.hurdles[0].status, 'stumble');
  assert.equal(race.stumbled, 1);
  assert.ok(
    race.finishTime > clean.finishTime + 1,
    `a stumble must cost real time (${race.finishTime} vs ${clean.finishTime})`,
  );
});

test('the race ends exactly at the line with a finite finish time', () => {
  const race = createRace({ hurdles: [] });
  let guard = 0;
  while (!race.finished && guard < 100000) {
    guard += 1;
    step(race, DT);
  }
  assert.equal(race.finished, true);
  assert.equal(race.x, DISTANCE);
  assert.ok(Number.isFinite(race.finishTime));
  assert.ok(race.finishTime > 10 && race.finishTime < 25, `unexpected time ${race.finishTime}`);
});

test('speed never exceeds V_MAX and every hurdle is resolved exactly once', () => {
  const cfg = roundConfig(3);
  const race = runRace(cfg);
  assert.equal(race.hurdles.length, cfg.hurdles.length);
  for (const hu of race.hurdles) assert.notEqual(hu.status, 'pending');
  assert.ok(race.v <= V_MAX + 1e-9, `v=${race.v} exceeded V_MAX`);
  assert.equal(race.clean + race.scraped + race.stumbled, cfg.hurdles.length);
});

test('the simulation is deterministic and substep-independent', () => {
  const cfg = roundConfig(2);
  const a = runRace(cfg);
  const b = runRace(cfg);
  assert.deepEqual(a.events, b.events);
  assert.equal(a.finishTime, b.finishTime);

  // Feeding one big dt must land on the same finish time as many small ones.
  // (A flat race, so the comparison is about integration, not about input timing.)
  const coarse = createRace({ hurdles: [] });
  while (!coarse.finished) step(coarse, 0.25);
  const fine = createRace({ hurdles: [] });
  while (!fine.finished) step(fine, DT);
  assert.ok(
    Math.abs(coarse.finishTime - fine.finishTime) < 0.01,
    `coarse ${coarse.finishTime} vs fine ${fine.finishTime}`,
  );
});

test('hurdle layout: ten hurdles, ordered, clear of the run-in, tightening each round', () => {
  let prevSpacing = Infinity;
  for (let r = 0; r < ROUND_COUNT; r += 1) {
    const layout = hurdleLayout(r);
    assert.equal(layout.length, 10);
    for (let i = 1; i < layout.length; i += 1) assert.ok(layout[i] > layout[i - 1]);
    assert.ok(layout[layout.length - 1] <= DISTANCE - 8, 'hurdle in the run-in');
    const spacing = layout[1] - layout[0];
    assert.ok(spacing <= prevSpacing + 1e-9, `round ${r + 1} is easier than round ${r}`);
    prevSpacing = spacing;
  }
});

test('every round is winnable: a well-timed run finishes in under 15 s', () => {
  for (let r = 0; r < ROUND_COUNT; r += 1) {
    const race = runRace(roundConfig(r));
    assert.equal(race.finished, true);
    assert.ok(race.finishTime < 15, `round ${r + 1} took ${race.finishTime}s`);
    assert.equal(race.stumbled, 0, `round ${r + 1} stumbled on a perfect run`);
  }
});

test('scoreRace applies one arithmetic, exactly', () => {
  const score = scoreRace({ finishTime: 12, clean: 8, scraped: 1, stumbled: 1, jumps: 10, maxCombo: 5 });
  const timePoints = Math.round((TIME_REFERENCE - 12) * POINTS.perSecondUnderReference);
  assert.equal(score.timePoints, timePoints);
  assert.equal(score.cleanPoints, 8 * POINTS.perCleanHurdle);
  assert.equal(score.comboBonus, 5 * POINTS.perCombo);
  assert.equal(score.total, timePoints + score.cleanPoints + score.comboBonus);
});

test('a slow race scores zero on time but never negative', () => {
  const score = scoreRace({ finishTime: TIME_REFERENCE + 5, clean: 0, scraped: 0, stumbled: 10, jumps: 0, maxCombo: 0 });
  assert.equal(score.timePoints, 0);
  assert.equal(score.total, 0);
});

test('medal bands are ordered and total coverage starts at zero', () => {
  for (let i = 1; i < MEDALS.length; i += 1) assert.ok(MEDALS[i - 1].min > MEDALS[i].min);
  assert.equal(MEDALS[MEDALS.length - 1].min, 0);
  assert.equal(medalFor(0).id, 'none');
  assert.equal(medalFor(779).id, 'none');
  assert.equal(medalFor(780).id, 'bronze');
  assert.equal(medalFor(1350).id, 'silver');
  assert.equal(medalFor(1900).id, 'gold');
  assert.equal(medalFor(99999).id, 'gold');
});

test('summariseEvent averages completed rounds and rounds once', () => {
  const rounds = [
    { total: 100, time: 11, clean: 5, stumbled: 0 },
    { total: 200, time: 12, clean: 6, stumbled: 1 },
    { total: 300, time: 13, clean: 7, stumbled: 2 },
  ];
  const summary = summariseEvent(rounds);
  assert.equal(summary.score, 200); // 600 / 3
  assert.equal(summary.bestRound, 300);
  assert.equal(summary.totalTime, 36);
  assert.equal(summary.clean, 18);
  assert.equal(summary.stumbled, 3);
  assert.equal(summariseEvent([]), null);
  assert.equal(summariseEvent([null, undefined]), null);
});

test('a missed round is excluded rather than scored as zero', () => {
  const summary = summariseEvent([{ total: 300, time: 11, clean: 5, stumbled: 0 }, null]);
  assert.equal(summary.rounds, 1);
  assert.equal(summary.score, 300);
});
