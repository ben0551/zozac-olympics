// Coast Track: original pixel-grid venue and hand-keyed poses for the two races.
const INK = '#18293f', CREAM = '#fff2cf', SUN = '#ffd668', RED = '#f07458';
const modulo = (n, length) => ((n % length) + length) % length;
const box = (c, color, x, y, w, h) => {
  c.fillStyle = color;
  c.fillRect(Math.round(x), Math.round(y), Math.max(1, Math.round(w)), Math.max(1, Math.round(h)));
};
const unit = ({w,h}) => Math.max(2, Math.min(4, Math.floor(Math.min(w / 101, h / 78))));

export function coastTrack(c, view, finish, eventName) {
  const {w,h,groundY:g,camX,ppm,reduced} = view;
  const p = unit(view);
  const rear = Math.round(g - h * .085), roof = Math.round(g - h * .27);
  const slow = reduced ? 0 : Math.round(camX * ppm * .08);
  box(c, '#82c5ce', 0, 0, w, rear);
  box(c, '#a6d6cd', 0, rear * .47, w, rear * .53);
  for (const [dx,dy,ww] of [[3,0,12],[1,1,16],[0,2,18],[0,3,18],[1,4,16],[3,5,12]]) {
    box(c, '#ffe1a0', w * .82 + (dx - 9) * p, h * .08 + dy * p * 2, ww * p, p * 2);
  }
  const tile = 94 * p;
  for (let x = -modulo(slow,tile) - tile; x < w + tile; x += tile) {
    for (let i=0;i<20;i++) {
      const height = (7 + Math.round(6 * Math.sin(i * .59) + 3 * Math.sin(i * 1.04))) * p;
      box(c, '#7399a4', x+i*5*p, roof-height, 5*p, height+4);
    }
    box(c, '#d5e6c8', x+35*p, roof*.51, 19*p, p);
    box(c, '#d5e6c8', x+40*p, roof*.51-p, 10*p, p);
    box(c, '#c4dfcc', x+73*p, roof*.32, 12*p, p);
  }
  const section = 44*p;
  const offset = reduced ? 0 : Math.round(camX * ppm * .26);
  box(c, '#325766', 0, roof, w, rear - roof + p);
  for (let x = -modulo(offset,section)-section; x < w; x += section) {
    box(c, '#b0c5ac', x, roof, 41*p, p);
    box(c, '#537c80', x+2*p, roof+p, 37*p, 2*p);
    const colors = ['#729696','#c6b897','#8eb1a5','#8d9eab','#b27f70'];
    const rows = Math.max(2, Math.floor((rear - roof - 5*p) / (3*p)));
    for (let r=0;r<rows;r++) {
      for (let j=0;j<10;j++) {
        if ((j*3+r*2) % 7 === 0) continue;
        const y=roof+(4+r*3)*p, a=x+(2+j*4+(r%2))*p;
        box(c, colors[(j*7+r*3)%colors.length], a, y, p*2, p);
      }
    }
    box(c, '#668a89', x+41*p, roof+2*p, 2*p, rear-roof-2*p);
  }
  box(c, '#274453', 0, rear-p, w, p*3);
  box(c, '#72917b', 0, rear+p*2, w, g-rear-p*2);
  box(c, '#bccba1', 0, g-p*3, w, p);
  box(c, '#e5d5aa', 0, g-p, w, p);
  box(c, '#a95046', 0, g, w, h-g);
  for (const [frac,color] of [[.18,'#bb604c'],[.49,'#aa534a'],[.76,'#914946']]) {
    const y=g+(h-g)*frac;
    box(c, '#deb792', 0, y, w, p*.65);
    box(c, color, 0, y+p, w, (h-g)*.35);
  }
  // Distance marks run with the lane, unlike the distant grandstand.
  for (let m=Math.max(0,Math.floor(camX/5)*5); m<=finish && (m-camX)*ppm<w+10; m+=5) {
    const x=(m-camX)*ppm, y=g+(h-g)*.37;
    box(c, m%10===0 ? '#e7b68d' : '#cb8a6c', x, y, p, p*(m%10===0 ? 3 : 1));
    if (m % 10 === 0 && m !== 0 && m !== finish && (h-g) >= 69) {
      c.fillStyle = CREAM; c.font='700 10px system-ui'; c.textAlign='center'; c.textBaseline='top';
      c.fillText(String(m),Math.round(x),Math.round(y+4*p));
    }
  }
  for (const m of [0,finish]) {
    const x = Math.round((m-camX)*ppm);
    if (x < -40 || x > w+40) continue;
    for (let i=0;i<Math.ceil((h-g)/(2*p));i++) {
      box(c,i%2?INK:CREAM,x-p,g+i*2*p,p,p*2);
      box(c,i%2?CREAM:INK,x,g+i*2*p,p,p*2);
    }
    if (m && x > 26 && x < w-26) label(c,'FINISH',x,g-p*21,'dark',10);
  }

  if (h >= 260) {
    const x = p*5, y = h*.085;
    box(c, '#426977', x, y, p*8, p);
    c.fillStyle='#244753'; c.textAlign='left'; c.textBaseline='top';
    c.font=`800 ${p*4+1}px system-ui`; c.fillText('COAST TRACK',x,Math.round(y+p*3));
    c.font=`750 ${Math.max(10,p*3)}px system-ui`; c.fillText(eventName,x,Math.round(y+p*8+2));
  }
}

// Far leg, near leg, far arm, near arm, then torso centreline and head centre.
const POSES = {
  run: [
    [[-1,-11,-5,-6,-10,-4],[0,-11,5,-7,7,-1],[2,-19,7,-16,10,-19],[2,-19,-3,-16,-5,-12],[0,-11,3,-21,5,-25]],
    [[0,-11,2,-6,-2,-3],[0,-11,3,-6,0,0],[2,-19,-2,-16,-3,-12],[2,-19,6,-15,8,-17],[0,-11,3,-21,5,-25]],
    [[0,-11,5,-8,8,-1],[0,-11,-5,-7,-10,-4],[2,-19,7,-17,10,-19],[2,-19,-3,-17,-6,-14],[0,-11,3,-21,5,-25]],
    [[0,-11,3,-7,0,-2],[0,-11,-4,-7,-3,-1],[2,-19,-2,-16,-3,-12],[2,-19,7,-16,11,-18],[0,-11,3,-21,5,-25]],
  ],
  jump: [[-1,-10,-5,-6,-9,-9],[0,-10,6,-10,12,-10],[4,-17,5,-13,-1,-13],[4,-17,9,-15,12,-17],[0,-10,5,-19,8,-23]],
  land: [[-1,-9,-6,-5,-8,-1],[0,-9,5,-6,4,0],[4,-15,1,-11,-1,-9],[4,-15,9,-12,12,-15],[0,-9,5,-18,8,-22]],
  stumble: [[0,-8,-5,-5,-7,-2],[0,-8,6,-6,9,-1],[6,-13,11,-12,13,-9],[6,-13,10,-9,14,-10],[0,-8,8,-16,11,-18]],
  ready: [[-6,-8,-10,-5,-12,-1],[-6,-8,-1,-5,-5,-1],[0,-8,4,-5,6,-1],[0,-8,5,-6,7,-1],[-6,-8,1,-10,5,-13]],
  launch: [[0,-10,-5,-5,-11,-2],[0,-10,6,-9,7,-3],[5,-15,8,-13,11,-15],[5,-15,-1,-13,-4,-10],[0,-10,6,-18,9,-22]],
};

export function coastRunner(c, view, state, pose) {
  const p = unit(view), x=Math.round((state.x-view.camX)*view.ppm), y=Math.round(view.groundY);
  const lift = Math.round((state.height ?? 0)*15*p);
  const [farLeg,nearLeg,farArm,nearArm,body] = pose==='run'
    ? POSES.run[Math.floor(state.x*1.22)%4] : POSES[pose];
  box(c, '#834641', x-9*p, y+2*p, 18*p, p*2);
  if (pose==='ready') {
    box(c,'#274453',x-15*p,y-2*p,4*p,2*p);
    box(c,'#8b9d96',x-16*p,y,17*p,p);
  }
  const rect = (color,a,b,w,h) => box(c,color,x+a*p,y-lift+b*p,w*p,h*p);
  // Integer-grid strokes; round knees and elbows by joining stamped squares.
  function stroke(path, width, color) {
    for (let i=2;i<path.length;i+=2) {
      const ax=path[i-2], ay=path[i-1], bx=path[i], by=path[i+1];
      const n=Math.max(Math.abs(ax-bx),Math.abs(ay-by),1);
      for (let j=0;j<=n;j++) {
        rect(color,Math.round(ax+(bx-ax)*j/n)-Math.floor(width/2),Math.round(ay+(by-ay)*j/n)-Math.floor(width/2),width,width);
      }
    }
  }
  function limb(path, width, color) {
    stroke(path,width+2,INK); stroke(path,width,color);
  }
  function leg(path, far) {
    limb(path,3,far?'#b4775c':'#f3bb85');
    stroke(path.slice(0,4),4,far?'#264858':'#327065');
    rect(INK,path[4]-2,path[5]-1,6,3);
    rect(far?'#bdbea3':CREAM,path[4]-1,path[5]-1,4,1);
  }
  leg(farLeg,true);
  limb(farArm,2,'#a46856');
  leg(nearLeg,false);
  limb(body.slice(0,4),6,pose==='stumble'?RED:'#f8b94d');
  limb(nearArm,2,'#f3bb85');
  const hx=body[4],hy=body[5];
  rect(INK,hx-3,hy-3,7,7);
  rect('#a95441',hx-2,hy-2,5,5);
  rect('#fac28d',hx-1,hy,5,3);
  rect('#f0d26b',hx-3,hy-1,7,1);
  rect(INK,hx+2,hy,1,1);
  rect(CREAM,body[2]-1,body[3]-1,3,2);
  return {x,y,p};
}

function label(c, text, x,y,tone,size=13) {
  c.font=`900 ${size}px system-ui`;
  const width=Math.ceil(c.measureText(text).width)+20;
  box(c,INK,x-width/2-2,y-11,width+4,25);
  box(c, tone==='hot'?SUN:tone==='hit'?'#a3e0ae':tone==='miss'?'#f68c72':'#274453',x-width/2,y-9,width,21);
  c.fillStyle=tone==='dark'?CREAM:INK;
  c.textAlign='center'; c.textBaseline='middle'; c.fillText(text,Math.round(x),Math.round(y+1));
}

export function hurdleRail(c, view, hu, highlight) {
  const p=unit(view), x=Math.round((hu.d-view.camX)*view.ppm), y=Math.round(view.groundY);
  const hit=hu.status==='stumble', scrape=hu.status==='scraped';
  const top=y-(hit?3:scrape?7:10)*p;
  const bar=highlight?SUN:hit?RED:scrape?'#eabf70':hu.status==='clean'?'#a3c8a5':CREAM;
  box(c,'#81483f',x-3*p,y+2*p,p*12,p*2);
  box(c,INK,x-p,top-p,p*2,y-top+p);
  box(c,INK,x+p*5,top-p,p*2,y-top+p);
  box(c,INK,x-2*p,top-p,p*10,p*4);
  box(c,bar,x-p,top,p*8,p*2);
  box(c,bar,x,top+p*2,p,y-top-p);
  box(c,'#b9a990',x+p*5,top+p*2,p,y-top-p);
  for (let i=0;i<3;i++) box(c,hit?'#9f463d':'#7b554c',x+(i*2)*p,top+p,p,p);
}

export function trackCue(c, view, x, text, tone, progress = null, armed = false) {
  const {w,h,groundY:g} = view;
  const xSafe=Math.min(w-63,Math.max(63,x));
  const y=Math.round(g+(h-g)*.49);
  label(c,text,xSafe,y,tone);
  if (progress === null) return;
  const left=xSafe-35;
  box(c,INK,left-2,y+13,74,7);
  box(c,'#87716a',left,y+15,70,3);
  const filled=Math.round(progress*70);
  if (filled > 0) box(c,armed?SUN:CREAM,left,y+15,filled,3);
}

export function hurdleArrow(c, view, x, hot) {
  const p=unit(view), barTop=view.groundY-10*p;
  const color=hot?SUN:CREAM;
  box(c,INK,x-3*p,barTop-7*p,p*6,p*3);
  box(c,color,x-2*p,barTop-6*p,p*4,p);
  box(c,color,x-p,barTop-5*p,p*2,p);
  if(hot) box(c,color,x-p,barTop-8*p,p*2,p);
}
