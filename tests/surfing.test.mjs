import test from 'node:test';
import assert from 'node:assert/strict';
import surfing from '../js/events/surfing.js';
import { notePress, summariseRounds } from '../js/core.js';

const DT = 1 / 120;
function play(round = 0, policy = () => {}) {
  const state = surfing.create({ round, difficulty: round / 2, seed: 1 });
  let guard = 0;
  while (!state.done && guard++ < 10000) {
    policy(state);
    surfing.step(state, DT);
  }
  assert.ok(guard < 10000, 'round must end in a bounded number of steps');
  return state;
}
const cleanSurfer = (state) => {
  const lip = state.tricks.find((trick) => trick.status === 'pending');
  if (!lip) { state.actions.steer = 0; return; }
  const target = lip.side * 0.58;
  state.actions.steer = Math.abs(state.face - target) > 0.12 ? Math.sign(target - state.face) : 0;
  if (state.t >= lip.open && state.t <= lip.close && !state.air) notePress(state.actions, state.t);
};

test('descriptor exposes three deterministic fixed-length Surfing rounds', () => {
  assert.equal(surfing.id, 'summer-surfing');
  assert.equal(surfing.seasonId, 'summer');
  assert.equal(surfing.input, 'steer-action');
  assert.equal(surfing.rounds, 3);
  assert.match(surfing.controlHint, /Space\/action/i);
  for (let round = 0; round < 3; round += 1) {
    const a = surfing.create({ round, difficulty: round / 2, seed: 9 });
    const b = surfing.create({ round, difficulty: round / 2, seed: 9 });
    assert.deepEqual(a, b);
    assert.equal(a.tricks.length, 3);
  }
});

test('steering left and right carves lower and higher across the wave face', () => {
  const state = surfing.create({ round: 0 });
  state.actions.steer = -1;
  surfing.step(state, 0.6);
  assert.ok(state.face < -0.7, `lower carve face=${state.face}`);
  state.actions.steer = 1;
  surfing.step(state, 1);
  surfing.step(state, 0.5);
  assert.ok(state.face > 0.7, `higher carve face=${state.face}`);
  assert.ok(state.face <= 1 && state.face >= -1);
});

test('timed lip pop only banks a trick when it lands cleanly', () => {
  const clean = play(0, cleanSurfer);
  assert.equal(clean.done, true);
  assert.equal(clean.landed, 3);
  assert.equal(clean.wiped, 0);
  assert.deepEqual(clean.tricks.map((trick) => trick.status), ['landed', 'landed', 'landed']);
  assert.ok(surfing.score(clean).total > 1200);
});

test('a wiped-out aerial is not counted as a landed trick and has short recovery', () => {
  const state = surfing.create({ round: 0 });
  state.t = 3.9;
  state.face = 0; // too far from the low line for a clean landing
  notePress(state.actions, state.t);
  surfing.step(state, DT);
  assert.equal(state.landed, 0);
  assert.ok(state.air.lip);
  for (let i = 0; i < 90 && state.air; i += 1) surfing.step(state, DT);
  assert.equal(state.air, null);
  assert.equal(state.wiped, 1);
  assert.equal(state.tricks[0].status, 'wiped');
  assert.ok(state.recovery > 0 && state.recovery <= 1.15);
  const before = state.ridePoints;
  surfing.step(state, 0.3);
  assert.ok(state.recovery < 1.15);
  assert.ok(state.ridePoints >= before);
  assert.equal(surfing.score(state).rows[1][1].startsWith('0 ×'), true);
});

test('an early air press wipes out, recovers, and does not end the wave', () => {
  const state = surfing.create({ round: 0 });
  notePress(state.actions, 0);
  surfing.step(state, DT);
  assert.equal(state.wiped, 1);
  assert.equal(state.done, false);
  assert.ok(state.recovery > 1.1);
  for (let i = 0; i < 150; i += 1) surfing.step(state, DT);
  assert.equal(state.recovery, 0);
  assert.equal(state.done, false);
});

test('three rounds complete, score, and summarize through the shared round contract', () => {
  const scores = [];
  for (let round = 0; round < surfing.rounds; round += 1) {
    const state = play(round, cleanSurfer);
    assert.equal(state.done, true);
    assert.equal(state.t, 21);
    const score = surfing.score(state);
    assert.equal(score.done, true);
    assert.ok(Number.isFinite(score.total) && score.total >= 0);
    scores.push(score);
  }
  const summary = summariseRounds(scores);
  assert.equal(summary.rounds, 3);
  assert.equal(summary.score, surfing.scoreEvent(scores).score);
  assert.notEqual(surfing.medalFor(summary.score).id, 'none');
});

test('HUD provides an explicit timed action cue and landing / wipeout count', () => {
  const state = surfing.create({ round: 0 });
  assert.match(surfing.hud(state).guidance, /CARVE LEFT \/ LOWER/);
  state.t = 3.9;
  assert.match(surfing.hud(state).guidance, /POP NOW/);
  state.landed = 2; state.wiped = 1;
  assert.match(surfing.hud(state).secondary, /2 LANDED · 1 WIPEOUT/);
});

test('a skipped crest retires without a wipeout and guidance moves to the next side', () => {
  const state = surfing.create();
  while (state.t < 5) surfing.step(state, DT);
  assert.equal(state.tricks[0].status, 'missed');
  assert.equal(state.wiped, 0);
  assert.match(surfing.hud(state).guidance, /CARVE RIGHT \/ HIGHER/);
});

test('canvas renderer draws the custom wave and athlete without DOM or external assets', () => {
  const calls = [];
  const context = new Proxy({
    fillRect: (...args) => calls.push(['fillRect', ...args]),
    beginPath: () => calls.push(['beginPath']), moveTo() {}, lineTo() {}, closePath() {}, fill() {},
    fillText: (...args) => calls.push(['fillText', ...args]),
    measureText: () => ({ width: 100 }), strokeRect() {},
  }, { get(target, key) { return key in target ? target[key] : undefined; }, set(target, key, value) { target[key] = value; return true; } });
  const state = surfing.create({ round: 0 });
  surfing.draw(context, state, { w: 800, h: 420, reduced: true });
  assert.ok(calls.filter(([name]) => name === 'fillRect').length > 25);
  assert.ok(calls.some(([name, text]) => name === 'fillText' && /CARVE LOWER/.test(text)));
});
