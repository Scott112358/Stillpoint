// Living details on painted buildings and landmarks, drawn per frame for what is on screen:
// chimney smoke (art/landmarks.js paintSmoke, ~40% of chimneys, more on cold evenings), the painters'
// idle animations (pub signs, flags), clock faces with live hands (paintClock, repainted per game
// minute). The rotating beacon now projects onto the light map. All timing runs on simDt / game time, so every
// puff and flag holds still in the pause.
import { paintSmoke } from './art/landmarks.js';
import { paintClock } from './art/landmarks-clock.js';
import { villageLife } from './village-life.js';
import { westLane } from './countryside.js';

const PPM = 16, VS = 12;
// sprite canvases side by side -> one asset with N frames
function strip(frames, ax, ay, glows = null) {
  const w = frames[0].width, h = frames[0].height, cv = document.createElement('canvas'); cv.width = w * frames.length; cv.height = h;
  const g = cv.getContext('2d'); frames.forEach((f, i) => g.drawImage(f, i * w, 0));
  let gc = null; if (glows) { gc = document.createElement('canvas'); gc.width = cv.width; gc.height = h; const gg = gc.getContext('2d'); glows.forEach((f, i) => gg.drawImage(f, i * w, 0)); }
  return { canvas: cv, glow: gc, w, h, ax, ay, frames: frames.map((_, i) => ({ x: i * w, y: 0, w, h, ax, ay })) };
}
const hash = (n) => { n = Math.imul(n ^ (n >>> 15), 0x2c1b3c6d); n = Math.imul(n ^ (n >>> 12), 0x297a2d39); return ((n ^ (n >>> 15)) >>> 0) / 4294967296; };

export function makeScenery(ctx, S) {
  const art = ctx.qp('art', '1') !== '0';
  let smoke = null;
  const smokeAsset = () => smoke || (smoke = S.asset('fx:smoke', () => { const s = paintSmoke(); return strip(s.frames, s.ax, s.ay); }));
  const stat = { smoke: 0, anims: 0, clocks: 0 };
  const life = villageLife(ctx, S);
  const country = westLane(ctx, S);

  // a point in a building sprite (px) -> world anchor sorted with that building
  const at = (r, px, py) => { const X = r.x * PPM - r.meta.ax + px, Y = r.z * PPM - r.meta.ay + py; return [X / PPM, (r.z * PPM - Y) / VS, r.z]; };

  function update(dt, view, recs) {
    stat.smoke = stat.anims = stat.clocks = 0;
    if (!art || !view) return;
    const sim = ctx.pixel?.uniforms?.uSimTime?.value ?? 0, T = ctx.time;
    const hw = view.W / (2 * view.zoom * PPM) + 8, hh = view.H / (2 * view.zoom * PPM) + 8, cx = view.cam.x, cz = view.cam.z;
    const hour = T?.hour ?? 12;
    life.update(sim, cx, cz, hw, hh);
    country(sim, cx, cz, hw, hh);
    for (const r of recs) {
      const m = r.meta; if (!r.h || !m || r.alpha < 0.98) continue;
      const b = r.b; if (b.maxX < cx - hw || b.minX > cx + hw || b.maxZ < cz - hh || b.minZ - b.h > cz + hh + 20) continue;
      life.facade(r, at);
      // chimney smoke: two puffs per smoking pot, out of phase
      m.chimneys.forEach((c, i) => {
        const k = hash(r.seed + i * 977); if (!life.heated(r, i, k)) return;
        const [x, y, z] = at(r, c.x, c.y), a = smokeAsset();
        const wind=ctx.world.weatherState?.wind??.25;
        for (let p = 0; p < 2; p++) {
          const f = Math.floor(sim * (3.2+wind*3) + k * 6 + p * 3) % 6;
          S.draw(a,f,x+f*.16*wind,y+f*.04*(1.-wind),z,{bias:.004});stat.smoke++;
        }
      });
      // painter idle anims (frames are canvases; x, y = top-left in sprite px)
      m.anims.forEach((an, i) => {
        if (!an.frames?.length) return;
        const a = S.asset(`anim:${b.id}:${i}`, () => strip(an.frames, 0, 0), r.chunk.key);
        const [x, y, z] = at(r, an.x, an.y); S.draw(a, Math.floor(sim * (an.fps || 4)) % an.frames.length, x, y, z, { bias: 0.003 }); stat.anims++;
      });
      // clock faces: live hands, one painted face per game minute (12 h x 60 = at most 720 tiny sprites)
      for (const c of m.clocks) {
        const hh12 = Math.floor(hour) % 12, mm = Math.floor((hour % 1) * 60), rr = Math.round(c.r || 27);
        // All clocks display the same time. Share one permanent slot per
        // radius across independently evictable buildings.
        const a = S.atlas.live(`clock:${rr}`, hh12 * 60 + mm, () => paintClock(hh12, mm, rr));
        const [x, y, z] = at(r, c.x, c.y); S.draw(a, 0, x, y, z, { bias: 0.004 }); stat.clocks++;
      }
    }
  }
  return { update, stat };
}
