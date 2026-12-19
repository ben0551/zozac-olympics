// js/events/halfpipe.js — Half-Pipe Skateboarding.
// Auto-traverse the timber bowl; tap once at each lip and bank on landing.
import { advance, clamp, higherBetter, summariseRounds, bands, medalFor, NO_MEDAL, consumePress } from '../core.js';
import { pill } from '../draw.js?v=0.4.0';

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

function athlete(c, a, b, unit, radius, airborne) {
  const wheelbase = Math.hypot(b.x - a.x, b.y - a.y);
  c.save();
  c.translate((a.x + b.x) / 2, (a.y + b.y) / 2);
  c.rotate(Math.atan2(b.y - a.y, b.x - a.x));
  const rect = (color, x, y, w, h) => {
    c.fillStyle = color; c.fillRect(x * unit, y * unit, w * unit, h * unit);
  };
  for (const x of [-wheelbase / 2, wheelbase / 2]) {
    c.fillStyle = '#262747'; c.beginPath(); c.arc(x, 0, radius, 0, 2 * Math.PI); c.fill();
    c.fillStyle = '#f6ddab'; c.fillRect(x - unit / 2, -unit / 2, unit, unit);
    c.fillStyle = '#26344a'; c.fillRect(x - unit, -3 * unit, 2 * unit, 2 * unit);
  }
  rect('#26344a', -10, -4, 20, 2);
  rect('#f5bd38', -10, -4, 20, 1);
  rect('#f5bd38', -11, -5, 2, 1); rect('#f5bd38', 9, -5, 2, 1);
  // Both boots meet the deck. The rider crouches into the same transform as the board.
  rect('#262747', -7, -6, 5, 2); rect('#262747', 3, -6, 5, 2);
  rect('#32475e', -6, -9, 3, 3); rect('#32475e', 4, -9, 3, 3);
  rect('#32475e', -5, -11, 10, 3);
  rect('#17535d', -4, -16, 8, 6);
  rect('#29b8b2', -3, -16, 6, 5);
  rect('#ecb17f', -9, airborne ? -14 : -11, 6, 2);
  rect('#ecb17f', 3, airborne ? -16 : -13, 6, 2);
  rect('#262747', -3, -22, 7, 6);
  rect('#ecb17f', -1, -20, 5, 4);
  rect('#f04d79', -4, -23, 7, 3);
  rect('#fff2a5', 0, -22, 2, 1);
  c.restore();
}

// The skater reaches the labelled side at the same instant a trick scores.
export function rampPosition(t) {
  if (t < LIP_TIMES[0]) return -Math.sin(clamp(t / LIP_TIMES[0], 0, 1) * Math.PI / 2);
  const phase = (t - LIP_TIMES[0]) / (LIP_TIMES[1] - LIP_TIMES[0]);
  return -Math.cos(clamp(phase, 0, 2.5) * Math.PI);
}

// The same parametric face paints the wood's edge and locates both wheels.
// Its normal points into the bowl, towards the rider, on either wall.
function ramp(view) {
  const {w,h} = view, bend = 1.3;
  const span = w * .375 / Math.sin(bend);
  const depth = h * .54 / (1 - Math.cos(bend));
  return (u, inset = 0) => {
    const s = Math.sin(u * bend), c = Math.cos(u * bend);
    const dx = span * c, dy = -depth * s, length = Math.hypot(dx, dy);
    const nx = dy / length, ny = -dx / length;
    return {x: w / 2 + span * s + nx * inset, y: h * .84 - depth * (1 - c) + ny * inset, nx, ny, speed: length * bend};
  };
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
  const surface = ramp(view);
  const thickness = Math.min(w * .062, h * .105);
  const samples = 96;
  const trace = (offset, backwards = false) => {
    for (let i = 0; i <= samples; i++) {
      const at = backwards ? 1 - 2*i/samples : -1 + 2*i/samples;
      const {x,y} = surface(at,offset);
      if (!i && !backwards) c.moveTo(x,y); else c.lineTo(x,y);
    }
  };
  for (const [color, offset] of [['#693c35',1],['#b96b43',.77],['#e4a15e',.42]]) {
    c.fillStyle = color; c.beginPath(); trace(0); trace(-thickness * offset, true); c.closePath(); c.fill();
  }
  c.strokeStyle = '#884937'; c.lineWidth = 1.5; c.beginPath();
  for (let i = 1; i < 20; i++) {
    const a = surface(i / 10 - 1, -3), b = surface(i / 10 - 1, -thickness * .7);
    c.moveTo(a.x,a.y); c.lineTo(b.x,b.y);
  }
  c.stroke();
  c.strokeStyle = '#54c7b6'; c.lineWidth = 2; c.beginPath(); trace(0); c.stroke();
  for (const side of [-1, 1]) {
    const lip = surface(side);
    c.fillStyle = '#f3c276'; c.fillRect(lip.x - (side < 0 ? 14 : 1), lip.y - 5, 15, 6);
  }

  const progress = clamp(state.t / RUN_TIME, 0, 1);
  const across = rampPosition(state.t);
  const unit = Math.max(1, Math.min(3, Math.min(w / 230, h / 135)));
  const radius = unit * 1.65;
  const uWheel = 6.2 * unit / surface(across).speed;
  const centre = clamp(across, -1 + uWheel, 1 - uWheel);
  const live = state.lips.find((lip) => lip.status === 'pending');
  const timing = live && !live.attempted ? clamp(1 - Math.abs(state.t - live.at) / WINDOW, 0, 1) : 0;
  // Cue is anchored to the actual scoring window, not decorative animation time.
  if (live && !live.attempted) {
    const rim = surface(live.side), cueX = rim.x + live.side * 7;
    const lipY = rim.y;
    c.fillStyle = timing > 0 ? '#fff37b' : 'rgba(255,255,255,.72)';
    c.fillRect(px(cueX - 7), px(lipY - 31), 14, 12);
    c.fillStyle = '#1b3655'; c.fillRect(px(cueX - 5), px(lipY - 27), px(10 * timing), 4);
    c.strokeStyle = timing > 0 ? '#fff37b' : '#e95c71'; c.lineWidth = 3;
    c.beginPath(); c.arc(cueX, lipY - 25, 15 + timing * 8, 0, Math.PI * 2); c.stroke();
  }
  const air = live?.attempted && state.t < live.landedAt;
  const flight = air ? clamp((state.t - live.attemptAt) / (live.landedAt - live.attemptAt), 0, 1) : 0;
  const lift = Math.sin(flight * Math.PI) ** 2 * unit * 18;
  const normal = surface(centre);
  const wheel = (u) => {
    const {x,y} = surface(u, radius);
    return {x: x + normal.nx * lift, y: y + normal.ny * lift};
  };
  athlete(c, wheel(centre - uWheel), wheel(centre + uWheel), unit, radius, air);
  pill(c, state.done ? 'RUN COMPLETE' : air ? 'TRICK' : timing > 0 ? 'TAP NOW' : 'ROLL TO THE LIP', w / 2, h * .09, { fill: timing > 0 ? '#fff37b' : '#1b3655', ink: timing > 0 ? '#21334b' : '#fff7d2', size: Math.min(15, w * .032) });
  c.fillStyle = 'rgba(22,54,67,.35)'; c.fillRect(w * .1, h * .955, w * .8, 5);
  c.fillStyle = '#fff37b'; c.fillRect(w * .1, h * .955, w * .8 * progress, 5);
}

function hud(state) {
  const lip = state.lips.find((item) => item.status === 'pending');
  if (!lip) return { primary: state.t.toFixed(1), secondary: `${state.banked} LANDED`, guidance: state.done ? 'RUN COMPLETE' : 'ROLL OUT', hot: false, pips: state.lips.map((x) => x.status) };
  const remaining = lip.at - state.t;
  const active = !lip.attempted && Math.abs(remaining) <= WINDOW;
  return {
    primary: state.t.toFixed(1), secondary: `${state.banked} LANDED`,
    guidance: lip.attempted ? 'TRICK' : active ? `TAP ${lip.side < 0 ? 'LEFT' : 'RIGHT'} LIP` : remaining > 0 ? `WAIT ${remaining.toFixed(1)} s` : 'LIP PASSED',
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
