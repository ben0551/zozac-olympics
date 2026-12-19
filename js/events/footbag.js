// js/events/footbag.js — Hacky Sack / footbag.
// The bag drops toward the athlete's raised shoe; tap on the descending beat.

import { clamp, consumePress, summariseRounds, bands, medalFor, NO_MEDAL } from '../core.js';

const DURATION = 18;
const SHOE_Y = 0.675;
const GRAVITY_BASE = 1.72;
const SERVE_UP_BASE = 0.72;
const KICK_WINDOW = 0.052;
const DROP_MARGIN = 0.055;
const POINTS = { clean: 120, streak: 45 };
const ROUND_NAMES = ['First serve', 'Boardwalk set', 'Golden-hour rally'];
const MEDALS = bands(2200, 1450, 700);

function create({ round = 0, difficulty = 0, seed = 1 } = {}) {
  const level = clamp(Number.isFinite(difficulty) ? difficulty : round / 2, 0, 1);
  const wobble = ((Math.imul((seed | 0) + 17, 2654435761) >>> 0) % 101) / 1000;
  const gravity = GRAVITY_BASE + level * 0.15 + wobble * 0.05;
  const serveVy = -(SERVE_UP_BASE + level * 0.035 + wobble);
  return {
    kind: 'footbag',
    actions: { press: 0, held: false, since: 0, until: null },
    pressSeen: 0,
    round,
    difficulty: level,
    t: 0,
    duration: DURATION,
    done: false,
    phase: 'serve',
    serveDelay: 0.58,
    recoveryTimer: 0,
    gravity,
    serveVy,
    serveVx: 0.085 + level * 0.012 + wobble * 0.01,
    ballX: 0.62,
    ballY: 0.2,
    ballVx: 0,
    ballVy: 0,
    shoeX: 0.57,
    shoeY: SHOE_Y,
    serves: 0,
    kicks: 0,
    clean: 0,
    drops: 0,
    streak: 0,
    bestStreak: 0,
    kickFlash: 0,
    dropFlash: 0,
    pose: 'ready',
  };
}

function launch(state) {
  state.phase = 'flight';
  state.ballX = 0.61 + (state.serves % 2 ? 0.055 : -0.025);
  state.ballY = 0.2;
  state.ballVx = state.serves % 2 ? -state.serveVx * 0.22 : state.serveVx * 0.22;
  state.ballVy = state.serveVy;
  state.serves += 1;
  state.pose = 'ready';
}

function step(state, dt) {
  if (state.done || !(dt > 0)) return;
  const pressed = consumePress(state);
  let remaining = Math.min(dt, 0.25);
  while (remaining > 1e-9 && !state.done) {
    const h = Math.min(remaining, 1 / 240);
    remaining -= h;
    state.t += h;
    state.kickFlash = Math.max(0, state.kickFlash - h * 3.5);
    state.dropFlash = Math.max(0, state.dropFlash - h * 2.5);
    if (state.phase === 'serve') {
      state.serveDelay -= h;
      if (state.serveDelay <= 0) launch(state);
    } else if (state.phase === 'recover' || state.phase === 'drop') {
      state.recoveryTimer -= h;
      if (state.recoveryTimer <= 0) {
        state.phase = 'serve';
        state.serveDelay = 0.2;
        state.pose = 'recover';
      }
    } else if (state.phase === 'flight') {
      state.ballVy += state.gravity * h;
      state.ballY += state.ballVy * h;
      state.ballX += state.ballVx * h;
      if (pressed && state.ballVy > 0 && Math.abs(state.ballY - state.shoeY) <= KICK_WINDOW) {
        state.kicks += 1;
        state.clean += 1;
        state.streak += 1;
        state.bestStreak = Math.max(state.bestStreak, state.streak);
        state.phase = 'recover';
        state.recoveryTimer = 0.42;
        state.ballVy = state.serveVy * 0.52;
        state.ballVx = -state.ballVx * 0.55;
        state.kickFlash = 1;
        state.pose = 'kick';
        // A successful touch lofts the same visible bag back into a readable arc.
        state.ballY = state.shoeY - 0.018;
      } else if (state.ballVy > 0 && state.ballY > state.shoeY + DROP_MARGIN) {
        state.phase = 'drop';
        state.recoveryTimer = 0.48;
        state.drops += 1;
        state.streak = 0;
        state.dropFlash = 1;
        state.pose = 'drop';
      }
    }
    if (state.t >= DURATION) {
      state.t = DURATION;
      state.done = true;
    }
  }
}

function score(state) {
  const cleanPoints = state.clean * POINTS.clean;
  const streakBonus = state.bestStreak * Math.max(0, state.bestStreak - 1) / 2 * POINTS.streak;
  const total = cleanPoints + streakBonus;
  const notes = state.drops
    ? [`${state.drops} drop${state.drops === 1 ? '' : 's'} — the streak reset, but the rally carried on.`, `Best streak: ${state.bestStreak}.`]
    : [`Bag kept up for ${state.clean} clean kick${state.clean === 1 ? '' : 's'}.`, `Best streak: ${state.bestStreak}.`];
  return {
    done: state.done,
    total,
    headline: `${state.clean} clean kicks`,
    verdict: notes.join(' '),
    notes,
    rows: [
      ['Clean kicks', `${state.clean} × ${POINTS.clean} = ${cleanPoints}`],
      ['Best streak', `${state.bestStreak} kicks`],
      ['Streak bonus', streakBonus],
      ['Serves', state.serves],
      ['Drops', state.drops],
      ['Round total', total, true],
    ],
  };
}

// Draw a tiny hard-edged California boardwalk scene on a 320×180 logical grid.
function draw(c, state, view) {
  const { w, h, reduced } = view;
  const scale = Math.max(0.1, Math.min(w / 320, h / 180));
  const ox = (w - 320 * scale) / 2;
  const oy = (h - 180 * scale) / 2;
  c.save();
  c.translate(ox, oy);
  c.scale(scale, scale);
  c.imageSmoothingEnabled = false;
  const left = -ox / scale;
  const top = -oy / scale;
  const wide = w / scale;
  const bottom = top + h / scale;

  // Late-summer sky, sun and ocean bands.
  c.fillStyle = '#f6a45c'; c.fillRect(left, top, wide, 112 - top);
  c.fillStyle = '#f6c56d'; c.fillRect(left, top, wide, 58 - top);
  c.fillStyle = '#ffdf8b'; c.fillRect(235, 19, 25, 17);
  c.fillStyle = '#f6a45c'; c.fillRect(240, 15, 16, 4); c.fillRect(231, 25, 4, 5);
  c.fillStyle = '#5ebbc0'; c.fillRect(left, 69, wide, 35);
  c.fillStyle = '#318e9e'; c.fillRect(left, 83, wide, 21);
  c.fillStyle = '#f9d17b';
  for (let i = 0; i < 7; i += 1) c.fillRect((i * 53 + 13) % 315, 75 + (i % 3) * 9, 17 + (i % 3) * 4, 2);
  // Distant pier, palms and banner.
  c.fillStyle = '#8b504b'; c.fillRect(11, 53, 4, 39); c.fillRect(7, 52, 15, 3); c.fillRect(4, 90, 20, 3);
  c.fillStyle = '#36735d'; c.fillRect(36, 39, 4, 30); c.fillRect(26, 39, 18, 4); c.fillRect(24, 43, 6, 4); c.fillRect(42, 42, 7, 4);
  c.fillStyle = '#f35d56'; c.fillRect(77, 46, 74, 12); c.fillStyle = '#ffe9a5'; c.fillRect(84, 50, 60, 3);
  // Boardwalk/court, planks and painted service arc.
  c.fillStyle = '#d79452'; c.fillRect(left, 104, wide, bottom - 104);
  c.fillStyle = '#bc7444';
  for (let y = 115; y < bottom; y += 36) c.fillRect(left, y, wide, 3);
  c.fillStyle = '#edb76a';
  for (let x = left + 9; x < left + wide; x += 31) c.fillRect(x, 105, 2, bottom - 105);
  c.fillStyle = '#f8dfaa'; c.fillRect(20, 125, 280, 2); c.fillRect(25, 127, 2, 28); c.fillRect(293, 127, 2, 28);
  c.fillStyle = '#efc984'; c.fillRect(85, 126, 2, 29); c.fillRect(235, 126, 2, 29);
  // Athlete shadow.
  c.fillStyle = 'rgba(67,49,51,0.3)'; c.fillRect(160, 150, 43, 5); c.fillRect(166, 147, 31, 3);

  const kick = state.pose === 'kick';
  const fall = state.pose === 'drop';
  const bob = kick || reduced ? 0 : Math.round(Math.sin(state.t * 5) * 1.5);
  // Back leg and trainer: separated chunky shapes make the action leg obvious.
  c.fillStyle = '#2a4155';
  if (kick) {
    c.fillRect(174, 127, 9, 16); c.fillRect(168, 141, 19, 5);
    c.fillStyle = '#f7efdc'; c.fillRect(191, 119, 20, 6); c.fillStyle = '#d84e4c'; c.fillRect(199, 119, 12, 6);
  } else {
    c.fillRect(174, 127 + bob, 8, 19); c.fillRect(169, 144 + bob, 15, 5);
  }
  // Shirt/torso, sash and neck.
  c.fillStyle = '#f4eee0'; c.fillRect(163, 99 + bob, 24, 28); c.fillRect(168, 94 + bob, 14, 7);
  c.fillStyle = '#e34f52'; c.fillRect(163, 111 + bob, 24, 5); c.fillRect(179, 104 + bob, 5, 17);
  c.fillStyle = '#f3bc77'; c.fillRect(168, 87 + bob, 14, 13);
  // Hair, bandana and face.
  c.fillStyle = '#493547'; c.fillRect(164, 79 + bob, 20, 10); c.fillRect(162, 84 + bob, 5, 8);
  c.fillStyle = '#ffd25f'; c.fillRect(163, 82 + bob, 20, 4);
  c.fillStyle = '#342e3b'; c.fillRect(176, 89 + bob, 2, 2);
  // Arms: broad recover stance or counterbalanced kick pose.
  c.fillStyle = '#f3bc77';
  if (kick) {
    c.fillRect(155, 102, 10, 6); c.fillRect(150, 96, 7, 10);
    c.fillRect(187, 101, 9, 6); c.fillRect(194, 96, 6, 9);
  } else {
    c.fillRect(155, 102 + bob, 8, 15); c.fillRect(151, 113 + bob, 9, 5);
    c.fillRect(187, 102 + bob, 8, 15); c.fillRect(193, 113 + bob, 9, 5);
  }
  // Standing leg versus the clear, lifted-knee recovery silhouette.
  c.fillStyle = '#2a4155';
  if (kick) {
    c.fillRect(163, 127, 9, 15); c.fillRect(159, 141, 16, 5);
    c.fillRect(182, 122, 9, 7); c.fillRect(187, 116, 9, 7);
    c.fillStyle = '#f7efdc'; c.fillRect(194, 115, 17, 6); c.fillStyle = '#d84e4c'; c.fillRect(202, 115, 9, 6);
  } else {
    c.fillRect(162, 127 + bob, 9, 18); c.fillRect(157, 143 + bob, 17, 5);
  }
  // Hacky sack with bright stitched squares and a separate contact shadow.
  const bx = 202 + (state.ballX - 0.62) * 52;
  const by = 116 + (state.ballY - state.shoeY) * (oy > 20 ? 242 : 180);
  c.fillStyle = 'rgba(45,39,46,0.38)'; c.fillRect(bx - 6, 149, 13, 3); c.fillRect(bx - 4, 147, 9, 2);
  c.fillStyle = state.phase === 'drop' ? '#e9574f' : '#f4d34f';
  c.fillRect(Math.round(bx - 5), Math.round(by - 5), 10, 9);
  c.fillStyle = '#e9574f'; c.fillRect(Math.round(bx - 2), Math.round(by - 5), 4, 9);
  c.fillStyle = '#4a9c78'; c.fillRect(Math.round(bx - 4), Math.round(by - 2), 8, 3);
  c.fillStyle = '#fff0a1'; c.fillRect(Math.round(bx - 2), Math.round(by - 4), 2, 2);
  // True-to-time cue: the ring only closes when the descending bag is near the shoe.
  if (state.phase === 'flight' && state.ballVy > 0 && Math.abs(state.ballY - state.shoeY) < 0.16) {
    const ready = Math.abs(state.ballY - state.shoeY) <= KICK_WINDOW;
    c.strokeStyle = ready ? '#f8ef91' : 'rgba(255,247,180,0.72)';
    c.lineWidth = ready ? 3 : 2;
    c.strokeRect(190, 112, 25, 17);
    c.fillStyle = ready ? '#fff3a5' : '#ffe4a0';
    c.fillRect(198, 107, 9, 3); c.fillRect(201, 103, 3, 3);
  }
  // Recovery cues sit beside the moving sprite, not in the distant HUD.
  if (state.kickFlash > 0) { c.fillStyle = '#fff1a0'; c.fillRect(188, 108, 3, 3); c.fillRect(213, 114, 3, 3); c.fillRect(205, 132, 3, 3); }
  if (state.dropFlash > 0) { c.fillStyle = '#f05b54'; c.fillRect(213, 129, 3, 8); c.fillRect(219, 129, 3, 8); }
  c.restore();
}

function hud(state) {
  const descending = state.phase === 'flight' && state.ballVy > 0;
  const distance = Math.abs(state.ballY - state.shoeY);
  const guidance = state.phase === 'drop' ? 'DROP — NEXT SERVE' :
    state.phase === 'recover' || state.phase === 'serve' ? 'RECOVER — WATCH THE SERVE' :
      !descending ? 'WAIT FOR THE DESCENT' : distance <= KICK_WINDOW ? 'READY — TAP NOW' : 'WAIT FOR THE SHOE';
  return {
    primary: `${state.t.toFixed(1)}s`,
    secondary: `×${state.streak}`,
    hot: state.streak > 1,
    pips: [],
    guidance,
  };
}

export default {
  id: 'summer-footbag',
  name: 'Hacky Sack',
  seasonId: 'summer',
  icon: '●',
  blurb: 'Kick the falling bag at your shoe. Keep the rally alive.',
  input: 'tap',
  controlHint: 'Tap as the descending bag reaches your shoe',
  buttonLabel: 'KICK',
  rounds: ROUND_NAMES.length,
  roundName: (i) => ROUND_NAMES[i] ?? `Round ${i + 1}`,
  medals: MEDALS,
  create,
  step,
  score,
  draw,
  hud,
  scoreEvent: summariseRounds,
  medalFor: (value) => medalFor(value, MEDALS) ?? NO_MEDAL,
  background: 'custom',
  scroll: false,
  duration: DURATION,
};
