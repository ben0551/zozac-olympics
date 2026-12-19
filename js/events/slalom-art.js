// Original ZOZAC pixel artwork. Rendering reads the simulation, never updates it.
const INK = '#152c44';
const SNOW = '#e4f4fa';
const SHADE = '#b9dbe8';
const PINE = ['#264c61', '#347483', '#4e9497', '#9acacf', '#eefaff'];
const SKIER = [
  '......11111.......',
  '.....1223321......',
  '....122333321.....',
  '....124444421.....',
  '....116446611.....',
  '..1.117777711.1...',
  '..1177777777711...',
  '..1788777778817...',
  '.1.18877777881.1..',
  '.1..188887881..1..',
  '1....1888881....1.',
  '.....1551551......',
  '....115515511.....',
  '....19.1.1.91.....',
  '....19.....91.....',
  '....19.....91.....',
  '....1......1......',
];
const SUIT = ['#183047','#f4be4d','#fff09a','#34798b','#215372','#afe8ec','#f87947','#bc3c3a','#36bfd0'];

function rect(c, color, x, y, w, h) {
  c.fillStyle = color;
  c.fillRect(Math.round(x), Math.round(y), Math.round(x + w) - Math.round(x), Math.round(y + h) - Math.round(y));
}

function sprite(c, bitmap, colors, x, y, unit, lean = 0) {
  for (let row = 0; row < bitmap.length; row += 1) {
    const line = bitmap[row];
    const shift = Math.round(lean * (1 - row / (bitmap.length - 1)) * 4);
    for (let col = 0; col < line.length; col += 1) {
      const color = colors[Number(line[col]) - 1];
      if (color) rect(c, color, x + (col + shift) * unit, y + row * unit, unit, unit);
    }
  }
}

const TREE = [
  '.....5.....',
  '....454....',
  '....455....',
  '...45543...',
  '..4554433..',
  '...34433...',
  '..4555433..',
  '.455543332.',
  '..3443322..',
  '.455543332.',
  '45554332221',
  '....113....',
];
const ROCK = ['..111...', '.12231..', '1255331.', '14554421', '11111111'];
const ROCK_TONES = ['#47768a', '#82acbd', '#6295a9', '#a5c9d7', '#eefaff'];

function tag(c, text, x, y, bg, ink = '#fff') {
  c.font = '900 12px system-ui, sans-serif';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  const width = Math.ceil(c.measureText(text).width) + 18;
  rect(c, INK, x - width / 2 - 1, y - 11, width + 2, 24);
  rect(c, bg, x - width / 2 + 1, y - 9, width - 2, 18);
  c.fillStyle = ink;
  c.fillText(text, x, y + 0.5);
}

function post(c, x, y, color, leftSide, unit) {
  rect(c, '#729fb7', x, y + unit, unit * 3, unit);
  rect(c, INK, x + (leftSide ? -unit : 0), y - unit * 7, unit, unit * 8);
  const flagLeft = leftSide ? x - 7 * unit : x + unit;
  rect(c, color, flagLeft, y - 7 * unit, unit * 6, unit * 4);
  rect(c, '#f7ffff', flagLeft + unit, y - 6 * unit, unit * 3, unit);
}

export function drawSlalomArt(c, state, view, projection, course, next, ready) {
  const { w, h, reduced } = view;
  const { half, skier, at, gate } = projection;
  const { x, y } = skier;
  const unit = Math.max(2, Math.min(4, Math.floor(Math.min(w / 120, h / 66))));
  const treeUnit = Math.max(2, Math.min(6, Math.floor(Math.min(w / 123, h / 63))));
  const bank = [w / 2 - half, w / 2 + half];
  c.save();
  rect(c, '#55889d', 0, 0, w, h);
  rect(c, SHADE, bank[0] - 16, 0, 2 * half + 32, h);
  rect(c, SNOW, bank[0], 0, 2 * half, h);

  // World-anchored snow, banks and pines scroll with the gate geometry.
  const first = Math.floor((state.x - 25) / 4);
  const last = Math.ceil((state.x + 49) / 4);
  for (let i = first; i <= last; i += 1) {
    const scatter = (Math.imul(i, 73) >>> 0) % 97;
    const sy = at(i * 4);
    const bump = (scatter % 4) * 3;
    rect(c, '#d0e7ee', bank[0] + half * (.07 + (scatter % 71) / 42), sy, unit * (4 + scatter % 5), unit);
    for (const side of [0, 1]) {
      const edge = bank[side];
      const dir = side ? 1 : -1;
      const drift = (scatter % 11) * unit + unit * 3;
      rect(c, '#d4ebf3', side ? edge - drift : edge, sy - unit * 2, drift, unit * 4);
      rect(c, '#f1fbfd', side ? edge - drift : edge + drift * .55, sy, drift * .45, unit);
      rect(c, '#a6cfdd', edge - (side ? 0 : 18) + dir * bump, sy - 7, 18, 14);
      rect(c, '#d5eaf1', edge - (side ? 0 : 11) + dir * bump, sy - 4, 11, 8);
      const tx = edge + dir * (17 + scatter % 12) - 5 * treeUnit;
      if ((i + side) % 2 === 0) {
        rect(c, '#467b91', tx + treeUnit * 3, sy + treeUnit * 6, treeUnit * 9, treeUnit * 2);
        sprite(c, TREE, PINE, tx, sy - treeUnit * 5, treeUnit);
        if (w > 620) sprite(c, TREE, PINE, tx + dir * (49 + scatter % 43), sy - treeUnit * 9, treeUnit + 1);
      } else if ((scatter + side) % 3 === 0) {
        sprite(c, ROCK, ROCK_TONES, tx + dir * unit - unit * 2, sy, unit);
      }
    }
  }

  const finishY = at(course);
  if (finishY > -20 && finishY < h + 8) {
    for (let row = 0; row < 2; row += 1) {
      for (let i = 0; i < 16; i += 1) {
        const block = (2 * half) / 16;
        rect(c, (row + i) % 2 ? '#fff' : INK, bank[0] + i * block, finishY + row * 5, block, 5);
      }
    }
  }

  for (const g of state.gates) {
    const gap = gate(g);
    if (gap.y < -24 || gap.y > h + 24 || (g.status !== 'pending' && state.x - g.d > 9)) continue;
    const color = g.status === 'clean' ? '#218065' : g.status === 'missed' ? '#913650' : g.side === -1 ? '#315dba' : '#bb4c37';
    const focus = g === next;
    if (focus) {
      const center = (gap.left + gap.right) / 2;
      const approach = clampTo((g.d - state.x) / 30, 0, 1);
      c.globalAlpha = .78 - approach * .24;
      const cue = 3 * unit;
      for (const dy of [17, 25]) {
        rect(c, color, center - cue, gap.y - dy - unit, cue * 2, unit);
        rect(c, color, center - cue * .67, gap.y - dy, cue * 1.34, unit);
        rect(c, color, center - unit, gap.y - dy + unit, unit * 2, unit);
      }
      c.globalAlpha = 1;
    }
    const step = 4 * unit;
    for (let bx = gap.left + unit; bx < gap.right - unit; bx += step) {
      rect(c, color, bx, gap.y, Math.min(2 * unit, gap.right - bx), focus ? unit : 1);
    }
    const pole = focus ? unit + 1 : unit;
    post(c, gap.left, gap.y, color, true, pole);
    post(c, gap.right, gap.y, color, false, pole);
  }

  const steer = state.actions.steer ?? 0;
  const lean = state.flash > .45 ? -Math.sign(steer || state.lane || 1) : steer;
  if (!reduced && state.x > 1) {
    // Analytic short wake from direction and distance; refreshing the art cannot change the race.
    for (let i = 0; i < 12; i += 1) {
      const wave = (state.x * 3.1 + i * 2.9) % 30;
      const dx = (i % 2 ? 1 : -1) * (4 + wave * 0.22) - steer * wave * 0.42;
      rect(c, i % 3 ? '#fcffff' : '#92c3d8', x + dx * unit * .5, y - unit * 7 - wave, unit * (i % 3 + 1), unit);
    }
  }
  rect(c, '#a6ccd9', x - 5 * unit + 2, y - 4 * unit + 2, 10 * unit, 11 * unit);
  for (const foot of [-1, 1]) {
    const sx = x + (foot * 3 + lean * 2) * unit;
    rect(c, INK, sx - unit, y + unit * 3, 2 * unit, unit * 7);
    rect(c, '#2a98b3', sx, y + unit * 5, unit, unit * 4);
    rect(c, '#f3fbff', sx, y + unit * 9, unit, unit);
  }
  sprite(c, SKIER, SUIT, x - 9 * unit, y - 8 * unit, unit, -lean);

  const lastGate = [...state.gates].reverse().find((g) => g.status !== 'pending');
  if (lastGate && state.x - lastGate.d < 8) {
    const passed = lastGate.status === 'clean';
    const fx = Math.max(34, Math.min(w - 34, x + (x > w * .5 ? -7 : 7) * unit));
    const fy = y - 12 * unit;
    if (passed) {
      rect(c, '#146455', fx - 8, fy - 8, 16, 16);
      rect(c, '#fff', fx - 5, fy, 3, 4);
      rect(c, '#fff', fx - 2, fy + 3, 3, 3);
      rect(c, '#fff', fx + 1, fy - 3, 3, 7);
    } else {
      rect(c, '#8e284b', fx - 8, fy - 8, 16, 16);
      for (let i = -2; i < 2; i += 1) {
        rect(c, '#fff', fx + i * 2, fy + i * 2, 2, 2);
        rect(c, '#fff', fx + i * 2, fy - i * 2 - 2, 2, 2);
      }
    }
  }
  rect(c, INK, w * .23, 7, w * .54, 6);
  rect(c, '#f4be4d', w * .23 + 1, 8, Math.max(0, (w * .54 - 2) * state.x / course), 4);
  if (state.done) tag(c, 'FINISH', w / 2, 30, '#146455');
  else if (next) tag(c, `${ready ? 'HOLD' : 'CARVE'} ${next.side < 0 ? 'LEFT' : 'RIGHT'}`, w / 2, 30, ready ? '#146455' : INK);
  c.restore();
}

function clampTo(value, min, max) {
  return Math.min(max, Math.max(min, value));
}
