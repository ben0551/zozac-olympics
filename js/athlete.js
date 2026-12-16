// js/athlete.js — the character.
//
// A rigged side-view athlete: real two-bone IK legs driven by a gait cycle, a
// tapered torso, shaded limbs and props. Drawn in metres scaled by `S`, so one
// call works at any size.
//
// Why IK instead of "draw a line at sin(phase)": a knee has to bend the way a
// knee bends. With the foot position given, the knee angle falls out of the
// geometry, which is what makes a run read as a run rather than as a pair of
// swinging sticks.

const OUTLINE = '#0a1020';
const SKIN = '#f2c9a3';
const SKIN_SHADE = '#d8a279';
const SKIN_LIGHT = '#ffe0c2';

// Metres, in body space from the ground.
const BODY = {
  hip: 0.95,
  shoulder: 1.45,
  head: 1.62,
  headR: 0.128,
  thigh: 0.47,
  shin: 0.45,
  upperArm: 0.29,
  foreArm: 0.27,
  shoulderW: 0.42,
  hipW: 0.31,
};

/**
 * Two-bone IK. Two solutions always exist for a shoulder/hip and a target; the
 * caller says which one is anatomically right — knees break forward, elbows
 * break down. Picking by rule instead of by a hand-tuned sign per pose is what
 * keeps every pose in the game looking like it came from the same body.
 */
function ik(hx, hy, tx, ty, a, b, prefer = 'x') {
  let dx = tx - hx;
  let dy = ty - hy;
  let d = Math.hypot(dx, dy) || 1e-6;
  const reach = a + b - 0.002;
  if (d > reach) {
    const k = reach / d;
    dx *= k;
    dy *= k;
    d = reach;
    tx = hx + dx;
    ty = hy + dy;
  }
  const base = Math.atan2(dy, dx);
  const cosA = (a * a + d * d - b * b) / (2 * a * d);
  const ang = Math.acos(Math.max(-1, Math.min(1, cosA)));

  const k1x = hx + Math.cos(base + ang) * a;
  const k1y = hy + Math.sin(base + ang) * a;
  const k2x = hx + Math.cos(base - ang) * a;
  const k2y = hy + Math.sin(base - ang) * a;

  let pick;
  if (prefer === 'x') pick = k1x >= k2x ? [k1x, k1y] : [k2x, k2y];
  else if (prefer === '-x') pick = k1x <= k2x ? [k1x, k1y] : [k2x, k2y];
  else pick = k1y >= k2y ? [k1x, k1y] : [k2x, k2y];

  return { kx: pick[0], ky: pick[1], tx, ty };
}

/**
 * Foot position for a leg at gait phase `p` (0..1).
 * x is metres in front of the hip; y is height above the ground (0 = planted).
 */
function footFor(p) {
  const u = ((p % 1) + 1) % 1;
  const bez = (p0, p1, p2, t) => (1 - t) * (1 - t) * p0 + 2 * (1 - t) * t * p1 + t * t * p2;

  if (u < 0.44) {
    // Stance: planted, travelling back under the body.
    const k = u / 0.44;
    return { x: 0.17 - 0.36 * k, y: 0.0 };
  }
  // Swing: knee drives up, heel tucks, then the foot reaches out and drops.
  const k = (u - 0.44) / 0.56;
  return { x: bez(-0.2, 0.05, 0.22, k), y: bez(0.06, 0.44, 0.02, k) };
}

function segment(c, x0, y0, x1, y1, w, colour) {
  c.strokeStyle = colour;
  c.lineWidth = w;
  c.lineCap = 'round';
  c.beginPath();
  c.moveTo(x0, y0);
  c.lineTo(x1, y1);
  c.stroke();
}

function limb(c, hx, hy, jx, jy, ex, ey, w0, w1, colour, shade) {
  // Dark outline first: it separates the athlete from the crowd behind, which is
  // what makes a 150 px character readable on a busy background.
  segment(c, hx, hy, jx, jy, w0 + 2.6, OUTLINE);
  segment(c, jx, jy, ex, ey, w1 + 2.6, OUTLINE);
  segment(c, hx, hy, jx, jy, w0, colour);
  segment(c, jx, jy, ex, ey, w1, colour);
  // Joint cap hides the seam where two tapered strokes meet.
  c.fillStyle = colour;
  c.beginPath();
  c.arc(jx, jy, w1 * 0.52, 0, Math.PI * 2);
  c.fill();
  // Shaded underside: reads as a cylinder rather than a flat stroke.
  // Save and restore the alpha rather than resetting it, or a translucent
  // caller (a motion ghost) turns opaque halfway through the draw.
  c.save();
  c.globalAlpha *= 0.35;
  segment(c, hx, hy + w0 * 0.26, jx, jy + w1 * 0.26, w0 * 0.34, shade);
  segment(c, jx, jy + w1 * 0.26, ex, ey + w1 * 0.26, w1 * 0.34, shade);
  c.restore();
}

/**
 * Draw the athlete with their feet at (x, y).
 *
 * pose:
 *   phase     0..1 gait cycle (null = standing)
 *   lift      extra ground clearance in metres (0 = on the ground)
 *   lean      0..1 forward lean
 *   tuck      0..1 knees pulled up (airborne)
 *   arms      'run' | 'up' | 'throw' | 'balance'
 *   colour    kit colour
 *   shorts    shorts colour
 *   prop      'ski' | 'javelin' | 'bat' | null
 *   facing    1 (right) or -1
 *   squash    1 = none
 *   tilt      radians, whole-body roll
 */
export function athlete(c, x, y, S, pose = {}) {
  const {
    phase = null,
    lift = 0,
    lean = 0.2,
    tuck = 0,
    arms = 'run',
    colour = '#ffb703',
    shorts = '#1b2440',
    prop = null,
    air = null,
    facing = 1,
    squash = 1,
    tilt = 0,
  } = pose;

  const m = (v) => v * S; // metres -> px

  c.save();
  c.translate(x, y - m(lift));
  if (tilt) c.rotate(tilt);
  c.scale(facing * (1 / squash) ** 0.5, squash);

  const hipX = 0;
  const hipY = -m(BODY.hip);
  const leanX = m(lean * 0.17);
  const shY = -m(BODY.shoulder);
  const shX = leanX * 0.85;
  const headY = -m(BODY.head);
  const headX = leanX * 0.95 + m(0.02);

  // --- legs -------------------------------------------------------------
  const p1 = phase === null ? 0.0 : phase;
  const p2 = phase === null ? 0.5 : (phase + 0.5) % 1;
  // Airborne poses are explicit. Folding the standing pose with a tuck factor
  // tangles the IK, so each jump states where the feet actually are.
  const AIR = {
    hurdle: { front: { x: 0.44, y: 0.6 }, back: { x: -0.34, y: 0.34 }, backKnee: '-x' },
    ski: { front: { x: 0.16, y: 0.36 }, back: { x: -0.04, y: 0.34 } },
    tuck: { front: { x: 0.2, y: 0.52 }, back: { x: 0.02, y: 0.5 } },
    trail: { front: { x: 0.26, y: 0.24 }, back: { x: -0.26, y: 0.2 } },
  };
  const airPose = air && AIR[air] ? AIR[air] : null;

  const back = airPose ? airPose.back : phase === null ? { x: -0.12, y: 0 } : footFor(p2);
  const front = airPose ? airPose.front : phase === null ? { x: 0.11, y: 0 } : footFor(p1);

  const legFor = (f, prefer = 'x') => {
    const tgtX = m(f.x);
    const tgtY = -m(f.y + (tuck ? tuck * 0.42 : 0));
    return ik(hipX, hipY, tgtX, tgtY, m(BODY.thigh), m(BODY.shin), prefer);
  };

  // A trailing leg breaks its knee the other way: that is the difference
  // between clearing a hurdle and folding into a knot.
  const legBack = legFor(back, airPose?.backKnee ?? 'x');
  const legFront = legFor(front);
  const wThigh = Math.max(2.6, m(0.105));
  const wShin = Math.max(2.1, m(0.078));

  // Far leg first (behind the torso), slightly darker: depth.
  drawLeg(c, legBack, hipY, m, wThigh, wShin, SKIN_SHADE, '#8f6647');
  drawShoe(c, legBack, m(0.13), '#141a2e');

  // --- far arm ----------------------------------------------------------
  const armFar = armFor(arms, phase === null ? 0.5 : (phase + 0.5) % 1, 1);
  drawArm(c, shX, shY, armFar, m, wThigh * 0.86, wShin * 0.86, SKIN_SHADE, '#8f6647');

  // --- torso ------------------------------------------------------------
  drawTorso(c, shX, shY, hipX, hipY, lean, m, colour, shorts);

  if (prop === 'javelin') drawJavelin(c, shX, shY, m, lean);

  // --- near leg ---------------------------------------------------------
  drawLeg(c, legFront, hipY, m, wThigh, wShin, SKIN, SKIN_SHADE);
  drawShoe(c, legFront, m(0.13), '#0f1424', '#ffb703');

  // --- head -------------------------------------------------------------
  // Neck first, so the head sits on top of it.
  segment(c, headX - m(0.01), headY + m(0.06), shX, shY + m(0.02), m(0.085), SKIN_SHADE);
  c.fillStyle = SKIN;
  c.beginPath();
  c.arc(headX, headY, m(BODY.headR), 0, Math.PI * 2);
  c.fill();
  c.strokeStyle = OUTLINE;
  c.lineWidth = 2.4;
  c.stroke();
  // Readable eye and ear make the helmeted silhouette feel alive.
  c.fillStyle = '#182033';
  c.beginPath();
  c.arc(headX + m(0.073), headY - m(0.008), Math.max(1.2, m(0.018)), 0, Math.PI * 2);
  c.fill();
  c.fillStyle = SKIN_LIGHT;
  c.beginPath();
  c.arc(headX - m(0.105), headY + m(0.018), m(0.032), 0, Math.PI * 2);
  c.fill();
  // Cap
  c.fillStyle = colour;
  c.beginPath();
  c.arc(headX, headY - m(0.02), m(BODY.headR * 1.02), Math.PI * 1.02, Math.PI * 1.98);
  c.closePath();
  c.fill();
  c.beginPath();
  c.ellipse(headX + m(0.085), headY - m(0.012), m(0.075), m(0.022), 0.12, 0, Math.PI * 2);
  c.fill();
  // Rim light along the leading edge of the head
  c.strokeStyle = SKIN_LIGHT;
  c.save();
  c.globalAlpha *= 0.55;
  c.lineWidth = Math.max(1, m(0.016));
  c.beginPath();
  c.arc(headX, headY, m(BODY.headR) * 0.98, -Math.PI * 0.45, Math.PI * 0.28);
  c.stroke();
  c.restore();

  // --- near arm ---------------------------------------------------------
  const armNear = armFor(arms, phase === null ? 0.0 : phase, -1);
  drawArm(c, shX, shY, armNear, m, wThigh, wShin, SKIN, SKIN_SHADE);

  if (prop === 'ski') drawSkis(c, m, -Math.min(front.y, back.y));
  if (prop === 'bat') drawBat(c, shX, shY, armNear, m, colour);

  c.restore();
}

function drawLeg(c, leg, hipY, m, wThigh, wShin, colour, shade) {
  limb(c, 0, hipY, leg.kx, leg.ky, leg.tx, leg.ty, wThigh, wShin, colour, shade);
}

function drawShoe(c, leg, size, dark, sole) {
  c.save();
  c.translate(leg.tx, leg.ty);
  const ang = Math.atan2(leg.ty - leg.ky, leg.tx - leg.kx) + Math.PI / 2;
  c.rotate(Math.max(-0.5, Math.min(0.5, ang * 0.18)));
  c.fillStyle = dark;
  c.beginPath();
  c.roundRect(-size * 0.45, -size * 0.22, size, size * 0.46, size * 0.2);
  c.fill();
  c.strokeStyle = OUTLINE;
  c.lineWidth = 2;
  c.stroke();
  if (sole) {
    c.fillStyle = sole;
    c.fillRect(-size * 0.45, size * 0.14, size, size * 0.11);
  }
  c.restore();
}

/**
 * Hand target in metres relative to the shoulder.
 *
 * A runner's arm is not a pendulum: the elbow stays near 90 degrees and the hand
 * travels from hip height behind to chest height in front. That arc is what the
 * eye reads as running, more than the leg work.
 */
function armFor(mode, phase, side) {
  const s = Math.sin(phase * Math.PI * 2 + (side > 0 ? Math.PI : 0));
  // Both elbows break the same way (down and back). Mirroring the bend sends the
  // far elbow over the athlete's head, which is what a mirrored rig always does.
  const bend = 1;
  if (mode === 'up') return { hand: { x: 0.08 + s * 0.05, y: -0.26 }, bend };
  if (mode === 'balance') return { hand: { x: 0.3 + s * 0.08, y: 0.12 + s * 0.05 }, bend };
  if (mode === 'throw') return { hand: { x: 0.12, y: -0.36 }, bend };
  return { hand: { x: 0.06 + s * 0.3, y: 0.22 - s * 0.2 }, bend };
}

function drawArm(c, sx, sy, arm, m, wUp, wFore, colour, shade) {
  const hx = sx + m(arm.hand.x);
  const hy = sy + m(arm.hand.y);
  const j = ik(sx, sy, hx, hy, m(BODY.upperArm), m(BODY.foreArm), 'y');
  limb(c, sx, sy, j.kx, j.ky, j.tx, j.ty, wUp, wFore, colour, shade);
  c.fillStyle = colour;
  c.beginPath();
  c.arc(j.tx, j.ty, wFore * 0.62, 0, Math.PI * 2);
  c.fill();
}

function drawTorso(c, shX, shY, hipX, hipY, lean, m, colour, shorts) {
  // Single silhouette: shoulders wider than hips, pinched waist.
  c.beginPath();
  c.moveTo(shX - m(BODY.shoulderW * 0.5), shY + m(0.02));
  c.quadraticCurveTo(shX - m(0.1), shY + m(0.2), hipX - m(BODY.hipW * 0.5), hipY + m(0.02));
  c.lineTo(hipX + m(BODY.hipW * 0.5), hipY + m(0.02));
  c.quadraticCurveTo(shX + m(0.11), shY + m(0.2), shX + m(BODY.shoulderW * 0.5), shY + m(0.02));
  c.quadraticCurveTo(shX, shY - m(0.07), shX - m(BODY.shoulderW * 0.5), shY + m(0.02));
  c.closePath();

  const g = c.createLinearGradient(shX - m(0.2), shY, shX + m(0.2), hipY);
  g.addColorStop(0, colour);
  g.addColorStop(0.55, colour);
  g.addColorStop(1, shade(colour, 0.62));
  c.fillStyle = g;
  c.fill();
  c.strokeStyle = OUTLINE;
  c.lineWidth = 2.6;
  c.stroke();

  // Bright chest panel and event bib, legible on the moving silhouette.
  c.save();
  c.clip();
  c.fillStyle = 'rgba(255,255,255,0.17)';
  c.beginPath();
  c.moveTo(shX - m(0.13), shY + m(0.08));
  c.lineTo(shX + m(0.12), shY + m(0.08));
  c.lineTo(hipX + m(0.06), hipY - m(0.02));
  c.lineTo(hipX - m(0.07), hipY - m(0.02));
  c.closePath();
  c.fill();
  c.fillStyle = 'rgba(255,255,255,0.92)';
  c.beginPath();
  c.roundRect(shX - m(0.075), shY + m(0.17), m(0.15), m(0.19), m(0.025));
  c.fill();
  c.fillStyle = '#17213b';
  c.font = `900 ${Math.max(5, m(0.085))}px system-ui, sans-serif`;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText('ZO', shX, shY + m(0.265));
  c.restore();

  // Shorts: a short, tight block under the jersey hem.
  c.save();
  c.clip();
  c.fillStyle = shorts;
  c.beginPath();
  c.roundRect(hipX - m(0.19), hipY - m(0.16), m(0.38), m(0.22), m(0.05));
  c.fill();
  c.restore();

  // Bold team-color panels and a sunburst badge make the runner read as a
  // cheerful little champion, even when the sprite is small and moving fast.
  c.save();
  c.clip();
  c.fillStyle = 'rgba(255,255,255,0.22)';
  c.beginPath();
  c.moveTo(shX - m(0.2), shY + m(0.05));
  c.lineTo(shX - m(0.11), shY + m(0.02));
  c.lineTo(hipX - m(0.02), hipY + m(0.05));
  c.lineTo(hipX - m(0.12), hipY + m(0.05));
  c.closePath(); c.fill();
  c.fillStyle = '#fff2a8';
  c.beginPath(); c.arc(shX + m(0.12), shY + m(0.12), m(0.045), 0, Math.PI * 2); c.fill();
  c.fillStyle = '#ef5b78';
  c.beginPath(); c.arc(shX + m(0.12), shY + m(0.12), m(0.022), 0, Math.PI * 2); c.fill();
  c.restore();

  // Kit stripe down the side, and a soft rim on the shoulder.
  c.strokeStyle = 'rgba(255,255,255,0.82)';
  c.lineWidth = Math.max(1, m(0.018));
  c.beginPath();
  c.moveTo(shX + m(0.13), shY + m(0.03));
  c.lineTo(hipX + m(0.1), hipY);
  c.stroke();
  c.strokeStyle = 'rgba(255,255,255,0.35)';
  c.lineWidth = Math.max(1, m(0.02));
  c.beginPath();
  c.moveTo(shX - m(0.14), shY + m(0.01));
  c.quadraticCurveTo(shX, shY - m(0.05), shX + m(0.14), shY + m(0.01));
  c.stroke();
}

function drawSkis(c, m, atY) {
  // The skis belong under the lowest foot, wherever that is in this pose.
  const y = atY - m(0.02);
  c.save();
  c.lineCap = 'round';
  c.strokeStyle = OUTLINE;
  c.lineWidth = Math.max(4, m(0.075));
  c.beginPath();
  c.moveTo(m(-0.46), y + m(0.01));
  c.lineTo(m(0.5), y - m(0.035));
  c.stroke();
  c.strokeStyle = '#eef3ff';
  c.lineWidth = Math.max(2.4, m(0.05));
  c.beginPath();
  c.moveTo(m(-0.46), y + m(0.01));
  c.lineTo(m(0.5), y - m(0.035));
  c.stroke();
  c.strokeStyle = '#ffb703';
  c.lineWidth = Math.max(1, m(0.016));
  c.beginPath();
  c.moveTo(m(-0.4), y + m(0.035));
  c.lineTo(m(0.42), y - m(0.008));
  c.stroke();
  c.restore();
}

function drawJavelin(c, shX, shY, m, lean) {
  c.save();
  c.translate(shX, shY);
  c.rotate(-0.45 - lean * 0.3);
  c.strokeStyle = '#d7e2f7';
  c.lineWidth = Math.max(1.6, m(0.028));
  c.lineCap = 'round';
  c.beginPath();
  c.moveTo(m(-0.34), 0);
  c.lineTo(m(0.44), 0);
  c.stroke();
  c.fillStyle = '#cfd8e6';
  c.beginPath();
  c.moveTo(m(0.52), 0);
  c.lineTo(m(0.4), -m(0.035));
  c.lineTo(m(0.4), m(0.035));
  c.closePath();
  c.fill();
  c.restore();
}

function drawBat(c, shX, shY, arm, m, colour) {
  const hx = shX + arm.hand.x * 60;
  const hy = shY + arm.hand.y * 60;
  c.save();
  c.translate(hx, hy);
  c.rotate(-0.9);
  c.fillStyle = colour;
  c.beginPath();
  c.roundRect(-m(0.02), -m(0.02), m(0.06), m(0.86), m(0.03));
  c.fill();
  c.restore();
}

/** Darken/lighten a hex colour by a factor. */
export function shade(hex, k) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.round(((n >> 16) & 255) * k);
  const g = Math.round(((n >> 8) & 255) * k);
  const b = Math.round((n & 255) * k);
  return `rgb(${Math.min(255, r)},${Math.min(255, g)},${Math.min(255, b)})`;
}
