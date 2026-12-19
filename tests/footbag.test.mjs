import test from 'node:test';
import assert from 'node:assert/strict';
import footbag from '../js/events/footbag.js';
import { notePress, createActions, summariseRounds } from '../js/core.js';

const DT = 1 / 120;

function start(round = 0) {
  const state = footbag.create({ round, difficulty: round / 2, seed: 71 });
  state.actions = createActions();
  return state;
}

function advance(state, seconds, input = false) {
  if (input) notePress(state.actions, state.t);
  footbag.step(state, seconds);
}

function serveReady(state) {
  let guard = 0;
  while (state.serveDelay > 0 && guard++ < 1000) footbag.step(state, DT);
  assert.ok(guard < 1000, 'serve should arrive');
}

function kickAtShoe(state) {
  let guard = 0;
  while (!state.done && guard++ < 1000) {
    if (state.phase === 'flight' && state.ballVy > 0 && state.ballY >= state.shoeY - 0.012) {
      notePress(state.actions, state.t);
    }
    footbag.step(state, DT);
    if (state.kicks > 0) return;
  }
  assert.fail('never reached a kick window');
}

test('descriptor declares a three-round Hacky Sack tap event', () => {
  assert.equal(footbag.id, 'summer-footbag');
  assert.equal(footbag.name, 'Hacky Sack');
  assert.equal(footbag.input, 'tap');
  assert.equal(footbag.rounds, 3);
  assert.equal(footbag.roundName(0), 'First serve');
  for (const name of ['create', 'step', 'score', 'draw', 'hud', 'scoreEvent', 'medalFor']) {
    assert.equal(typeof footbag[name], 'function');
  }
});

test('the descending sack has a visible, narrowly timed kick window', () => {
  const state = start();
  serveReady(state);
  let guard = 0;
  while (!(state.phase === 'flight' && state.ballVy > 0) && guard++ < 1000) footbag.step(state, DT);
  assert.ok(guard < 1000);
  while (state.ballY < state.shoeY - 0.045 && guard++ < 1000) footbag.step(state, DT);
  assert.ok(state.ballY < state.shoeY);
  const before = footbag.hud(state).guidance;
  assert.match(before, /WAIT|READY/);
  notePress(state.actions, state.t);
  footbag.step(state, DT);
  assert.equal(state.kicks, 1);
  assert.equal(state.clean, 1);
  assert.equal(state.streak, 1);
  assert.equal(state.pose, 'kick');
});

test('late input cannot retroactively kick a sack that already dropped', () => {
  const state = start();
  serveReady(state);
  let guard = 0;
  while (state.phase !== 'drop' && guard++ < 2000) footbag.step(state, DT);
  assert.ok(guard < 2000);
  notePress(state.actions, state.t);
  footbag.step(state, DT);
  assert.equal(state.kicks, 0);
  assert.equal(state.streak, 0);
  assert.equal(state.drops, 1);
});

test('a drop breaks the streak and automatically serves another sack', () => {
  const state = start();
  serveReady(state);
  kickAtShoe(state);
  assert.equal(state.streak, 1);
  let guard = 0;
  while (state.phase !== 'drop' && guard++ < 2000) footbag.step(state, DT);
  assert.equal(state.streak, 0);
  assert.equal(state.drops, 1);
  guard = 0;
  while (state.phase !== 'flight' && guard++ < 1000) footbag.step(state, DT);
  assert.ok(guard < 1000, 'next serve starts without another button press');
  assert.equal(state.serves, 3); // initial, kick-recovery serve, then automatic re-serve
});

test('each round ends on its fixed timer and score rewards clean streaks', () => {
  const skilled = start();
  while (!skilled.done) {
    if (skilled.phase === 'flight' && skilled.ballVy > 0 && skilled.ballY >= skilled.shoeY - 0.012) {
      notePress(skilled.actions, skilled.t);
    }
    footbag.step(skilled, DT);
  }
  const careless = start();
  while (!careless.done) footbag.step(careless, DT);
  const good = footbag.score(skilled);
  const bad = footbag.score(careless);
  assert.equal(skilled.done, true);
  assert.ok(skilled.t >= footbag.duration && skilled.t < footbag.duration + DT);
  assert.ok(skilled.serves >= 3);
  assert.ok(skilled.clean > 0);
  assert.equal(bad.total, 0, 'automatic serves alone do not score');
  assert.ok(good.total > bad.total, `${good.total} vs ${bad.total}`);
  assert.match(good.rows.map((row) => row[0]).join(' '), /Clean kicks.*Streak bonus/);
  assert.equal(summariseRounds([good, bad, good]).rounds, 3);
});

test('the three deterministic rounds vary challenge but repeat from the same seed', () => {
  const a = start(2);
  const b = start(2);
  assert.deepEqual(
    [a.gravity, a.serveVx, a.serveVy],
    [b.gravity, b.serveVx, b.serveVy],
  );
  assert.ok(a.gravity > start(0).gravity);
  assert.ok(a.serveVy < start(0).serveVy);
  assert.ok(a.serveVx > start(0).serveVx);
});

test('a sustained run completes all three rounds with finite event scoring', () => {
  const scores = [];
  for (let round = 0; round < footbag.rounds; round += 1) {
    const state = start(round);
    while (!state.done) {
      if (state.phase === 'flight' && state.ballVy > 0 && state.ballY >= state.shoeY - 0.012) {
        notePress(state.actions, state.t);
      }
      footbag.step(state, DT);
    }
    const result = footbag.score(state);
    assert.ok(Number.isFinite(result.total));
    scores.push(result);
  }
  assert.equal(footbag.scoreEvent(scores).rounds, 3);
  assert.notEqual(footbag.medalFor(footbag.scoreEvent(scores).score).id, undefined);
});
