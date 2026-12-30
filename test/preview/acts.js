import { paintPlayerActs, paintSleeper } from '../../src/pixel/art/people-acts.js';
import { paintActProp } from '../../src/pixel/art/props-acts.js';
const w = document.createElement('div'); w.style.cssText = 'padding:6px;background:#a07850;display:flex;flex-wrap:wrap;gap:8px;align-items:flex-end'; document.body.appendChild(w);
const look = { body: 'male', skin: '#e4b48f', hair: 'short', hairColor: '#3a2a1f', top: 'jumper', topColor: '#8fa58a', coat: 'long', coatColor: '#b3322a', legs: 'trousers', legsColor: '#2b2f3a', shoes: 'boots', shoesColor: '#1d1d1f', accessory: 'scarf', accessoryColor: '#f3ede2', bag: 'satchel' };
const sc = 4; const put = (cv, sx, sy, sw, sh, label) => { const c = document.createElement('canvas'); c.width = sw; c.height = sh; c.style.width = sw * sc + 'px'; c.getContext('2d').drawImage(cv, sx, sy, sw, sh, 0, 0, sw, sh); const d = document.createElement('div'); d.style.cssText = 'display:flex;flex-direction:column;align-items:center'; d.appendChild(c); const t = document.createElement('span'); t.textContent = label; d.appendChild(t); w.appendChild(d); };
const s = paintPlayerActs(look);
for (const n in s.anims) for (const v of ['down', 'up']) for (const fi of s.anims[n][v] || []) { const f = s.frames[fi]; put(s.canvas, f.x, f.y, f.w, f.h, n + ' ' + v[0]); }
const sl = paintSleeper(look, '#3f7f8c'); put(sl.canvas, 0, 0, sl.w, sl.h, 'sleep');
for (const [k, o] of [['puff', { r: 2 }], ['puff', { r: 5 }], ['drop', {}], ['ring', { r: 5 }], ['pan', { food: 'eggs' }], ['pan', { food: 'sausages' }], ['zzz', {}], ['note', {}], ['coin', {}], ['stone', {}], ['bread', {}], ['heart', {}], ['sparkle', {}], ['card', {}], ['phonebox_front', {}], ['piano', {}], ['dartboard', {}], ['claw', {}], ['telescope', {}], ['rod', {}], ['gull', {}], ['hat', {}], ['candles', {}], ['flame', {}], ['rope', {}], ['board', {}], ['ice', {}], ['fish', { kind: 'mackerel' }], ['fish', { kind: 'crab' }], ['fish', { kind: 'boot' }]]) {
  const p = paintActProp(k, o); put(p.canvas, 0, 0, p.canvas.width, p.canvas.height, k);
}
window.__done = true;
