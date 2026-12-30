// People and their clothes: what everyone owns and wears, when they need something (wear-out, a coat for the cold,
// work boots, a treat), which shop they can afford (charity shop, supermarket, Driftwood, Quayside), the real trip
// there, the purchase through the one sale path (Econ.buy), and the new look on their sprite and in their prompts.
// Also the weekly big shop at Tidemark. Donations and charity stock: econ/donate.js. Wired from econ/index.js.
import { GOODS, SHOPS } from './catalog.js';
import { ITEMS } from '../player/needs.js';
import { TEMPLATES, SLOTS, garment, garmentId, isGarment, ensureGarment, npcSlotId, dressNpc, canShow, colourName } from './clothes.js';
import { experience, seeOutfits, listenForStyle, preference, purchase, styleNotes } from './taste.js';
import { residentLaundry, laundryStatus, markResident, visibleOutfit, quickWash } from './laundry.js';
import { Donations } from './donate.js';

const OUTDOOR = new Set(['builder', 'fisher', 'postie', 'cleaner', 'firefighter', 'outfitter']);
const POORJOB = new Set(['jobless', 'student', 'carer', 'parent', 'hospicevol', 'lifeboatvol']);
const PALETTE = ['#b5543c', '#d29a3e', '#8fa58a', '#3d4f6b', '#2f6f7a', '#e7dcc6', '#6e4a6a', '#6d7343', '#4d6a9b', '#3a3d42', '#b98e64', '#2e5a43', '#7a2e36', '#88a9c7', '#c9b28a', '#9b3d3d'];
const has = (n, t) => n?.traits?.includes(t);
const hash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
const pick = (r, a) => a[Math.floor(r() * a.length) % a.length];

export class Clothes {
  constructor(E) {
    this.E = E; this.ctx = E.ctx; this.initialLooks=new Map();this.wr = new Map(); // npcId -> { spare: [ids], worn: {sub: id} (what we put on them) }
    this.trips = new Map(); // npcId -> { place, kind: 'clothes' | 'drop', day }
    this.stats = { bought: 0, secondHand: 0, newBought: 0, spent: 0, bigShops: 0, bigSpent: 0, trips: 0, restyled: 0, fromPlayerWorn: 0 };
    this.recent = []; this.donate = new Donations(this);
  }
  get rng() { return this.E.rng; }
  // ── build ──────────────────────────────────────────────
  build(npcs, r) {
    for (const id of Object.keys(GOODS)) if (isGarment(id)) ensureGarment(GOODS, ITEMS, id); // the player's bag can wear them
    for (const n of npcs) {
      if(n.look)this.initialLooks.set(n.id,structuredClone(n.look));
      const w = this.wardrobe(n); if (n.age < 16 || r() > 0.75) continue;
      const k = 1 + (r() < 0.4 ? 1 : 0); // a spare or two at the back of the wardrobe (the clear-outs come from here)
      for (let i = 0; i < k; i++) { const sub = pick(r, ['coat', 'top', 'top', 'legs', 'shoes', 'accessory']); const tmpl = pick(r, Object.keys(TEMPLATES).filter((t) => TEMPLATES[t].sub === sub && !TEMPLATES[t].nosale && (!TEMPLATES[t].who || TEMPLATES[t].who === n.sex))); w.spare.push(garmentId(tmpl, pick(r, [...TEMPLATES[tmpl].cols, ...PALETTE]))); }
    }
    this.donate.build(r);
    listenForStyle(this,visibleOutfit);
    try { this.wants(); } catch (e) { console.warn('[econ] wants', e); } // who already needs something today
    const bus = this.ctx.bus;
    bus.on('npc:arrived', ({ npc, place } = {}) => { try { this.arrived(npc, place); } catch (e) { console.warn('[econ] clothes arrival', e); } });
  }
  wardrobe(n) { const id = typeof n === 'string' ? n : n?.id; let w = this.wr.get(id); if (!w) this.wr.set(id, w = { spare: [], worn: {} }); return w; }
  // everything an NPC owns: worn (from their look) + spares
  owned(n) { const w = this.wardrobe(n); const worn = SLOTS.map(s=>w.worn[s]||npcSlotId(n.look,s)).filter(Boolean);
    const spare=[...w.spare,...(w.laundry?.clean||[])];
    if(n.homeLook&&w.laundry?.casual){
      const casual=w.laundry.casual;
      for(const id of casual){const i=spare.indexOf(id);if(i>=0)spare.splice(i,1);}
      return {worn:[...casual],spare:[...spare,...worn],laundry:laundryStatus(this,n)};
    }
    return {worn,spare,laundry:laundryStatus(this,n)}; }
  // ── the clock (from econ slotTick, sub 4 of each hour) ─────
  hourly(h, wd, sim) {
    if (h === 6) this.donate.morning(wd, sim);
    if (h === 19) this.wants();
    if (h >= 9 && h <= 17 && !sim) { this.dispatch(h); this.donate.dispatch(h); }
    if (sim && h === 11) this.simTrips();
  }
  // Who needs what: worn out (households.wear >= 1), no coat in the cold, work boots, a treat. h.want[id] = slot
  wants() {
    const E = this.E, cold = E.shockActive('coldSnap') || ['rain', 'storm'].includes(E.weather);
    for (const h of E.households.map.values()) {
      h.want ||= {};
      for (const id of h.members) {
        const n = E.npc(id); if (!n || h.want[id]) continue;
        if (OUTDOOR.has(n.jobKey)) h.wear[id] = (h.wear[id] || 0) + 0.012; // outdoor work is hard on clothes
        if ((h.wear[id] || 0) >= 1) { h.want[id] = this.slotToReplace(n); continue; }
        if (n.age >= 13 && !n.look?.coat && canShow(n.look, 'coat') && cold && this.rng() < 0.04) { h.want[id] = 'coat'; h.wear[id] = Math.max(h.wear[id] || 0, 1); continue; }
        if (n.age >= 17 && n.age < 40 && E.moneyNeed(id) > 0.55 && this.rng() < 0.012) { h.want[id] = pick(this.rng, ['top', 'top', 'shoes', 'coat', 'legs', 'accessory']); h.wear[id] = Math.max(h.wear[id] || 0, 1); h.treat = id; } // a treat (payday, a do on Saturday)
      }
    }
  }
  slotToReplace(n) { const r = this.rng(); const subs = ['top', 'top', 'legs', 'shoes', 'coat', 'accessory']; if (OUTDOOR.has(n.jobKey) && r < 0.5) return r < 0.25 ? 'shoes' : 'legs'; return subs[Math.floor(r * subs.length) % subs.length]; }
  // ── shopping trips for clothes ──────────────────────────
  dispatch(h) {
    const E = this.E; if (this.tripsToday() >= 8) return;
    const hs = [...E.households.map.values()]; if (!hs.length) return;
    let sent = 0;
    for (let k = 0; k < 12 && sent < 2; k++) {
      const hh = hs[(this.idx = ((this.idx || 0) + 1)) % hs.length];
      const pid = Object.keys(hh.want || {}).find((id) => hh.want[id]); if (!pid || hh.clothesDay === E.clock.day) continue;
      const who = this.goer(hh, pid); if (!who) continue;
      const place = this.pickShop(who, pid); if (!place) continue;
      if (this.send(who, place, 'clothes', hh.want[pid])) { hh.clothesDay = E.clock.day; sent++; }
    }
  }
  // on a trip now? An aborted one (cancelled override, shop shut) is forgotten after 3 game hours, so nobody is blocked for good
  onTrip(id) {
    const t = this.trips.get(id); if (!t) return false;
    if (this.ctx.time.worldSeconds - t.t > 10800) { this.trips.delete(id); return false; }
    return true;
  }
  tripsToday() { let n = 0; for (const t of this.trips.values()) if (t.day === this.E.clock.day) n++; return n; }
  goer(hh, pid) {
    const E = this.E, p = E.npc(pid);
    const cands = [p, ...hh.members.map((id) => E.npc(id))].filter((n) => n && n.age >= 16 && !this.onTrip(n.id) && E.shoppers.free(n));
    return cands[0] || null;
  }
  // a real trip in their plan (LIVES) or the econ errand runner without it
  send(n, place, kind, sub) {
    const E = this.E, ctx = this.ctx, h = ctx.time.hour, L = ctx.lives;
    const reason = kind === 'drop' ? 'dropping off a bag for the charity shop' : `clothes shopping${sub ? ` (${sub === 'legs' ? 'trousers' : sub})` : ''}`;
    let ok = false;
    if (L && !L.stub && !L.failed && L.divert) { try { ok = L.divert(n.id, { kind: 'shop', place, until: Math.min(23.5, h + 0.9), reason }); } catch (e) { console.warn('[econ] divert', e); } }
    if (!ok) { E.shoppers.send(n, place, 0, false); ok = true; }
    this.trips.set(n.id, { place, kind, day: E.clock.day, t: ctx.time.worldSeconds }); this.stats.trips++;
    E.ledger.note('errand', `${n.name} set off for ${SHOPS[place]?.title || place} (${reason})`);
    return ok;
  }
  arrived(n, place) {
    const t = n && this.trips.get(n.id); if (!t || t.place !== place) return;
    this.trips.delete(n.id);
    if (t.kind === 'drop') this.donate.dropOff(n, place);
  }
  simTrips() { // fast-forward: the trips happen without walking
    const E = this.E;
    for (const hh of E.households.map.values()) {
      const pid = Object.keys(hh.want || {}).find((id) => hh.want[id]); if (pid && this.rng() < 0.6) { const who = E.npc(pid)?.age >= 16 ? E.npc(pid) : E.npc(E.households.payer(hh)); const p = who && this.pickShop(who, pid); if (p) E.shoppers.visit(who, p, 'shop', { kind: 'shop', sim: true }); }
      if (hh.bag?.length >= 2 && this.rng() < 0.3) { const who = E.npc(E.households.payer(hh)); const p = who && this.donate.nearestCharity(who); if (p) this.donate.dropOff(who, p); }
    }
  }
  // ── choosing a shop by budget ───────────────────────────
  purse(n) { const E = this.E, hh = E.households.of(n.id); const payer = hh ? E.households.payer(hh) : n.id; return Math.max(E.ledger.bal(n.id), E.ledger.bal(payer)) / 100; }
  band(n) { // 0 skint .. 3 comfortable
    const E = this.E, hh = E.households.of(n.id), p = this.purse(n);
    if (hh?.arrears > 1 || p < 40 || POORJOB.has(n.jobKey) && p < 300) return 0;
    if (p < 150 || has(n, 'frugal') || E.ctx?.generations?.moves?.saving?.(n.id)>0) return 1; if (p < 900) return 2; return 3;
  }
  pickShop(n, forId, exclude) {
    const E = this.E, c = E.clock, person = (forId && E.npc(forId)) || n, band = this.band(n), sub = E.households.of(n.id)?.want?.[person.id];
    let best = null, bs = -Infinity;
    for (const [id, d] of Object.entries(SHOPS)) {
      if (id === exclude || !(d.clothes || id === 'market')) continue;
      if (!E.supply.isOpen(id, c.hour, c.wd) || !E.supply.isOpen(id, Math.min(23.9, c.hour + 0.75), c.wd)) continue;
      let s = d.charity ? [3.2, 1.6, 0.4, 0.1][band] : id === 'supermarket' ? [1.4, 1.8, 1.2, 0.5][band] : id === 'boutique' ? [-3, 0.2, 1.7, 2.0][band] : id === 'outfitters' ? [-4, -1, 0.9, 2.0][band] : [0.5, 0.6, 0.2, 0][band];
      if (d.charity && (person.age >= 66 || has(n, 'frugal') || has(n, 'kind'))) s += 0.7;
      if (id === 'boutique' && person.age >= 16 && person.age < 40) s += 0.6;
      if (id === 'outfitters' && (OUTDOOR.has(person.jobKey) || person.age >= 45 || sub === 'coat' && band >= 2)) s += 0.9;
      if (id === 'supermarket' && person.age < 16) s += 1.2;
      if (d.charity && !E.supply.donatedAt(id).some((it) => GOODS[it.id]?.sub === (sub || 'top'))) s -= 0.8; // nothing on the rails in that line
      s += -E.distTo(n, id) / 160 + ((hash(n.id + id) % 1000) / 1000 - 0.5) * 0.9 + Math.log(E.api?.appeal?.(id) || 1) * 4; // adverts (ECONOMY: ctx.econ.appeal)
      const taste=this.wardrobe(person).taste;
      if(taste)s+=taste.thrift*(d.charity?1.5:id==='supermarket'?.55:-.65)+taste.practical*(id==='outfitters'&&band>=2?.8:0);
      if (s > bs) { bs = s; best = id; }
    }
    return best;
  }
  // ── buying (from shoppers.forList: one list entry {cat:'clothing', for, ...}) ──
  buyFor(n, buyer, placeId, hh, e) {
    const E = this.E, s = E.supply.shop(placeId); if (!s) return null;
    const person = (e.for && E.npc(e.for)) || n; const want = hh.want?.[person.id] || e.sub || this.slotToReplace(person);
    const band = this.band(buyer === n.id ? n : E.npc(buyer) || n), cap = [9, 30, 80, 200][band];
    const fits = (it) => { const g = garment(it.id); return g && !g.nosale && (!g.who || g.who === person.sex) && !(person.age < 13 && g.sub === 'bag'); };
    const all = [...s.items.values()].filter((it) => isGarment(it.id) && it.stock > 0 && fits(it));
    if (!all.length) return null; // generic lines only (the market's clothes stall): shoppers.js buys as before
    let c = all.filter((it) => GOODS[it.id].sub === want && it.price <= cap);
    if (!c.length) c = all.filter((it) => it.price <= cap && ['top', 'accessory', 'legs'].includes(GOODS[it.id].sub));
    if (!c.length) { E.ledger.note('clothes', `${n.name} found nothing they could afford at ${s.def.title}`); return { handled: true }; }
    const forced = this.force?.npc === person.id ? c.find((it) => it.id === this.force.item) : null;
    this.at = placeId; const it = forced || c.sort((a, b) => this.like(person, a) - this.like(person, b))[0];
    const r = E.buy(buyer, placeId, it.id, 1, { quiet: true });
    if (!r.ok) return r.reason === 'cannot afford' ? { broke: true } : { handled: true };
    const from = s.def.charity ? (E.supply.lastFrom || [])[0] || 'outside' : null;
    this.wearIt(person, it.id, { placeId, price: r.price, from, buyer: buyer !== person.id ? E.npc(buyer) : null });
    hh.wear[person.id] = 0.1; if (hh.want) delete hh.want[person.id]; if (hh.treat === person.id) hh.treat = null;
    if (forced) this.force = null;
    return { handled: true, ok: true };
  }
  // lower = preferred: what they like (stable per person), what it costs, a second-hand find
  like(p, it) { const g = GOODS[it.id]; const ap = this.E.api?.appeal?.(this.at, it.id) || 1; return -preference(this,p,it.id,it.price,!!it.donated) - Math.log(ap) * 2 + ((hash(p.id + it.id) % 1000) / 1000) * 1.2 + it.price / 60 - (it.donated ? 0.15 : 0) + (g.sub === 'coat' && p.look?.coat ? 0.1 : 0); }
  // put it on (if the job's outfit shows that slot); the old one goes to the spare pile or the charity bag
  wearIt(p, id, info = {}) {
    const E = this.E, g = garment(id); if (!g || !p) return false;
    const w = this.wardrobe(p), hh = E.households.of(p.id), old = w.worn[g.sub]||npcSlotId(p.look, g.sub);
    const shown = dressNpc(p.look, id);
    if (shown) {
      w.worn[g.sub] = id;
      if(w.laundry){w.laundry.age[g.sub]=0;markResident(p,w.laundry);}
      p.lookV = (p.lookV || 0) + 1; this.stats.restyled++;
      if (old && old !== id) { if ((hh?.wear?.[p.id] ?? 1) < 0.9 || this.rng() < 0.45) (hh ? (hh.bag ||= []) : w.spare).push(old); } // still good: it goes in the bag for the charity shop
    } else w.spare.push(id);
    const shop = SHOPS[info.placeId]?.title || 'town', price = info.price != null ? ` for £${(+info.price).toFixed(2)}` : '';
    const sh = !!SHOPS[info.placeId]?.charity; this.stats.bought++; this.stats[sh ? 'secondHand' : 'newBought']++; this.stats.spent += +info.price || 0;
    const text = `${p.name} bought ${sh ? 'a second-hand' : 'a new'} ${g.name.toLowerCase()} at ${shop}${price}${info.buyer ? ` (${info.buyer.first || info.buyer.name} paid)` : ''}`;
    E.ledger.note('clothes', text);
    const fromPlayer = info.from === 'player';
    let mem = `Bought ${sh ? 'a second-hand' : 'a new'} ${g.name.toLowerCase()} at ${shop}${price}.${shown ? ' Wearing it now.' : ''}`;
    if (fromPlayer) { mem += ` The volunteer said the stranger who's been about town handed it in.`; this.stats.fromPlayerWorn++; }
    try { p.remember?.(mem, { priority: fromPlayer ? 'high' : 'low', kind: 'shopping', valence: 0.3, ...(fromPlayer ? { about: 'player' } : {}) }); } catch {}
    const ev = { npc: p.id, name: p.name, item: id, sub: g.sub, colour: g.colour, placeId: info.placeId || null, price: +info.price || 0, secondHand: sh, from: info.from || null, shown, text };
    this.recent.push({ day: E.clock.day, t: this.ctx.time.clockString(), ...ev }); if (this.recent.length > 40) this.recent.shift();
    purchase(this,p,g,sh);
    E.emit('econ:clothes', ev);
    if (fromPlayer) E.emit('econ:donatedWorn', { ...ev, text: `${p.name} is wearing the ${g.colour} ${GOODS[id]?.name?.toLowerCase() || 'coat'} the stranger gave to ${shop}` });
    return shown;
  }
  // ── the weekly big shop (shoppers.visit: a "doing the big shop" block, or a casual trip to Tidemark) ──
  bigShop(n, placeId, hh) {
    const E = this.E, s = E.supply.shop(placeId); if (!s || !hh) return false;
    const planned = /big shop/.test(`${n.goalBlock?.text || ''} ${n.goalBlock?.act || ''}`);
    if (!planned && (!s.def.big || E.clock.day - (hh.lastBig ?? -99) < 5)) return false;
    const m = hh.members.length; const goal = { food: m * 15, drink: m * 10, health: Math.max(3, m * 2.5) }; // about a week of meals (3 a day, one portion each)
    let buyer = n.id; const p = E.households.payer(hh); if (p && E.ledger.bal(p) > E.ledger.bal(n.id)) buyer = p;
    let spent = 0, units = 0;
    for (const cat of ['food', 'drink', 'health']) {
      let need = goal[cat] - (hh.pantry[cat] || 0); if (need <= 0.5) continue;
      const value=it=>E.market?.unitValue(n,it,GOODS[it.id].pantry[cat])??it.price/GOODS[it.id].pantry[cat];
      const cands = [...s.items.values()].filter((it) => GOODS[it.id]?.pantry?.[cat] && it.stock > 0).sort((a,b)=>value(a)-value(b));
      for (const it of cands) {
        if (need <= 0) break; const per = GOODS[it.id].pantry[cat];
        const r = E.buy(buyer, placeId, it.id, Math.max(1, Math.min(Math.ceil(need / per), Math.ceil(goal[cat] * 0.5 / per))), { partial: true, quiet: true, afford: true });
        if (!r.ok) break; E.market?.remember(n,it.id); spent += r.price; units += r.qty; E.households.stockUp(hh, GOODS[it.id].pantry, r.qty); need -= r.qty * per;
      }
    }
    // anything on the household list it can also serve (clothes from the basics aisle)
    const pid = Object.keys(hh.want || {}).find((id) => hh.want[id]);
    if (pid && s.def.clothes) this.buyFor(n, buyer, placeId, hh, { cat: 'clothing', for: pid });
    hh.lastBig = E.clock.day; hh.lastShop = E.clock.day;
    this.stats.bigShops++; this.stats.bigSpent += spent;
    const text = `${n.name} did the ${planned ? 'weekly big shop' : 'big shop'} at ${s.def.title}: £${spent.toFixed(2)} (${units} items) for a household of ${hh.members.length}`;
    E.ledger.note('bigShop', text); this.lastBig = { day: E.clock.day, t: this.ctx.time.clockString(), npc: n.id, name: n.name, placeId, spent: +spent.toFixed(2), units };
    E.emit('econ:bigShop', { npc: n.id, householdId: hh.id, placeId, spent: +spent.toFixed(2), units, text });
    return true;
  }
  // ── save / load ─────────────────────────────────────────
  serialize() { return { wr: [...this.wr].filter(([, w]) => w.laundry || w.taste || w.spare.length || Object.keys(w.worn).length).map(([id, w]) => [id, w.spare, w.worn, w.laundry,w.taste]), st: this.stats, don: this.donate.serialize() }; }
  load(d) {
    if (!d) return;
    for (const [id,w] of this.wr) {
      w.spare=[];w.worn={};delete w.laundry;delete w.taste;
      const n=this.E.npc(id), original=this.initialLooks.get(id);
      if(n){
        if(original) n.look=structuredClone(original);
        n.dirtyClothes=false;n.dirtyFabric=0;delete n.homeLook;
        n.lookV=(n.lookV||0)+1;
      }
    } // a load replaces wardrobes (build-time spares must not come back)
    this.trips.clear();
    for (const [id, spare, worn,laundry,taste] of d.wr || []) { const w = this.wardrobe(id); w.laundry=structuredClone(laundry);w.taste=structuredClone(taste); w.spare = [...(spare||[])]; w.worn = {...worn}; const n = this.E.npc(id); if (n) for (const gid of Object.values(w.worn)) { ensureGarment(GOODS, ITEMS, gid); if (dressNpc(n.look, gid)) n.lookV = (n.lookV || 0) + 1; } }
    for(const [id,w] of this.wr)if(w.laundry) {
      const n=this.E.npc(id);
      if(n)markResident(n,w.laundry);
    }
    Object.assign(this.stats, d.st || {}); this.donate.load(d.don);
  }
  describe(id) { const g = garment(id); return g ? `${g.name} (${colourName(g.color)})` : id; }
  // ── API (spread into ctx.econ) and test hooks (ctx.debug.shops) ──
  api() {
    const C = this, E = this.E;
    this.attachDebug();
    return {
      donate: (placeId, itemId) => C.donate.player(placeId, itemId),           // the player hands a garment in -> {ok, msg, price}
      donations: () => C.donate.playerOffer(),                                  // { bag: [...], worn: [...] } for the Donate tab
      garment: (id) => { const g = garment(id); if (g) ensureGarment(GOODS, ITEMS, id); return g; },
      laundryTick:(n,h,asleep)=>{if(!asleep)experience(C,n);residentLaundry(C,n,h,asleep);},
      styleMeeting:(a,b)=>seeOutfits(C,a,b,visibleOutfit),
      styleOf:id=>{const n=E.npc(id);return n?styleNotes(C,n):null;},
      laundryStatus:id=>{const n=E.npc(id);return n?laundryStatus(C,n):null;},
      quickWash:(id,apply)=>quickWash(C.wr.get(id)?.laundry,C.ctx.time.worldSeconds,apply),
      wardrobeOf: (npcId) => { const n = E.npc(npcId); return n ? C.owned(n) : null; },
      clothesStats: () => ({ ...C.stats, donations: { ...C.donate.stats } }),
      charityRail: (placeId) => E.supply.donatedAt(placeId).map((it) => ({ id: it.id, name: GOODS[it.id]?.name || it.id, price: it.price, stock: it.stock, from: [...(it.from || [])] })),
    };
  }
  attachDebug() {
    const C = this, E = this.E, ctx = this.ctx; const npcOf = (q) => E.npc(q) || ctx.npcs?.byName?.(q) || null;
    ctx.debug.shops = {
      C,
      state: () => ({ stats: C.stats, donations: C.donate.stats, lastBig: C.lastBig || null, trips: [...C.trips].map(([id, t]) => `${E.npc(id)?.name}: ${t.kind} -> ${t.place}`), recent: C.recent.slice(-8).map((r) => `d${r.day} ${r.t} ${r.text}`), drops: C.donate.log.slice(-6) }),
      rail: (placeId = 'hospiceshop') => E.supply.donatedAt(placeId).map((it) => `${it.id} ${GOODS[it.id]?.name} £${it.price.toFixed(2)} x${it.stock} from ${(it.from || []).join(',')}`),
      wardrobe: (q) => { const n = npcOf(q); return n ? { name: n.name, ...C.owned(n), lookV: n.lookV || 0 } : null; },
      need: (q, sub = 'coat') => { const n = npcOf(q); const hh = n && E.households.of(n.id); if (!hh) return null; (hh.want ||= {})[n.id] = sub; hh.wear[n.id] = 1.2; hh.clothesDay = null; return { npc: n.name, list: E.households.shoppingList(hh) }; },
      // send someone now: kind 'clothes' (buys on arrival) | 'drop' (hands in the household's bag)
      send: (q, placeId, kind = 'clothes') => { const n = npcOf(q); if (!n) return null; try { n.setOverride?.(null); } catch {} E.syncClock(); return C.send(n, placeId, kind, E.households.of(n.id)?.want?.[n.id]); },
      force: (q, itemId) => { const n = npcOf(q); if (!n) return null; C.force = { npc: n.id, item: itemId }; return C.force; },
      // buy right here, through the real sale path (as if they had walked in): -> what they bought
      buyNow: (q, placeId) => { const n = npcOf(q); const hh = n && E.households.of(n.id); if (!hh) return null; E.syncClock(); const r = C.buyFor(n, n.id, placeId, hh, { cat: 'clothing', for: n.id }); return { r, look: C.owned(n), recent: C.recent.at(-1) || null }; },
      bigShop: (q, placeId = 'supermarket') => { const n = npcOf(q); const hh = n && E.households.of(n.id); if (!hh) return null; hh.lastBig = -99; E.syncClock(); const L = ctx.lives; let ok = false; try { ok = L?.divert?.(n.id, { kind: 'shop', place: placeId, until: ctx.time.hour + 1, reason: 'doing the big shop' }); } catch {} return ok; },
      bigShopNow: (q, placeId = 'supermarket') => { const n = npcOf(q); const hh = n && E.households.of(n.id); if (!hh) return null; hh.lastBig = -99; E.syncClock(); C.bigShop(n, placeId, hh); return C.lastBig; },
      clearOut: (q) => { const n = npcOf(q); const hh = n && E.households.of(n.id); if (!hh) return null; hh.clearDay = null; C.donate.clearOut(hh, 'a big clean', n); return hh.bag; },
      dropNow: (q, placeId) => { const n = npcOf(q); return n ? C.donate.dropOff(n, placeId || C.donate.nearestCharity(n) || 'hospiceshop') : null; },
    };
  }
}
