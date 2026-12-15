// js/events/skijump.js — Ski Jump.
//
// Hit the take-off at the lip, then hold to keep your skis flat. Distance comes
// from the take-off; style comes from the flight.

import {
  advance,
  consumePress,
  clamp,
  higherBetter,
  summariseRounds,
  bands,
  medalFor,
  NO_MEDAL,
} from '../core.js';
import { stadium, groundLines, metreMarks, figure, shadow, pill, meter, PALETTE } from '../draw.js';

const LIP = 26; // metres down the in-run, where the table ends
const IN_RUN_SPEED = 24; // m/s down the in-run
const FLIGHT_TIME = 1.55;
const TAKEOFF_WINDOW = 0.16; // ± seconds around the lip
const ROUND_NAMES = ['Training', 'Qualifier', 'First round', 'Second round', 'The final'];

function create({ round, difficulty }) {
  return {
    kind: 'skijump',
    actions: { press: 0, held: false, since: 0, until: null },
    pressSeen: 0,
    phase: 'inrun', // inrun | flight | landed
    t: 0,
    x: 0,
    quality: 0,
    pitch: 0, // -1 nose down, +1 nose up
    styleTime: 0,
    flightT: 0,
    distance: 0,
    done: false,
    difficulty,
  };
}

function step(state, dt) {
  if (state.done) return;

  if (state.phase === 'inrun') {
    const pressed = consumePress(state);
    const toLip = (LIP - state.x) / IN_RUN_SPEED;
    if (pressed) {
      // Quality falls off with the distance from the lip.
      state.quality = clamp(1 - Math.abs(toLip) / 0.45, 0, 1);
      takeOff(state);
    } else if (toLip <= 0) {
      state.quality = 0.15; // rode off the table without a jump
      takeOff(state);
    }
    advance(state, dt, (s, h) => {
      if (s.phase === 'inrun') s.x = Math.min(LIP, s.x + IN_RUN_SPEED * h);
      s.t += h;
    });
    return;
  }

  if (state.phase === 'flight') {
    state.flightT += dt;
    state.t += dt;
    const held = state.actions.held;
    // Gravity rotates the skis nose-up; holding pushes them back down.
    state.pitch = clamp(state.pitch + (held ? -1.9 : 1.15) * dt, -1, 1);
    if (Math.abs(state.pitch) < 0.35) state.styleTime += dt;

    if (state.flightT >= FLIGHT_TIME) {
      const style = state.styleTime / FLIGHT_TIME;
      const landQuality = Math.abs(state.pitch) < 0.6 ? 1 : 0.6;
      state.distance =
        Math.round((70 + 52 * state.quality + 26 * style) * landQuality * 10) / 10;
      state.phase = 'landed';
      state.done = true;
    }
  }
}

function takeOff(state) {
  state.phase = 'flight';
  state.flightT = 0;
  state.pitch = 0.1;
}

function score(state) {
  const distance = state.distance || 0;
  const points = higherBetter(distance, 40, 38);
  const style = state.phase === 'landed' ? state.styleTime / FLIGHT_TIME : 0;
  const notes = [];
  if (state.quality > 0.85) notes.push('Perfect take-off at the lip.');
  else if (state.quality > 0.4) notes.push('Solid take-off, a touch off the lip.');
  else if (state.quality > 0) notes.push('Late off the table — the jump lost its pop.');
  if (style > 0.75) notes.push('Skis flat the whole way.');
  else if (style < 0.3) notes.push('Skis were all over the place.');
  return {
    done: state.done,
    total: points,
    headline: `${distance.toFixed(1)} m`,
    verdict: notes.join(' '),
    notes,
    rows: [
      ['Distance', `${distance.toFixed(1)} m`],
      ['Take-off', `${Math.round(state.quality * 100)}%`],
      ['Style (skis flat)', `${Math.round(style * 100)}%`],
      ['Jump points', points, true],
    ],
  };
}

function draw(c, state, view) {
  const { w, h, groundY } = view;
  const scale = w / 150;
  const lipX = w * 0.22;

  groundLines(c, view, groundY, { every: 5, muted: 0.18 });
  metreMarks(c, view, groundY, { every: 20, total: 150 });
  c.fillStyle = 'rgba(90,120,160,0.35)';
  c.fillRect(0, groundY, w, h - groundY);

  // The take-off table
  c.fillStyle = '#e8f0fb';
  c.beginPath();
  c.moveTo(0, groundY);
  c.lineTo(lipX, groundY);
  c.lineTo(lipX, groundY - 10);
  c.lineTo(0, groundY - 26);
  c.closePath();
  c.fill();

  const skierX =
    state.phase === 'inrun' ? lipX - (LIP - state.x) * scale : lipX + Math.min(w * 0.6, (state.flightT / FLIGHT_TIME) * w * 0.55);
  const lift =
    state.phase === 'flight' ? Math.sin(clamp(state.flightT / FLIGHT_TIME, 0, 1) * Math.PI) * h * 0.34 : 0;
  const skierY = groundY - 12 - lift;

  shadow(c, skierX, groundY, view.visual * 0.8, lift / (h * 0.4));
  figure(c, skierX, skierY, view.visual * 0.8, {
    lean: 0.7,
    legFront: 0.35,
    legBack: -0.35,
    armFront: -0.5,
    armBack: 0.5,
    angle: state.phase === 'flight' ? -state.pitch * 0.35 : 0,
    colour: '#6ec6ff',
  });

  // Skis
  c.strokeStyle = '#f4f6fc';
  c.lineWidth = 4;
  c.beginPath();
  c.moveTo(skierX - 0.5 * view.visual * 0.8, skierY - 2);
  c.lineTo(skierX + 0.7 * view.visual * 0.8, skierY - 6 - state.pitch * 10);
  c.stroke();

  if (state.phase === 'flight') {
    const flat = Math.abs(state.pitch) < 0.35;
    meter(c, w * 0.55, h * 0.12, w * 0.36, 14, clamp(1 - Math.abs(state.pitch), 0, 1), {
      fill: flat ? PALETTE.good : PALETTE.accent,
    });
    c.fillStyle = 'rgba(255,255,255,0.6)';
    c.font = '700 11px ui-sans-serif, system-ui, sans-serif';
    c.textAlign = 'left';
    c.textBaseline = 'bottom';
    c.fillText('HOLD — KEEP SKIS FLAT', w * 0.55, h * 0.12 - 8);
    if (flat) pill(c, 'FLAT', w * 0.55 + w * 0.12, h * 0.12 + 40, { fill: PALETTE.good, size: 13 });
  } else if (state.phase === 'inrun') {
    const toLip = Math.max(0, (LIP - state.x) / IN_RUN_SPEED);
    if (toLip < 0.9) {
      pill(c, 'NOW!', w * 0.5, h * 0.24, {
        fill: toLip < 0.25 ? PALETTE.good : PALETTE.accent,
        size: 26,
      });
    }
  }
}

function hud(state) {
  return {
    primary: state.phase === 'landed' ? `${state.distance.toFixed(1)} m` : '—',
    secondary: state.phase === 'flight' ? 'FLY' : 'IN-RUN',
    hot: state.phase === 'flight' && Math.abs(state.pitch) < 0.35,
    pips: [],
  };
}

const medalBands = bands(4000, 3900, 3700);

export default {
  id: 'winter-skijump',
  name: 'Ski Jump',
  seasonId: 'winter',
  icon: '△',
  blurb: 'Take off at the lip, hold your skis flat.',
  input: 'hold',
  controlHint: 'Tap at the lip, then hold to keep skis flat',
  rounds: ROUND_NAMES.length,
  roundName: (i) => ROUND_NAMES[i] ?? `Jump ${i + 1}`,
  medals: medalBands,
  create,
  step,
  score,
  draw,
  hud,
  scoreEvent: summariseRounds,
  medalFor: (s) => medalFor(s, medalBands) ?? NO_MEDAL,
  scroll: false,
  surface: 'snow',
};
