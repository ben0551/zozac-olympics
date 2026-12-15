// js/ui.js — screens, input and rendering.
//
// The engine (engine.js) owns the physics and event.js owns scoring; this file
// only turns state into pixels and taps into jumps. No game rule lives here.

import { createRace, jump as jumpEngine, step, DISTANCE } from './engine.js';
import {
  roundConfig,
  scoreRace,
  summariseEvent,
  medalFor,
  ROUND_COUNT,
  MEDALS,
} from './event.js';
import { SEASONS, event as findEvent, EVENT_IDS, PLAYABLE_EVENT_ID } from './season.js';
import * as store from './storage.js';

// ---------------------------------------------------------------------------
// Boot state
// ---------------------------------------------------------------------------

const errors = [];
window.addEventListener('error', (e) => errors.push(String(e.message || e)));
window.addEventListener('unhandledrejection', (e) => errors.push(String(e.reason)));

const root = document.documentElement;
const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => Array.from(document.querySelectorAll(sel));

let state = store.load(EVENT_IDS);
let activeSeasonId = 'summer';

// Race session: advances across the eight rounds of one event.
let session = null;

// Animation loop bookkeeping.
let rafId = 0;
let lastFrame = 0;
let paused = false;
let pauseReason = null;

// ---------------------------------------------------------------------------
// Presentation helpers
// ---------------------------------------------------------------------------

const reduceMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');

function prefersReducedMotion() {
  if (state.settings.reducedMotion !== null) return state.settings.reducedMotion;
  return reduceMotionQuery.matches;
}

function applyMotionPreference() {
  root.classList.toggle('reduce-motion', prefersReducedMotion());
  const box = $('#reduced-motion');
  if (box) box.checked = state.settings.reducedMotion ?? false;
}

function fmtTime(seconds) {
  const s = Number.isFinite(seconds) ? Math.max(0, seconds) : 0;
  return `${s.toFixed(2)} s`;
}

function fmtScore(n) {
  return Math.round(n).toLocaleString('en-AU');
}

let toastTimer = 0;
function toast(message, ms = 2200) {
  const el = $('#toast');
  el.textContent = message;
  el.hidden = false;
  requestAnimationFrame(() => el.setAttribute('data-show', 'true'));
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    el.removeAttribute('data-show');
    setTimeout(() => {
      el.hidden = true;
    }, 200);
  }, ms);
}

function announce(message) {
  $('#live').textContent = message;
}

// ---------------------------------------------------------------------------
// Routing
// ---------------------------------------------------------------------------

const SCREENS = ['welcome', 'hub', 'brief', 'race', 'round', 'event'];

function setScreen(name) {
  for (const id of SCREENS) {
    const el = document.querySelector(`[data-screen="${id}"]`);
    if (!el) continue;
    const active = id === name;
    el.classList.toggle('is-active', active);
    el.setAttribute('aria-hidden', active ? 'false' : 'true');
  }
  // Focus the new screen's heading so keyboard and screen-reader users land on it.
  const heading = document.querySelector(`[data-screen="${name}"] h1, [data-screen="${name}"] h2`);
  if (heading) {
    heading.setAttribute('tabindex', '-1');
    heading.focus({ preventScroll: false });
  }
  window.scrollTo({ top: 0, behavior: 'auto' });
}

// ---------------------------------------------------------------------------
// Welcome / nickname
// ---------------------------------------------------------------------------

function initWelcome() {
  const form = $('#nickname-form');
  const input = $('#nickname-input');
  input.value = state.nickname;

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const name = store.sanitiseNickname(input.value);
    if (!name) {
      input.setAttribute('aria-invalid', 'true');
      toast('Pick a nickname first.');
      input.focus();
      return;
    }
    input.removeAttribute('aria-invalid');
    state.nickname = name;
    store.save(state);
    renderHub();
    setScreen('hub');
    announce(`Welcome, ${name}. Summer and Winter events are listed.`);
  });

  input.addEventListener('input', () => input.removeAttribute('aria-invalid'));
}

// ---------------------------------------------------------------------------
// Hub
// ---------------------------------------------------------------------------

function renderHub() {
  $('#hub-title').textContent = state.nickname || 'Athlete';

  const played = Object.keys(state.results).length;
  $('#hub-meta').textContent = played
    ? `${played} of ${EVENT_IDS.size} events played`
    : 'No results yet';

  // Medal tally
  const tally = $('#medal-tally');
  tally.innerHTML = '';
  for (const medal of MEDALS) {
    if (medal.id === 'none') continue;
    const count = store.medalCount(state, medal.id);
    const el = document.createElement('div');
    el.className = `tally tally--${medal.id}`;
    const c = document.createElement('span');
    c.className = 'tally__count';
    c.textContent = String(count);
    const l = document.createElement('span');
    l.className = 'tally__label';
    l.textContent = medal.label;
    el.append(c, l);
    tally.append(el);
  }

  // Season tabs
  const tabs = $('#season-tabs');
  tabs.innerHTML = '';
  for (const season of SEASONS) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'tab';
    btn.setAttribute('role', 'tab');
    btn.setAttribute('aria-selected', String(season.id === activeSeasonId));
    btn.textContent = season.name;
    btn.addEventListener('click', () => {
      activeSeasonId = season.id;
      renderHub();
      announce(`${season.name} selected.`);
    });
    tabs.append(btn);
  }

  const season = SEASONS.find((s) => s.id === activeSeasonId);
  $('#season-tagline').textContent = season.tagline;

  // Event list — built with DOM nodes, never an innerHTML string, so a nickname
  // or an imported save can never inject markup.
  const list = $('#event-list');
  list.innerHTML = '';
  for (const ev of season.events) {
    const result = state.results[ev.id];
    const li = document.createElement('li');

    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'event-card';
    card.dataset.playable = String(ev.playable);
    card.disabled = !ev.playable;
    card.setAttribute(
      'aria-label',
      ev.playable
        ? `${ev.name}. ${ev.blurb}${result ? ` Your best: ${result.score} points.` : ''}`
        : `${ev.name}. Coming soon.`,
    );

    const icon = document.createElement('span');
    icon.className = 'event-card__icon';
    icon.setAttribute('aria-hidden', 'true');
    icon.textContent = ev.icon;

    const name = document.createElement('span');
    name.className = 'event-card__name';
    name.textContent = ev.name;

    const blurb = document.createElement('span');
    blurb.className = 'event-card__blurb';
    blurb.textContent = ev.blurb;

    const right = document.createElement('span');
    right.className = 'event-card__right';
    if (result) {
      const score = document.createElement('span');
      score.className = 'event-card__score';
      score.textContent = fmtScore(result.score);
      const badge = document.createElement('span');
      badge.className = `medal medal--${result.medal}`;
      badge.textContent = medalFor(result.score).label;
      right.append(score, badge);
    } else if (!ev.playable) {
      const chip = document.createElement('span');
      chip.className = 'chip chip--soon';
      chip.textContent = 'Soon';
      right.append(chip);
    } else {
      const chip = document.createElement('span');
      chip.className = 'chip';
      chip.textContent = 'New';
      right.append(chip);
    }

    card.append(icon, name, blurb, right);
    if (ev.playable) card.addEventListener('click', () => openBrief(ev.id));
    li.append(card);
    list.append(li);
  }

  renderBoard(season);

  $('#total-season').textContent = fmtScore(store.seasonTotal(state, activeSeasonId, {
    event: findEvent,
  }));
  $('#total-overall').textContent = fmtScore(store.overallTotal(state));
}

// Placeholder rivals. Deterministic, clearly labelled as a local sample — the
// real board needs the API (slice 4).
const SAMPLE_RIVALS = [
  { name: 'Zoe', score: 2180 },
  { name: 'Zac', score: 1840 },
  { name: 'Uncle Pete', score: 1520 },
  { name: 'Coach Marnie', score: 1210 },
  { name: 'Nan', score: 940 },
  { name: 'The Dog', score: 610 },
];

function renderBoard(season) {
  const list = $('#board-list');
  list.innerHTML = '';

  const rows = SAMPLE_RIVALS.map((r) => ({ ...r, you: false }));
  const mine = scoreForSeason(season.id);
  if (mine) rows.push({ name: state.nickname || 'You', score: mine, you: true });

  rows.sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));

  for (const row of rows) {
    const li = document.createElement('li');
    li.className = `board__row${row.you ? ' board__row--you' : ''}`;
    const name = document.createElement('span');
    name.className = 'board__name';
    name.textContent = row.name;
    const score = document.createElement('span');
    score.className = 'board__score';
    score.textContent = fmtScore(row.score);
    li.append(name, score);
    list.append(li);
  }
}

function scoreForSeason(seasonId) {
  let best = 0;
  for (const id of Object.keys(state.results)) {
    if (findEvent(id)?.seasonId !== seasonId) continue;
    best += state.results[id].score;
  }
  return best;
}

// ---------------------------------------------------------------------------
// Event brief
// ---------------------------------------------------------------------------

function openBrief(eventId) {
  const ev = findEvent(eventId);
  if (!ev) return;
  $('#brief-season').textContent = ev.seasonName;
  $('#brief-title').textContent = ev.name;
  $('#brief-blurb').textContent = ev.blurb;

  const best = state.results[eventId];
  $('#brief-best').textContent = best
    ? `Your best: ${fmtScore(best.score)} points · ${medalFor(best.score).label}`
    : 'No result yet — eight races, and every round counts.';

  setScreen('brief');
}

// ---------------------------------------------------------------------------
// Race session
// ---------------------------------------------------------------------------

function startEvent() {
  session = {
    eventId: PLAYABLE_EVENT_ID,
    roundIndex: 0,
    roundScores: [],
    race: null,
    finishedRounds: 0,
    startedAt: Date.now(),
  };
  startRound(0);
}

function startRound(roundIndex) {
  const cfg = roundConfig(roundIndex);
  session.roundIndex = roundIndex;
  session.race = createRace({ hurdles: cfg.hurdles });
  session.cfg = cfg;

  $('#race-round').textContent = cfg.name;
  $('#race-count').textContent = `${cfg.round} / ${cfg.total}`;
  $('#race-time').textContent = '0.00';
  $('#race-combo').textContent = '×0';
  $('#race-combo').dataset.hot = 'false';
  buildPips(cfg.hurdles.length);

  paused = false;
  pauseReason = null;
  $('#pause-panel').hidden = true;
  const stage = $('.stage');
  stage.style.transform = '';

  setScreen('race');
  resizeCanvas();
  drawFrame(0);
  runCountdown();
}

function buildPips(count) {
  const track = $('#hurdle-track');
  track.innerHTML = '';
  for (let i = 0; i < count; i += 1) {
    const pip = document.createElement('span');
    pip.className = 'hurdle-pip';
    pip.dataset.state = 'pending';
    track.append(pip);
  }
}

let countdownTimer = 0;

function runCountdown() {
  clearTimeout(countdownTimer);
  const el = $('#countdown');
  const steps = ['3', '2', '1', 'GO'];
  let i = 0;
  el.hidden = false;
  el.textContent = steps[0];

  const tick = () => {
    i += 1;
    if (i >= steps.length) {
      el.hidden = true;
      beginRunning();
      return;
    }
    el.textContent = steps[i];
    if (steps[i] === 'GO') {
      countdownTimer = setTimeout(tick, 350);
    } else {
      countdownTimer = setTimeout(tick, 700);
    }
  };
  countdownTimer = setTimeout(tick, prefersReducedMotion() ? 350 : 700);
}

function beginRunning() {
  lastFrame = performance.now();
  cancelAnimationFrame(rafId);
  rafId = requestAnimationFrame(loop);
}

function loop(now) {
  const dt = Math.min(0.06, Math.max(0, (now - lastFrame) / 1000));
  lastFrame = now;

  if (!session || !session.race) return;

  if (!paused) {
    step(session.race, dt);
    syncHud();
    if (session.race.finished) {
      drawFrame(dt);
      finishRound();
      return;
    }
  }
  drawFrame(dt);
  rafId = requestAnimationFrame(loop);
}

function syncHud() {
  const race = session.race;
  $('#race-time').textContent = race.t.toFixed(2);

  const combo = $('#race-combo');
  combo.textContent = `×${race.combo}`;
  combo.dataset.hot = race.combo > 0 ? 'true' : 'false';

  const pips = $('#hurdle-track').children;
  for (let i = 0; i < pips.length; i += 1) {
    const status = race.hurdles[i]?.status ?? 'pending';
    if (pips[i].dataset.state !== status) pips[i].dataset.state = status;
  }
}

let calloutTimer = 0;
function callout(text, kind) {
  const el = $('#stage-callout');
  el.textContent = text;
  el.style.background =
    kind === 'stumble' ? 'var(--danger)' : kind === 'scraped' ? 'var(--sun-deep)' : 'var(--good)';
  el.dataset.show = 'true';
  clearTimeout(calloutTimer);
  calloutTimer = setTimeout(() => {
    el.dataset.show = 'false';
  }, 550);
}

function doJump() {
  if (!session || !session.race || paused || !$('#countdown').hidden) return;
  const race = session.race;
  if (race.finished) return;

  const before = race.hurdles.filter((h) => h.status !== 'pending').length;
  const ok = jumpEngine(race);
  if (!ok) return;

  // Feedback is driven from the engine's own record of what just happened.
  const after = race.hurdles.filter((h) => h.status !== 'pending').length;
  if (after > before) {
    const hu = race.hurdles[after - 1];
    if (hu.status === 'clean') callout(`Clean ×${race.combo}`, 'clean');
    else if (hu.status === 'scraped') callout('Clipped', 'scraped');
    else callout('Stumble!', 'stumble');
    shake(hu.status);
  }
}

let shakeUntil = 0;
let shakeMag = 0;
function shake(kind) {
  if (prefersReducedMotion()) return;
  shakeMag = kind === 'stumble' ? 10 : kind === 'scraped' ? 4 : 0;
  shakeUntil = performance.now() + (kind === 'stumble' ? 260 : 140);
}

function finishRound() {
  cancelAnimationFrame(rafId);
  const race = session.race;
  const score = scoreRace(race);
  session.roundScores.push(score);
  session.finishedRounds += 1;

  const isLast = session.roundIndex >= ROUND_COUNT - 1;
  const cfg = session.cfg;

  $('#round-eyebrow').textContent = `Race ${cfg.round} of ${cfg.total} — ${cfg.name}`;
  $('#round-title').textContent = isLast ? 'That was the last race' : 'Race complete';
  $('#round-time').textContent = fmtTime(score.time);

  renderBreakdown($('#round-breakdown'), [
    ['Race time', fmtTime(score.time)],
    ['Time points', fmtScore(score.timePoints)],
    ['Clean hurdles', `${score.clean} × ${80} = ${fmtScore(score.cleanPoints)}`],
    ['Best combo', `${score.maxCombo} × ${40} = ${fmtScore(score.comboBonus)}`],
    ['Race total', fmtScore(score.total), true],
  ]);

  const notes = [];
  if (score.stumbled) notes.push(`${score.stumbled} stumble${score.stumbled > 1 ? 's' : ''} cost you speed.`);
  if (score.scraped) notes.push(`${score.scraped} hurdle${score.scraped > 1 ? 's' : ''} clipped.`);
  if (!score.stumbled && !score.scraped) notes.push('Ten clean hurdles. That is the run.');
  $('#round-note').textContent = notes.join(' ');

  $('#round-next').textContent = isLast ? 'See your medal' : 'Next race';
  announce(`Race ${cfg.round} complete in ${fmtTime(score.time)}, ${score.total} points.`);
  setScreen('round');
}

function renderBreakdown(dl, rows) {
  dl.innerHTML = '';
  for (const [label, value, isTotal] of rows) {
    const div = document.createElement('div');
    if (isTotal) div.className = 'is-total';
    const dt = document.createElement('dt');
    dt.textContent = label;
    const dd = document.createElement('dd');
    dd.textContent = value;
    div.append(dt, dd);
    dl.append(div);
  }
}

function advanceRound() {
  if (!session) return;
  if (session.roundIndex >= ROUND_COUNT - 1) {
    showEventResult();
    return;
  }
  startRound(session.roundIndex + 1);
}

function showEventResult() {
  const summary = summariseEvent(session.roundScores);
  if (!summary) {
    toast('That event did not record a result.');
    setScreen('hub');
    return;
  }

  const medal = medalFor(summary.score);
  const medalEl = $('#event-medal');
  medalEl.dataset.medal = medal.id;
  medalEl.textContent = medal.id === 'none' ? '—' : medal.label;
  medalEl.setAttribute('aria-hidden', 'false');

  $('#event-medal').setAttribute(
    'aria-label',
    medal.id === 'none' ? 'No medal' : `${medal.label} medal`,
  );

  $('#event-eyebrow').textContent = `${findEvent(summary.eventId)?.seasonName ?? 'Summer Games'} — ${
    findEvent(summary.eventId)?.name ?? summary.eventId
  }`;
  $('#event-title').textContent =
    medal.id === 'none' ? 'Event complete — no medal' : `Event complete — ${medal.label}`;
  $('#event-score').textContent = fmtScore(summary.score);

  const { improved, previous } = store.recordResult(state, summary);
  store.save(state);

  $('#event-note').textContent = improved
    ? previous
      ? `New personal best, up from ${fmtScore(previous.score)}.`
      : 'First result for this event, saved on this device.'
    : `Not your best — your ${fmtScore(previous.score)} stands.`;

  renderBreakdown($('#event-breakdown'), [
    ['Rounds completed', `${summary.rounds} of ${ROUND_COUNT}`],
    ['Average race time', fmtTime(summary.totalTime / summary.rounds)],
    ['Clean hurdles', String(summary.clean)],
    ['Stumbles', String(summary.stumbled)],
    ['Best round', fmtScore(summary.bestRound)],
    ['Event score', fmtScore(summary.score), true],
  ]);

  announce(
    `Event complete. ${medal.label}. ${summary.score} points. ${$('#event-note').textContent}`,
  );
  setScreen('event');
}

function quitEvent() {
  cancelAnimationFrame(rafId);
  clearTimeout(countdownTimer);
  session = null;
  paused = false;
  $('#pause-panel').hidden = true;
  renderHub();
  setScreen('hub');
}

function togglePause(force) {
  if (!session || !session.race || session.race.finished) return;
  const want = typeof force === 'boolean' ? force : !paused;
  paused = want;
  $('#pause-panel').hidden = !paused;
  if (!paused) {
    lastFrame = performance.now();
    cancelAnimationFrame(rafId);
    rafId = requestAnimationFrame(loop);
  }
}

// ---------------------------------------------------------------------------
// Canvas renderer
// ---------------------------------------------------------------------------

const canvas = $('#track');
const ctx = canvas.getContext('2d');
let cssWidth = 960;
let cssHeight = 420;

function resizeCanvas() {
  const rect = canvas.getBoundingClientRect();
  if (!rect.width) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = Math.round(rect.width);
  const h = Math.round(rect.height);
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  cssWidth = w;
  cssHeight = h;
}

// Draw in CSS pixels; a fixed metres window keeps the speed readable on any width.
const METRES_VISIBLE = 26;
const HURDLE_HEIGHT_M = 0.84;
const ATHLETE_HEIGHT_M = 1.78;

function drawFrame() {
  if (!ctx) return;
  const race = session?.race;
  const w = cssWidth;
  const h = cssHeight;
  if (!w || !h) return;

  const ppm = w / METRES_VISIBLE;
  const groundY = h * 0.78;
  const runnerX = w * 0.3;
  const camX = race ? Math.max(0, race.x - runnerX / ppm) : 0;
  // Characters and hurdles are drawn at a fixed multiple of the world scale —
  // a real-metre scale would make them invisible at any sane scroll speed — and
  // capped so the athlete never outgrows the stage on a tall phone canvas.
  const visual = Math.min(ppm * 2.2, (h * 0.42) / ATHLETE_HEIGHT_M);

  // Sky
  const sky = ctx.createLinearGradient(0, 0, 0, groundY);
  sky.addColorStop(0, '#0b1330');
  sky.addColorStop(0.55, '#122048');
  sky.addColorStop(1, '#1b2a54');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, groundY);

  // Floodlights
  for (const fx of [0.16, 0.5, 0.84]) {
    const g = ctx.createRadialGradient(w * fx, groundY - h * 0.34, 0, w * fx, groundY - h * 0.34, w * 0.22);
    g.addColorStop(0, 'rgba(255, 226, 160, 0.18)');
    g.addColorStop(1, 'rgba(255, 226, 160, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, groundY);
  }

  // Track
  const track = ctx.createLinearGradient(0, groundY, 0, h);
  track.addColorStop(0, '#20305c');
  track.addColorStop(1, '#101a35');
  ctx.fillStyle = track;
  ctx.fillRect(0, groundY, w, h - groundY);

  ctx.strokeStyle = 'rgba(255,255,255,0.16)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(0, groundY + 0.5);
  ctx.lineTo(w, groundY + 0.5);
  ctx.stroke();

  // Lane markings every metre
  ctx.strokeStyle = 'rgba(255,255,255,0.05)';
  ctx.lineWidth = 1;
  const firstMark = Math.ceil(camX);
  for (let m = firstMark; m < camX + METRES_VISIBLE; m += 1) {
    const x = (m - camX) * ppm;
    ctx.beginPath();
    ctx.moveTo(x, groundY);
    ctx.lineTo(x, h);
    ctx.stroke();
  }

  // 10 m markers
  ctx.fillStyle = 'rgba(255,255,255,0.22)';
  ctx.font = `600 ${Math.max(9, Math.round(h * 0.035))}px ui-monospace, monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  for (let m = 10; m < DISTANCE + 10; m += 10) {
    const x = (m - camX) * ppm;
    if (x < -20 || x > w + 20) continue;
    ctx.fillText(`${m}`, x, groundY + h * 0.03);
  }

  // Finish line
  const finishX = (DISTANCE - camX) * ppm;
  if (finishX > -20 && finishX < w + 20) {
    const band = h - groundY;
    const stripes = 8;
    for (let i = 0; i < stripes; i += 1) {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.9)' : 'rgba(20,25,45,0.9)';
      ctx.fillRect(finishX - 6, groundY + (band / stripes) * i, 12, band / stripes);
    }
  }

  // Hurdles
  if (race) {
    for (const hu of race.hurdles) {
      const x = (hu.d - camX) * ppm;
      if (x < -60 || x > w + 60) continue;
      drawHurdle(x, groundY, hu, visual);
    }
  }

  // Athlete
  if (race) {
    const liftPx = race.height * visual;
    drawAthlete(runnerX, groundY - liftPx, visual, race, h);
  }

  // Speed lines
  if (race && !prefersReducedMotion() && race.v > 8) {
    ctx.strokeStyle = 'rgba(255,255,255,0.11)';
    ctx.lineWidth = 1.5;
    const n = Math.round((race.v - 8) * 4);
    for (let i = 0; i < n; i += 1) {
      const y = groundY - h * (0.08 + ((i * 37) % 55) / 100);
      const len = h * (0.03 + ((i * 53) % 40) / 1000);
      const x = (w - ((performance.now() * 0.6 + i * 91) % w)) - len;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + len, y);
      ctx.stroke();
    }
  }
}

function drawHurdle(x, groundY, hu, visual) {
  const heightPx = HURDLE_HEIGHT_M * visual;
  const postW = Math.max(3, heightPx * 0.07);
  const cleared = hu.status === 'clean';
  const hit = hu.status === 'stumble';

  ctx.fillStyle = cleared ? 'rgba(94, 224, 160, 0.85)' : hit ? 'rgba(255,107,107,0.9)' : '#ffb703';
  ctx.fillRect(x - postW / 2, groundY - heightPx, postW, heightPx);
  ctx.fillRect(x + postW * 3 - postW / 2, groundY - heightPx, postW, heightPx);
  ctx.fillRect(x - postW / 2, groundY - heightPx, postW * 4, postW * 1.6);

  // Feet/base shadow
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.fillRect(x - postW, groundY - 1, postW * 6, 2);
}

function drawAthlete(x, y, visual, race, h) {
  const scale = visual;
  const sway = prefersReducedMotion() ? 0 : Math.sin(performance.now() / 90) * 0.6 * scale;

  // Ground shadow
  ctx.save();
  ctx.globalAlpha = Math.max(0.06, 0.34 - (race.height / 1.0) * 0.28);
  ctx.fillStyle = '#000';
  ctx.beginPath();
  ctx.ellipse(x, y + 1.5, 0.34 * scale, 0.06 * scale, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  const hipY = y - 0.92 * scale;
  const shoulderY = y - 1.42 * scale;
  const headY = y - 1.64 * scale;
  const headR = 0.11 * scale;

  // Stride phase advances with distance; airborne legs tuck up.
  const phase = (race.x * 2.2) % (Math.PI * 2);
  const stride = race.airborne ? 0.15 : Math.sin(phase);
  const stride2 = race.airborne ? -0.55 : Math.sin(phase + Math.PI);

  ctx.strokeStyle = '#f4f6fc';
  ctx.lineWidth = Math.max(2, 0.1 * scale);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Torso
  ctx.beginPath();
  ctx.moveTo(x, hipY);
  ctx.lineTo(x + sway * 0.4, shoulderY);
  ctx.stroke();

  // Legs
  for (const s of [stride, stride2]) {
    const kneeX = x + s * 0.3 * scale;
    const kneeY = hipY + 0.42 * scale;
    const footX = x + s * 0.55 * scale;
    const footY = y - Math.abs(s) * 0.12 * scale;
    ctx.beginPath();
    ctx.moveTo(x, hipY);
    ctx.lineTo(kneeX, kneeY);
    ctx.lineTo(footX, footY);
    ctx.stroke();
  }

  // Arms (opposite phase to legs)
  ctx.strokeStyle = '#c9d4ee';
  for (const s of [-stride, -stride2]) {
    const elbowX = x + s * 0.24 * scale;
    const elbowY = shoulderY + 0.22 * scale;
    const handX = x + s * 0.4 * scale;
    const handY = shoulderY + 0.44 * scale;
    ctx.beginPath();
    ctx.moveTo(x + sway * 0.4, shoulderY);
    ctx.lineTo(elbowX, elbowY);
    ctx.lineTo(handX, handY);
    ctx.stroke();
  }

  // Singlet
  ctx.fillStyle = '#ffb703';
  ctx.beginPath();
  ctx.moveTo(x - 0.13 * scale, shoulderY + 0.02 * scale);
  ctx.lineTo(x + 0.13 * scale, shoulderY + 0.02 * scale);
  ctx.lineTo(x + 0.1 * scale, hipY - 0.02 * scale);
  ctx.lineTo(x - 0.1 * scale, hipY - 0.02 * scale);
  ctx.closePath();
  ctx.fill();

  // Head
  ctx.fillStyle = '#f4f6fc';
  ctx.beginPath();
  ctx.arc(x + sway * 0.5, headY, headR, 0, Math.PI * 2);
  ctx.fill();
}

// ---------------------------------------------------------------------------
// Input
// ---------------------------------------------------------------------------

function initInput() {
  const jumpBtn = $('#jump');
  const press = (e) => {
    e.preventDefault();
    doJump();
  };
  jumpBtn.addEventListener('pointerdown', press);
  canvas.addEventListener('pointerdown', press);
  for (const el of [jumpBtn, canvas]) el.addEventListener('contextmenu', (e) => e.preventDefault());

  // Keyboard parity. Space/↑/Enter jump; Escape pauses.
  window.addEventListener('keydown', (e) => {
    const tag = document.activeElement?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;

    const raceVisible = $('[data-screen="race"]').classList.contains('is-active');
    if (!raceVisible) return;

    if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'Enter' || e.key === ' ') {
      e.preventDefault();
      if (e.repeat) return;
      doJump();
    } else if (e.code === 'Escape') {
      e.preventDefault();
      togglePause();
    }
  });

  // A backgrounded tab must not silently lose a race.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && session && !paused && !session.race?.finished) {
      togglePause(true);
      pauseReason = 'hidden';
    }
  });

  $('#resume').addEventListener('click', () => togglePause(false));
  $('#restart').addEventListener('click', () => {
    startRound(session.roundIndex);
  });
  $('#quit').addEventListener('click', () => {
    if (window.confirm('Quit this event? Rounds already raced will not be saved.')) quitEvent();
    else togglePause(false);
  });

  $('#round-next').addEventListener('click', advanceRound);
  $('#start-event').addEventListener('click', startEvent);
  $('#event-done').addEventListener('click', () => {
    session = null;
    renderHub();
    setScreen('hub');
  });
  $('#event-replay').addEventListener('click', () => {
    session = null;
    startEvent();
  });

  $('#change-name').addEventListener('click', () => {
    $('#nickname-input').value = state.nickname;
    setScreen('welcome');
    $('#nickname-input').focus();
  });

  $$('[data-back]').forEach((btn) => {
    btn.addEventListener('click', () => {
      renderHub();
      setScreen(btn.dataset.back);
    });
  });

  $('#reduced-motion').addEventListener('change', (e) => {
    state.settings.reducedMotion = e.target.checked;
    store.save(state);
    applyMotionPreference();
    toast(e.target.checked ? 'Reduced motion on' : 'Reduced motion off');
  });

  const onResize = () => {
    resizeCanvas();
    if (session) drawFrame();
  };
  window.addEventListener('resize', onResize);
  window.addEventListener('orientationchange', onResize);
  if ('ResizeObserver' in window) new ResizeObserver(onResize).observe(canvas.parentElement);
}

// ---------------------------------------------------------------------------
// Start
// ---------------------------------------------------------------------------

function boot() {
  applyMotionPreference();
  initWelcome();
  initInput();
  renderHub();
  resizeCanvas();

  if (state.nickname) {
    setScreen('hub');
  } else {
    setScreen('welcome');
    $('#nickname-input').focus();
  }

  // Debug handle for the automated browser checks and for anyone poking at the
  // console. Read-only intent; nothing here is required by the game.
  window.__ZOZAC = {
    errors,
    get state() {
      return state;
    },
    get session() {
      return session;
    },
    screens: SCREENS,
    store,
    startEvent,
    doJump,
  };
}

boot();
