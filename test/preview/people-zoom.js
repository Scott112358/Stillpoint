import { makeLook } from '../../src/npc/look.js';
import { JOBS } from '../../src/npc/jobs.js';
import { rng as prng } from '../../src/pixel/art/palette.js';
import { paintPerson } from '../../src/pixel/art/people.js';
function R(seed) { const r = prng(seed); r.range = (a, b) => a + r() * (b - a); r.fork = (n) => R(seed * 31 + n); return r; }
const jobKeys = Object.keys(JOBS).filter((k) => JOBS[k].outfit);
const wrap = document.createElement('div'); wrap.style.cssText = 'display:flex;flex-wrap:wrap;gap:8px;padding:6px'; document.body.appendChild(wrap);
for (let i = 0; i < 6; i++) {
  const r = R(1000 + i * 7), jk = jobKeys[(i * 3) % jobKeys.length], job = JOBS[jk];
  const age = Math.floor(job.ages[0] + r() * (job.ages[1] - job.ages[0]));
  const s = paintPerson(makeLook(r, { age, sex: i % 2 ? 'f' : 'm', outfit: job.outfit, jobKey: jk }));
  const row = document.createElement('div'); row.style.cssText = 'display:flex;background:#222';
  for (const d of ['down', 'up', 'left', 'right']) for (const fi of [s.anims.idle[d][0], s.anims.walk[d][0]]) {
    const c = document.createElement('canvas'); c.width = s.fw; c.height = s.fh; c.style.width = s.fw * 7 + "px";
    const g = c.getContext('2d'); g.fillStyle = '#7f9a5c'; g.fillRect(0, 0, 32, 42); const f = s.frames[fi]; g.drawImage(s.canvas, f.x, f.y, f.w, f.h, 0, 0, f.w, f.h); row.appendChild(c);
  }
  wrap.appendChild(row);
}
window.__done = true;
