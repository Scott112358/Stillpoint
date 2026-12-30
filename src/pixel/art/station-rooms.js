import { text, ramp } from './buildings-kit.js';
import { mk, slab, done } from './interiors-kit.js';

const ink = '#172b42', light = '#fff2cb', trim = '#f7c05f';
const shades = ['#ba3346','#cb8525','#2369ae','#22916f','#74468c'];

// Separate numbered doors, handle plates, louvres and steel returns.
function lockerBank(wm, dm, {group}) {
  const s = mk(wm, dm, 1.95), { P, w, d, h, ox: x, oy: y } = s;
  slab(s, ramp('#638396'));
  const top = y + d, cols = 5;
  P.rect(x, top, w, h, ink);
  for (let i = 0; i < cols; i++) {
    const u = x + Math.round(i*w/cols) + 1, a = Math.round((i+1)*w/cols) + x - u;
    P.rect(u, top+1, a, h-3, i%2 ? '#326490' : '#3878a4');
    P.hline(u, top+1, a, '#7fbacc');
    P.vline(u, top+1, h-3, '#75acc6');
    for (const j of [0,2]) P.hline(u+4, top+h-6-j, a-8, ink);
    const id = String(group*cols + i + 1).padStart(2,'0');
    text(P, u+Math.floor(a/2)-4, top+4, id, light);
    P.rect(u+a-5, top+10, 4, 5, ink);
    P.rect(u+a-5, top+10, 2, 3, trim);
  }
  return done(s);
}

function suitcase(wm, dm, {colour}) {
  const s = mk(wm,dm,.95,4), { P, w, d, h, ox: x, oy: y } = s;
  const v = y + d, col = ramp(shades[colour] || shades[0]);
  slab(s, col);
  for (const a of [3,w-6]) {
    P.rect(x+a, y, 3, d+h-1, col[0]);
    P.rect(x+a, v+1, 3, 3, trim);
    P.rect(x+a, v+h-2, 3, 2, ink);
  }
  const mid = x + Math.round(w/2);
  P.rect(mid-4,y-3,8,2,ink);
  for (const u of [-4,2]) P.rect(mid+u,y-1,2,4,ink);
  P.hline(x, y+5, w, ink);
  P.rect(mid-2, y+8, 6, 7, light); P.hline(mid-1,y+11,4,ink);
  P.rect(mid-2, v+2, 4, 3, trim);
  return done(s);
}

// A sorting frame with a row of pigeonholes above taped, labelled packets.
function mailRack(wm, dm, {group}) {
  const s = mk(wm, dm, 1.95), { P, w, d, h, ox: x, oy: y } = s;
  slab(s, ramp('#8f5942'));
  const v = y + d;
  P.rect(x, v, w, h, '#532f2a');
  for (let u = x+1, j = 0; u < x+w-11; u+=12, j++) {
    P.rect(u, v+1, 11, 8, ink);
    if ((group+j)%5 !== 0) {
      P.rect(u+1, v+3, 9, 6, (group+j)%3 ? light : '#f1b975');
      for (let k=0;k<4;k++) {
        P.set(u+1+k,v+3+k,'#b28465'); P.set(u+9-k,v+3+k,'#b28465');
      }
    }
  }
  P.rect(x, v+9, w, 2, '#b44435'); P.hline(x,v+9,w,'#fc9c67');
  for (let u=x+2, i=group; u < x+w-10; i++) {
    const width = Math.min(x+w-1-u, 11 + i%3*5), a = 9-i%2*2;
    const t = v+h-a-2;
    P.rect(u,t,width,a,i%2 ? '#d89558' : '#be8050');
    P.hline(u,t,width,'#f8c177'); P.rect(u+3,t,2,a,'#f8ce94');
    P.rect(u+width-6,t+2,5,4,light); P.hline(u+width-5,t+3,3,ink);
    u+=width+2;
  }
  P.hline(x,v+h-2,w,'#c4593c');
  return done(s);
}

export const railwayFixtures = {lockerBank, suitcase, mailRack};
