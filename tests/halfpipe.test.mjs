import test from 'node:test';
import assert from 'node:assert/strict';
import { notePress, createActions } from '../js/core.js';
import halfpipe, { rampPosition } from '../js/events/halfpipe.js';

const DT = 1 / 120;

function play(policy = () => {}, round = 0) {
  const s = halfpipe.create({ round, difficulty: round / 2, seed: 1 });
  s.actions = createActions();
  let guard = 0;
  while (!s.done && guard++ < 3000) {
    policy(s);
    halfpipe.step(s, DT);
  }
  assert.ok(guard < 3000, 'round has a fixed end');
  return s;
}

const tapAtEveryLip = (s) => {
  const lip = s.lips.find((item) => item.status === 'pending');
  if (lip && Math.abs(lip.at - s.t) <= DT / 2) notePress(s.actions, s.t);
};

test('skater and trick cue reach the same lip at the same time', () => {
  const { lips } = halfpipe.create({ round: 0, difficulty: 0 });
  for (const lip of lips) assert.ok(Math.abs(rampPosition(lip.at) - lip.side) < 1e-8);
});

test('descriptor follows the summer one-button three-round contract', () => {
  assert.equal(halfpipe.id, 'summer-halfpipe');
  assert.equal(halfpipe.seasonId, 'summer');
  assert.equal(halfpipe.input, 'press');
  assert.equal(halfpipe.rounds, 3);
  assert.equal(halfpipe.roundName(0), 'Opening session');
  assert.equal(halfpipe.roundName(2), 'The final');
});

test('a timed trick banks only after a clean landing', () => {
  const s = play(tapAtEveryLip);
  assert.equal(s.done, true);
  assert.equal(s.lips.length, 3);
  assert.ok(s.lips.every((lip) => lip.status === 'banked'));
  assert.equal(s.banked, 3);
  assert.ok(halfpipe.score(s).total > 0);
});

test('early inputs and ignored input cannot score or end the run', () => {
  const s = halfpipe.create({ round: 0, difficulty: 0, seed: 1 });
  s.actions = createActions();
  notePress(s.actions, 0);
  halfpipe.step(s, DT);
  assert.equal(s.banked, 0);
  assert.equal(s.done, false);
  while (!s.done) halfpipe.step(s, DT);
  assert.equal(s.banked, 0);
  assert.equal(s.lips.filter((lip) => lip.status === 'missed').length, 3);
});

test('a lip can be attempted only once, so held/spam presses do not repeat tricks', () => {
  const s = halfpipe.create({ round: 0, difficulty: 0, seed: 1 });
  s.actions = createActions();
  while (s.t < s.lips[0].at - DT / 2) halfpipe.step(s, DT);
  notePress(s.actions, s.t);
  halfpipe.step(s, DT);
  const accepted = s.lips[0].attempted;
  for (let i = 0; i < 20; i += 1) {
    notePress(s.actions, s.t);
    halfpipe.step(s, DT);
  }
  assert.equal(accepted, true);
  assert.equal(s.lips[0].attempted, true);
  assert.equal(s.banked, 0, 'trick is not scored until landing');
});

test('a missed lip does not end the run and later lips can still be banked', () => {
  const s = play((st) => {
    const lip = st.lips.find((item) => item.status === 'pending');
    if (!lip || lip.attempted) return;
    if (lip === st.lips[0]) {
      if (st.t > lip.at + 0.42) notePress(st.actions, st.t);
      return;
    }
    if (Math.abs(st.t - lip.at) <= DT / 2) notePress(st.actions, st.t);
  });
  assert.equal(s.done, true);
  assert.equal(s.lips[0].status, 'missed');
  assert.equal(s.lips[1].status, 'banked');
  assert.equal(s.lips[2].status, 'banked');
  assert.equal(s.banked, 2);
});

test('timing guidance derives from the live lip window and score reflects landed tricks', () => {
  const s = halfpipe.create({ round: 0, difficulty: 0, seed: 1 });
  assert.match(halfpipe.hud(s).guidance, /WAIT|TAP/);
  s.t = s.lips[0].at;
  assert.match(halfpipe.hud(s).guidance, /TAP/);
  const clean = halfpipe.score(play(tapAtEveryLip));
  const empty = halfpipe.score(play());
  assert.ok(clean.total > empty.total);
  assert.match(clean.verdict, /3 clean/);
  assert.match(empty.verdict, /0 clean/);
});

test('all three rounds complete deterministically and aggregate through the shared contract', () => {
  const scores = [];
  for (let round = 0; round < halfpipe.rounds; round += 1) {
    const a = play(tapAtEveryLip, round);
    const b = play(tapAtEveryLip, round);
    assert.equal(a.t, b.t);
    assert.equal(halfpipe.score(a).total, halfpipe.score(b).total);
    scores.push(halfpipe.score(a));
  }
  const summary = halfpipe.scoreEvent(scores);
  assert.equal(summary.rounds, 3);
  assert.ok(summary.score > 0);
  assert.ok(['gold', 'silver', 'bronze', 'none'].includes(halfpipe.medalFor(summary.score).id));
});
