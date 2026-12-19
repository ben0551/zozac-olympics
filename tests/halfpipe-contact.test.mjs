import assert from 'node:assert/strict';
import test from 'node:test';
import halfpipe from '../js/events/halfpipe.js';
import { notePress } from '../js/core.js';

// Record the actual painted contact edge and wheels in canvas coordinates.
function measure(state, w, h) {
  let path = [], surface;
  const wheels = [], stack = [];
  let tx = 0, ty = 0, angle = 0;
  const point = (x, y) => [tx + x * Math.cos(angle) - y * Math.sin(angle), ty + x * Math.sin(angle) + y * Math.cos(angle)];
  const c = {
    save() { stack.push([tx, ty, angle]); },
    restore() { [tx, ty, angle] = stack.pop(); },
    translate(x,y) { [tx,ty] = point(x,y); },
    rotate(a) { angle += a; },
    beginPath() { path = []; },
    moveTo(x,y) { path.push(point(x,y)); },
    lineTo(x,y) { path.push(point(x,y)); },
    quadraticCurveTo(cx,cy,x,y) {
      const [ax,ay] = path.at(-1);
      for (let i = 1; i <= 40; i++) {
        const t = i / 40;
        path.push([(1-t)**2*ax+2*t*(1-t)*cx+t*t*x,(1-t)**2*ay+2*t*(1-t)*cy+t*t*y]);
      }
    },
    arc(x,y,r) { if (this.fillStyle === '#262747') wheels.push([...point(x,y),r]); },
    stroke() { if (this.strokeStyle === '#54c7b6') surface = path; },
    fillRect(x,y,width,height) {
      if (this.fillStyle === '#262747' && Math.abs(width/height - 4/3) < .01) {
        wheels.push([...point(x+width/2,y+height/2),height/2]);
      }
    },
    closePath() {}, fill() {}, fillText() {}, roundRect() {},
    measureText(text) { return {width: text.length * 7}; },
  };
  halfpipe.draw(c, state, {w,h});
  assert.ok(surface?.length > 2, 'traced the rendered riding surface');
  assert.equal(wheels.length, 2, 'both wheels rendered');
  return wheels.map(([x,y,r]) => {
    let min = Infinity;
    for (let i=1; i<surface.length; i++) {
      const [ax,ay]=surface[i-1], [bx,by]=surface[i], dx=bx-ax,dy=by-ay;
      if (!dx && !dy) continue;
      const u=Math.max(0,Math.min(1,((x-ax)*dx+(y-ay)*dy)/(dx*dx+dy*dy)));
      min=Math.min(min,Math.hypot(x-ax-u*dx,y-ay-u*dy));
    }
    return min - r;
  });
}

for (const [w,h] of [[364,488],[810,201],[1082,462]]) {
  test(`both wheels follow the painted ramp through the whole run at ${w}×${h}`, () => {
    const s = halfpipe.create({});
    for (let i = 0; i < 600 && !s.done; i++) {
      const gaps = measure(s,w,h);
      assert.ok(gaps.every(v => Math.abs(v) <= .55), `t=${s.t.toFixed(3)}: wheel gaps ${gaps.map(v=>v.toFixed(2)).join(', ')}px`);
      halfpipe.step(s,1/60);
    }
  });
}

test('early and late accepted tricks lift off and touch down at the scoring frame', () => {
  for (const offset of [-.30,0,.30]) {
    const s = halfpipe.create({});
    const lip = s.lips[0];
    while (s.t < lip.at + offset) halfpipe.step(s,1/240);
    notePress(s.actions,s.t);
    halfpipe.step(s,1/240);
    assert.equal(lip.attempted,true);
    assert.equal(halfpipe.hud(s).hot,false,'an accepted trick closes its visual prompt');
    assert.ok(measure(s,364,488).every(v => v < 1.25));
    const midpoint = (lip.attemptAt + lip.landedAt)/2;
    while (s.t < midpoint) halfpipe.step(s,1/240);
    assert.ok(measure(s,364,488).every(v => v > 8), 'both wheels actually leave the ramp');
    assert.equal(s.banked,0);
    while (s.t <= lip.landedAt - .01) halfpipe.step(s,1/240);
    assert.ok(measure(s,364,488).every(v => v < 1.5), 'approaches the ramp before banking');
    while (!s.banked && !s.done) halfpipe.step(s,1/240);
    assert.equal(s.banked,1);
    assert.ok(measure(s,364,488).every(v=>Math.abs(v)<=.55));
  }
});
