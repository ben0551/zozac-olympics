import assert from 'node:assert/strict';
import test from 'node:test';
import hurdles from '../js/events/hurdles.js';
import dash from '../js/events/dash.js';

const sim = (d) => d.create({ round: 0, difficulty: 1, seed: 7 });
function frame(desc, state, w = 364, h = 480) {
  const log = [];
  const c = new Proxy({}, { get(target, key) {
    if (key in target) return target[key];
    if (key === 'measureText') return (text) => ({width: text.length * 6});
    if (key === 'createLinearGradient' || key === 'createRadialGradient') return () => ({addColorStop() {}});
    return (...args) => log.push([key, target.fillStyle, ...args]);
  }});
  const view = { w, h, runnerX: w * .3, groundY: h * .7, camX: state.x - 4, ppm: w / 13, visual: 62, reduced: true };
  desc.draw(c, state, view);
  return log;
}
const texts = (log) => log.filter(x => x[0] === 'fillText').map(x => x[2]);

test('Hurdles paints the arcade track and draws one pose without editing the sim', () => {
  const state = sim(hurdles), original = structuredClone(state);
  const log = frame(hurdles, state);
  assert.deepEqual(state, original);
  assert.equal(hurdles.background, 'custom');
  assert.ok(log.some(([method, color, x, y, w]) => method === 'fillRect' && color === '#a95046' && x === 0 && w === 364));
});

test('Hurdles shows JUMP only when a new jump can clear the next bar', () => {
  const state = sim(hurdles);
  for (const [eta, hot] of [[.41,false],[.23,true],[.07,false]]) {
    state.x = state.hurdles[0].d - eta * state.v;
    assert.equal(texts(frame(hurdles,state)).includes('JUMP'), hot);
  }
  state.x = state.hurdles[0].d - .23 * state.v;
  state.airborne = true;
  assert.ok(!texts(frame(hurdles,state)).includes('JUMP'));
});

test('Dash shows TAP in the real beat window and acknowledges a registered tap', () => {
  const state = { ...sim(dash), phase:'run', x:17, nextBeat:1, t:.8 };
  assert.ok(!texts(frame(dash,state)).includes('TAP'));
  state.t = .95;
  assert.ok(texts(frame(dash,state)).includes('TAP'));
  state.pressThisBeat = true;
  assert.ok(texts(frame(dash,state)).includes('ON BEAT'));
  state.t = 1.01;
  state.pressThisBeat = false;
  assert.ok(!texts(frame(dash,state)).includes('TAP'));
});

test('Dash start, gun and false start have distinct readable cues', () => {
  const state = sim(dash);
  assert.ok(texts(frame(dash,state)).includes('GET SET'));
  state.falseStart = true;
  assert.ok(texts(frame(dash,state)).includes('FALSE START'));
  state.t = state.gunAt;
  assert.ok(texts(frame(dash,state)).includes('GO!'));
});
