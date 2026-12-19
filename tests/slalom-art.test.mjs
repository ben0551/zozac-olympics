import test from 'node:test';
import assert from 'node:assert/strict';
import * as slalom from '../js/events/slalom.js';
import { createFx } from '../js/fx.js';

for (const [w, h] of [[360, 400], [780, 180], [1082, 462]]) {
  test(`slalom ${w}×${h}: future gates are downhill and the rendered opening is the collision window`, () => {
    assert.equal(typeof slalom.projectSlalom, 'function');
    const state = { x: 29.9, lane: 0 };
    const projection = slalom.projectSlalom(state, { w, h });
    for (const side of [-1, 1]) {
      const window = slalom.gateLaneWindow(side);
      const gate = projection.gate({ side, d: state.x });
      assert.equal(gate.y, projection.skier.y);
      assert.equal(gate.left, projection.laneX(window.min));
      assert.equal(gate.right, projection.laneX(window.max));
    }
    assert.ok(projection.at(state.x + 16) > projection.skier.y);
    assert.ok(projection.at(state.x - 5) < projection.skier.y);
  });
}

test('slalom renderer does not mutate race state or advance a round', () => {
  const d = slalom.default;
  const state = d.create({ round: 0, difficulty: 0 });
  const before = structuredClone(state);
  const noop = () => {};
  const canvas = new Proxy({ createLinearGradient: () => ({ addColorStop: noop }), measureText: () => ({ width: 60 }) }, { get: (target, key) => target[key] ?? noop });
  const fx = createFx();
  for (const reduced of [false, true]) {
    for (let n = 0; n < 8; n += 1) d.draw(canvas, state, { w: 360, h: 420, reduced, fx });
  }
  assert.deepEqual(state, before);
});
