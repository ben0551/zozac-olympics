// js/events/javelin.js — Javelin.
//
// Hold to wind up, release at full power. Hold too long and you over-rotate:
// the throw loses angle and the spear lands short.

import {
  advance,
  holdDuration,
  clamp,
  higherBetter,
  summariseRounds,
  bands,
  medalFor,
  NO_MEDAL,
} from '../core.js';
import { stadium, groundLines, metreMarks, athlete, shadow, pill, meter, PALETTE } from '../draw.js?v=0.4.0';

const CHARGE_TIME = 1.05; // seconds of hold to reach full power
const MAX_DISTANCE = 88;
const ROUND_NAMES = ['Qualifier', 'Semi-final', 'The final'];

function create({ round }) {
  return {
    kind: 'javelin',
    actions: { press: 0, held: false, since: 0, until: null },
    pressSeen: 0,
    phase: 'charge', // 'charge' | 'fly' | 'landed'
    t: 0,
    charge: 0,
    releaseCharge: null,
    angle: 0,
    distance: 0,
    flyT: 0,
    charged: false,
    done: false,
    round,
    lastReleaseAt: null,
  };
}

function step(state, dt) {
  if (state.done) return;
  const held = state.actions.held;

  if (state.phase === 'charge') {
    if (held) {
      state.charged = true;
      advance(state, dt, (s, h) => {
        s.charge = Math.min(1.35, s.charge + h / CHARGE_TIME);
      });
    } else if (state.charged) {
      // Released: this is the throw.
      state.releaseCharge = state.charge;
      state.angle = clamp(45 - Math.abs(1 - state.charge) * 60, 8, 45);
      const power = clamp(state.charge, 0, 1);
      const overRotate = Math.max(0, state.charge - 1);
      // Power counts for less and less as it saturates, and over-rotating costs
      // about three times what under-charging does.
      state.distance =
        Math.max(
          4,
          Math.round((16 + MAX_DISTANCE * Math.pow(power, 1.6) - 140 * overRotate) * 10) / 10,
        ) || 4;
      state.phase = 'fly';
      state.flyT = 0;
    }
  }

  if (state.phase === 'fly') {
    state.flyT += dt;
    state.t += dt;
    if (state.flyT > 1.35) {
      state.phase = 'landed';
      state.done = true;
    }
    return;
  }

  state.t += dt;
}

function score(state) {
  const distance = state.distance || 0;
  const points = higherBetter(distance, 12, 46);
  const notes = [];
  if (state.phase !== 'landed') notes.push('No throw recorded.');
  else if (state.releaseCharge > 1.03) notes.push('Over-rotated — the angle dropped away.');
  else if (state.releaseCharge < 0.9) notes.push('Let go early — there was more in the arm.');
  else notes.push('Full power, clean angle. That is a throw.');

  return {
    done: state.done,
    total: points,
    headline: `${distance.toFixed(1)} m`,
    verdict: notes.join(' '),
    notes,
    rows: [
      ['Distance', `${distance.toFixed(1)} m`],
      ['Release power', `${Math.round(clamp(state.releaseCharge ?? 0, 0, 1.35) * 100)}%`],
      ['Angle', `${Math.round(state.angle)}°`],
      ['Throw points', points, true],
    ],
  };
}

function draw(c, state, view) {
  const { w, h, groundY } = view;
  const foulX = w * 0.17;
  const scale = w / 118; // 0..118 m across the canvas

  // Own backdrop: a stadium seen from the infield, not a running track.
  const sky = c.createLinearGradient(0, 0, 0, groundY);
  sky.addColorStop(0, '#050a18');
  sky.addColorStop(0.55, '#0d1a38');
  sky.addColorStop(1, '#22405f');
  c.fillStyle = sky;
  c.fillRect(0, 0, w, groundY);
  // Sunset halo and layered mountain silhouettes establish an outdoor arena.
  const halo = c.createRadialGradient(w * 0.78, groundY * 0.36, 2, w * 0.78, groundY * 0.36, w * 0.48);
  halo.addColorStop(0, 'rgba(255,188,112,0.28)');
  halo.addColorStop(1, 'rgba(255,188,112,0)');
  c.fillStyle = halo;
  c.fillRect(0, 0, w, groundY);
  for (let ridge = 0; ridge < 2; ridge += 1) {
    c.fillStyle = ridge ? 'rgba(8,22,31,0.7)' : 'rgba(24,47,57,0.55)';
    c.beginPath(); c.moveTo(0, groundY * (0.64 + ridge * 0.06));
    for (let i = 0; i <= 9; i += 1) {
      const x = i * w / 9;
      const peak = groundY * (0.42 + ((i * 37 % 7) / 35) + ridge * 0.08);
      c.lineTo(x, peak); c.lineTo(x + w / 18, groundY * (0.66 + ridge * 0.06));
    }
    c.lineTo(w, groundY); c.lineTo(0, groundY); c.closePath(); c.fill();
  }
  // Distant stand across the back of the infield, with a lit roofline.
  const standH = h * 0.22;
  const stand = c.createLinearGradient(0, groundY - standH, 0, groundY);
  stand.addColorStop(0, 'rgba(12, 22, 42, 0.95)');
  stand.addColorStop(1, 'rgba(6, 12, 24, 0.98)');
  c.fillStyle = stand;
  c.fillRect(0, groundY - standH, w, standH);
  const crowd = c.createLinearGradient(0, groundY - standH, 0, groundY);
  crowd.addColorStop(0, 'rgba(160, 180, 220, 0.16)');
  crowd.addColorStop(1, 'rgba(160, 180, 220, 0.02)');
  c.fillStyle = crowd;
  c.fillRect(0, groundY - standH, w, standH);
  c.fillStyle = 'rgba(255, 208, 140, 0.35)';
  c.fillRect(0, groundY - standH, w, Math.max(2, h * 0.006));

  // Grass infield
  const grass = c.createLinearGradient(0, groundY, 0, h);
  grass.addColorStop(0, '#20452f');
  grass.addColorStop(1, '#0f2419');
  c.fillStyle = grass;
  c.fillRect(0, groundY, w, h - groundY);
  // Curved field sector arcs give the landing area a clear measurement scale.
  c.save();
  c.strokeStyle = 'rgba(217,241,201,0.16)'; c.lineWidth = 1.5;
  for (let r = w * 0.16; r < w * 1.2; r += w * 0.16) {
    c.beginPath(); c.ellipse(foulX, groundY + h * 0.44, r, h * 0.58, 0, -Math.PI / 2, Math.PI / 2); c.stroke();
  }
  c.restore();
  c.strokeStyle = 'rgba(226,238,255,0.5)';
  c.lineWidth = 1.5;
  c.beginPath();
  c.moveTo(0, groundY + 0.5);
  c.lineTo(w, groundY + 0.5);
  c.stroke();

  groundLines(c, view, groundY, { every: 5, muted: 0.04 });
  metreMarks(c, view, groundY, { every: 10, total: 100 });

  // Foul line and measuring arc marks
  c.fillStyle = 'rgba(255,255,255,0.6)';
  c.fillRect(foulX - 2, groundY - 6, 4, h - groundY + 6);

  if (state.phase === 'landed' || state.phase === 'fly') {
    const landX = foulX + state.distance * scale;
    c.strokeStyle = 'rgba(255,183,3,0.5)';
    c.setLineDash([5, 5]);
    c.beginPath();
    c.moveTo(landX, groundY - 12);
    c.lineTo(landX, groundY + 8);
    c.stroke();
    c.setLineDash([]);
  }

  // Athlete on the runway. Non-scrolling events size the character from the
  // frame, not from ppm, otherwise a 46 m-wide view shrinks them to a doll.
  const S = Math.min(h * 0.32, w * 0.14);
  shadow(c, foulX - w * 0.03, groundY, S, 0);
  const windUp = state.phase === 'charge' ? clamp(state.charge, 0, 1) : 1;
  athlete(c, foulX - w * 0.03, groundY, S, {
    phase: null,
    lean: 0.2 - windUp * 0.3,
    arms: state.phase === 'charge' ? 'throw' : 'balance',
    air: state.phase === 'charge' ? null : 'trail',
    prop: state.phase === 'charge' ? 'javelin' : null,
    colour: PALETTE.accent,
    shorts: '#12203c',
  });

  if (state.phase === 'fly') {
    const p = clamp(state.flyT / 1.35, 0, 1);
    const x = foulX + state.distance * scale * p;
    const y = groundY - Math.sin(p * Math.PI) * h * 0.42 - h * 0.15;
    c.save();
    c.shadowColor = '#fff2c2'; c.shadowBlur = 12;
    c.strokeStyle = '#fff4d1';
    c.lineWidth = 4;
    c.beginPath();
    c.moveTo(x - 22, y + 16);
    c.lineTo(x + 12, y - 10);
    c.stroke();
    c.restore();
  }

  // Power meter
  const label = state.phase === 'charge' ? 'HOLD' : 'THROWN';
  meter(c, w * 0.12, h * 0.08, w * 0.76, 14, clamp(state.charge, 0, 1.35) / 1.35, {
    fill:
      state.charge > 1.05 ? PALETTE.danger : state.charge > 0.9 ? PALETTE.good : PALETTE.accent,
  });
  // Sweet spot marker
  c.fillStyle = 'rgba(94,224,160,0.9)';
  c.fillRect(w * 0.12 + (w * 0.76) * (1 / 1.35) - 2, h * 0.08 - 4, 4, 22);

  c.fillStyle = 'rgba(255,255,255,0.6)';
  c.font = '700 11px ui-sans-serif, system-ui, sans-serif';
  c.textAlign = 'left';
  c.textBaseline = 'bottom';
  c.fillText(label, w * 0.12, h * 0.08 - 8);

  if (state.phase === 'charge' && state.charge > 0.85) {
    pill(c, 'RELEASE', w / 2, h * 0.28, {
      fill: state.charge > 1.05 ? PALETTE.danger : PALETTE.good,
      ink: '#14100a',
      size: 15,
    });
  }
}

function hud(state) {
  return {
    primary: state.phase === 'charge' ? '—' : `${state.distance.toFixed(1)} m`,
    secondary: state.phase !== 'charge'
      ? 'THROW'
      : state.charge < 0.9
        ? `BUILD ${Math.round(state.charge * 100)}%`
        : state.charge <= 1.03
          ? 'RELEASE!'
          : `OVER ${Math.round(state.charge * 100)}%`,

    hot: state.charge > 0.9 && state.charge <= 1.05,
    pips: [],
  };
}

const medalBands = bands(4100, 3800, 3400);

export default {
  id: 'summer-javelin',
  name: 'Javelin',
  seasonId: 'summer',
  icon: '↗',
  blurb: 'Hold to wind up, release at full power.',
  input: 'hold',
  controlHint: 'Hold space or the button, release at full power',
  rounds: ROUND_NAMES.length,
  roundName: (i) => ROUND_NAMES[i] ?? `Throw ${i + 1}`,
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
};
