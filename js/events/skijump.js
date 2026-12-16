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
import { stadium, groundLines, metreMarks, athlete, shadow, pill, meter, PALETTE } from '../draw.js?v=0.4.0';

const LIP = 26; // metres down the in-run, where the table ends
const IN_RUN_SPEED = 24; // m/s down the in-run
const FLIGHT_TIME = 1.55;
const TAKEOFF_WINDOW = 0.16; // ± seconds around the lip
const ROUND_NAMES = ['Qualifier', 'First round', 'The final'];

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
  const { w, h } = view;

  const lipX = w * 0.2;
  const lipY = h * 0.6;
  const slope = (x) => {
    const d = Math.max(0, x - lipX);
    return lipY + d * 0.18 + d * d * 0.00008;
  };
  const scaleX = (w * 0.72) / 115; // px per metre beyond the lip

  // --- sky -----------------------------------------------------------------
  const sky = c.createLinearGradient(0, 0, 0, lipY);
  sky.addColorStop(0, '#050a18');
  sky.addColorStop(0.6, '#0e1c3c');
  sky.addColorStop(1, '#26405f');
  c.fillStyle = sky;
  c.fillRect(0, 0, w, h);

  // Tree line on the ridge, silhouetted against the sky.
  // Treeline: two offset rows of pines, irregular, softly darker than the sky.
  for (let row = 0; row < 2; row += 1) {
    c.fillStyle = row === 0 ? 'rgba(10, 22, 36, 0.75)' : 'rgba(6, 14, 26, 0.95)';
    c.beginPath();
    const base = lipY - 92 - row * 14;
    c.moveTo(0, base);
    for (let i = 0; i < 34; i += 1) {
      const x = (i / 34) * w;
      const k = Math.abs(Math.sin((i + row * 7) * 12.7) % 1);
      const th = 14 + k * 26;
      c.lineTo(x + w / 68, base - th);
      c.lineTo(x + w / 34, base);
    }
    c.lineTo(w, base + 30);
    c.lineTo(w, 0);
    c.lineTo(0, 0);
    c.closePath();
    c.fill();
  }

  // --- the hill ------------------------------------------------------------
  c.beginPath();
  c.moveTo(0, lipY - 104);
  c.lineTo(lipX, lipY);
  const steps = 40;
  for (let i = 1; i <= steps; i += 1) {
    const x = lipX + ((w - lipX) * i) / steps;
    c.lineTo(x, slope(x));
  }
  c.lineTo(w, h + 400);
  c.lineTo(0, h + 400);
  c.closePath();

  const snow = c.createLinearGradient(0, lipY - 100, 0, h);
  snow.addColorStop(0, '#f4f9ff');
  snow.addColorStop(0.45, '#d8e6f7');
  snow.addColorStop(1, '#9db3d0');
  c.fillStyle = snow;
  c.fill();

  // Shaded face of the landing hill, so the slope has volume.
  c.save();
  c.clip();
  const face = c.createLinearGradient(lipX, lipY, w, h);
  face.addColorStop(0, 'rgba(80,110,150,0)');
  face.addColorStop(1, 'rgba(60,88,128,0.35)');
  c.fillStyle = face;
  c.fillRect(lipX, lipY, w - lipX, h - lipY);
  c.restore();

  // --- in-run --------------------------------------------------------------
  c.strokeStyle = 'rgba(120,150,190,0.55)';
  c.lineWidth = 3;
  c.beginPath();
  c.moveTo(0, lipY - 104);
  c.lineTo(lipX, lipY);
  c.stroke();
  c.strokeStyle = 'rgba(255,255,255,0.75)';
  c.lineWidth = 2;
  c.beginPath();
  c.moveTo(0, lipY - 110);
  c.lineTo(lipX, lipY - 6);
  c.stroke();

  // The take-off table
  c.fillStyle = '#eef5ff';
  c.beginPath();
  c.moveTo(lipX - 26, lipY - 4);
  c.lineTo(lipX + 10, lipY + 2);
  c.lineTo(lipX + 10, lipY + 8);
  c.lineTo(lipX - 26, lipY + 2);
  c.closePath();
  c.fill();

  // --- distance markers ----------------------------------------------------
  for (let m = 20; m <= 110; m += 20) {
    const x = lipX + m * scaleX;
    if (x > w - 20) break;
    const y = slope(x);
    c.strokeStyle = 'rgba(40,70,110,0.35)';
    c.lineWidth = 1.5;
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(x, y + 14);
    c.stroke();
    c.fillStyle = 'rgba(30,60,100,0.55)';
    c.font = '700 11px ui-monospace, monospace';
    c.textAlign = 'center';
    c.textBaseline = 'top';
    c.fillText(`${m}`, x, y + 16);
  }

  // --- skier ---------------------------------------------------------------
  const S = Math.min(h * 0.25, w * 0.1);
  let skierX;
  let skierY;
  if (state.phase === 'inrun') {
    const k = clamp(state.x / LIP, 0, 1);
    skierX = k * lipX;
    skierY = lipY - 104 + k * 104;
  } else {
    const p = clamp(state.flightT / FLIGHT_TIME, 0, 1);
    // Animate against a live projected landing distance. `distance` is only
    // committed at touchdown for scoring, so using it mid-flight pinned the
    // skier to the lip for the entire jump.
    const styleNow = clamp(state.styleTime / FLIGHT_TIME, 0, 1);
    const projectedDistance = state.distance ||
      (70 + 52 * state.quality + 26 * styleNow) * (Math.abs(state.pitch) < 0.6 ? 1 : 0.6);
    const landX = lipX + projectedDistance * scaleX;
    skierX = lipX + (landX - lipX) * p;
    const groundAt = slope(skierX);
    skierY = lipY + (groundAt - lipY) * p - Math.sin(p * Math.PI) * h * 0.2;
  }

  shadow(c, skierX, slope(skierX), S, 0.6);
  athlete(c, skierX, skierY, S, {
    phase: state.phase === 'inrun' ? (state.x * 0.35) % 1 : null,
    lean: 0.5,
    air: state.phase === 'inrun' ? null : 'ski',
    arms: 'balance',
    prop: 'ski',
    tilt: state.phase === 'inrun' ? 0 : -0.22 + state.pitch * 0.22,
    colour: '#6ec6ff',
    shorts: '#12203c',
  });

  // Landing marker
  if ((state.phase === 'landed' || state.phase === 'flight') && state.distance) {
    const x = lipX + state.distance * scaleX;
    const y = slope(x);
    c.strokeStyle = 'rgba(255,183,3,0.85)';
    c.lineWidth = 3;
    c.beginPath();
    c.moveTo(x, y - 26);
    c.lineTo(x, y + 10);
    c.stroke();
    c.fillStyle = '#ffb703';
    c.font = '800 13px ui-sans-serif, system-ui, sans-serif';
    c.textAlign = 'center';
    c.fillText(`${state.distance.toFixed(1)} m`, x, y - 32);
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
  background: 'custom',
  surface: 'snow',
};
