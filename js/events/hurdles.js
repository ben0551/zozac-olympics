// js/events/hurdles.js — 110 m Hurdles.
//
// Run automatically, jump the ten hurdles, keep the rhythm. One button.

import { finishLine, shadow, athlete } from '../draw.js';
import { dust, spark, shards, ring, pop, addShake, flash, ghost, confetti } from '../fx.js';
import {
  advance,
  consumePress,
  lowerBetter,
  summariseRounds,
  bands,
  medalFor,
  NO_MEDAL,
} from '../core.js';

const DISTANCE = 110;

const JUMP_DURATION = 0.46;
const JUMP_HEIGHT = 0.95;
const CLEAR_HEIGHT = 0.88; // ~0.12 s window: timing matters, mashing does not
const SCRAPE_HEIGHT = 0.42;

const V_START = 6.0;
const V_MAX = 10.2;
const ACCEL = 1.55;
const STUMBLE_TIME = 0.9;
const CLEAN_BOOST = 0.12;

const HURDLE_COUNT = 10;
const FIRST_HURDLE = 15;
const SPACING_START = 10.0;
const SPACING_END = 7.8;

const TIME_REFERENCE = 22;
const POINTS = { perSecond: 120, perClean: 80, perCombo: 40 };

export const ROUND_NAMES = [
  'Opening heat',
  'Semi-final',
  'The final',
];

export function hurdleLayout(roundIndex) {
  const n = ROUND_NAMES.length;
  const k = n > 1 ? roundIndex / (n - 1) : 0;
  const spacing = SPACING_START + (SPACING_END - SPACING_START) * k;
  const out = [];
  for (let i = 0; i < HURDLE_COUNT; i += 1) out.push(FIRST_HURDLE + i * spacing);
  if (out[out.length - 1] > DISTANCE - 8) {
    const usable = DISTANCE - 8 - FIRST_HURDLE;
    const step = usable / (HURDLE_COUNT - 1);
    return Array.from({ length: HURDLE_COUNT }, (_, i) => FIRST_HURDLE + i * step);
  }
  return out;
}

export function jumpHeight(airT) {
  if (airT < 0 || airT > JUMP_DURATION) return 0;
  const u = airT / JUMP_DURATION;
  return 4 * JUMP_HEIGHT * u * (1 - u);
}

function create({ round, difficulty }) {
  return {
    kind: 'hurdles',
    actions: { press: 0, held: false, since: 0, until: null },
    pressSeen: 0,
    t: 0,
    x: 0,
    v: V_START,
    airborne: false,
    airT: 0,
    height: 0,
    stumbleTimer: 0,
    hurdles: hurdleLayout(round).map((d) => ({ d, status: 'pending' })),
    clean: 0,
    scraped: 0,
    stumbled: 0,
    jumps: 0,
    combo: 0,
    maxCombo: 0,
    flinch: 0,
    done: false,
    finishTime: null,
    distance: DISTANCE,
    difficulty,
  };
}

/** Screen-space anchor for effects, captured by the last draw. */
function anchor(state) {
  const vw = state.vw;
  if (!vw) return null;
  return { fx: state.fx, x: vw.runnerX, ground: vw.groundY, visual: vw.visual };
}

function step(state, dt) {
  if (state.done) return;
  if (consumePress(state) && !state.airborne) {
    state.airborne = true;
    state.airT = 0;
    state.jumps += 1;
  }
  advance(state, dt, tick);
}

function tick(state, h) {
  state.t += h;
  state.flinch = Math.max(0, state.flinch - h * 4);

  if (state.airborne) {
    state.airT += h;
    if (state.airT >= JUMP_DURATION) {
      state.airborne = false;
      state.airT = 0;
      state.height = 0;
      const a = anchor(state);
      if (a) {
        dust(a.fx, a.x, a.ground, { n: 7, colour: 'rgba(206,222,255,0.5)', speed: 46, size: a.visual * 0.028 });
        ring(a.fx, a.x, a.ground, { r0: 3, r1: a.visual * 0.42, colour: '214,226,255', life: 0.3, width: 2 });
      }
    } else {
      state.height = jumpHeight(state.airT);
    }
  } else {
    state.height = 0;
    if (state.stumbleTimer > 0) state.stumbleTimer = Math.max(0, state.stumbleTimer - h);
    else if (state.v < V_MAX) state.v = Math.min(V_MAX, state.v + ACCEL * h);
  }

  const prevX = state.x;
  state.x += state.v * h;

  for (const hu of state.hurdles) {
    if (hu.status !== 'pending' || prevX >= hu.d || state.x < hu.d) continue;
    const result = !state.airborne
      ? 'stumble'
      : state.height >= CLEAR_HEIGHT
        ? 'clean'
        : state.height >= SCRAPE_HEIGHT
          ? 'scraped'
          : 'stumble';

    hu.status = result;
    const a = anchor(state);
    if (result === 'clean') {
      state.clean += 1;
      state.combo += 1;
      state.maxCombo = Math.max(state.maxCombo, state.combo);
      state.v = Math.min(V_MAX, state.v + CLEAN_BOOST);
      state.cheer = 1;
      if (a) {
        spark(a.fx, a.x, a.ground - state.height * a.visual * 0.8, { n: 9, colour: '255,214,120', speed: 130, size: a.visual * 0.014 });
        ring(a.fx, a.x, a.ground - a.visual * 0.5, { r0: 6, r1: a.visual * 0.55, colour: '255,183,3', life: 0.36, width: 2.5 });
        if (state.combo >= 2) {
          pop(a.fx, a.x + a.visual * 0.5, a.ground - a.visual * 1.5, `×${state.combo}`, {
            colour: '#ffd166',
            size: Math.round(a.visual * 0.13),
            life: 0.8,
          });
        }
        addShake(a.fx, 0.16);
      }
    } else if (result === 'scraped') {
      state.scraped += 1;
      state.combo = 0;
      state.v *= 0.85;
      state.flinch = 1;
      if (a) {
        shards(a.fx, a.x + a.visual * 0.3, a.ground - state.height * a.visual, { n: 6, colour: '255,183,3', speed: 130, size: a.visual * 0.02 });
        addShake(a.fx, 0.3);
        pop(a.fx, a.x + a.visual * 0.45, a.ground - a.visual * 1.5, 'CLIP', { colour: '#ffb703', size: Math.round(a.visual * 0.11) });
      }
    } else {
      state.stumbled += 1;
      state.combo = 0;
      state.v *= 0.55;
      state.stumbleTimer = STUMBLE_TIME;
      state.flinch = 1;
      if (a) {
        shards(a.fx, a.x + a.visual * 0.3, a.ground - a.visual * 0.5, { n: 10, colour: '255,107,107', speed: 190, size: a.visual * 0.024 });
        addShake(a.fx, 0.8);
        flash(a.fx, 0.5, '255,107,107');
        pop(a.fx, a.x + a.visual * 0.5, a.ground - a.visual * 1.55, 'STUMBLE', { colour: '#ff6b6b', size: Math.round(a.visual * 0.12) });
      }
    }
  }

  // Footfall dust: one small puff per stride, so the ground reacts to the runner.
  if (!state.airborne && state.stumbleTimer <= 0) {
    state._dustT = (state._dustT ?? 0) + h;
    if (state._dustT > 0.115) {
      state._dustT = 0;
      const a = anchor(state);
      if (a) dust(a.fx, a.x - a.visual * 0.1, a.ground, { n: 2, colour: 'rgba(200,216,248,0.32)', speed: 26, size: a.visual * 0.016, up: -14 });
    }
  }

  state.cheer = Math.max(0, (state.cheer ?? 0) - h * 1.6);

  if (state.x >= DISTANCE) {
    const overshoot = state.x - DISTANCE;
    state.finishTime = Math.max(0, state.t - (state.v > 0 ? overshoot / state.v : 0));
    state.x = DISTANCE;
    if (!state.finishedAt) {
      state.finishedAt = state.t;
      const a = anchor(state);
      if (a) {
        confetti(a.fx, a.x + a.visual * 0.25, a.ground - a.visual * 1.1, { n: 34 });
        flash(a.fx, 0.4, '255,240,200');
        addShake(a.fx, 0.2);
      }
    }
    state.done = true;
  }
}

function score(state) {
  const time = Number.isFinite(state.finishTime) ? state.finishTime : TIME_REFERENCE;
  const timePoints = lowerBetter(time, TIME_REFERENCE, POINTS.perSecond);
  const cleanPoints = state.clean * POINTS.perClean;
  const comboBonus = state.maxCombo * POINTS.perCombo;
  const total = timePoints + cleanPoints + comboBonus;

  const notes = [];
  if (state.stumbled) notes.push(`${state.stumbled} stumble${state.stumbled > 1 ? 's' : ''} cost you speed.`);
  if (state.scraped) notes.push(`${state.scraped} hurdle${state.scraped > 1 ? 's' : ''} clipped.`);
  if (!state.stumbled && !state.scraped) notes.push('Ten clean hurdles. That is the run.');

  return {
    done: state.done,
    total,
    headline: `${time.toFixed(2)} s`,
    verdict: notes.join(' '),
    notes,
    rows: [
      ['Race time', `${time.toFixed(2)} s`],
      ['Time points', timePoints],
      ['Clean hurdles', `${state.clean} × ${POINTS.perClean} = ${cleanPoints}`],
      ['Best combo', `${state.maxCombo} × ${POINTS.perCombo} = ${comboBonus}`],
      ['Race total', total, true],
    ],
  };
}

// ---------------------------------------------------------------------------
// Drawing
// ---------------------------------------------------------------------------

const CHALK = '#e9f1ff';

/**
 * A hurdle, drawn with a front and a back rail so it has thickness.
 * `H` is the height in px; everything else is proportional.
 */
function drawHurdle(c, x, groundY, H, status) {
  const w = Math.max(3, H * 0.055);
  const gapTop = groundY - H;

  const rail =
    status === 'clean'
      ? '#5ee0a0'
      : status === 'stumble'
        ? '#ff6b6b'
        : status === 'scraped'
          ? '#ffb703'
          : CHALK;
  const post = status === 'pending' ? 'rgba(226,238,255,0.82)' : rail;

  // Contact shadow
  c.save();
  c.globalAlpha = 0.3;
  c.fillStyle = '#000';
  c.beginPath();
  c.ellipse(x + w * 1.5, groundY + 2, w * 5, w * 1.1, 0, 0, Math.PI * 2);
  c.fill();
  c.restore();

  // Back structure, offset to imply depth
  c.fillStyle = 'rgba(10,16,34,0.85)';
  c.fillRect(x - w / 2 + w * 1.2, gapTop + w * 0.6, w, H - w * 0.6);
  c.fillRect(x + w * 3.4, gapTop + w * 0.6, w, H - w * 0.6);
  c.fillRect(x - w / 2 + w * 1.2, gapTop + w * 0.6, w * 4.4, w * 1.5);

  // Front posts and the crossboard
  c.fillStyle = post;
  c.fillRect(x - w / 2, gapTop, w, H);
  c.fillRect(x + w * 3.5, gapTop, w, H);
  c.fillRect(x - w / 2, gapTop, w * 4.4, w * 2.6);
  c.fillStyle = 'rgba(12,18,36,0.85)';
  c.fillRect(x - w / 2, gapTop + w * 2.6, w * 4.4, w * 0.5);
  c.fillStyle = 'rgba(255,255,255,0.9)';
  for (let i = 0; i < 4; i += 1) {
    if (i % 2 === 0) c.fillRect(x + w * (i * 1.1), gapTop + w * 0.55, w * 1.1, w * 0.9);
  }

  // Base plates: dark weights, not bright slabs.
  c.fillStyle = 'rgba(18,26,48,0.95)';
  c.fillRect(x - w * 1.3, groundY - w * 0.8, w * 3, w * 0.8);
  c.fillRect(x + w * 2.5, groundY - w * 0.8, w * 3, w * 0.8);
  c.fillStyle = 'rgba(226,238,255,0.25)';
  c.fillRect(x - w * 1.3, groundY - w * 0.8, w * 3, Math.max(1, w * 0.18));
  c.fillRect(x + w * 2.5, groundY - w * 0.8, w * 3, Math.max(1, w * 0.18));

  // Highlight along the top edge of the bar
  c.fillStyle = 'rgba(255,255,255,0.45)';
  c.fillRect(x - w / 2, gapTop, w * 4.4, Math.max(1, w * 0.35));

  if (status === 'clean' || status === 'stumble' || status === 'scraped') {
    c.save();
    c.globalAlpha = 0.35;
    c.shadowColor = rail;
    c.shadowBlur = H * 0.28;
    c.fillStyle = rail;
    c.fillRect(x - w / 2, gapTop, w * 4.4, w * 1.7);
    c.restore();
  }
}

function draw(c, state, view) {
  const { w, h, groundY, runnerX, camX, ppm, visual, fx, reduced } = view;
  state.vw = { runnerX, groundY, visual, w };
  view.cheer = state.cheer ?? 0;

  finishLine(c, view, groundY, DISTANCE);

  // The tape itself, and the banner above it.
  const tapeX = (DISTANCE - camX) * ppm;
  if (tapeX > -40 && tapeX < w + 40) {
    const topY = groundY - visual * 2.15;
    c.save();
    c.strokeStyle = 'rgba(226,238,255,0.9)';
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(tapeX - 40, topY);
    c.lineTo(tapeX - 40, groundY);
    c.moveTo(tapeX + 40, topY);
    c.lineTo(tapeX + 40, groundY);
    c.stroke();

    // Banner
    c.fillStyle = 'rgba(10,16,34,0.92)';
    c.beginPath();
    c.roundRect(tapeX - 62, topY - visual * 0.42, 124, visual * 0.34, 6);
    c.fill();
    c.strokeStyle = 'rgba(255,183,3,0.85)';
    c.lineWidth = 2;
    c.stroke();
    c.fillStyle = '#ffd166';
    c.font = `800 ${Math.round(visual * 0.16)}px ui-sans-serif, system-ui, sans-serif`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText('FINISH', tapeX, topY - visual * 0.25);

    // The tape, still intact until the athlete reaches it.
    if (!state.finishedAt) {
      c.strokeStyle = '#ffb703';
      c.lineWidth = 3;
      c.beginPath();
      c.moveTo(tapeX - 40, groundY - visual * 0.62);
      c.lineTo(tapeX + 40, groundY - visual * 0.62);
      c.stroke();
    }
    c.restore();
  }

  // Approach cue: make the timing window visible instead of guessed.
  const next = state.hurdles.find((hu) => hu.status === 'pending');
  if (next && !state.done) {
    const eta = (next.d - state.x) / Math.max(0.1, state.v);
    const hx = (next.d - camX) * ppm;
    if (eta < 0.9 && hx > runnerX - 10) {
      const hot = eta < JUMP_DURATION * 0.5;
      const pulse = 0.5 + 0.5 * Math.sin(state.t * 14);
      c.save();
      c.globalAlpha = hot ? 0.55 + pulse * 0.45 : 0.28 * (1 - eta / 0.9) + 0.12;
      c.fillStyle = hot ? '#5ee0a0' : 'rgba(226,238,255,0.9)';
      // Chevrons above the bar
      const cy = groundY - visual * 0.98;
      for (let i = 0; i < 2; i += 1) {
        const yy = cy - i * visual * 0.12;
        c.beginPath();
        c.moveTo(hx - 9, yy);
        c.lineTo(hx, yy - 9);
        c.lineTo(hx + 9, yy);
        c.lineWidth = 3;
        c.strokeStyle = hot ? '#5ee0a0' : 'rgba(226,238,255,0.9)';
        c.stroke();
      }
      c.restore();
    }
  }

  // Hurdles behind the athlete read under it; the one at the athlete's feet
  // draws in front, so a jump actually looks like a jump.
  for (const hu of state.hurdles) {
    const x = (hu.d - camX) * ppm;
    if (x < -80 || x > w + 80) continue;
    if (x < runnerX + 6) drawHurdle(c, x, groundY, 0.84 * visual, hu.status);
  }

  const lift = state.height * 0.45;
  const phase = (state.x * 0.225) % 1;

  shadow(c, runnerX, groundY, visual, lift * 1.6);

  // Motion trail: only when actually moving fast.
  if (!reduced && state.v > 8.4 && !state.airborne) {
    ghost(fx, runnerX - 22, groundY, visual, (cc, gx, gy, s) => {
      athlete(cc, gx, gy, s, { phase: (phase - 0.08 + 1) % 1, lean: 0.42, colour: '#ffb703' });
    }, { life: 0.16, alpha: 0.09 });
  }

  athlete(c, runnerX, groundY, visual, {
    phase: state.airborne ? null : phase,
    lift,
    lean: state.stumbleTimer > 0 ? 0.55 : 0.42,
    air: state.airborne ? 'hurdle' : null,
    arms: state.airborne ? 'run' : 'run',
    colour: state.flinch > 0.4 ? '#ff8a5b' : '#ffb703',
  });

  for (const hu of state.hurdles) {
    const x = (hu.d - camX) * ppm;
    if (x < -80 || x > w + 80) continue;
    // Draw in front only when the athlete is actually above the bar, otherwise
    // a clearance looks like they ran behind it.
    const over = state.airborne && Math.abs(x - runnerX) < visual * 0.55;
    if (x >= runnerX + 6 || over) drawHurdle(c, x, groundY, 0.84 * visual, hu.status);
  }
}

function hud(state) {
  return {
    primary: state.t.toFixed(2),
    secondary: `×${state.combo}`,
    hot: state.combo > 0,
    pips: state.hurdles.map((hu) => hu.status),
  };
}

export default {
  id: 'hurdles-110m',
  name: '110 m Hurdles',
  seasonId: 'summer',
  icon: '▮',
  blurb: 'Eight races, ten hurdles, one rhythm.',
  input: 'press',
  controlHint: 'Space or tap — jump',
  buttonLabel: 'JUMP',
  rounds: ROUND_NAMES.length,
  roundName: (i) => ROUND_NAMES[i] ?? `Round ${i + 1}`,
  speedHint: (s) => Math.max(0, Math.min(1, (s.v - 6.8) / 3.2)),
  medals: bands(1900, 1350, 780),
  create,
  step,
  score,
  draw,
  hud,
  scoreEvent: summariseRounds,
  medalFor: (score) => medalFor(score, bands(1900, 1350, 780)) ?? NO_MEDAL,
};
