import { villageText } from '../core/village-name.js';
// Adverts and offers that shop owners run (owners.js decides; this file makes them real).
//  · they cost the shop real money (ledger reason 'advertising', paid to the printer outside town, the council's
//    noticeboard or Merrowby News for a Gazette slot);
//  · they work: appeal(placeId, itemId) is the multiplier shoppers use to pick a shop or a line, and every advert
//    also draws extra day-trippers in (extraVisitors, the same purchase rule as shoppers.visitors);
//  · they are visible: window posters on south-facing shopfronts, feather flags on other shops, sandwich boards on
//    the pavement (pixel/art/props-ads.js, static sprites added and removed as adverts start and end), cards on
//    the noticeboards and lines in the Gazette (activities/news.js reads ctx.econ.adverts()).
//  · offers cut the line's price for a few days (its base price, restored when the offer ends) and are chalked up.
import { GOODS, round5p } from './catalog.js';
import { paintAdProp } from '../pixel/art/props-ads.js';

export const CHANNELS = {
  window: { cost: 6, payee: 'outside', shop: 1.12, item: 1.45, days: 6, label: 'a poster in the window', short: 'Window poster' },
  board: { cost: 12, payee: 'outside', shop: 1.22, item: 1.55, days: 5, label: 'a sandwich board out front', short: 'Sandwich board' },
  noticeboard: { cost: 2, payee: 'council', shop: 1.07, item: 1.3, days: 7, label: 'a card on the town noticeboards', short: 'Noticeboard card' },
  paper: { cost: 18, payee: 'newsagent', shop: 1.3, item: 1.6, days: 4, get label() { return villageText('an advert in the Merrowby Gazette'); }, short: 'Gazette advert' },
  offer: { cost: 0, payee: null, shop: 1.08, item: 1.5, days: 4, label: 'an offer chalked up outside', short: 'Offer' },
};
const GLYPH = { bread: 'loaf', pastry: 'loaf', sausage_roll: 'loaf', scone: 'loaf', cake: 'loaf', sandwich: 'loaf', pie: 'loaf', ploughmans: 'loaf', tea: 'cup', coffee: 'cup', pint: 'pint', fish: 'fish', fish_chips: 'fish', chips: 'chips', mushy_peas: 'chips', apple: 'fruit', banana: 'fruit', pear: 'fruit', strawberries: 'fruit', catfood: 'paw', cat_treats: 'paw', flea_drops: 'paw', fuel: 'fuel', newspaper: 'paper', magazine: 'paper', paperback: 'paper', gym_pass: 'star', water: 'cup', milk: 'bag', groceries: 'bag', donations: 'bag' };
const glyphOf = (id) => GLYPH[id] || ({ health: 'pill', medicine: 'pill', clothing: 'shirt', recreation: 'star', drink: 'cup', food: 'loaf' }[GOODS[id]?.cat]) || 'star';
const COLS = ['#c2593b', '#2a7f86', '#2f6d4f', '#7a2430', '#c98a2b', '#3f7f8c', '#5a4e8c'];
const WALKABLE = new Set(['pave', 'cobble', 'plaza', 'boardwalk', 'tarmac']);
const OUT = { n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0] };
const hash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };

export class Ads {
  constructor(E) { this.E = E; this.rng = E.ctx.rng.fork(7320); this.list = []; this.n = 0; this.handles = new Map(); this.dirty = true; this.drawn = {}; }
  active(placeId) { return this.list.filter((a) => a.placeId === placeId); }
  has(placeId, channel) { return this.list.some((a) => a.placeId === placeId && (!channel || a.channel === channel)); }
  shopAppeal(placeId) { let m = 1; for (const a of this.list) if (a.placeId === placeId) m *= a.shop; return m; }
  // The multiplier shoppers apply: the shop's adverts, times any advert or offer on this very line.
  appeal(placeId, itemId) {
    let m = 1; for (const a of this.list) { if (a.placeId !== placeId) continue; m *= a.shop; if (itemId && a.item === itemId) m *= a.itemM; }
    return m;
  }
  // Start an advert or an offer. o = { channel, item?, text, npc?, days?, cut? } -> the record, or null (can't pay)
  start(placeId, o) {
    const E = this.E, C = CHANNELS[o.channel]; if (!C || !E.supply.shop(placeId)) return null;
    if (this.list.some((a) => a.placeId === placeId && a.channel === o.channel)) return null;
    const day = E.clock.day, days = o.days || C.days;
    let cost = 0;
    if (C.cost) { cost = E.ledger.pay(placeId, C.payee, C.cost, 'advertising'); if (cost < C.cost - 0.001) return null; }
    const a = { id: `ad${++this.n}`, placeId, channel: o.channel, item: o.item || null, text: o.text || '', npc: o.npc || null, from: day, until: day + days - 1, cost, shop: C.shop, itemM: o.item ? C.item : 1, kind: o.channel === 'offer' ? 'offer' : 'ad' };
    if (a.kind === 'offer') {
      const it = E.supply.item(placeId, a.item); if (!it) return null;
      a.cut = o.cut || 0.2; a.base0 = it.base; it.base = +(it.base * (1 - a.cut)).toFixed(3); const from = it.price; it.price = round5p(it.base * it.mult); it.was = from;
    }
    this.list.push(a); this.dirty = true; this.drawn[placeId] = this.drawn[placeId] || 0;
    E.ledger.note('advert', `${E.orgName(placeId)}: ${C.label}${a.item ? ` (${E.itemLower(a.item)})` : ''}${cost ? `, £${cost.toFixed(2)}` : ''}`);
    E.emit('econ:advert', { placeId, channel: a.channel, kind: a.kind, item: a.item, text: a.text, npc: a.npc, until: a.until, cost });
    return a;
  }
  end(a) {
    const E = this.E;
    if (a.kind === 'offer') { const it = E.supply.item(a.placeId, a.item); if (it) { it.base = +(it.base / (1 - a.cut)).toFixed(3); it.price = round5p(it.base * it.mult); } }
    this.list = this.list.filter((x) => x !== a); this.dirty = true;
    E.emit('econ:advertEnd', { placeId: a.placeId, channel: a.channel, item: a.item });
  }
  expire(day) { for (const a of [...this.list]) if (a.until < day) this.end(a); }
  // Extra customers an advert brings: the day-tripper rule (shoppers.visitors) scaled by the shop's appeal - 1.
  extraVisitors(placeId) {
    const E = this.E; if (!this.list.length) return;
    const lift = this.shopAppeal(placeId) - 1; if (lift <= 0.001) return;
    const s = E.supply.shop(placeId), c = E.clock; if (!s?.def.visitors || !E.supply.isOpen(placeId, c.hour, c.wd)) return;
    const w = E.weather, seaside = ['bakery', 'cafe', 'chippy', 'newsagent', 'market', 'marina'].includes(placeId);
    const wx = w === 'clear' ? (seaside ? 1.25 : 1) : w === 'rain' ? (placeId === 'cafe' || placeId === 'pub' ? 1.3 : 0.6) : w === 'storm' ? 0.3 : 0.85;
    const mean = s.def.visitors * (s.scale || 1) * (E.shoppers.curve?.(placeId, c.hour) ?? 1) * wx * (c.wd >= 5 ? 1.55 : 1) * lift;
    let n = Math.floor(mean + this.rng());
    const pool = [...s.items.values()].filter((it) => !GOODS[it.id]?.npc);
    const focus = this.list.filter((a) => a.placeId === placeId && a.item).map((a) => s.items.get(a.item)).filter(Boolean);
    while (n-- > 0 && pool.length) {
      let pick = focus.length && this.rng() < 0.6 ? focus[Math.floor(this.rng() * focus.length)] : null;
      if (!pick) { let tot = 0; for (const it of pool) tot += 1 / Math.sqrt(it.price); let r = this.rng() * tot; pick = pool[0]; for (const it of pool) { r -= 1 / Math.sqrt(it.price); if (r <= 0) { pick = it; break; } } }
      const got=E.supply.visitor(placeId,pick.id,pick.id==='fuel'?25:1);
      if(got) this.drawn[placeId]=(this.drawn[placeId]||0)+1;
    }
  }
  // ── in the world: static pixel sprites, added when an advert starts and removed when it ends ──
  syncProps() {
    const px = this.E.ctx.pixel, S = px?.sprites; if (!S || !px.entrances?.list) return;
    this.dirty = false;
    const want = new Set();
    for (const a of this.list) {
      if (a.channel === 'noticeboard') { want.add(a.id); if (!this.handles.has(a.id)) this.handles.set(a.id, this.pinCards(a)); continue; }
      if (a.channel !== 'window' && a.channel !== 'board' && a.channel !== 'offer') continue;
      want.add(a.id); if (this.handles.has(a.id)) continue;
      const spot = this.spot(a); if (!spot) { this.handles.set(a.id, null); continue; }
      try {
        const opt = { col: spot.col, glyph: glyphOf(a.item), offer: a.kind === 'offer' };
        const asset = S.asset(`ad:${spot.kind}:${opt.col}:${opt.glyph}:${opt.offer}`, () => paintAdProp(spot.kind, opt));
        this.handles.set(a.id, S.add(asset, { x: spot.x, z: spot.z, y: spot.y || 0, bias: spot.bias || 0 }));
        a.at = { x: +spot.x.toFixed(2), z: +spot.z.toFixed(2), kind: spot.kind };
      } catch (e) { console.warn('[econ ads] prop', e); this.handles.set(a.id, null); }
    }
    for (const [id, h] of this.handles) if (!want.has(id)) { try { for (const x of [].concat(h || [])) x.remove(); } catch {} this.handles.delete(id); }
    if (!this.rack) this.placeRack();
  }
  // A noticeboard advert: a small card pinned on every town noticeboard (activities' spots.boards), slots by order.
  pinCards(a) {
    const S = this.E.ctx.pixel.sprites, boards = this.E.ctx.activities?.spots?.boards; if (!boards?.length) return null;
    const k = this.list.filter((b) => b.channel === 'noticeboard').indexOf(a), SL = [[-0.42, 1.32], [0.34, 1.62], [0.02, 1.3], [-0.2, 1.66]][k % 4];
    const col = COLS[hash(a.placeId) % COLS.length], asset = S.asset(`ad:card:${col}:${glyphOf(a.item)}`, () => paintAdProp('card', { col, glyph: glyphOf(a.item) }));
    a.at = { x: +(boards[0].x + SL[0]).toFixed(2), z: +boards[0].z.toFixed(2), kind: 'card' };
    return boards.map((b) => S.add(asset, { x: b.x + SL[0], z: b.z + 0.03, y: SL[1], bias: 0.05 }));
  }
  // A paper rack outside Merrowby News: E opens The Merrowby Ledger (ctx.ui.openLedger). Placed once.
  placeRack() {
    const ctx = this.E.ctx, S = ctx.pixel.sprites; this.rack = { tried: true };
    const sp = this.spot({ id: 'rack', placeId: 'newsagent', channel: 'rack' }); if (!sp) return;
    try {
      this.rack = { x: sp.x, z: sp.z, h: S.add(S.asset('ad:rack', () => paintAdProp('rack', {})), { x: sp.x, z: sp.z, y: 0 }) };
      const pos = { x: sp.x, y: 0.15, z: sp.z };
      ctx.interact?.register?.({ id: 'econ_ledger_rack', kind: 'newspaper', radius: 1.7, height: 1.2, priority: 1, getPosition: (o) => (o.set ? o.set(pos.x, pos.y, pos.z) : Object.assign(o, pos)),
        actions: (c) => [{ key: 'E', label: c.time.paused ? villageText('Read The Merrowby Ledger (the ink is still wet)') : villageText('Read The Merrowby Ledger'), run: () => c.ui?.openLedger?.() }] });
    } catch (e) { console.warn('[econ ads] rack', e); }
  }
  spot(a) {
    const ctx = this.E.ctx, px = ctx.pixel, en = px.entrances.list.find((e) => e.id === a.placeId); if (!en) return null;
    const st = en.r?.meta?.style || {}, col = st.awning || COLS[hash(a.placeId) % COLS.length];
    const ok = (x, z) => { const m = px.ground?.matName?.(x, z); return (!m || WALKABLE.has(m)) && !(ctx.furniture?.near?.(x, z, 0.6) || []).length && !this.taken(x, z, a.id); };
    const at = (out, along) => { const [ox, oz] = OUT[en.facing]; return { x: en.wall.x + ox * out + (oz ? along : 0), z: en.wall.z + oz * out + (ox ? along : 0) }; };
    const side = a.channel === 'rack' ? -1 : hash(a.placeId + a.channel) & 1 ? 1 : -1;
    if (a.channel === 'window' && en.facing === 's') {
      const m = en.r?.meta, d = m?.doors?.filter((q) => !q.back).map((q) => ({ x: en.r.x + (q.x - m.ax) / 16, w: q.w })).sort((p, q) => Math.abs(p.x - en.door.x) - Math.abs(q.x - en.door.x))[0];
      const dx = d ? d.x : en.door.x, half = (d?.w || 16) / 32;
      for (const s of [side, -side]) { const x = dx + s * (half + 0.75); if (x > en.r.b.minX + 0.6 && x < en.r.b.maxX - 0.6) return { kind: 'poster', x, z: en.wall.z + 0.04, y: 0.55, bias: 0.02, col }; }
    }
    const out = (en.under || 0) + (a.channel === 'window' ? 0.9 : 1.4);
    for (const along of [3.1 * side, -3.1 * side, 4.3 * side, -4.3 * side, 5.4 * side]) {
      const p = at(out, along); if (ok(p.x, p.z) && !(this.rack?.x != null && Math.hypot(this.rack.x - p.x, this.rack.z - p.z) < 1.2)) return { kind: a.channel === 'window' ? 'flag' : 'board', x: p.x, z: p.z, col };
    }
    return null;
  }
  taken(x, z, self) { for (const b of this.list) if (b.id !== self && b.at && Math.hypot(b.at.x - x, b.at.z - z) < 1.2) return true; return false; }
  serialize() { return { n: this.n, list: this.list.map(({ at, ...a }) => a), drawn: this.drawn }; }
  load(d) {
    if (!d) return; for (const h of this.handles.values()) { try { for (const x of [].concat(h || [])) x.remove(); } catch {} } this.handles.clear();
    this.n = d.n || 0; this.list = d.list || []; this.drawn = d.drawn || {}; this.dirty = true;
  }
}
