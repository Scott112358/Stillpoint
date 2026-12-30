// Map pins: vector glyphs drawn on canvas (no emoji font needed), categories and colours shared by
// the minimap, the big map, the picker and the legend.
const INK = '#14181f';

export const CATS = {
  home: { c: '#e9c98f', g: 'house', label: 'Home' },
  cafe: { c: '#d99a62', g: 'cup', label: 'Cafés' },
  bakery: { c: '#e3b36e', g: 'bread', label: 'Bakery' },
  shop: { c: '#c9a46a', g: 'bag', label: 'Shops' },
  woods: { c:'#80dcad',g:'fir',label:'Woodland' },
  country: { c:'#b3d882',g:'sprout',label:'Countryside' },
  market: { c: '#8fb58a', g: 'stall', label: 'Market' },
  pub: { c: '#d7784b', g: 'pint', label: 'Pub' },
  bank: { c: '#9fb6cf', g: 'coin', label: 'Bank' },
  library: { c: '#a3c29a', g: 'book', label: 'Library' },
  bus: { c: '#cfe3ff', g: 'bus', label: 'Bus stop' },
  hospital: { c: '#e59aa8', g: 'cross', label: 'Hospital' },
  police: { c: '#7fa2e0', g: 'shield', label: 'Police' },
  civic: { c: '#a3c29a', g: 'clock', label: 'Civic' },
  tram: { c:'#f9b965',g:'train',label:'Tram stop' },
  station: { c: '#aab3bd', g: 'train', label: 'Station' },
  vet: { c: '#d9a0c0', g: 'paw', label: 'Vet' },
  gym: { c: '#c9b36a', g: 'dumb', label: 'Gym' },
  takeaway: { c: '#e6c25a', g: 'fries', label: 'Takeaway' },
  office: { c: '#9aa8bb', g: 'building', label: 'Offices' },
  school: { c: '#e0b86a', g: 'school', label: 'School' },
  church: { c: '#c8b7d6', g: 'steeple', label: 'Church' },
  fire: { c: '#e5675a', g: 'flame', label: 'Fire station' }, // PHONES (round 4)
  place: { c: '#c9b9a0', g: 'dot', label: 'Place' },
};

// Colour-blind-safe palette (Okabe-Ito based): same glyphs, fewer and better-separated hues, a lighter outline.
// {c: disc colour, i: glyph ink}. Toggled by map.js from ctx.settings 'colourblind'; the minimap follows via drawPin.
const OI = { y: ['#F0E442', INK], o: ['#E69F00', INK], v: ['#D55E00', '#fff'], p: ['#CC79A7', INK], b: ['#0072B2', '#fff'], s: ['#56B4E9', INK], g: ['#009E73', '#fff'], w: ['#f2f2f2', INK], k: ['#b8b8b8', INK] };
const CB_OF = { home: 'y', cafe: 'o', bakery: 'o', takeaway: 'o', pub: 'v', shop: 'p', market: 'p', country:'g', woods:'s', bank: 'b', office: 'b', library: 's', school: 's', civic: 's', church: 's', vet: 'g', gym: 'g', hospital: 'p', police: 'b', fire: 'v', bus: 'w', tram:'o', station: 'k', place: 'k' };
let cb = false, palV = 0;
export function setColourblind(on) { on = !!on; if (on === cb) return false; cb = on; palV++; return true; }
export const isColourblind = () => cb;
export const paletteVersion = () => palV;
// the quest you're following: a star, so it reads by shape as well as colour
export function drawStar(g, x, y, r, fill, ink) {
  g.beginPath();
  for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, R = i % 2 ? r * 0.46 : r; g[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * R, y + Math.sin(a) * R); }
  g.closePath(); g.fillStyle = fill; g.fill(); g.strokeStyle = ink; g.lineWidth = 1.8; g.stroke();
}
export const pal = () => (cb ? { quest: '#D55E00', questOn: '#ffffff', wp: '#F0E442', wpInk: '#2a2300', open: '#56B4E9', shut: '#E69F00', maybe: '#F0E442', ring: '#ffffff' } : { quest: '#c2593b', questOn: '#ffc93c', wp: '#e9c98f', wpInk: '#2a2113', open: '#8fd19e', shut: '#e0705f', maybe: '#e9c98f', ring: '#e9c98f' });
const look = (cat) => { const k = CATS[cat] || CATS.place; if (!cb) return { c: k.c, i: INK, g: k.g }; const o = OI[CB_OF[cat] || 'k']; return { c: o[0], i: o[1], g: k.g }; };

// Pick a category for an enterable ({id, type, icon}) or layout place.
export function catFor(e) {
  const id = String(e.id || ''), type = String(e.type || '');
  if (id === 'home' || type === 'home') return 'home';
  if (CATS[id]) return id;
  if (/cafe|coffee|tea/.test(id) || type === 'cafe') return 'cafe';
  if (/bakery|bread/.test(id)) return 'bakery';
  if (CATS[type]) return type;
  if (/market/.test(id)) return 'market';
  return type === 'shop' ? 'shop' : 'place';
}

function glyph(g, k, s, f) { // k = glyph name, s = half-size (px), drawn in INK around (0,0)
  g.save(); g.fillStyle = f || INK; g.strokeStyle = f || INK; g.lineWidth = Math.max(1, s * 0.22); g.lineCap = 'round'; g.lineJoin = 'round';
  const r = s;
  switch (k) {
    case 'fir':
      g.beginPath();g.moveTo(0,-r);g.lineTo(r*.8,r*.5);g.lineTo(-r*.8,r*.5);g.closePath();g.fill();
      g.fillRect(-r*.14,r*.4,r*.28,r*.55);break;
    case 'sprout':
      g.beginPath();g.moveTo(0,r*.9);g.lineTo(0,-r*.2);g.stroke();
      for(const d of [1,-1]){
        g.beginPath();g.ellipse(r*.42*d,r*(d>0?-.43:0),.57*r,.32*r,-d*.72,0,7);g.fill();
      }
      break;
    case 'house': g.beginPath(); g.moveTo(-r, -r * 0.05); g.lineTo(0, -r * 0.95); g.lineTo(r, -r * 0.05); g.lineTo(r * 0.72, -r * 0.05); g.lineTo(r * 0.72, r * 0.85); g.lineTo(-r * 0.72, r * 0.85); g.lineTo(-r * 0.72, -r * 0.05); g.closePath(); g.fill(); g.globalCompositeOperation = 'destination-out'; g.fillRect(-r * 0.18, r * 0.25, r * 0.36, r * 0.6); break;
    case 'cup': g.beginPath(); g.moveTo(-r * 0.7, -r * 0.35); g.lineTo(r * 0.55, -r * 0.35); g.lineTo(r * 0.4, r * 0.65); g.lineTo(-r * 0.55, r * 0.65); g.closePath(); g.fill(); g.beginPath(); g.arc(r * 0.62, r * 0.05, r * 0.3, -1.3, 1.3); g.stroke(); g.beginPath(); g.moveTo(-r * 0.25, -r * 0.55); g.quadraticCurveTo(-r * 0.05, -r * 0.8, -r * 0.25, -r); g.stroke(); break;
    case 'bread': g.beginPath(); g.ellipse(0, r * 0.1, r * 0.9, r * 0.6, 0, 0, 7); g.fill(); g.strokeStyle = f ? f : '#e3b36e'; g.globalCompositeOperation = 'destination-out'; for (const x of [-0.4, 0, 0.4]) { g.beginPath(); g.moveTo((x - 0.1) * r, -r * 0.2); g.lineTo((x + 0.1) * r, r * 0.35); g.stroke(); } break;
    case 'bag': g.fillRect(-r * 0.75, -r * 0.2, r * 1.5, r * 1.05); g.beginPath(); g.arc(0, -r * 0.2, r * 0.42, Math.PI, 0); g.stroke(); break;
    case 'stall': g.beginPath(); g.moveTo(-r, -r * 0.1); g.lineTo(-r * 0.7, -r * 0.85); g.lineTo(r * 0.7, -r * 0.85); g.lineTo(r, -r * 0.1); g.closePath(); g.fill(); g.fillRect(-r * 0.8, r * 0.1, r * 0.2, r * 0.75); g.fillRect(r * 0.6, r * 0.1, r * 0.2, r * 0.75); g.fillRect(-r * 0.8, r * 0.1, r * 1.6, r * 0.15); break;
    case 'pint': g.beginPath(); g.moveTo(-r * 0.6, -r * 0.8); g.lineTo(r * 0.5, -r * 0.8); g.lineTo(r * 0.38, r * 0.85); g.lineTo(-r * 0.48, r * 0.85); g.closePath(); g.fill(); g.beginPath(); g.arc(r * 0.55, r * 0.05, r * 0.32, -1.2, 1.2); g.stroke(); g.globalCompositeOperation = 'destination-out'; g.fillRect(-r * 0.55, -r * 0.8, r * 1.05, r * 0.32); break;
    case 'coin': g.beginPath(); g.arc(0, 0, r * 0.95, 0, 7); g.fill(); g.globalCompositeOperation = 'destination-out'; g.font = `700 ${Math.round(r * 1.5)}px Georgia,serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('£', 0, r * 0.08); break;
    case 'book': g.beginPath(); g.moveTo(0, -r * 0.55); g.quadraticCurveTo(-r * 0.5, -r * 0.85, -r, -r * 0.6); g.lineTo(-r, r * 0.7); g.quadraticCurveTo(-r * 0.5, r * 0.45, 0, r * 0.75); g.quadraticCurveTo(r * 0.5, r * 0.45, r, r * 0.7); g.lineTo(r, -r * 0.6); g.quadraticCurveTo(r * 0.5, -r * 0.85, 0, -r * 0.55); g.fill(); break;
    case 'bus': g.beginPath(); g.roundRect(-r * 0.75, -r * 0.85, r * 1.5, r * 1.5, r * 0.28); g.fill(); g.globalCompositeOperation = 'destination-out'; g.fillRect(-r * 0.55, -r * 0.6, r * 1.1, r * 0.55); g.beginPath(); g.arc(-r * 0.38, r * 0.35, r * 0.14, 0, 7); g.arc(r * 0.38, r * 0.35, r * 0.14, 0, 7); g.fill(); g.globalCompositeOperation = 'source-over'; g.fillRect(-r * 0.6, r * 0.62, r * 0.32, r * 0.28); g.fillRect(r * 0.28, r * 0.62, r * 0.32, r * 0.28); break;
    case 'cross': g.fillRect(-r * 0.3, -r * 0.9, r * 0.6, r * 1.8); g.fillRect(-r * 0.9, -r * 0.3, r * 1.8, r * 0.6); break;
    case 'shield': g.beginPath(); g.moveTo(0, -r); g.lineTo(r * 0.8, -r * 0.6); g.lineTo(r * 0.7, r * 0.25); g.quadraticCurveTo(r * 0.4, r * 0.7, 0, r); g.quadraticCurveTo(-r * 0.4, r * 0.7, -r * 0.7, r * 0.25); g.lineTo(-r * 0.8, -r * 0.6); g.closePath(); g.fill(); break;
    case 'clock': g.beginPath(); g.arc(0, 0, r * 0.95, 0, 7); g.fill(); g.strokeStyle = '#fff'; g.globalCompositeOperation = 'destination-out'; g.beginPath(); g.moveTo(0, -r * 0.55); g.lineTo(0, 0); g.lineTo(r * 0.4, r * 0.25); g.stroke(); break;
    case 'train': g.beginPath(); g.roundRect(-r * 0.7, -r * 0.9, r * 1.4, r * 1.55, r * 0.3); g.fill(); g.globalCompositeOperation = 'destination-out'; g.fillRect(-r * 0.5, -r * 0.65, r, r * 0.55); g.beginPath(); g.arc(0, r * 0.35, r * 0.14, 0, 7); g.fill(); break;
    case 'paw': g.beginPath(); g.ellipse(0, r * 0.35, r * 0.55, r * 0.45, 0, 0, 7); g.fill(); for (const [x, y] of [[-0.7, -0.15], [-0.25, -0.6], [0.25, -0.6], [0.7, -0.15]]) { g.beginPath(); g.ellipse(x * r, y * r, r * 0.2, r * 0.28, 0, 0, 7); g.fill(); } break;
    case 'fries': g.beginPath(); g.moveTo(-r * 0.7, -r * 0.1); g.lineTo(r * 0.7, -r * 0.1); g.lineTo(r * 0.5, r * 0.9); g.lineTo(-r * 0.5, r * 0.9); g.closePath(); g.fill(); for (const x of [-0.5, -0.17, 0.17, 0.5]) g.fillRect((x - 0.1) * r, -r * (0.85 - Math.abs(x) * 0.5), r * 0.2, r * 0.8); break;
    case 'dumb': g.fillRect(-r * 0.85, -r * 0.5, r * 0.3, r); g.fillRect(r * 0.55, -r * 0.5, r * 0.3, r); g.fillRect(-r * 0.6, -r * 0.14, r * 1.2, r * 0.28); break;
    case 'school': g.beginPath(); g.moveTo(-r, -r * 0.1); g.lineTo(0, -r * 0.85); g.lineTo(r, -r * 0.1); g.closePath(); g.fill(); g.fillRect(-r * 0.75, -r * 0.1, r * 1.5, r * 0.95); g.globalCompositeOperation = 'destination-out'; g.fillRect(-r * 0.2, r * 0.25, r * 0.4, r * 0.6); g.fillRect(-r * 0.6, r * 0.05, r * 0.28, r * 0.3); g.fillRect(r * 0.32, r * 0.05, r * 0.28, r * 0.3); break;
    case 'steeple': g.beginPath(); g.moveTo(0, -r * 1.0); g.lineTo(r * 0.38, -r * 0.2); g.lineTo(r * 0.38, r * 0.85); g.lineTo(-r * 0.38, r * 0.85); g.lineTo(-r * 0.38, -r * 0.2); g.closePath(); g.fill(); g.fillRect(-r * 0.95, r * 0.25, r * 0.6, r * 0.6); g.fillRect(r * 0.35, r * 0.25, r * 0.6, r * 0.6); g.globalCompositeOperation = 'destination-out'; g.fillRect(-r * 0.12, r * 0.3, r * 0.24, r * 0.55); break;
    case 'building': g.fillRect(-r * 0.6, -r * 0.9, r * 1.2, r * 1.8); g.globalCompositeOperation = 'destination-out'; for (const y of [-0.55, -0.1, 0.35]) { g.fillRect(-r * 0.35, y * r, r * 0.25, r * 0.2); g.fillRect(r * 0.1, y * r, r * 0.25, r * 0.2); } break;
    case 'flame': g.beginPath(); g.moveTo(0, -r); g.bezierCurveTo(r * 0.9, -r * 0.2, r * 0.8, r * 0.9, 0, r * 0.9); g.bezierCurveTo(-r * 0.8, r * 0.9, -r * 0.9, -r * 0.1, -r * 0.25, -r * 0.45); g.quadraticCurveTo(-r * 0.15, 0, 0, -r); g.fill(); g.globalCompositeOperation = 'destination-out'; g.beginPath(); g.ellipse(0, r * 0.45, r * 0.28, r * 0.36, 0, 0, 7); g.fill(); break;
    default: g.beginPath(); g.arc(0, 0, r * 0.45, 0, 7); g.fill();
  }
  g.restore();
}

// A round pin: coloured disc, ink outline, glyph inside. Cached as a sprite per (category, size).
const sprites = new Map();
function sprite(cat, r) {
  const dpr = Math.min(2, window.devicePixelRatio || 1), key = `${cat}|${r}|${dpr}|${cb ? 1 : 0}`;
  let sp = sprites.get(key); if (sp) return sp;
  const k = look(cat), size = Math.ceil(r * 2 + 6), cv = document.createElement('canvas');
  cv.width = cv.height = Math.round(size * dpr);
  const g = cv.getContext('2d'); g.scale(dpr, dpr); g.translate(size / 2, size / 2);
  g.fillStyle = k.c; g.strokeStyle = cb ? '#0b0d10' : 'rgba(12,15,19,.92)'; g.lineWidth = Math.max(1.5, r * (cb ? 0.3 : 0.22));
  g.beginPath(); g.arc(0, 0, r, 0, 7); g.fill(); g.stroke();
  if (cb) { g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = 1; g.beginPath(); g.arc(0, 0, r - Math.max(1.5, r * 0.3) / 2 - 0.5, 0, 7); g.stroke(); }
  const layer = document.createElement('canvas'); layer.width = layer.height = Math.round(size * dpr); // glyph layer, so cut-outs show the disc
  const c = layer.getContext('2d'); c.scale(dpr, dpr); c.translate(size / 2, size / 2); glyph(c, k.g, r * (cb ? 0.68 : 0.62), k.i);
  g.drawImage(layer, -size / 2, -size / 2, size, size);
  sp = { cv, size }; sprites.set(key, sp); return sp;
}
export function drawPin(g, cat, x, y, r, { hot = false, dim = false } = {}) {
  const sp = sprite(cat, r);
  if (hot) { g.fillStyle = 'rgba(255,255,255,.3)'; g.beginPath(); g.arc(x, y, r + 5, 0, 7); g.fill(); }
  if (dim) g.globalAlpha = 0.5;
  g.drawImage(sp.cv, x - sp.size / 2, y - sp.size / 2, sp.size, sp.size);
  if (dim) g.globalAlpha = 1;
}

// Legend swatch: a tiny canvas with the pin drawn on it.
export function pinCanvas(cat, px = 22) {
  const dpr = Math.min(2, window.devicePixelRatio || 1); const c = document.createElement('canvas'); c.width = c.height = Math.round(px * dpr);
  const g = c.getContext('2d'); g.scale(dpr, dpr); drawPin(g, cat, px / 2, px / 2, px / 2 - 2); return c;
}

// The "you" marker: arrow, car or bus. Draws at the current origin, rotated by the caller; k scales it.
export function drawTram(g,ctx,project,rotation=0){
  const t=ctx.life?.train;
  if(!t||!Number.isFinite(t.x+t.z)||t.state==='away'||ctx.player?.riding?.kind==='train')return;
  const [x,y]=project(t.x,t.z);
  g.save();g.translate(x,y);g.rotate(Math.PI-(t.yaw??Math.PI/2)+rotation);
  drawMe(g,'train',.8);g.restore();
}
export function drawMe(g, kind, k = 1) {
  g.save(); g.scale(k, k); g.lineJoin = 'round';
  if(kind==='train'){
    g.fillStyle='#f8b557';g.strokeStyle='#142831';g.lineWidth=1.65;
    g.beginPath();g.roundRect(-5,-12,10,24,4);g.fill();g.stroke();
    g.fillStyle='#263946';g.fillRect(-3,-9,6,4);g.fillRect(-3,5,6,4);
    g.fillStyle='#fff2d7';g.fillRect(-3,-3,6,6);
  }else if (kind === 'bus') { g.fillStyle = '#c2593b'; g.strokeStyle = '#14181f'; g.lineWidth = 2; g.beginPath(); g.roundRect(-5.5, -13, 11, 26, 3); g.fill(); g.stroke(); g.fillStyle = '#f3ede2'; g.fillRect(-3.5, -10, 7, 4); }
  else if (kind === 'car') { g.fillStyle = '#e9c98f'; g.strokeStyle = '#14181f'; g.lineWidth = 2; g.beginPath(); g.roundRect(-4.5, -9, 9, 18, 3); g.fill(); g.stroke(); g.fillStyle = '#14181f'; g.fillRect(-3, -6, 6, 3.5); }
  else { g.fillStyle = '#e9c98f'; g.strokeStyle = '#2a2113'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, -9); g.lineTo(6.2, 7); g.lineTo(0, 3.2); g.lineTo(-6.2, 7); g.closePath(); g.stroke(); g.fill(); }
  g.restore();
}
