import { mk, done, slab, furn } from './interiors-kit.js';
import { ramp } from './buildings-kit.js';

const linen = '#fff3d9', white = '#fffdf3', gold = '#db9c57', ink = '#3a3337';

// Residents lie horizontally in the people sheet, so pillows go at the end nearest
// the outside wall. Each member of the household has a different patchwork quilt.
function bed(b, plan, pal) {
  const S = mk(b.w, b.d, 0.48, 2), { P, w, d, oy } = S;
  const X = i => plan.mirror ? w - i : 1 + i;
  const cover = ramp([pal.accent, pal.trim, '#b36950', '#64988d', '#8770a0'][b.variant % 5]);
  const wood = ramp(pal.wood);
  slab(S, wood); P.rect(2, oy, w - 2, d - 1, linen);
  const pillow = Math.floor(w * 0.23);
  for (let i = 0; i < w; i++) {
    const x = X(i);
    if (i < 2) {
      P.vline(x, oy - 2, d + 4, wood[i ? 1 : 3]);
      P.set(x, oy - 2, gold); continue;
    }
    if (i < pillow + 2) {
      P.vline(x, oy + 2, d - 5, i === pillow + 1 ? '#ccbeb1' : white);
      P.set(x, oy + d - 3, '#cdc1ad'); continue;
    }
    if (i < pillow + 5) { P.vline(x, oy, d, i === pillow + 2 ? '#dbd3c5' : white); continue; }
    for (let j = 0; j < d; j++) {
      const ix = (i + b.variant) % 6, iy = j % 6;
      const tile = ((i + b.variant) / 6 | 0) + (j / 6 | 0);
      const c = ix === 0 || iy === 0 ? 1 : (tile & 1) + 2;
      P.set(x, oy + j, (ix === 3 && iy === 3) ? linen : cover[c]);
    }
    P.vline(x, oy + d, 3, cover[i % 6 ? 1 : 0]);
    if (i > w - 6) P.vline(x, oy, d, i === w - 4 ? linen : cover[1]);
  }
  return done(S);
}

// A glazed cubicle. Keep the frosted section as a separately sorted front piece
// so the controller can add shower steam without repainting the whole unit.
function shower(b, pal, front) {
  const S = mk(b.w, b.d, 0.1, 24), { P, w, d, oy } = S;
  const trim = ramp(pal.trim), steel = '#55717a';
  if (!front) {
    slab(S, ramp('#e4ede4'));
    P.rect(2, oy + 1, w - 2, d - 2, '#99b7b5');
    for (let x = 4; x < w; x += 4) P.vline(x, oy + 2, d - 4, '#c2d9d0');
    P.rect(w - 5, oy + 2, 3, 3, steel); P.set(w - 4, oy + 3, ink);
    // Mixer, hot/cold taps, bent brass pipe and shower rose.
    P.vline(3, 3, 21, steel); P.vline(4, 3, 20, white); P.hline(3, 2, 8, steel);
    P.hline(4, 3, 6, '#c3d4d2'); P.vline(10, 3, 3, steel);
    P.hline(8, 5, 5, steel); P.hline(7, 6, 7, '#859697'); P.hline(8, 7, 5, '#c2e1de');
    P.rect(2, 18, 6, 2, '#cad3cf'); P.set(2, 18, '#af463d'); P.set(7, 18, '#417b9a');
    for (let i = 0; i < 2; i++) P.rect(w - 6 + 3 * i, oy - 4, 2, 4, i ? gold : pal.trim);
  } else {
    const y = oy + d - 20;
    P.rect(1, y, w, 19, steel); P.rect(2, y + 1, w - 2, 17, '#bcd6ce');
    const half = w >> 1;
    for (let x = 2; x < w; x++) {
      P.vline(x, y + 3, 12, x % 3 ? '#89b4b2' : '#a1c3be');
      P.set(x, y + 4 + x % 6, '#d1e7df');
    }
    P.hline(2, y + 15, w - 2, trim[1]); P.hline(2, y + 17, w - 2, trim[3]);
    P.vline(half, y, 19, steel); P.vline(half + 1, y + 1, 17, white);
    P.vline(half + 3, y + 7, 5, gold); P.vline(half + 4, y + 8, 3, linen);
  }
  return done(S);
}

function worktop(b, pal) {
  const S = mk(b.w, b.d, 0.9, 7), { P, w, d, oy } = S;
  const C = ramp(pal.trim);
  slab(S, C); P.rect(1, oy, w, d, '#e7d5b1'); P.hline(1, oy, w, linen);
  for (let i = 2; i < w - 6; i += 10) {
    P.rect(i, oy + d + 2, Math.min(9, w - i), 7, C[1]);
    P.rect(i + 1, oy + d + 3, Math.min(7, w - i - 1), 5, C[2]);
    P.hline(i + 3, oy + d + 3, 3, gold);
  }
  const bowl = Math.min(14, w - 4);
  P.rect(3, oy + 2, bowl, d - 4, '#829397'); P.rect(4, oy + 3, bowl - 2, d - 6, '#aec7c7');
  P.hline(5, oy + 4, 5, '#daf3ef'); P.vline(7, oy - 3, 6, '#696d72');
  P.hline(7, oy - 3, 4, '#b3b9bb'); P.vline(11, oy - 3, 4, '#696d72');
  if (w > 27) {
    P.rect(w - 9, oy, 6, 8, pal.accent); P.hline(w - 9, oy, 6, ink); P.hline(w - 10, oy + 7, 8, ink);
    P.rect(w - 3, oy + 2, 3, 4, ink); P.set(w - 2, oy + 3, linen);
    for (let i = 17; i < w - 13; i += 3) P.vline(i, oy + 3, d - 6, '#c6ae89');
  }
  return done(S);
}

function washer(b) {
  const S = mk(b.w, b.d, 0.95, 3), { P, w, d, oy } = S, y = oy + d;
  slab(S, ramp('#e1e0cf')); P.hline(2, y + 2, w - 2, '#a1a8a7');
  P.hline(2, y + 1, 4, '#596472'); P.set(w - 1, y + 1, '#426c4e');
  P.rect(3, y + 4, w - 4, 6, '#637480'); P.rect(4, y + 5, w - 6, 4, '#324756');
  P.hline(5, y + 5, 3, '#a8cecf');
  for (let i = 0; i < 3; i++) P.rect(3 + i % 2, oy + 3 - 2 * i, w - 5, 2, [gold, linen, '#6fa9a4'][i]);
  return done(S);
}

function loftDetails(b,pal) {
  const S=mk(b.w,b.d,b.kind==='basket' ? .55 : .39,4),{P,w,d,oy:y}=S;
  if(b.kind==='coffee'){
    slab(S,ramp(pal.wood));
    // Tea, a remote and an open paperback.
    P.rect(3,y+2,4,4,linen); P.hline(4,y+3,2,ink); P.set(7,y+4,linen);
    P.rect(w-5,y+1,3,7,ink); P.set(w-4,y+2,'#ee7654');
    P.rect(3,y+d-9,12,8,pal.trim); P.rect(4,y+d-9,10,7,linen);
    P.vline(9,y+d-9,7,'#ba9676');
    for(const x of [5,10]) for(let i=0;i<3;i++)P.hline(x,y+d-8+i*2,3,'#9f9888');
  }else if(b.kind==='basket'){
    slab(S,ramp('#c68449'));
    for(let j=0;j<7;j++)for(let x=2+j%2;x<w;x+=2)P.set(x,y+d+j,gold);
    for(const [x,c] of [[2,pal.trim],[5,linen],[8,pal.accent]])P.rect(x,y-x%3,5,7,c);
    P.hline(1,y+d-2,w,gold);
  }else{
    for(const [i,c] of [pal.trim,gold,pal.accent].entries()){
      const j=y+d-3*i,x=1+i%2;
      P.rect(x,j,w-1,7,c);P.hline(x+1,j+5,w-3,linen);
      P.vline(x+1,j,4,ink);
    }
  }
  return done(S);
}

export function dwellingPiece(b, plan, pal) {
  const { w, d, kind, variant } = b;
  const { wood, trim, accent } = pal;
  const make = (k, o) => furn(k, w, d, { col: wood, seed: plan.seed, ...o });
  switch (kind) {
    case 'coffee': case 'basket': case 'stack': return loftDetails(b,pal);
    case 'tv': return {...make(kind),G:null};
    case 'bed': return bed(b, plan, pal);
    case 'shower': return shower(b, pal, false);
    case 'screen': return shower(b, pal, true);
    case 'worktop': return worktop(b, pal);
    case 'laundry': return washer(b);
    case 'sideboard': return make('counter', { col: trim, top: wood, deco: 'kettle' });
    case 'pantry': return make('shelf', { h: 1.32 });
    case 'island': return make('counter', { col: trim, top: '#ac8d64', deco: 'loaves' });
    case 'chair': return make(kind, { col: trim, dir: !variant ? plan.north ? 'down' : 'up' : (variant > 0) !== plan.mirror ? 'left' : 'right' });
    case 'sofa': return make(kind, { col: accent, cush: accent, cushion: linen, dir: plan.mirror ? 'left' : 'right' });
    case 'reading': return make('armchair', { col: trim, cush: trim, cushion: gold });
    case 'table': return make(kind, { cloth: plan.seed % 3 ? wood : trim, room: 'home', setting: plan.seed });
    case 'desk': return make(kind, { deco: plan.seed % 3 ? 'computer' : 'papers' });
    case 'books': return make(kind, { h: 1.24 });
    case 'cabinet': return make(kind, { h: 0.81, deco: false });
    case 'fridge': return make(kind, { col: '#dce6d9', h: 1.53 });
    case 'wardrobe': return make(kind, { h: 1.62 });
    default: return make(kind);
  }
}
