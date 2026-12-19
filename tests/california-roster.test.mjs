import test from 'node:test';
import assert from 'node:assert/strict';
import { event, season } from '../js/registry.js';
import { migrate, recordResult, seasonTotal, defaultState } from '../js/storage.js';
import { catalogue } from '../js/registry.js';

const ids = ['summer-halfpipe', 'summer-footbag', 'summer-surfing'];

test('all California sports are real Summer events, but not on the global board yet', () => {
  for (const id of ids) {
    const row = event(id);
    assert.ok(row?.playable, `${id} is selectable`);
    assert.equal(row.seasonId, 'summer');
    assert.equal(row.localOnly, true);
    assert.equal(row.descriptor.rounds, 3);
    for (const fn of ['create', 'step', 'score', 'draw', 'hud', 'scoreEvent', 'medalFor']) {
      assert.equal(typeof row.descriptor[fn], 'function', `${id}.${fn}`);
    }
    assert.ok(season('summer').events.some((sport) => sport.id === id));
  }
  assert.equal(event('summer-100m').localOnly, false);
});

test('on-device results for new and existing events survive normal save validation', () => {
  const state = defaultState();
  for (const id of ['summer-100m', ...ids]) recordResult(state, { eventId: id, seasonId: 'summer', score: 250, rounds: 3, bestRound: 250, medal: 'none' });
  const loaded = migrate(JSON.parse(JSON.stringify(state)), catalogue.ids);
  assert.deepEqual(Object.keys(loaded.results), ['summer-100m', ...ids]);
  assert.equal(seasonTotal(loaded, 'summer', catalogue), 1000);
});
