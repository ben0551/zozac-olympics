// js/fx.js — particles, camera shake, motion trails and screen effects.
//
// Everything here is screen-space (css pixels) so an event can say "dust at the
// athlete's feet" without knowing about the camera. Particles are pooled: a run
// spawns a few hundred and the array is capped, so a long event cannot grow the
// heap or drop frames.

const CAP = 420;

export function createFx() {
  return {
    parts: [],
    ghosts: [],
    rings: [],
    texts: [],
    shake: 0,
    shakeVel: 0,
    flash: 0,
    flashColour: '255, 183, 3',
    speed: 0,
    time: 0,
    reduced: false,
  };
}

export function resetFx(fx) {
  fx.parts.length = 0;
  fx.ghosts.length = 0;
  fx.rings.length = 0;
  fx.texts.length = 0;
  fx.shake = 0;
  fx.shakeVel = 0;
  fx.flash = 0;
  fx.speed = 0;
  fx.time = 0;
}

function push(fx, p) {
  if (fx.reduced && p.kind !== 'ring') return;
  if (fx.parts.length >= CAP) fx.parts.shift();
  fx.parts.push(p);
}

const rand = (a, b) => a + Math.random() * (b - a);

// ---------------------------------------------------------------------------
// Emitters
// ---------------------------------------------------------------------------

/** Puff of dust / snow at a point. */
export function dust(fx, x, y, { n = 6, colour = 'rgba(214,226,255,0.55)', spread = 1, speed = 40, size = 3, up = -20 } = {}) {
  for (let i = 0; i < n; i += 1) {
    push(fx, {
      kind: 'dust',
      x: x + rand(-6, 6) * spread,
      y: y + rand(-3, 2),
      vx: rand(-speed, speed * 0.4) * spread,
      vy: rand(up * 1.6, up * 0.4),
      g: 40,
      drag: 2.6,
      life: 0,
      max: rand(0.32, 0.62),
      size: rand(size * 0.6, size * 1.5),
      grow: rand(6, 16),
      colour,
    });
  }
}

/** Bright sparks — a clean jump, a perfect throw. */
export function spark(fx, x, y, { n = 10, colour = '255, 220, 130', speed = 150, size = 2.2, life = 0.5 } = {}) {
  for (let i = 0; i < n; i += 1) {
    const a = rand(0, Math.PI * 2);
    const v = rand(speed * 0.3, speed);
    push(fx, {
      kind: 'spark',
      x,
      y,
      vx: Math.cos(a) * v,
      vy: Math.sin(a) * v - 20,
      g: 220,
      drag: 1.1,
      life: 0,
      max: rand(life * 0.5, life),
      size: rand(size * 0.6, size),
      colour,
    });
  }
}

/** Angular debris — clipping a hurdle, landing badly. */
export function shards(fx, x, y, { n = 8, colour = '255, 107, 107', speed = 170, size = 3 } = {}) {
  for (let i = 0; i < n; i += 1) {
    const a = rand(-Math.PI, 0);
    const v = rand(speed * 0.4, speed);
    push(fx, {
      kind: 'shard',
      x,
      y,
      vx: Math.cos(a) * v,
      vy: Math.sin(a) * v,
      g: 520,
      drag: 0.4,
      life: 0,
      max: rand(0.4, 0.85),
      size: rand(size * 0.5, size),
      rot: rand(0, 6.28),
      vr: rand(-9, 9),
      colour,
    });
  }
}

/** Expanding ring — impact, landing, a beat. */
export function ring(fx, x, y, { r0 = 4, r1 = 60, colour = '255, 183, 3', life = 0.45, width = 3 } = {}) {
  fx.rings.push({ x, y, r0, r1, colour, life: 0, max: life, width });
}

/** Floating text that rises and fades — "CLEAN", "+120". */
export function pop(fx, x, y, text, { colour = '#5ee0a0', size = 16, life = 0.9, rise = 42 } = {}) {
  fx.texts.push({ x, y, text, colour, size, life: 0, max: life, rise });
}

/** Celebration confetti: slow, fluttering, multi-coloured. */
export function confetti(fx, x, y, { n = 26, spread = 260 } = {}) {
  const colours = ['255,183,3', '94,224,160', '110,198,255', '255,107,107', '244,246,252'];
  for (let i = 0; i < n; i += 1) {
    push(fx, {
      kind: 'shard',
      x: x + rand(-18, 18),
      y: y + rand(-10, 10),
      vx: rand(-spread, spread),
      vy: rand(-spread * 0.9, -spread * 0.15),
      g: 260,
      drag: 1.6,
      life: 0,
      max: rand(0.9, 1.8),
      size: rand(2, 5),
      rot: rand(0, 6.28),
      vr: rand(-7, 7),
      colour: colours[i % colours.length],
    });
  }
}

export function addShake(fx, amount) {
  if (fx.reduced) return;
  fx.shake = Math.min(1.4, fx.shake + amount);
}

export function flash(fx, amount, colour = '255, 183, 3') {
  if (fx.reduced) return;
  fx.flash = Math.min(1, fx.flash + amount);
  fx.flashColour = colour;
}

/** Faint silhouette trail — cheap, convincing motion blur for a fast runner. */
export function ghost(fx, x, y, scale, drawFn, { life = 0.22, alpha = 0.22 } = {}) {
  if (fx.reduced) return;
  if (fx.ghosts.length > 14) fx.ghosts.shift();
  fx.ghosts.push({ x, y, scale, drawFn, life: 0, max: life, alpha });
}

// ---------------------------------------------------------------------------
// Update + draw
// ---------------------------------------------------------------------------

export function updateFx(fx, dt) {
  fx.time += dt;

  // Shake decays as a damped spring so it settles instead of snapping.
  if (fx.shake > 0) {
    fx.shakeVel += -fx.shake * 90 * dt;
    fx.shakeVel *= Math.max(0, 1 - 9 * dt);
    fx.shake += fx.shakeVel * dt;
    if (Math.abs(fx.shake) < 0.002) {
      fx.shake = 0;
      fx.shakeVel = 0;
    }
  }
  fx.flash = Math.max(0, fx.flash - dt * 3.4);

  for (let i = fx.parts.length - 1; i >= 0; i -= 1) {
    const p = fx.parts[i];
    p.life += dt;
    if (p.life >= p.max) {
      fx.parts.splice(i, 1);
      continue;
    }
    p.vy += (p.g ?? 0) * dt;
    const d = Math.max(0, 1 - (p.drag ?? 1) * dt);
    p.vx *= d;
    p.vy *= d;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    if (p.vr) p.rot += p.vr * dt;
  }

  for (let i = fx.ghosts.length - 1; i >= 0; i -= 1) {
    fx.ghosts[i].life += dt;
    if (fx.ghosts[i].life >= fx.ghosts[i].max) fx.ghosts.splice(i, 1);
  }
  for (let i = fx.rings.length - 1; i >= 0; i -= 1) {
    fx.rings[i].life += dt;
    if (fx.rings[i].life >= fx.rings[i].max) fx.rings.splice(i, 1);
  }
  for (let i = fx.texts.length - 1; i >= 0; i -= 1) {
    fx.texts[i].life += dt;
    if (fx.texts[i].life >= fx.texts[i].max) fx.texts.splice(i, 1);
  }
}

/** Camera offset for this frame. Deterministic per frame, damped over time. */
export function shakeOffset(fx) {
  if (!fx.shake) return { x: 0, y: 0 };
  const a = fx.shake * 9;
  return {
    x: Math.sin(fx.time * 137.3) * a,
    y: Math.cos(fx.time * 181.7) * a * 0.6,
  };
}

export function drawGhosts(fx, c) {
  for (const g of fx.ghosts) {
    const t = 1 - g.life / g.max;
    c.save();
    c.globalAlpha = g.alpha * t;
    g.drawFn(c, g.x, g.y, g.scale, t);
    c.restore();
  }
}

export function drawParticles(fx, c) {
  for (const p of fx.parts) {
    const t = p.life / p.max;
    const fade = t < 0.15 ? t / 0.15 : 1 - (t - 0.15) / 0.85;

    if (p.kind === 'dust') {
      const r = p.size + p.grow * t;
      c.globalAlpha = fade * 0.75;
      c.fillStyle = p.colour;
      c.beginPath();
      c.arc(p.x, p.y, r, 0, Math.PI * 2);
      c.fill();
    } else if (p.kind === 'spark') {
      c.globalAlpha = fade;
      c.fillStyle = `rgba(${p.colour},${fade})`;
      c.beginPath();
      c.arc(p.x, p.y, p.size * (1 - t * 0.5), 0, Math.PI * 2);
      c.fill();
    } else if (p.kind === 'shard') {
      c.globalAlpha = fade;
      c.save();
      c.translate(p.x, p.y);
      c.rotate(p.rot);
      c.fillStyle = `rgba(${p.colour},${fade})`;
      c.fillRect(-p.size, -p.size * 0.35, p.size * 2, p.size * 0.7);
      c.restore();
    }
  }
  c.globalAlpha = 1;

  for (const r of fx.rings) {
    const t = r.life / r.max;
    const rad = r.r0 + (r.r1 - r.r0) * (1 - (1 - t) * (1 - t));
    c.globalAlpha = (1 - t) * 0.8;
    c.strokeStyle = `rgba(${r.colour},${(1 - t) * 0.9})`;
    c.lineWidth = r.width * (1 - t * 0.6);
    c.beginPath();
    c.arc(r.x, r.y, rad, 0, Math.PI * 2);
    c.stroke();
  }
  c.globalAlpha = 1;

  for (const t of fx.texts) {
    const k = t.life / t.max;
    const rise = t.rise * Math.sqrt(k);
    c.globalAlpha = k < 0.15 ? k / 0.15 : 1 - (k - 0.15) / 0.85;
    c.font = `800 ${Math.round(t.size * (1 + (1 - Math.min(1, k * 5)) * 0.35))}px ui-sans-serif, system-ui, sans-serif`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.lineWidth = 3;
    c.strokeStyle = 'rgba(4,8,20,0.55)';
    c.strokeText(t.text, t.x, t.y - rise);
    c.fillStyle = t.colour;
    c.fillText(t.text, t.x, t.y - rise);
  }
  c.globalAlpha = 1;
}

export function drawFlash(fx, c, w, h) {
  if (fx.flash > 0.001) {
    c.fillStyle = `rgba(${fx.flashColour},${fx.flash * 0.22})`;
    c.fillRect(0, 0, w, h);
  }
}
