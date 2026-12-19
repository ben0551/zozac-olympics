// js/ui.js — screens, input and the render loop.
//
// One driver for every event: the descriptor in js/events/*.js supplies the
// physics, scoring and props; this file supplies the stadium, the screens and
// whatever input the event declares.

import { createActions, notePress, noteRelease, clamp } from './core.js';
import {
  SEASONS,
  event as findEvent,
  descriptor as findDescriptor,
  EVENT_IDS,
  ROSTER_COUNT,
  PLAYABLE_COUNT,
} from './registry.js?v=0.5.1';
import * as store from './storage.js';
import { leaderboard, submitBest } from './scoreboard.js';
import { stadium, finishFrame, speedLines } from './draw.js?v=0.4.0';
import { createFx, resetFx, updateFx, drawParticles, drawGhosts, drawFlash, shakeOffset } from './fx.js';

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

/** Active event session: { desc, eventId, roundIndex, roundScores, state }. */
let session = null;

let rafId = 0;
let lastFrame = 0;
const fx = createFx();
let paused = false;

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

const fmtScore = (n) => Math.round(Number.isFinite(n) ? n : 0).toLocaleString('en-AU');

let toastTimer = 0;
function toast(message, ms = 2400) {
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
  const heading = document.querySelector(`[data-screen="${name}"] h1, [data-screen="${name}"] h2`);
  if (heading) {
    heading.setAttribute('tabindex', '-1');
    heading.focus({ preventScroll: false });
  }
  window.scrollTo({ top: 0, behavior: 'auto' });
}

// ---------------------------------------------------------------------------
// Welcome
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
    announce(`Welcome, ${name}.`);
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
    ? `${played} of ${ROSTER_COUNT} events played`
    : `${PLAYABLE_COUNT} events ready`;

  const tally = $('#medal-tally');
  tally.innerHTML = '';
  for (const id of ['gold', 'silver', 'bronze']) {
    const el = document.createElement('div');
    el.className = `tally tally--${id}`;
    const c = document.createElement('span');
    c.className = 'tally__count';
    c.textContent = String(store.medalCount(state, id));
    const l = document.createElement('span');
    l.className = 'tally__label';
    l.textContent = id;
    el.append(c, l);
    tally.append(el);
  }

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
      badge.textContent = result.medal === 'none' ? '—' : result.medal;
      right.append(score, badge);
    } else if (!ev.playable) {
      const chip = document.createElement('span');
      chip.className = 'chip chip--soon';
      chip.textContent = 'Soon';
      right.append(chip);
    } else {
      const chip = document.createElement('span');
      chip.className = 'chip';
      chip.textContent = 'Play';
      right.append(chip);
    }

    card.append(icon, name, blurb, right);
    if (ev.playable) card.addEventListener('click', () => openBrief(ev.id));
    li.append(card);
    list.append(li);
  }

  renderBoard(season);

  $('#total-season').textContent = fmtScore(seasonScore(activeSeasonId));
  $('#total-overall').textContent = fmtScore(store.overallTotal(state));
}

function seasonScore(seasonId) {
  return store.seasonTotal(state, seasonId, { event: findEvent });
}

let boardRequestId = 0;
const localPreview = root.hasAttribute('data-arcade-preview') || location.protocol === 'file:'
  || ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
async function renderBoard(season) {
  const requestId = ++boardRequestId;
  const list = $('#board-list');
  const status = $('#board-status');
  list.replaceChildren();
  if (localPreview) {
    status.textContent = 'Local preview — scores stay on this device';
    $('#board-note').textContent = 'The global scoreboard is not connected to this preview.';
    return;
  }
  try {
    const response = await leaderboard(season.id);
    if (requestId !== boardRequestId) return;
    for (const row of response.entries) {
      const li = document.createElement('li');
      li.className = 'board__row';
      const name = document.createElement('span');
      name.className = 'board__name';
      name.textContent = row.nickname;
      const score = document.createElement('span');
      score.className = 'board__score';
      score.textContent = fmtScore(row.score);
      li.append(name, score);
      list.append(li);
    }
    status.textContent = response.entries.length ? 'Global standings' : 'No scores yet — be first!';
  } catch {
    if (requestId !== boardRequestId) return;
    status.textContent = 'Scoreboard offline';
    const li = document.createElement('li');
    li.className = 'board__row';
    li.textContent = 'Global standings unavailable. Your personal bests remain saved on this device.';
    list.append(li);
  }
}

// ---------------------------------------------------------------------------
// Brief
// ---------------------------------------------------------------------------

function openBrief(eventId) {
  const ev = findEvent(eventId);
  if (!ev?.descriptor) return;
  const d = ev.descriptor;

  $('#brief-season').textContent = ev.seasonName;
  $('#brief-title').textContent = ev.name;
  $('#brief-blurb').textContent = ev.blurb;
  $('#brief-controls').textContent = d.controlHint;
  $('#brief-rounds').textContent = `${d.rounds} round${d.rounds > 1 ? 's' : ''}`;
  $('#brief-medals').textContent = d.medals
    .filter((m) => m.id !== 'none')
    .map((m) => `${m.label} ${fmtScore(m.min)}+`)
    .join(' · ');

  const best = state.results[eventId];
  $('#brief-best').textContent = best
    ? `Your best: ${fmtScore(best.score)} points · ${d.medalFor(best.score).label}`
    : 'No result yet. Every round counts toward the event score.';

  $('#start-event').dataset.eventId = eventId;
  setScreen('brief');
}

// ---------------------------------------------------------------------------
// Race session
// ---------------------------------------------------------------------------

function startEvent(eventId) {
  const desc = findDescriptor(eventId);
  if (!desc) return;
  steerPointers.clear();
  session = { desc, eventId, roundIndex: 0, roundScores: [] };
  startRound(0);
}

function startRound(roundIndex) {
  // A new countdown must never inherit the animation loop from an old round.
  cancelAnimationFrame(rafId);
  const desc = session.desc;
  session.roundIndex = roundIndex;
  steerPointers.clear();
  keysDown.clear();
  resetFx(fx);
  fx.reduced = prefersReducedMotion();
  session.state = desc.create({
    round: roundIndex,
    difficulty: desc.rounds > 1 ? roundIndex / (desc.rounds - 1) : 0,
    seed: 1,
    fx,
  });
  if (!session.state.fx) session.state.fx = fx;
  if (!session.state.actions) session.state.actions = createActions();

  $('#race-round').textContent = desc.roundName(roundIndex);
  $('[data-screen="race"]').dataset.event = desc.id;
  $('[data-screen="race"]').dataset.framing = desc.trackArcade ? 'track-arcade' : '';
  canvas.setAttribute('aria-label', `${desc.name} playfield`);
  $('#race-count').textContent = `${roundIndex + 1} / ${desc.rounds}`;
  $('#race-time').textContent = '—';
  $('#race-combo').textContent = '—';
  $('#race-combo').dataset.hot = 'false';
  buildPips(desc.hud(session.state).pips ?? []);
  renderControls(desc);

  paused = false;
  $('#pause-panel').hidden = true;
  setScreen('race');
  resizeCanvas();
  drawFrame();
  runCountdown();
}

function buildPips(pips) {
  for (const sel of ['#hurdle-track', '#hurdle-track-big']) {
    const track = $(sel);
    if (!track) continue;
    track.innerHTML = '';
    for (let i = 0; i < pips.length; i += 1) {
      const pip = document.createElement('span');
      pip.className = 'hurdle-pip';
      pip.dataset.state = 'pending';
      track.append(pip);
    }
  }
}

const hasSteer = (desc) => desc?.input === 'steer' || desc?.input === 'steer-action';

function renderControls(desc) {
  const box = $('#controls');
  box.replaceChildren();
  box.dataset.input = desc.input;

  const addSteer = (dir) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn btn--steer';
    const label = desc.steerLabels?.[dir < 0 ? 0 : 1];
    btn.textContent = label ?? (dir < 0 ? '◀' : '▶');
    btn.setAttribute('aria-label', label ?? (dir < 0 ? 'Steer left' : 'Steer right'));
    bindSteerButton(btn, dir);
    box.append(btn);
  };

  if (hasSteer(desc)) addSteer(-1);
  if (desc.input !== 'steer') {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn btn--jump';
    btn.id = 'jump';
    btn.textContent = desc.input === 'hold' ? 'HOLD' : (desc.buttonLabel ?? 'GO');
    btn.setAttribute('aria-describedby', 'jump-hint');
    bindPressButton(btn);
    box.append(btn);
  }
  if (hasSteer(desc)) addSteer(1);
  $('#jump-hint').textContent = desc.controlHint;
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
    countdownTimer = setTimeout(tick, steps[i] === 'GO' ? 350 : 700);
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
  if (!session) return;

  if (!paused) {
    session.desc.step(session.state, dt);
    updateFx(fx, dt);
    syncHud();
    if (session.state.done) {
      drawFrame();
      finishRound();
      return;
    }
  }
  drawFrame();
  rafId = requestAnimationFrame(loop);
}

function syncHud() {
  const h = session.desc.hud(session.state);
  $('#race-time').textContent = h.primary;
  const combo = $('#race-combo');
  combo.textContent = h.secondary;
  combo.dataset.hot = h.hot ? 'true' : 'false';

  const states = h.pips ?? [];
  for (const sel of ['#hurdle-track', '#hurdle-track-big']) {
    const pips = $(sel)?.children ?? [];
    for (let i = 0; i < pips.length; i += 1) {
      const status = states[i] ?? 'pending';
      if (pips[i].dataset.state !== status) pips[i].dataset.state = status;
    }
  }
}

function finishRound() {
  cancelAnimationFrame(rafId);
  const desc = session.desc;
  const score = desc.score(session.state);
  session.roundScores.push(score);

  const isLast = session.roundIndex >= desc.rounds - 1;
  // The heading carries the context: no kicker above it.
  $('#round-title').textContent = `Round ${session.roundIndex + 1} of ${desc.rounds} — ${desc.roundName(
    session.roundIndex,
  )}`;
  $('#round-time').textContent = score.headline;

  renderBreakdown($('#round-breakdown'), score.rows);
  const prior = state?.results?.[session.eventId];
  const noteBits = [score.verdict];
  if (prior) {
    noteBits.push(`Event best: ${fmtScore(prior.score)} points across ${prior.rounds ?? session.desc.rounds} rounds. Your event total is confirmed after the final round.`);
  }
  $('#round-note').textContent = noteBits.join(' ');

  $('#round-next').textContent = isLast ? 'See your medal' : 'Next round';
  announce(`${score.headline}. ${score.total} points.`);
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
    dd.textContent = typeof value === 'number' ? fmtScore(value) : String(value);
    div.append(dt, dd);
    dl.append(div);
  }
}

function advanceRound() {
  if (!session) return;
  if (session.roundIndex >= session.desc.rounds - 1) {
    showEventResult();
    return;
  }
  startRound(session.roundIndex + 1);
}

function showEventResult() {
  const desc = session.desc;
  const summary = desc.scoreEvent(session.roundScores);
  if (!summary) {
    toast('That event did not record a result.');
    setScreen('hub');
    return;
  }
  const medal = desc.medalFor(summary.score);
  const ev = findEvent(session.eventId);

  const medalEl = $('#event-medal');
  medalEl.dataset.medal = medal.id;
  medalEl.textContent = medal.id === 'none' ? '—' : medal.label;
  medalEl.setAttribute('aria-label', medal.id === 'none' ? 'No medal' : `${medal.label} medal`);

  $('#event-title').textContent = medal.id === 'none' ? `${ev.name} — no medal` : `${ev.name} — ${medal.label}`;
  $('#event-season').textContent = ev.seasonName;
  $('#event-score').textContent = fmtScore(summary.score);

  const result = {
    eventId: session.eventId,
    seasonId: ev.seasonId,
    score: summary.score,
    medal: medal.id,
    rounds: summary.rounds,
    bestRound: summary.bestRound,
  };
  const { improved, previous } = store.recordResult(state, result);
  store.save(state);

  $('#event-note').textContent = improved
    ? previous
      ? `New personal best, up from ${fmtScore(previous.score)}. Saved on this device.`
      : 'First result for this event, saved on this device.'
    : `Not your best — your ${fmtScore(previous.score)} stands.`;
  if (localPreview || ev.localOnly) {
    $('#event-note').textContent += ' This result is not sent to the global board.';
  } else if (state.nickname && (improved ? result.score : previous?.score) > 0) {
    const currentSession = session;
    const bestScore = improved ? result.score : previous.score;
    submitBest({ nickname: state.nickname, eventId: result.eventId, seasonId: result.seasonId, score: bestScore })
      .then(() => {
        if (session === currentSession) $('#event-note').textContent += ' Best shared globally.';
        renderBoard(SEASONS.find((s) => s.id === activeSeasonId));
      })
      .catch(() => {
        if (session === currentSession) $('#event-note').textContent += ' Global upload failed; your local best is safe. Complete this event again to retry.';
      });
  } else if (improved && !state.nickname) {
    $('#event-note').textContent += ' Set a nickname on the home screen to share globally.';
  }

  renderBreakdown($('#event-breakdown'), [
    ['Rounds completed', `${summary.rounds} of ${desc.rounds}`],
    ['Round scores', summary.roundScores.map((s) => fmtScore(s)).join(' · ')],
    ['Best round', fmtScore(summary.bestRound)],
    ['Event score', fmtScore(summary.score), true],
  ]);

  announce(`Event complete. ${medal.label}. ${summary.score} points.`);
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
  if (!session || !session.state || session.state.done) return;
  paused = typeof force === 'boolean' ? force : !paused;
  $('#pause-panel').hidden = !paused;
  if (!paused) {
    lastFrame = performance.now();
    cancelAnimationFrame(rafId);
    rafId = requestAnimationFrame(loop);
  }
}

// ---------------------------------------------------------------------------
// Canvas
// ---------------------------------------------------------------------------

const canvas = $('#track');
const ctx = canvas.getContext('2d');
let cssWidth = 960;
let cssHeight = 420;

const METRES_VISIBLE = 16;
const ATHLETE_HEIGHT_M = 1.78;

function resizeCanvas() {
  const rect = canvas.getBoundingClientRect();
  if (!rect.width) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(rect.width * dpr);
  canvas.height = Math.round(rect.height * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  cssWidth = Math.round(rect.width);
  cssHeight = Math.round(rect.height);
}

function buildView(raceState, desc) {
  const w = cssWidth;
  const h = cssHeight;
  const portrait = h > w * 1.15;
  // A phone held upright has height to spare and no width, so the ground sits
  // lower and the view is a little tighter; otherwise the sky eats the athlete.
  const groundY = h * (desc.trackArcade ? (portrait ? .67 : .69) : (portrait ? .78 : .72));
  const runnerX = w * (desc.trackArcade ? .29 : (portrait ? .34 : .3));
  const scroll = desc.scroll !== false;
  const metres = portrait ? 13 : METRES_VISIBLE;
  const ppm = scroll ? w / metres : w / 46;
  const leading = (raceState.x ?? 0) - runnerX / ppm;
  const camX = scroll ? (desc.trackArcade ? leading : Math.max(0, leading)) : 0;
  // Big enough to read as a character: roughly a third of the frame height.
  const visual = Math.min(ppm * 2.2, (h * 0.55) / ATHLETE_HEIGHT_M);
  return {
    w,
    h,
    groundY,
    runnerX,
    camX,
    ppm,
    visual,
    fx,
    time: fx.time,
    cheer: raceState.cheer ?? 0,
    reduced: prefersReducedMotion(),
  };
}

function drawFrame() {
  if (!ctx || !cssWidth) return;
  const w = cssWidth;
  const h = cssHeight;
  ctx.clearRect(0, 0, w, h);
  if (!session) return;

  const desc = session.desc;
  const view = buildView(session.state, desc);

  if (desc.flightFxAnchor) session.state.vw = view;
  const shake = desc.trackArcade ? { x: 0, y: 0 } : shakeOffset(fx);
  ctx.save();
  ctx.translate(shake.x, shake.y);

  // A touch of zoom at speed: the world grows as the athlete accelerates, which
  // is what makes fast feel faster than a static camera ever will.
  const speed = desc.speedHint ? Math.max(0, Math.min(1, desc.speedHint(session.state))) : 0;
  if (speed > 0.02 && !view.reduced && !desc.trackArcade) {
    const z = 1 + 0.045 * speed;
    ctx.translate(w / 2, h * 0.62);
    ctx.scale(z, z);
    ctx.translate(-w / 2, -h * 0.62);
  }

  if (desc.background !== 'custom') {
    stadium(ctx, view, { surface: desc.surface ?? 'track' });
  }

  if (!desc.trackArcade) speedLines(ctx, view, speed);
  drawGhosts(fx, ctx);
  desc.draw(ctx, session.state, view);
  drawParticles(fx, ctx);
  ctx.restore();

  finishFrame(ctx, w, h);
  drawFlash(fx, ctx, w, h);
}

// ---------------------------------------------------------------------------
// Input
// ---------------------------------------------------------------------------

function activeState() {
  return session && !paused && $('#countdown').hidden ? session.state : null;
}

function bindPressButton(btn) {
  const down = (e) => {
    e.preventDefault();
    const s = activeState();
    if (s) notePress(s.actions, s.t);
    // Keep the hold alive if a thumb drifts beyond the button; release only
    // when the captured pointer actually lifts or the browser cancels it.
    try { btn.setPointerCapture(e.pointerId); } catch { /* best effort */ }
  };
  const up = (e) => {
    const s = session?.state;
    if (s) noteRelease(s.actions, s.t);
    if (e?.pointerId !== undefined && btn.hasPointerCapture?.(e.pointerId)) {
      try { btn.releasePointerCapture(e.pointerId); } catch { /* already released */ }
    }
  };
  btn.addEventListener('pointerdown', down);
  btn.addEventListener('pointerup', up);
  btn.addEventListener('pointercancel', up);
  btn.addEventListener('contextmenu', (e) => e.preventDefault());
}

function updateSteer(actions) {
  let latest = null;
  for (const value of steerPointers.values()) if (!latest || value.order > latest.order) latest = value;
  const left = keysDown.has('ArrowLeft') || keysDown.has('KeyA');
  const right = keysDown.has('ArrowRight') || keysDown.has('KeyD');
  actions.steer = latest?.dir ?? (left === right ? 0 : left ? -1 : 1);
}
const steerPointers = new Map();
const keysDown = new Set();
let steerOrder = 0;

function bindSteerButton(btn, dir) {
  const down = (e) => {
    e.preventDefault();
    const s = activeState();
    if (!s) return;
    steerPointers.set(e.pointerId, { dir, order: ++steerOrder });
    updateSteer(s.actions);
    try { btn.setPointerCapture(e.pointerId); } catch { /* best effort */ }
  };
  const up = (e) => {
    steerPointers.delete(e.pointerId);
    if (session?.state) updateSteer(session.state.actions);
    if (e?.pointerId !== undefined && btn.hasPointerCapture?.(e.pointerId)) {
      try { btn.releasePointerCapture(e.pointerId); } catch { /* already released */ }
    }
  };
  btn.addEventListener('pointerdown', down);
  btn.addEventListener('pointerup', up);
  btn.addEventListener('pointercancel', up);
  btn.addEventListener('lostpointercapture', up);
  btn.addEventListener('contextmenu', (e) => e.preventDefault());
}

function initInput() {
  const canvasDown = (e) => {
    e.preventDefault();
    const s = activeState();
    if (!s) return;
    if (hasSteer(session.desc)) {
      const rect = canvas.getBoundingClientRect();
      steerPointers.set(e.pointerId, { dir: (e.clientX - rect.left) / rect.width < 0.5 ? -1 : 1, order: ++steerOrder });
      updateSteer(s.actions);
    } else {
      notePress(s.actions, s.t);
    }
    try {
      canvas.setPointerCapture(e.pointerId);
    } catch {
      /* capture is best-effort */
    }
  };

  const canvasMove = (e) => {
    const s = session?.state;
    if (!s || !hasSteer(session.desc) || !e.buttons || !steerPointers.has(e.pointerId)) return;
    const rect = canvas.getBoundingClientRect();
    steerPointers.set(e.pointerId, { dir: (e.clientX - rect.left) / rect.width < 0.5 ? -1 : 1, order: ++steerOrder });
    updateSteer(s.actions);
  };

  const canvasUp = (e) => {
    const s = session?.state;
    if (!s) return;
    if (hasSteer(session.desc)) {
      steerPointers.delete(e.pointerId);
      updateSteer(s.actions);
    } else noteRelease(s.actions, s.t);
  };

  canvas.addEventListener('pointerdown', canvasDown);
  canvas.addEventListener('pointermove', canvasMove);
  canvas.addEventListener('pointerup', canvasUp);
  canvas.addEventListener('pointercancel', canvasUp);
  canvas.addEventListener('lostpointercapture', canvasUp);
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  window.addEventListener('keydown', (e) => {
    const tag = document.activeElement?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;

    // On a result screen, the same key that jumps also advances: one control,
    // no reaching for the mouse between rounds.
    if (e.code === 'Space' || e.code === 'Enter') {
      const roundScreen = $('[data-screen="round"]');
      if (roundScreen?.classList.contains('is-active')) {
        e.preventDefault();
        if (!e.repeat) advanceRound();
        return;
      }
    }

    if (!$('[data-screen="race"]').classList.contains('is-active')) return;

    const s = activeState();
    const steer = hasSteer(session?.desc);

    if (e.code === 'Escape') {
      e.preventDefault();
      togglePause();
      return;
    }
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
      if (!steer) return;
      e.preventDefault();
      if (s) { keysDown.add(e.code); updateSteer(s.actions); }
      return;
    }
    if (e.code === 'ArrowRight' || e.code === 'KeyD') {
      if (!steer) return;
      e.preventDefault();
      if (s) { keysDown.add(e.code); updateSteer(s.actions); }
      return;
    }
    if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'Enter') {
      e.preventDefault();
      if (e.repeat || !s) return;
      notePress(s.actions, s.t);
    }
  });

  window.addEventListener('keyup', (e) => {
    if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'Enter') {
      const s = session?.state;
      if (s) noteRelease(s.actions, s.t);
      return;
    }
    if (!['ArrowLeft', 'KeyA', 'ArrowRight', 'KeyD'].includes(e.code)) return;
    keysDown.delete(e.code);
    const s = session?.state;
    if (s && hasSteer(session.desc)) updateSteer(s.actions);
  });

  // Losing focus mid-hold must not leave the button stuck down.
  window.addEventListener('blur', () => {
    keysDown.clear();
    steerPointers.clear();
    const s = session?.state;
    if (!s) return;
    noteRelease(s.actions, s.t);
    if (s.actions.steer !== undefined) s.actions.steer = 0;
  });

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && session && !paused && !session.state?.done) {
      keysDown.clear();
      steerPointers.clear();
      togglePause(true);
      const s = session.state;
      noteRelease(s.actions, s.t);
      if (s.actions.steer !== undefined) s.actions.steer = 0;
    }
  });

  $('#resume').addEventListener('click', () => togglePause(false));
  $('#restart').addEventListener('click', () => startRound(session.roundIndex));
  $('#quit').addEventListener('click', () => {
    if (window.confirm('Quit this event? Rounds already played will not be saved.')) quitEvent();
    else togglePause(false);
  });

  $('#round-next').addEventListener('click', advanceRound);
  $('#start-event').addEventListener('click', (e) => startEvent(e.currentTarget.dataset.eventId));
  $('#event-done').addEventListener('click', () => {
    session = null;
    renderHub();
    setScreen('hub');
  });
  $('#event-replay').addEventListener('click', () => {
    const id = session?.eventId;
    session = null;
    if (id) startEvent(id);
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

  const onResize = () => resizeCanvas();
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
    clamp,
  };
}

boot();