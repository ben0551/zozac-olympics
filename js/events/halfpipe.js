// js/events/halfpipe.js — Half-Pipe Skateboarding.
// Auto-traverse the timber bowl; tap once at each lip and bank on landing.
import { advance, clamp, higherBetter, summariseRounds, bands, medalFor, NO_MEDAL, consumePress } from '../core.js';
import { pill, PALETTE } from '../draw.js?v=0.4.0';

const ROUND_NAMES = ['Opening session', 'Second session', 'The final'];
const RUN_TIME = 9.25;
const LIP_TIMES = [1.35, 4.05, 6.75];
const WINDOW = 0.32;
const AIR_TIME = 0.66;
const medalBands = bands(1500, 1200, 850);

function create({ round = 0, difficulty = 0 }) {
  return {
    kind: 'halfpipe', actions: { press: 0, held: false, since: 0, until: null }, pressSeen: 0,
    phase: 'run', round, difficulty, t: 0, x: 0, done: false, banked: 0,
    lips: LIP_TIMES.map((at, index) => ({ at, side: index % 2 === 0 ? -1 : 1, status: 'pending', attempted: false, landedAt: at + AIR_TIME })),
  };
}

function step(state, dt) {
  if (state.done) return;
  const pressed = consumePress(state);
  if (pressed) {
    const lip = state.lips.find((item) => item.status === 'pending' && !item.attempted);
    if (lip && Math.abs(state.t - lip.at) <= WINDOW) {
      lip.attempted = true;
      lip.attemptAt = state.t;
    }
  }
  advance(state, dt, (s, h) => {
    s.t += h;
    s.x = clamp(s.t / RUN_TIME, 0, 1);
    for (const lip of s.lips) {
      if (lip.status !== 'pending') continue;
      if (lip.attempted && s.t >= lip.landedAt) {
        lip.status = 'banked';
        s.banked += 1;
      } else if (!lip.attempted && s.t > lip.at + WINDOW) {
        lip.status = 'missed';
      }
    }
    if (s.t >= RUN_TIME) {
      s.t = RUN_TIME;
      s.x = 1;
      s.done = true;
    }
  });
}

function score(state) {
  const total = higherBetter(state.banked, 0, 600);
  const notes = [`${state.banked} clean trick${state.banked === 1 ? '' : 's'} banked on landing.`];
  const missed = state.lips.length - state.banked;
  if (missed) notes.push(`${missed} lip${missed === 1 ? '' : 's'} missed — keep rolling for the next one.`);
  return {
    done: state.done, total, headline: `${state.banked} / ${state.lips.length} landed`, verdict: notes.join(' '), notes,
    rows: [['Clean tricks landed', `${state.banked} of ${state.lips.length}`], ['Run time', `${RUN_TIME.toFixed(2)} s`], ['Run points', total, true]],
  };
}

function athlete(c, x, y, scale, airborne) {
  c.save(); c.translate(Math.round(x), Math.round(y));
  // Deck and shadow remain crisp; the four-colour figure reads as a skater.
  c.fillStyle = 'rgba(31,29,48,.35)'; c.fillRect(-scale * .72, scale * .38, scale * 1.44, scale * .16);
  c.fillStyle = '#f5bd38'; c.fillRect(-scale * .72, scale * .29, scale * 1.44, scale * .12);
  c.fillStyle = '#262747'; c.fillRect(-scale * .58, scale * .44, scale * .16, scale * .12); c.fillRect(scale * .42, scale * .44, scale * .16, scale * .12);
  // Head, helmet, torso, bent legs and outstretched arms.
  c.fillStyle = '#ecb17f'; c.fillRect(-scale * .12, -scale * .72, scale * .26, scale * .22);
  c.fillStyle = '#f04d79'; c.fillRect(-scale * .2, -scale * .83, scale * .4, scale * .12);
  c.fillStyle = '#29b8b2'; c.fillRect(-scale * .2, -scale * .48, scale * .4, scale * .34);
  c.fillStyle = '#f6d86b';
  if (airborne) {
    c.fillRect(-scale * .45, -scale * .48, scale * .26, scale * .12);
    c.fillRect(scale * .19, -scale * .55, scale * .29, scale * .12);
    c.fillRect(-scale * .35, -scale * .08, scale * .3, scale * .12);
    c.fillRect(scale * .12, -scale * .05, scale * .32, scale * .12);
  } else {
    c.fillRect(-scale * .42, -scale * .26, scale * .22, scale * .12);
    c.fillRect(scale * .2, -scale * .32, scale * .22, scale * .12);
    c.fillRect(-scale * .34, -scale * .13, scale * .23, scale * .12);
    c.fillRect(scale * .11, -scale * .12, scale * .28, scale * .12);
  }
  c.fillStyle = '#fff2a5'; c.fillRect(scale * .02, -scale * .39, scale * .06, scale * .08);
  c.restore();
}

// The skater reaches the labelled side at the same instant a trick scores.
export function rampPosition(t) {
  if (t < LIP_TIMES[0]) return -Math.sin(clamp(t / LIP_TIMES[0], 0, 1) * Math.PI / 2);
  const phase = (t - LIP_TIMES[0]) / (LIP_TIMES[1] - LIP_TIMES[0]);
  return -Math.cos(clamp(phase, 0, 2.5) * Math.PI);
}

function draw(c, state, view) {
  const { w, h } = view;
  const px = (v) => Math.round(v);
  c.fillStyle = '#e8b775'; c.fillRect(0, 0, w, h);
  // The bowl sits on a beachfront lot, with broad ocean bands and low palms behind it.
  c.fillStyle = '#8ce3df'; c.fillRect(0, 0, w, h * .23);
  c.fillStyle = '#baf4dd'; c.fillRect(0, 0, w, h * .11);
  c.fillStyle = '#ffe08c'; c.fillRect(w * .73, h * .058, w * .11, h * .152);
  c.fillStyle = '#5abfc6'; c.fillRect(0, h * .165, w, h * .16);
  c.fillStyle = '#9edacf'; c.fillRect(0, h * .24, w, h * .09);
  c.fillStyle = '#fff0bd'; c.fillRect(0, h * .32, w, h * .055);
  c.fillStyle = '#d59c62'; c.fillRect(0, h * .64, w, h * .36);
  for (let i = 0; i < 36; i += 1) {
    c.fillStyle = i % 2 ? '#c08c5e' : '#f6cc8d';
    c.fillRect(px((i * 137 % 101) / 100 * w), px(h * (.40 + (i * 17 % 51) / 100)), 7 + i % 8, 2);
  }
  for (const [nx, ny, size] of [[.06,.26,1.3],[.18,.29,.8],[.78,.29,.7],[.95,.27,1.1]]) {
    const u = Math.max(2, Math.round(w / 120)) * size;
    const x = px(w * nx), y = px(h * ny);
    c.fillStyle = '#91684f'; c.fillRect(x, y, u * 2, u * 13); c.fillRect(x + u, y - u * 4, u * 2, u * 6);
    c.fillStyle = '#276d64';
    for (const [a,b,ww,hh] of [[-8,-5,17,3],[-6,-3,6,2],[5,-3,5,2],[-4,-7,6,2],[1,-8,5,2],[-8,-1,3,2],[7,-1,3,2]]) c.fillRect(x+a*u, y+b*u, ww*u, hh*u);
    c.fillStyle = '#52a079'; c.fillRect(x - 5*u, y - 5*u, 9*u, u);
  }
  // Large, unmistakable U-shaped timber half-pipe with depth layers.
  const left = w * .105, right = w * .895, lipY = h * .30, bottomY = h * .87;
  c.fillStyle = '#693c35'; c.beginPath(); c.moveTo(left - 12, lipY - 8); c.lineTo(left + 2, lipY - 8); c.lineTo(left + 53, bottomY - 12); c.quadraticCurveTo(w / 2, bottomY + 40, right - 53, bottomY - 12); c.lineTo(right - 2, lipY - 8); c.lineTo(right + 12, lipY - 8); c.lineTo(right - 38, bottomY + 12); c.quadraticCurveTo(w / 2, bottomY + 62, left + 38, bottomY + 12); c.closePath(); c.fill();
  c.fillStyle = '#b96b43'; c.beginPath(); c.moveTo(left, lipY); c.lineTo(left + 12, lipY); c.lineTo(left + 60, bottomY - 22); c.quadraticCurveTo(w / 2, bottomY + 23, right - 60, bottomY - 22); c.lineTo(right - 12, lipY); c.lineTo(right, lipY); c.lineTo(right - 48, bottomY); c.quadraticCurveTo(w / 2, bottomY + 42, left + 48, bottomY); c.closePath(); c.fill();
  c.fillStyle = '#e4a15e'; c.beginPath(); c.moveTo(left + 6, lipY + 5); c.lineTo(left + 19, lipY + 5); c.lineTo(left + 70, bottomY - 34); c.quadraticCurveTo(w / 2, bottomY + 5, right - 70, bottomY - 34); c.lineTo(right - 19, lipY + 5); c.lineTo(right - 6, lipY + 5); c.lineTo(right - 58, bottomY - 10); c.quadraticCurveTo(w / 2, bottomY + 25, left + 58, bottomY - 10); c.closePath(); c.fill();
  c.fillStyle = '#f3c276'; c.fillRect(left - 8, lipY - 8, 33, 9); c.fillRect(right - 25, lipY - 8, 33, 9);
  c.fillStyle = '#884937';
  for (let i = 1; i < 8; i += 1) {
    const t = i / 8;
    const y = lipY + (bottomY - lipY - 17) * t;
    const inset = 18 + t * 52;
    c.fillRect(px(left + inset - 17), px(y), 17, 2);
    c.fillRect(px(right - inset), px(y), 17, 2);
  }
  c.fillRect(px(w * .37), px(bottomY + 5), px(w * .26), 2);
  // Inlaid riding surface and centre transition stripes show the bowl's depth.
  c.strokeStyle = '#54c7b6'; c.lineWidth = Math.max(3, w * .009); c.beginPath(); c.moveTo(left + 28, lipY + 12); c.lineTo(left + 72, bottomY - 34); c.quadraticCurveTo(w / 2, bottomY + 6, right - 72, bottomY - 34); c.lineTo(right - 28, lipY + 12); c.stroke();
  c.fillStyle = '#fff0a7'; c.fillRect(w * .49, bottomY - 3, w * .02, 4);

  const progress = clamp(state.t / RUN_TIME, 0, 1);
  const across = rampPosition(state.t);
  const playerX = w * (.5 + .355 * across);
  const bowlY = lipY + 12 + (1 - Math.pow(Math.abs(across), 1.9)) * (bottomY - lipY - 29);
  const live = state.lips.find((lip) => lip.status === 'pending');
  const timing = live ? clamp(1 - Math.abs(state.t - live.at) / WINDOW, 0, 1) : 0;
  // Cue is anchored to the actual scoring window, not decorative animation time.
  if (live) {
    const cueX = live.side < 0 ? left + 14 : right - 14;
    c.fillStyle = timing > 0 ? '#fff37b' : 'rgba(255,255,255,.72)';
    c.fillRect(px(cueX - 7), px(lipY - 31), 14, 12);
    c.fillStyle = '#1b3655'; c.fillRect(px(cueX - 5), px(lipY - 27), px(10 * timing), 4);
    c.strokeStyle = timing > 0 ? '#fff37b' : '#e95c71'; c.lineWidth = 3;
    c.beginPath(); c.arc(cueX, lipY - 25, 15 + timing * 8, 0, Math.PI * 2); c.stroke();
  }
  const flying = state.lips.some((lip) => lip.attempted && lip.status === 'pending' && state.t < lip.landedAt);
  const scale = Math.max(18, Math.min(w * .072, h * .125));
  const airborneLip = state.lips.find((lip) => lip.attempted && lip.status === 'pending');
  const airborneY = flying ? -Math.sin(clamp((state.t - (airborneLip?.attemptAt ?? state.t)) / AIR_TIME, 0, 1) * Math.PI) * 24 : 0;
  athlete(c, playerX, bowlY + airborneY, scale, flying);
  pill(c, state.done ? 'RUN COMPLETE' : timing > 0 ? 'TAP NOW' : 'ROLL TO THE LIP', w / 2, h * .09, { fill: timing > 0 ? '#fff37b' : PALETTE.ink, ink: timing > 0 ? '#21334b' : '#fff7d2', size: Math.min(15, w * .026) });
  c.fillStyle = 'rgba(22,54,67,.35)'; c.fillRect(w * .1, h * .955, w * .8, 5);
  c.fillStyle = '#fff37b'; c.fillRect(w * .1, h * .955, w * .8 * progress, 5);
}

function hud(state) {
  const lip = state.lips.find((item) => item.status === 'pending');
  if (!lip) return { primary: state.t.toFixed(1), secondary: `${state.banked} LANDED`, guidance: state.done ? 'RUN COMPLETE' : 'ROLL OUT', hot: false, pips: state.lips.map((x) => x.status) };
  const remaining = lip.at - state.t;
  const active = Math.abs(remaining) <= WINDOW;
  return {
    primary: state.t.toFixed(1), secondary: `${state.banked} LANDED`,
    guidance: active ? `TAP ${lip.side < 0 ? 'LEFT' : 'RIGHT'} LIP` : remaining > 0 ? `WAIT ${remaining.toFixed(1)} s` : 'LIP PASSED',
    hot: active, pips: state.lips.map((x) => x.status),
  };
}

export default {
  id: 'summer-halfpipe', name: 'Half-Pipe Skateboarding', seasonId: 'summer', icon: '∪',
  blurb: 'Roll automatically; tap at each lip and land clean.', input: 'press',
  controlHint: 'Tap once as the skater reaches each glowing lip. Tricks bank on landing.', buttonLabel: 'TAP',
  rounds: ROUND_NAMES.length, roundName: (i) => ROUND_NAMES[i] ?? `Session ${i + 1}`,
  medals: medalBands, create, step, score, draw, hud,
  scoreEvent: summariseRounds, medalFor: (s) => medalFor(s, medalBands) ?? NO_MEDAL,
  scroll: false, background: 'custom',
};
