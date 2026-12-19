// js/events/surfing.js — Summer Surfing.
// The wave curls from the horizon into the foreground; the surfer carves its face.
import { advance, clamp, consumePress, bands, medalFor, NO_MEDAL, summariseRounds } from '../core.js';

const ROUND_NAMES = ['First swell', 'Bigger break', 'The final wave'];
const DURATION = 21;
const LIPS = [
  { open: 3.8, close: 4.65, side: -1 },
  { open: 10.0, close: 10.85, side: 1 },
  { open: 16.2, close: 17.05, side: -1 },
];
const medalBands = bands(1500, 1125, 700);

function create({ round = 0, difficulty = 0 } = {}) {
  return {
    kind: 'surfing', actions: { press: 0, held: false, since: 0, until: null, steer: 0 }, pressSeen: 0,
    round, difficulty, t: 0, face: 0, phase: 'ride', done: false,
    tricks: LIPS.map((lip) => ({ ...lip, status: 'pending' })),
    landed: 0, wiped: 0, ridePoints: 0, recovery: 0, air: null, flash: 0,
  };
}

function lipNow(state) {
  return state.tricks.find((lip) => lip.status === 'pending' && state.t >= lip.open && state.t <= lip.close) ?? null;
}

function step(state, dt) {
  if (state.done) return;
  const pressed = consumePress(state);
  const lip = lipNow(state);
  if (pressed && state.recovery <= 0 && !state.air) {
    if (lip) {
      lip.status = 'airborne';
      state.air = { lip, landsAt: state.t + 0.58, clean: Math.abs(state.face - lip.side * 0.58) <= 0.34 };
    } else {
      // A mistimed pop splashes down; recovery is brief and the wave continues.
      state.wiped += 1;
      state.recovery = 1.15;
      state.flash = 1;
    }
  }
  advance(state, dt, (s, h) => {
    s.t += h;
    s.face = clamp(s.face + clamp(s.actions.steer ?? 0, -1, 1) * 1.35 * h, -1, 1);
    s.recovery = Math.max(0, s.recovery - h);
    s.flash = Math.max(0, s.flash - h * 2.5);
    for (const crest of s.tricks) {
      if (crest.status === 'pending' && s.t > crest.close) crest.status = 'missed';
    }
    // Riding the wave face banks small clean-surf points; wipeout recovery pauses it.
    if (s.recovery <= 0 && !s.air && Math.abs(s.face) >= 0.25) s.ridePoints += h * 13;
    if (s.air && s.t >= s.air.landsAt) {
      if (s.air.clean) {
        s.air.lip.status = 'landed';
        s.landed += 1;
        s.ridePoints += 80;
      } else {
        s.air.lip.status = 'wiped';
        s.wiped += 1;
        s.recovery = 1.15;
        s.flash = 1;
      }
      s.air = null;
    }
    if (s.t >= DURATION) {
      s.t = DURATION;
      s.done = true;
      s.phase = 'finished';
    }
  });
}

function score(state) {
  const cleanRide = Math.round(state.ridePoints);
  const trickPoints = state.landed * 420;
  const wipePenalty = state.wiped * 120;
  const total = Math.max(0, cleanRide + trickPoints - wipePenalty);
  const notes = [`${state.landed} clean trick${state.landed === 1 ? '' : 's'} landed.`, `${state.wiped} wipeout${state.wiped === 1 ? '' : 's'}; only landed tricks score.`];
  return {
    done: state.done, total, headline: `${state.landed} landed · ${state.wiped} wiped`, verdict: notes.join(' '), notes,
    rows: [['Clean riding', cleanRide], ['Landed tricks', `${state.landed} × 420 = ${trickPoints}`], ['Wipeouts', `−${wipePenalty}`], ['Wave score', total, true]],
  };
}

const SURFER = [
  '.........11111...',
  '........1222231..',
  '........123331...',
  '.........1331....',
  '..1131...14411...',
  '.12331111444441..',
  '..11114444444431.',
  '.......144444331.',
  '........54441331.',
  '.......155551.11.',
  '......1551151....',
  '.....1331.1531...',
  '....1331...1331..',
  '...1111.....1111.',
];

function drawRider(c, x, y, size, lean) {
  const colors = ['#192f47', '#a54736', '#fbc683', '#e45349', '#226575'];
  for (let row = 0; row < SURFER.length; row++) {
    const shift = Math.round(lean * (SURFER.length - row) / 6);
    for (let col = 0; col < SURFER[row].length; col++) {
      const color = colors[Number(SURFER[row][col]) - 1];
      if (!color) continue;
      c.fillStyle = color;
      c.fillRect(Math.round(x + (col - 8 + shift) * size), Math.round(y + (row - 14) * size), size, size);
    }
  }
}

function draw(c, state, view) {
  const { w, h, reduced } = view;
  // Sunlit horizon, broad bands of turquoise water and a curled cobalt wave.
  c.fillStyle = '#ffd978'; c.fillRect(0, 0, w, h * 0.36);
  c.fillStyle = '#74d7e8'; c.fillRect(0, h * 0.30, w, h * 0.70);
  c.fillStyle = '#32b8d2'; c.fillRect(0, h * 0.43, w, h * 0.57);
  c.fillStyle = '#1486bc'; c.fillRect(0, h * 0.58, w, h * 0.42);
  c.fillStyle = '#075b91'; c.fillRect(0, h * 0.76, w, h * 0.24);
  // Pixel-level horizon highlights and a sun, kept quieter than the surfboard.
  c.fillStyle = '#fff0b7';
  for (const [dx,dy,ww] of [[.12,.119,.11],[.102,.135,.147],[.09,.151,.17],[.10,.167,.149],[.12,.183,.11]]) c.fillRect(w * dx,h * dy,w * ww,h * .017);
  // Distant island and blocky palms ground the open California horizon.
  c.fillStyle = '#e5a45b'; c.fillRect(w * 0.05, h * 0.31, w * 0.20, h * 0.025);
  c.fillStyle = '#28755e'; c.fillRect(w * 0.12, h * 0.265, w * 0.035, h * 0.05);
  c.fillRect(w * 0.095, h * 0.26, w * 0.09, h * 0.012);
  c.fillStyle = '#1e614f'; c.fillRect(w * 0.76, h * 0.285, w * 0.18, h * 0.028);
  // Main curling wall: stepped silhouette and layered aqua face.
  c.fillStyle = '#07548c';
  c.beginPath(); c.moveTo(w * 0.08, h * 0.70); c.lineTo(w * 0.16, h * 0.53); c.lineTo(w * 0.31, h * 0.40); c.lineTo(w * 0.49, h * 0.34); c.lineTo(w * 0.66, h * 0.35); c.lineTo(w * 0.78, h * 0.40); c.lineTo(w * 0.88, h * 0.47); c.lineTo(w * 0.88, h * 0.34); c.lineTo(w * 0.82, h * 0.27); c.lineTo(w * 0.73, h * 0.23); c.lineTo(w * 0.63, h * 0.24); c.lineTo(w * 0.54, h * 0.29); c.lineTo(w * 0.43, h * 0.34); c.lineTo(w * 0.28, h * 0.40); c.lineTo(w * 0.17, h * 0.51); c.closePath(); c.fill();
  c.fillStyle = '#11a7c6';
  c.beginPath(); c.moveTo(w * 0.16, h * 0.61); c.lineTo(w * 0.30, h * 0.46); c.lineTo(w * 0.47, h * 0.39); c.lineTo(w * 0.64, h * 0.38); c.lineTo(w * 0.76, h * 0.42); c.lineTo(w * 0.82, h * 0.48); c.lineTo(w * 0.75, h * 0.53); c.lineTo(w * 0.65, h * 0.50); c.lineTo(w * 0.54, h * 0.48); c.lineTo(w * 0.42, h * 0.52); c.lineTo(w * 0.29, h * 0.62); c.closePath(); c.fill();
  c.fillStyle = '#42d8d4';
  c.beginPath(); c.moveTo(w * 0.28, h * 0.57); c.lineTo(w * 0.42, h * 0.47); c.lineTo(w * 0.56, h * 0.44); c.lineTo(w * 0.67, h * 0.47); c.lineTo(w * 0.75, h * 0.52); c.lineTo(w * 0.66, h * 0.53); c.lineTo(w * 0.56, h * 0.51); c.lineTo(w * 0.45, h * 0.55); c.lineTo(w * 0.34, h * 0.63); c.closePath(); c.fill();
  // White foam stitches the curl and throws into the foreground.
  c.fillStyle = '#f4fff1';
  for (const [x, y, ww, hh] of [[.80,.26,.075,.018],[.75,.24,.045,.014],[.84,.31,.035,.018],[.69,.30,.035,.012],[.17,.65,.09,.018],[.25,.69,.05,.014],[.61,.60,.10,.018],[.73,.64,.07,.014],[.36,.74,.07,.018],[.88,.73,.06,.016]]) c.fillRect(w*x, h*y, w*ww, h*hh);
  // Moving foam dashes and board position make the foreground read as water.
  const bob = reduced ? 0 : Math.sin(state.t * 4.2) * h * 0.008;
  const surferX = w * (0.50 + state.face * 0.15);
  const waterY = h * (0.685 - state.face * 0.115);
  const lift = state.air ? Math.sin(Math.PI * clamp((state.air.landsAt - state.t) / 0.58, 0, 1)) * h * 0.17 : 0;
  const surferY = waterY - lift + bob;
  c.fillStyle = '#083e67'; c.fillRect(surferX - w*.075, waterY + h*.06, w*.15, h*.018);
  // Bright board with raised nose, pixel edges and tail fin.
  c.fillStyle = '#ffb83f'; c.fillRect(surferX - w*.065, surferY + h*.055, w*.13, h*.014);
  c.fillStyle = '#fff1ba'; c.fillRect(surferX - w*.038, surferY + h*.058, w*.075, h*.005);
  c.fillStyle = '#e45b4f'; c.fillRect(surferX + w*.052, surferY + h*.069, w*.012, h*.018);
  // Pixel athlete silhouette: head, torso, arms and a readable surf stance.
  const scale = Math.max(2, Math.round(Math.min(w, h) * 0.010));
  const lean = state.air ? 2 : Math.sign(state.actions.steer ?? 0);
  drawRider(c, surferX, surferY + h * .055, scale, lean);
  // A jump arcs above the board; a wipeout is a red splash cross.
  if (state.air) { c.fillStyle = '#fff8dc'; c.fillRect(surferX - scale*7, surferY - scale*12, scale*2, scale*2); c.fillRect(surferX + scale*7, surferY - scale*10, scale*2, scale*2); }
  if (state.recovery > 0) { c.fillStyle = '#ff6670'; c.fillRect(surferX - scale*8, surferY - scale*11, scale*16, scale*2); c.fillRect(surferX - scale*2, surferY - scale*15, scale*3, scale*10); }
  const lip = lipNow(state);
  const next = state.tricks.find((crest) => crest.status === 'pending');
  const nextTrack = next && next.open - state.t < 2.7;
  if (nextTrack) {
    const x = w * (0.50 + next.side * 0.58 * 0.15);
    const y = h * (0.745 - next.side * 0.58 * 0.115);
    c.strokeStyle = lip ? '#fff3a6' : '#ecfff2';
    c.lineWidth = lip ? 3 : 2;
    c.strokeRect(x - scale * 7, y + scale, scale * 14, scale * 3);
  }
  const message = state.done ? 'WAVE COMPLETE' : state.recovery > 0 ? 'WIPEOUT – KEEP RIDING' : state.air ? 'IN THE AIR' : lip ? 'POP NOW' : next ? `CARVE ${next.side < 0 ? 'LOWER' : 'HIGHER'}` : 'RIDE IT OUT';
  c.font = `900 ${Math.max(11, Math.min(17, h*.05))}px system-ui, sans-serif`;
  c.textAlign = 'center';
  const labelW = c.measureText(message).width + 22;
  c.fillStyle = lip ? '#fff3a6' : '#123b56';
  c.fillRect(w*.5 - labelW/2, h*.07, labelW, 22);
  c.fillStyle = lip ? '#123b56' : '#fff9eb';
  c.fillText(message, w*.5, h*.07 + 16);
  if (!reduced && state.t > 0 && !state.air) {
    for (let i = 0; i < 11; i += 1) {
      const age = (i / 11 + state.t * 2.7) % 1;
      const x = surferX - w * (.06 + age * .16);
      const y = waterY + h * (.072 + age * .07) + (i % 3) * scale;
      c.fillStyle = i % 2 ? '#eafff4' : '#60e1dc';
      c.fillRect(Math.round(x), Math.round(y), scale * (age > .55 ? 1 : 2), scale);
    }
  }
  // Foreground pixel spray.
  c.fillStyle = '#eafff8';
  for (let i = 0; i < 18; i += 1) {
    const x = ((i * 67 + (reduced ? 0 : Math.floor(state.t * 31))) % 101) / 101 * w;
    const y = h * (.88 + (i % 5) * .018);
    c.fillRect(x, y, Math.max(2, w*.004), Math.max(2, h*.009));
  }
  c.fillStyle = 'rgba(4,42,72,.28)'; c.fillRect(0, h*.95, w, h*.05);
}

function hud(state) {
  const lip = lipNow(state);
  const next = state.tricks.find((trick) => trick.status === 'pending');
  return {
    primary: `${Math.max(0, DURATION - state.t).toFixed(1)}s`,
    secondary: `${state.landed} LANDED · ${state.wiped} WIPEOUT`,
    guidance: lip ? `POP NOW · CARVE ${lip.side < 0 ? 'LOWER' : 'HIGHER'} ON THE FACE` : next ? `CARVE ${next.side < 0 ? 'LEFT / LOWER' : 'RIGHT / HIGHER'} · LIP IN ${Math.max(0, next.open - state.t).toFixed(1)}s` : 'RIDE IT OUT',
    hot: Boolean(lip), pips: state.tricks.map((trick) => trick.status),
  };
}

export default {
  id: 'summer-surfing', name: 'Surfing', seasonId: 'summer', icon: '〰',
  blurb: 'Carve the face, pop at the lip, and land clean.', input: 'steer-action',
  controlHint: '← / → carve lower or higher on the face. Space/action pops at the glowing lip.',
  buttonLabel: 'POP', rounds: ROUND_NAMES.length, roundName: (i) => ROUND_NAMES[i] ?? `Wave ${i + 1}`,
  medals: medalBands, create, step, score, draw, hud, scoreEvent: summariseRounds,
  medalFor: (value) => medalFor(value, medalBands) ?? NO_MEDAL, scroll: false, background: 'custom',
};
