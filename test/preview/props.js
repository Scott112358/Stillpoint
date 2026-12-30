// Contact sheet for props. node test/preview.cjs test/preview/props.js props 1600 1100
import { PROP_PAINTERS as P } from '../../src/pixel/art/props.js';
const t0 = performance.now();
const root = document.body; root.style.background = '#8a8f86';
const row = (label) => { const d = document.createElement('div'); d.style.cssText = 'display:flex;align-items:flex-end;gap:14px;margin:8px;flex-wrap:wrap'; const l = document.createElement('div'); l.textContent = label; l.style.cssText = 'width:100%;color:#fff;font:11px monospace'; d.appendChild(l); root.appendChild(d); return d; };
const show = (parent, sp, frame = 0, scale = 2, glow = false) => { const f = sp.frames ? sp.frames[frame] : { x: 0, y: 0, w: sp.w, h: sp.h }; const c = document.createElement('canvas'); c.width = f.w; c.height = f.h; const g = c.getContext('2d'); g.drawImage(sp.canvas, f.x, f.y, f.w, f.h, 0, 0, f.w, f.h); if (glow && sp.glow) { g.globalCompositeOperation = 'lighter'; g.drawImage(sp.glow, f.x, f.y, f.w, f.h, 0, 0, f.w, f.h); } c.style.width = f.w * scale + 'px'; c.style.background = glow ? '#1c2233' : 'transparent'; parent.appendChild(c); };
let r = row('lamps (heritage, prom, park, modern s/n) day + night');
for (const o of [{ style: 'heritage' }, { style: 'prom' }, { style: 'park' }, { style: 'modern', rot: 0 }, { style: 'modern', rot: Math.PI }]) { show(r, P.lamp(o), 0, 2); show(r, P.lamp(o), 0, 2, true); }
r = row('benches s n e w, bin, bollards, phone, post, bus sign');
for (const rot of [0, Math.PI, Math.PI / 2, -Math.PI / 2]) show(r, P.bench({ rot }), 0, 3);
show(r, P.bin(), 0, 3); show(r, P.bollard(), 0, 3); show(r, P.bollard({ style: 'white' }), 0, 3); show(r, P.phone_box(), 0, 3); show(r, P.post_box(), 0, 3); show(r, P.bus_sign(), 0, 3);
r = row('traffic light frames + glow, belisha lit/dim, rack, bikes');
for (let f = 0; f < 5; f++) show(r, P.traffic_light(), f, 3, true);
show(r, P.belisha(), 0, 3, true); show(r, P.belisha(), 1, 3, true); show(r, P.bike_rack(), 0, 3); show(r, P.bike({ color: '#c8202a' }), 0, 3); show(r, P.bike({ facing: 'w' }), 0, 3);
r = row('bus shelters s n e w');
for (const rot of [0, Math.PI, Math.PI / 2, -Math.PI / 2]) show(r, P.bus_shelter({ rot }), 0, 2, true);
r = row('railings, fences, signs, a-board, cafe tables');
show(r, P.railing_h({ style: 'park' }), 0, 3); show(r, P.railing_h({ style: 'park', post: true }), 0, 3); show(r, P.railing_h({ style: 'prom', post: true }), 0, 3); show(r, P.railing_v({ style: 'prom' }), 0, 3); show(r, P.fence_h({}), 0, 3); show(r, P.fence_h({ style: 'timber' }), 0, 3); show(r, P.fence_v({}), 0, 3);
show(r, P.street_sign({ name: 'High St' }), 0, 3); show(r, P.signpost(), 0, 3); show(r, P.a_board({ seed: 1 }), 0, 3); show(r, P.cafe_table({}), 0, 2); show(r, P.cafe_table({ color: '#c8202a' }), 0, 2); show(r, P.cafe_table_bare(), 0, 2);
r = row('beach huts');
for (let i = 0; i < 8; i++) show(r, P.beach_hut({ i }), 0, 1.5);
r = row('boats, pots, buoys, deckchairs, tubs, planter');
show(r, P.boat({}), 0, 2); show(r, P.boat({ color: '#c2593b', facing: 'w' }), 0, 2); show(r, P.boat({ kind: 'fishing', color: '#1f3a5f' }), 0, 2); show(r, P.lobster_pot({}), 0, 3); for (const c of ['#c8202a', '#f2b632', '#2a7f86']) show(r, P.buoy({ color: c }), 0, 3); for (let i = 0; i < 4; i++) show(r, P.deckchair({ i }), 0, 3); show(r, P.tub({}), 0, 3); show(r, P.planter_box(), 0, 2);
r = row('ice cream cart/kiosk, market stalls');
show(r, P.ice_cream_cart({}), 0, 2); show(r, P.ice_cream_kiosk(), 0, 2, true); for (let i = 0; i < 3; i++) show(r, P.market_stall({ color: ['#c8202a', '#2a7f86', '#e3b23c'][i], variant: i }), 0, 2);
r = row('bunting h/v, festoon h/v (night)');
show(r, P.bunting({ len: 128 }), 1, 2); show(r, P.bunting({ len: 80, orient: 'v' }), 1, 2); show(r, P.festoon({ len: 128 }), 1, 2, true); show(r, P.festoon({ len: 80, orient: 'v' }), 1, 2, true);
const t = document.createElement('div'); t.textContent = 'paint ms ' + Math.round(performance.now() - t0); t.style.color = '#fff'; root.appendChild(t);
window.__done = true;
