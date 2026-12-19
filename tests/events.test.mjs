// tests/events.test.mjs — headless checks for every event.
//
//   node --test tests/
//
// No dependencies. Each event is driven by a scripted player so the physics,
// the scoring arithmetic and the difficulty curve can be asserted without a
// browser.

import test from 'node:test';
import assert from 'node:assert/strict';

import {
  advance,
  summariseRounds,
  medalFor,
  bands,
  lowerBetter,
  higherBetter,
  notePress,
  noteRelease,
  consumePress,
  createActions,
} from '../js/core.js';

import { SEASONS, descriptor, event, EVENT_IDS, PLAYABLE_COUNT } from '../js/registry.js';
import hurdles, { hurdleLayout } from '../js/events/hurdles.js';
import dash from '../js/events/dash.js';
import javelin from '../js/events/javelin.js';
import skijump from '../js/events/skijump.js';
import slalom, { gateLaneWindow } from '../js/events/slalom.js';

const ALL = [hurdles, dash, javelin, skijump, slalom];
const DT = 1 / 120;

/** Run one round to completion with a policy that may touch state.actions. */
function play(desc, round = 0, policy = () => {}) {
  const s = desc.create({ round, difficulty: 0, seed: 1 });
  if (!s.actions) s.actions = createActions();
  let guard = 0;
  while (!s.done && guard < 200000) {
    guard += 1;
    policy(s, DT);
    desc.step(s, DT);
  }
  return s;
}

// ---------------------------------------------------------------------------
// core
// ---------------------------------------------------------------------------

test('advance is frame-rate independent', () => {
  const make = () => ({ t: 0, done: false });
  const a = make();
  for (let i = 0; i < 120; i += 1) advance(a, 1 / 120, (s, h) => (s.t += h));
  const b = make();
  for (let i = 0; i < 8; i += 1) advance(b, 0.125, (s, h) => (s.t += h));
  assert.ok(Math.abs(a.t - b.t) < 1e-6, `${a.t} vs ${b.t}`);
});

test('a press is consumed exactly once', () => {
  const s = { actions: createActions() };
  notePress(s.actions, 0);
  assert.equal(consumePress(s), true);
  assert.equal(consumePress(s), false);
  notePress(s.actions, 1);
  assert.equal(consumePress(s), true);
});

test('hold duration measures the press it was given', () => {
  const a = createActions();
  notePress(a, 2);
  assert.equal(a.held, true);
  noteRelease(a, 3.5);
  assert.equal(a.held, false);
});

test('round scores average once, excluding missed rounds', () => {
  assert.equal(summariseRounds([{ total: 100 }, { total: 200 }, { total: 300 }]).score, 200);
  assert.equal(summariseRounds([{ total: 300 }, null]).rounds, 1);
  assert.equal(summariseRounds([]), null);
});

test('medal bands pick the first band the score reaches', () => {
  const b = bands(100, 50, 10);
  assert.equal(medalFor(100, b).id, 'gold');
  assert.equal(medalFor(99, b).id, 'silver');
  assert.equal(medalFor(10, b).id, 'bronze');
  assert.equal(medalFor(0, b).id, 'none');
});

test('scoring helpers never return negative points', () => {
  assert.equal(lowerBetter(30, 20, 100), 0);
  assert.equal(lowerBetter(15, 20, 100), 500);
  assert.equal(higherBetter(2, 10, 5), 0);
  assert.equal(higherBetter(20, 10, 5), 50);
  assert.equal(lowerBetter(NaN, 20, 100), 0);
});

// ---------------------------------------------------------------------------
// registry
// ---------------------------------------------------------------------------

test('every playable event satisfies the descriptor contract', () => {
  const playable = SEASONS.flatMap((s) => s.events).filter((e) => e.playable);
  for (const { descriptor: d } of playable) {
    assert.equal(typeof d.id, 'string');
    assert.equal(typeof d.name, 'string');
    assert.ok(['summer', 'winter'].includes(d.seasonId));
    assert.ok(['press', 'tap', 'hold', 'steer', 'steer-action'].includes(d.input));
    assert.ok(d.rounds > 0);
    assert.equal(typeof d.roundName(0), 'string');
    assert.ok(Array.isArray(d.medals) && d.medals.length >= 2);
    for (const fn of ['create', 'step', 'score', 'draw', 'hud', 'scoreEvent', 'medalFor']) {
      assert.equal(typeof d[fn], 'function', `${d.id}.${fn}`);
    }
    // Medals descend and end at zero.
    for (let i = 1; i < d.medals.length; i += 1) {
      assert.ok(d.medals[i - 1].min > d.medals[i].min, `${d.id} medal order`);
    }
    assert.equal(d.medals[d.medals.length - 1].min, 0);
  }
  assert.equal(PLAYABLE_COUNT, playable.length);
});

test('the roster lists every playable event under a real season', () => {
  for (const d of ALL) {
    const listed = event(d.id);
    assert.ok(listed, `${d.id} is not in the roster`);
    assert.equal(listed.playable, true);
    assert.equal(listed.seasonId, d.seasonId);
    assert.equal(descriptor(d.id).name, d.name);
  }
  assert.equal(EVENT_IDS.size, 23);
  assert.equal(SEASONS.length, 2);
  assert.deepEqual(SEASONS.map((s) => s.events.length), [13, 10]);
});

test('all playable event descriptors and roster entries agree on round counts', () => {
  for (const d of ALL) {
    const listed = event(d.id);
    assert.equal(listed.descriptor.rounds, d.rounds, `${d.id} roster rounds`);
    assert.match(listed.blurb, /^(?!Eight races)/, `${d.id} stale round copy`);
  }
  assert.deepEqual(ALL.map((d) => d.rounds), [3, 3, 3, 3, 3]);
});

test('unbuilt roster entries are not playable', () => {
  const soon = SEASONS.flatMap((s) => s.events).filter((e) => !e.playable);
  assert.equal(soon.length, EVENT_IDS.size - PLAYABLE_COUNT);
  for (const e of soon) assert.equal(e.descriptor, null);
});

// ---------------------------------------------------------------------------
// Hurdles
// ---------------------------------------------------------------------------

const jumpWhenClose = (lead) => (s) => {
  if (s.airborne) return;
  const next = s.hurdles.find((h) => h.status === 'pending');
  if (!next) return;
  const tth = (next.d - s.x) / s.v;
  if (tth > 0 && tth <= lead) notePress(s.actions, s.t);
};

test('hurdles: a well-timed run finishes with ten clean hurdles', () => {
  const s = play(hurdles, 0, jumpWhenClose(0.23));
  assert.equal(s.done, true);
  assert.equal(s.clean, 10);
  assert.equal(s.stumbled, 0);
  assert.ok(s.finishTime < 15, `took ${s.finishTime}`);
});

test('hurdles: never jumping stumbles on every hurdle', () => {
  const s = play(hurdles, 0);
  assert.equal(s.stumbled, 10);
  assert.ok(s.finishTime > 18);
});

test('hurdles: mistiming hurts the score', () => {
  const good = hurdles.score(play(hurdles, 0, jumpWhenClose(0.23)));
  const bad = hurdles.score(play(hurdles, 0, jumpWhenClose(0.05)));
  assert.ok(good.total > bad.total, `${good.total} vs ${bad.total}`);
});

test('hurdles: layout is ten ordered hurdles clear of the run-in, tightening each round', () => {
  let prev = Infinity;
  for (let r = 0; r < hurdles.rounds; r += 1) {
    const layout = hurdleLayout(r);
    assert.equal(layout.length, 10);
    for (let i = 1; i < layout.length; i += 1) assert.ok(layout[i] > layout[i - 1]);
    assert.ok(layout[layout.length - 1] <= 102);
    const spacing = layout[1] - layout[0];
    assert.ok(spacing <= prev + 1e-9);
    prev = spacing;
  }
});

// ---------------------------------------------------------------------------
// Dash
// ---------------------------------------------------------------------------

const runDash = (beatSkill) => (s, dt) => {
  if (s.phase === 'set') {
    if (s.t >= s.gunAt + 0.02) notePress(s.actions, s.t);
    return;
  }
  const toBeat = s.nextBeat - s.t;
  if (toBeat < beatSkill && toBeat > -0.02) notePress(s.actions, s.t);
};

test('dash: reacting to the gun finishes the race', () => {
  const s = play(dash, 0, runDash(0.02));
  assert.equal(s.done, true);
  assert.equal(s.falseStart, false);
  assert.ok(s.finishTime > 7 && s.finishTime < 16, `time ${s.finishTime}`);
  assert.ok(s.reaction < 0.2);
});

test('dash: an early press is a false start and costs time', () => {
  const early = play(dash, 0, (s) => {
    if (s.phase === 'set' && s.t > 0.2) notePress(s.actions, s.t);
  });
  assert.equal(early.falseStart, true);

  const clean = play(dash, 0, runDash(0.02));
  const earlyScore = dash.score(early);
  const cleanScore = dash.score(clean);

  // The half-second penalty is charged in the scored time, not quietly dropped.
  const shown = parseFloat(earlyScore.rows[0][1]);
  assert.ok(shown >= early.finishTime + 0.49, `${shown} vs ${early.finishTime}`);
  assert.ok(earlyScore.total < cleanScore.total, `${earlyScore.total} vs ${cleanScore.total}`);
});

test('dash: keeping the beat scores better than ignoring it', () => {
  const onBeat = dash.score(play(dash, 0, runDash(0.02)));
  const offBeat = dash.score(play(dash, 0, runDash(-0.4)));
  assert.ok(onBeat.total > offBeat.total, `${onBeat.total} vs ${offBeat.total}`);
});

test('dash: a press after a resolved beat cannot score as that beat', () => {
  const s = dash.create({ round: 0, difficulty: 0 });
  s.phase = 'run'; s.t = 1.01; s.nextBeat = 1; s.pressThisBeat = false;
  notePress(s.actions, s.t);
  dash.step(s, DT);
  assert.equal(s.hits, 0);
});

// ---------------------------------------------------------------------------
// Javelin
// ---------------------------------------------------------------------------

const holdFor = (seconds) => (s) => {
  if (s.phase !== 'charge') return;
  if (s.t < seconds && !s.actions.held) notePress(s.actions, s.t);
  if (s.t >= seconds && s.actions.held) noteRelease(s.actions, s.t);
};

test('javelin: releasing at full power throws furthest', () => {
  const perfect = javelin.score((() => {
    const s = javelin.create({ round: 0 });
    s.actions = createActions();
    notePress(s.actions, 0);
    for (let i = 0; i < 400; i += 1) {
      javelin.step(s, DT);
      if (s.charge >= 1.0 && s.phase === 'charge') {
        noteRelease(s.actions, s.t);
        break;
      }
    }
    for (let i = 0; i < 400 && !s.done; i += 1) javelin.step(s, DT);
    return s;
  })());
  assert.ok(perfect.total > 1500, `perfect throw scored ${perfect.total}`);
});

test('javelin: charge feedback distinguishes build, sweet spot, and overcharge', () => {
  const s = javelin.create({ round: 0 });
  assert.match(javelin.hud(s).secondary, /BUILD/);
  s.charge = 0.96;
  assert.match(javelin.hud(s).secondary, /RELEASE/);
  s.charge = 1.12;
  assert.match(javelin.hud(s).secondary, /OVER/);
});

test('javelin: over-holding costs distance', () => {
  const at = (secs) => {
    const s = javelin.create({ round: 0 });
    s.actions = createActions();
    notePress(s.actions, 0);
    let guard = 0;
    while (s.phase === 'charge' && guard < 1000) {
      guard += 1;
      if (s.t >= secs) noteRelease(s.actions, s.t);
      javelin.step(s, DT);
    }
    while (!s.done && guard < 2000) {
      guard += 1;
      javelin.step(s, DT);
    }
    return s.distance;
  };
  const good = at(1.08);
  const over = at(1.34);
  assert.ok(good > over, `good ${good} vs over ${over}`);
});

test('javelin: not throwing at all records nothing', () => {
  const s = play(javelin, 0);
  assert.equal(s.distance, 0);
  assert.equal(javelin.score(s).total, 0);
});

// ---------------------------------------------------------------------------
// Ski jump
// ---------------------------------------------------------------------------

test('skijump: taking off at the lip beats riding off the table', () => {
  const atLip = (s) => {
    if (s.phase === 'inrun' && s.quality === 0 && (26 - s.x) / 24 <= 0.02) notePress(s.actions, s.t);
  };
  const perfect = play(skijump, 0, atLip);
  const lazy = play(skijump, 0);
  assert.ok(perfect.quality > lazy.quality, `${perfect.quality} vs ${lazy.quality}`);
  assert.ok(skijump.score(perfect).total > skijump.score(lazy).total);
});

test('skijump: holding in flight improves style', () => {
  const withHold = play(skijump, 0, (s) => {
    if (s.phase === 'inrun' && (26 - s.x) / 24 <= 0.02) notePress(s.actions, s.t);
    if (s.phase === 'flight') {
      if (s.pitch > 0.1 && !s.actions.held) notePress(s.actions, s.t);
      if (s.pitch < -0.1 && s.actions.held) noteRelease(s.actions, s.t);
    }
  });
  const noHold = play(skijump, 0, (s) => {
    if (s.phase === 'inrun' && (26 - s.x) / 24 <= 0.02) notePress(s.actions, s.t);
    if (s.actions.held) noteRelease(s.actions, s.t);
  });
  assert.ok(withHold.styleTime > noHold.styleTime, `${withHold.styleTime} vs ${noHold.styleTime}`);
});

// ---------------------------------------------------------------------------
// Slalom
// ---------------------------------------------------------------------------

test('slalom: collision lane window matches the visible gate aperture boundaries', () => {
  const left = gateLaneWindow(-1);
  const right = gateLaneWindow(1);
  assert.ok(Math.abs(left.min + 1.24) < 0.01 && Math.abs(left.max + 0.29) < 0.01);
  assert.ok(Math.abs(right.min - 0.29) < 0.01 && Math.abs(right.max - 1.24) < 0.01);
});

test('slalom: a skier just outside the visible opening misses the gate', () => {
  const s = slalom.create({ round: 0, difficulty: 0 });
  s.x = 29.9;
  s.v = 20;
  s.lane = -0.28;
  slalom.step(s, 0.01);
  assert.equal(s.gates[0].status, 'missed');
});

test('slalom: a skier at the visible opening boundary can clear the gate', () => {
  const s = slalom.create({ round: 0, difficulty: 0 });
  s.x = 29.9;
  s.v = 20;
  s.lane = -0.30;
  slalom.step(s, 0.01);
  assert.equal(s.gates[0].status, 'clean');
});

test('slalom: steering into the gates clears the course', () => {
  const s = play(slalom, 0, (st) => {
    const next = st.gates.find((g) => g.status === 'pending');
    if (!next) return;
    if (Math.sign(st.lane) !== next.side || Math.abs(st.lane) < 0.5) {
      st.actions.steer = next.side;
    } else {
      st.actions.steer = 0;
    }
  });
  assert.equal(s.done, true);
  assert.equal(s.missed, 0);
  assert.ok(s.clean === s.gates.length, `${s.clean} of ${s.gates.length}`);
});

test('slalom: never steering misses gates and pays a penalty', () => {
  const s = play(slalom, 0);
  assert.ok(s.missed > 0);
  assert.ok(s.pad > 0);
  assert.ok(slalom.score(s).total < 1200);
});

test('slalom: guidance identifies the next gate side and whether to carve', () => {
  const s = slalom.create({ round: 0, difficulty: 0 });
  assert.match(slalom.hud(s).guidance, /LEFT/);
  s.lane = -0.7;
  assert.match(slalom.hud(s).guidance, /HOLD/);
});

// ---------------------------------------------------------------------------
// Whole-event behaviour
// ---------------------------------------------------------------------------

test('every event can be completed and scored over all its rounds', () => {
  const policies = new Map([
    [hurdles.id, jumpWhenClose(0.23)],
    [dash.id, runDash(0.02)],
    [javelin.id, holdFor(1.06)],
    [skijump.id, (s) => {
      if (s.phase === 'inrun' && (26 - s.x) / 24 <= 0.02) notePress(s.actions, s.t);
      if (s.phase === 'flight') {
        if (s.pitch > 0.1 && !s.actions.held) notePress(s.actions, s.t);
        if (s.pitch < -0.1 && s.actions.held) noteRelease(s.actions, s.t);
      }
    }],
    [slalom.id, (s) => {
      const next = s.gates.find((g) => g.status === 'pending');
      s.actions.steer = next ? next.side : 0;
    }],
  ]);

  for (const d of ALL) {
    const scores = [];
    for (let r = 0; r < d.rounds; r += 1) {
      const s = play(d, r, policies.get(d.id));
      assert.equal(s.done, true, `${d.id} round ${r + 1} did not finish`);
      const sc = d.score(s);
      assert.ok(Number.isFinite(sc.total), `${d.id} round ${r + 1} score`);
      assert.ok(sc.total >= 0);
      assert.ok(Array.isArray(sc.rows) && sc.rows.length > 0);
      scores.push(sc);
    }
    const summary = d.scoreEvent(scores);
    assert.ok(summary && summary.score >= 0);
    assert.equal(summary.rounds, d.rounds);
    assert.ok(['gold', 'silver', 'bronze', 'none'].includes(d.medalFor(summary.score).id));
  }
});

test('a skilled player medals in every event', () => {
  const skill = new Map([
    [hurdles.id, jumpWhenClose(0.23)],
    [dash.id, runDash(0.02)],
    [javelin.id, holdFor(1.05)],
    [skijump.id, (s) => {
      if (s.phase === 'inrun' && (26 - s.x) / 24 <= 0.01) notePress(s.actions, s.t);
      if (s.phase === 'flight') {
        if (s.pitch > 0.05 && !s.actions.held) notePress(s.actions, s.t);
        if (s.pitch < -0.05 && s.actions.held) noteRelease(s.actions, s.t);
      }
    }],
    [slalom.id, (s) => {
      const next = s.gates.find((g) => g.status === 'pending');
      s.actions.steer = next ? next.side : 0;
    }],
  ]);

  for (const d of ALL) {
    const scores = [];
    for (let r = 0; r < d.rounds; r += 1) scores.push(d.score(play(d, r, skill.get(d.id))));
    const summary = d.scoreEvent(scores);
    const medal = d.medalFor(summary.score);
    assert.notEqual(medal.id, 'none', `${d.id} scored ${summary.score} and won nothing`);
  }
});
