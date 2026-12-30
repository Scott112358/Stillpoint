// Preview: ~40 varied NPC looks (via makeLook) + the player, every direction and a few anims.
import { makeLook } from '../../src/npc/look.js';
import { JOBS } from '../../src/npc/jobs.js';
import { rng as prng } from '../../src/pixel/art/palette.js';
import { paintPerson, paintPlayer } from '../../src/pixel/art/people.js';
import { DEFAULT_LOOK, randomLook } from '../../src/player/appearance.js';

function R(seed) { const r = prng(seed); r.range = (a, b) => a + r() * (b - a); r.fork = (n) => R(seed * 31 + n); return r; }
const jobKeys = Object.keys(JOBS).filter((k) => JOBS[k].outfit);
const looks = [];
for (let i = 0; i < 44; i++) {
  const r = R(1000 + i * 7), jk = jobKeys[i % jobKeys.length], job = JOBS[jk];
  const age = job.ages ? Math.floor(job.ages[0] + r() * (job.ages[1] - job.ages[0])) : 30;
  const sex = r() < 0.5 ? 'f' : 'm';
  looks.push({ jk, look: makeLook(r, { age, sex, outfit: job.outfit, jobKey: jk }) });
}
const SC = +(new URLSearchParams(location.search).get('s') || 3);
const mode = (window.__mode || 'grid');
const t0 = performance.now();
const sheets = looks.map((l) => paintPerson(l.look, { lite: true }));
const ms = performance.now() - t0;
const info = document.createElement('div'); info.textContent = `paint ${looks.length} people: ${ms.toFixed(0)} ms (${(ms / looks.length).toFixed(1)} ms each)`; document.body.appendChild(info);

function cell(sheet, frame, scale) {
  const c = document.createElement('canvas'); c.width = sheet.fw; c.height = sheet.fh; c.style.width = sheet.fw * scale + 'px'; c.style.height = sheet.fh * scale + 'px';
  const g = c.getContext('2d'); g.fillStyle = '#7f9a5c'; g.fillRect(0, 0, c.width, c.height);
  const f = sheet.frames[frame]; g.drawImage(sheet.canvas, f.x, f.y, f.w, f.h, 0, 0, f.w, f.h); return c;
}
const wrap = document.createElement('div'); wrap.style.cssText = 'display:flex;flex-wrap:wrap;gap:6px;padding:6px;'; document.body.appendChild(wrap);
// Part 1: 4 directions of idle0 for every look at 2x
sheets.forEach((s, i) => {
  const box = document.createElement('div'); box.style.cssText = 'display:flex;flex-direction:column;align-items:center;background:#222;padding:2px';
  const row = document.createElement('div'); row.style.display = 'flex';
  for (const d of ['down', 'up', 'left', 'right']) row.appendChild(cell(s, s.anims.idle[d][0], 2));
  box.appendChild(row); const t = document.createElement('div'); t.textContent = looks[i].jk; t.style.fontSize = '9px'; box.appendChild(t); wrap.appendChild(box);
});
// Part 2: anim strips for a few looks and the player at 3x
const player = [DEFAULT_LOOK, randomLook(R(5), 'female'), randomLook(R(9), 'male')].map((a) => paintPlayer(a));
const strips = [sheets[0], sheets[3], sheets[9], sheets[14], ...player];
const sw = document.createElement('div'); sw.style.cssText = 'padding:6px'; document.body.appendChild(sw);
for (const s of strips) {
  for (const d of ['down', 'left', 'up', 'right']) {
    const row = document.createElement('div'); row.style.cssText = 'display:flex;gap:1px;margin-bottom:1px';
    for (const an of ['idle', 'walk', 'run', 'sit', 'carry', 'talk', 'lie']) for (const fi of s.anims[an][d]) row.appendChild(cell(s, fi, 2));
    sw.appendChild(row);
  }
  sw.appendChild(document.createElement('hr'));
}
window.__done = true;
