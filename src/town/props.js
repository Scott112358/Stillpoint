import { villageName } from '../core/village-name.js';
// What the town looks like while things are on: project posters on the noticeboards and in shop windows, stalls and
// bunting (or lights, or a petition sign) at the venue on the day, candidates' placards round the Town Hall and Clock
// Square, the polling sign and the hustings banner, and lasting marks (the community garden's beds, the switch-on
// lights, the fenced-off end of the pier). Static pixel sprites (ctx.pixel.sprites), painted by pixel/art/props-town.js.
import { paintTownProp } from '../pixel/art/props-town.js';
import { OUTDOOR, hash } from './util.js';

const WALKABLE = new Set(['pave', 'cobble', 'plaza', 'boardwalk', 'tarmac', 'grass', 'lawn', 'sand', 'path', 'gravel']);
const HALF = { stage: 2.2, stall: 1.4, bunting: 2.1, lights: 2.4, bed: 1.3, barrier: 1.4, sign: 0.6, candidate: 0.5 };
const OUT = { n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0] };
const CCOLS = ['#7a2430', '#2a7f86', '#c98a2b', '#2f6d4f', '#5a4e8c'];

export class Props {
  constructor(T) { this.T = T; this.U = T.U; this.h = new Map(); this.spots = []; this.lastingList = []; this.stats = { added: 0 }; }
  get S() { return this.U.ctx.pixel?.sprites || null; }
  add(key, kind, opt, at) {
    const S = this.S; if (!S || !at) return null; this.remove(key);
    try {
      const asset = S.asset(`town:${kind}:${JSON.stringify(opt)}`, () => paintTownProp(kind, opt));
      const h = S.add(asset, { x: at.x, z: at.z, y: at.y || 0, bias: at.bias || 0 }); this.h.set(key, { h, kind, x: at.x, z: at.z }); this.stats.added++; return h;
    } catch (e) { console.warn('[town props]', kind, e); return null; }
  }
  remove(key) { const r = this.h.get(key); if (!r) return; try { r.h.remove(); } catch {} this.h.delete(key); }
  removePrefix(pre) { for (const k of [...this.h.keys()]) if (k.startsWith(pre)) this.remove(k); }
  list(pre = '') { return [...this.h.entries()].filter(([k]) => k.startsWith(pre)).map(([key, r]) => ({ key, kind: r.kind, x: +r.x.toFixed(2), z: +r.z.toFixed(2) })); }
  boards() { return this.U.ctx.activities?.spots?.boards || []; }
  // a clear spot near (cx, cz): walkable, no furniture, no collider, away from other props
  free(cx, cz, rad = 6, seed = 0, gap = 1.6, hw = 0.6) {
    const ctx = this.U.ctx, px = ctx.pixel;
    const ok1 = (x, z) => { const m = px?.ground?.matName?.(x, z); return !px?.ground?.matName || (m && WALKABLE.has(m)); };
    const ok = (x, z) => {
      if (!ok1(x, z) || !ok1(x - hw, z) || !ok1(x + hw, z) || !ok1(x, z + 0.8)) return false;
      if ((ctx.furniture?.near?.(x, z, 0.6 + hw) || []).length) return false;
      for (const dx of [-hw, 0, hw]) { const c = ctx.world?.collide?.(x + dx, z, 0.5); if (c && Math.hypot(c.x - x - dx, c.z - z) > 0.05) return false; }
      for (const r of this.h.values()) if (Math.hypot(r.x - x, r.z - z) < gap + hw + (HALF[r.kind] || 0.5)) return false;
      return true;
    };
    for (let ring = 0; ring <= rad; ring += 1.2) for (let k = 0; k < 10; k++) { const a = (k / 10 + (hash(seed) % 100) / 100) * Math.PI * 2; const x = cx + Math.cos(a) * ring, z = cz + Math.sin(a) * ring; if (ok(x, z)) return { x, z }; }
    return null;
  }
  // in front of a building: out from its door
  front(placeId, out = 2.2, along = 0) {
    const en = this.U.ctx.pixel?.entrances?.list?.find((e) => e.id === placeId);
    if (en) { const [ox, oz] = OUT[en.facing] || [0, 1]; return { x: en.door.x + ox * out + (oz ? along : 0), z: en.door.z + oz * out + (ox ? along : 0), wall: en.wall, facing: en.facing }; }
    const p = this.U.placePos(placeId); return p ? { x: p.x + along, z: p.z + out } : null;
  }
  // where things go in an outdoor place (Clock Square's open cobbles are east of the Town Hall; the pier is narrow)
  anchor(place) { const c = this.U.placePos(place); if (!c) return null; if (place === 'square') return { x: c.x + 40, z: c.z - 14 }; if (place === 'pier') return { x: c.x, z: c.z - 14 }; return c; }
  venueSpot(place, i = 0, kind = 'stall') {
    const hw = HALF[kind] || 0.6;
    if (OUTDOOR.has(place)) { const c = this.anchor(place); return c ? this.free(c.x + (place === 'pier' ? 0 : (i % 3 - 1) * 5), c.z + (place === 'pier' ? i * 5 : (Math.floor(i / 3) - 0.5) * 4), 12, `${place}${i}`, 1, hw) : null; }
    const f = this.front(place, 2.6, (i % 2 ? 1 : -1) * (2.2 + Math.floor(i / 2) * 2.6)); return f ? this.free(f.x, f.z, 4, `${place}${i}`, 1, hw) || f : null;
  }
  // ── projects ──
  syncProject(p) {
    this.removePrefix('pp:'); if (!p || p.stage === 'done') return;
    const tpl = this.T.projects?.tpl?.(p.template); const col = tpl?.col || '#c2593b', glyph = tpl?.glyph || 'star';
    if (p.postersUp || p.stage === 'day') {
      this.boards().forEach((b, i) => { if (!p.torn?.includes(`b${i}`)) this.add(`pp:board:${i}`, 'poster', { col, glyph }, { x: b.x + 0.55, z: b.z + 0.03, y: 1.25, bias: 0.06 }); });
      const shops = (this.U.ctx.pixel?.entrances?.list || []).filter((e) => e.facing === 's' && e.r?.b).sort((a, b) => (hash(`${p.id}${a.id}`) % 97) - (hash(`${p.id}${b.id}`) % 97)).slice(0, 3);
      shops.forEach((e, i) => { if (p.torn?.includes(`w${i}`)) return; const x = e.door.x + (i % 2 ? 1.3 : -1.3); if (x > e.r.b.minX + 0.5 && x < e.r.b.maxX - 0.5) this.add(`pp:win:${i}`, 'poster', { col, glyph }, { x, z: e.wall.z + 0.04, y: 0.8, bias: 0.02 }); });
    }
    let pi = 0; for (const t of p.player?.tasks || []) if (t.kind === 'posters') for (const s of t.spots || []) { if (s.done) this.add(`pp:pl:${pi}`, 'poster', { col, glyph }, { x: s.wx ?? s.x, z: s.wz ?? s.z, y: 0.8, bias: 0.03 }); pi++; }
    if (p.stage === 'day') {
      const v = p.venue, kinds = p.template === 'lights' ? ['lights', 'stall'] : p.template === 'library' ? ['sign', 'stall'] : p.template === 'quiz' ? ['sign'] : p.template === 'beach' ? ['stall', 'sign'] : ['bunting', 'stall', 'stall'];
      kinds.forEach((k, i) => {
        const at = this.venueSpot(v, i, k); if (!at) return;
        const opt = k === 'stall' ? { col: i > 1 ? '#3f7f8c' : col } : k === 'sign' ? { text: p.template === 'library' ? 'SIGN HERE' : p.template === 'quiz' ? 'QUIZ TONIGHT' : 'BAGS HERE', col } : k === 'bunting' ? { cols: [col, '#e9c98f', '#3f7f8c', '#f4ecd9'] } : {};
        this.add(`pp:day:${i}`, k, opt, at);
      });
    }
  }
  clearProject() { this.removePrefix('pp:'); }
  // lasting marks of how a project went
  lasting(p, good) {
    const add = (key, kind, opt, at) => { if (!at) return; this.lastingList = this.lastingList.filter((l) => l.key !== key); this.lastingList.push({ key, kind, opt, x: at.x, z: at.z }); this.add(key, kind, opt, at); };
    if (p.template === 'garden' && good) { const c = this.U.placePos('park'); const a = c && this.free(c.x - 14, c.z + 10, 10, 'bed', 1, 1.3); add('lp:bed1', 'bed', {}, a); const b = a && this.free(a.x + 3, a.z, 4, 'bed2', 1, 1.3); add('lp:bed2', 'bed', {}, b); }
    if (p.template === 'lights') { if (good) add('lp:lights', 'lights', {}, this.venueSpot('square', 4, 'lights')); else { this.remove('lp:lights'); this.lastingList = this.lastingList.filter((l) => l.key !== 'lp:lights'); } }
    if (p.template === 'pier') { if (!good) { const c = this.U.placePos('pier'); add('lp:barrier', 'barrier', {}, c && { x: c.x, z: c.z + 26 }); } else { this.remove('lp:barrier'); this.lastingList = this.lastingList.filter((l) => l.key !== 'lp:barrier'); } }
  }
  // ── elections ──
  syncElection(c) {
    this.removePrefix('ep:'); if (!c || ['done', 'none'].includes(c.phase)) return;
    const live = ['nominations', 'campaign', 'polling', 'result'].includes(c.phase);
    if (live && c.phase !== 'result') c.candidates.forEach((k, i) => {
      const col = CCOLS[i % CCOLS.length], letter = (k.npcId === 'player' ? 'N' : this.U.first(k.npcId)[0] || 'M').toUpperCase();
      const a = this.front('townhall', 4.2, (i - (c.candidates.length - 1) / 2) * 1.8); if (a) this.add(`ep:th:${i}`, 'candidate', { col, letter }, this.free(a.x, a.z, 3, `cth${i}`, 1.2) || a);
      const sq = this.anchor('square'); if (sq) this.add(`ep:sq:${i}`, 'candidate', { col, letter }, this.free(sq.x - 4 + i * 2.2, sq.z - 6, 6, `csq${i}`, 0.6, 0.5));
    });
    const H = c.hustings, day = this.U.day();
    if (H && H.day === day && c.phase === 'campaign' && !H.over) {
      const f = this.front('townhall', 0.3); if (f) this.add('ep:banner', 'banner', { text: 'HUSTINGS', col: '#7a2430' }, { x: f.x, z: f.z, y: 2.6, bias: 0.04 });
      const at = this.hustingsStage(); if (at) this.add('ep:hstage', 'stage', { text: 'HUSTINGS', col: '#2a7f86' }, at);
    }
    if (c.phase === 'polling') { const a = this.front('townhall', 2.4, 2.6); if (a) this.add('ep:poll', 'sign', { text: 'VOTE HERE', col: '#7a2430' }, this.free(a.x, a.z, 3, 'poll', 1.2) || a); }
    if (c.phase === 'result' && c.winner && !c.momentDone) {
      const st = this.resultStage(); const w = c.winner === 'player' ? 'MERROWBY' : (this.U.name(c.winner).split(' ').slice(-1)[0] || '');
      if (st) { this.add('ep:stage', 'stage', { text: `MAYOR ${w}`.slice(0, 16), village: c.winner === 'player' ? villageName() : null, col: '#7a2430' }, st); for (const s of [-1, 1]) { const b = this.free(st.x + s * 5.5, st.z - 0.5, 3, `rb${s}`, 0.3, 2.1); if (b) this.add(`ep:bunt${s}`, 'bunting', { cols: ['#7a2430', '#e9c98f', '#f4ecd9', '#2a7f86'] }, b); } }
    }
  }
  // the result platform at Clock Square (the winner stands just in front of it) and the hustings platform inside the Town Hall
  resultStage() { const sq = this.anchor('square'); if (!sq) return null; if (this._rs && Math.hypot(this._rs.x - sq.x, this._rs.z - sq.z) < 12) return this._rs; return (this._rs = this.free(sq.x, sq.z + 4, 8, 'stage', 0.4, 2.2) || { x: sq.x, z: sq.z + 4 }); }
  // the hustings platform: in front of the Town Hall's rows of chairs, on the side they face (else the hall's north end)
  hustingsStage() {
    if (this._hs) return this._hs; const it = this.U.ctx.world?.interiors?.townhall; if (!it) return null;
    const all = (this.U.ctx.furniture?.seats || []).filter((q) => q.place === 'townhall' && q.kind !== 'stool');
    const nb = (q) => all.filter((r) => Math.hypot(r.x - q.x, r.z - q.z) < 5).length, hub = all.reduce((m, q) => (!m || nb(q) > nb(m) ? q : m), null);
    const seats = hub ? all.filter((q) => Math.hypot(q.x - hub.x, q.z - hub.z) < 6) : []; // the biggest block of chairs
    if (seats.length >= 4) {
      let cx = 0, cz = 0, dx = 0, dz = 0; for (const q of seats) { cx += q.x; cz += q.z; dx += Math.sin(q.rotY || 0); dz += Math.cos(q.rotY || 0); } cx /= seats.length; cz /= seats.length;
      const L = Math.hypot(dx, dz) || 1; dx /= L; dz /= L; let reach = 0; for (const q of seats) reach = Math.max(reach, (q.x - cx) * dx + (q.z - cz) * dz);
      const b = it.bounds, x = Math.max(b.minX + 2.5, Math.min(b.maxX - 2.5, cx + dx * (reach + 1.3))), z = Math.max(b.minZ + 3, Math.min(b.maxZ - 2.8, cz + dz * (reach + 1.3)));
      const clear = (q) => !(this.U.ctx.furniture?.near?.(q, z, 1.7) || []).length; const xs = [x, x - 2.6, x + 2.6, x - 4, x + 4].filter((q) => q > b.minX + 2.5 && q < b.maxX - 2.5);
      return (this._hs = { x: xs.find(clear) ?? x, z, face: { x: cx, z: cz } });
    }
    const c = it.center, b = it.bounds; return (this._hs = { x: c.x, z: c.z - (b.maxZ - b.minZ) * 0.2 });
  }
  serialize() { return { lasting: this.lastingList }; }
  load(d) { this.removePrefix('lp:'); this.lastingList = d?.lasting || []; for (const l of this.lastingList) this.add(l.key, l.kind, l.opt || {}, { x: l.x, z: l.z }); }
}
