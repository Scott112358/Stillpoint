import { villageText } from '../core/village-name.js';
// Donations: the charity shops' stock. Bags of clothes from household clear-outs (a big clean, a new coat replacing a
// good old one), handed in by a real trip; the player's donations from the shop panel (ui/shop.js "Donate" tab);
// opening stock from the wider area. Every garment keeps its look and its donor (Supply.donate), so whoever buys the
// player's red coat is seen wearing that red coat. Surplus takings go to the cause each Monday.
import { SHOPS, GOODS } from './catalog.js';
import { ITEMS } from '../player/needs.js';
import { TEMPLATES, garment, garmentId, isGarment, ensureGarment, secondHand } from './clothes.js';

const CAUSE = { hospiceshop: "St Brigid's Hospice", get lifeboatshop() { return villageText('the Merrowby lifeboat'); } };
const CLEAN_EVENTS = ['lives:bigClean', 'lives:clean', 'home:bigClean', 'home:clean', 'lives:clearOut', 'home:clearOut', 'lives:chore'];
const pick = (r, a) => a[Math.floor(r() * a.length) % a.length];

export class Donations {
  constructor(C) { this.C = C; this.E = C.E; this.ctx = C.ctx; this.stats = { player: 0, npc: 0, outside: 0, bags: 0, clearOuts: 0, toCause: 0 }; this.log = []; }
  charities() { return Object.keys(SHOPS).filter((id) => SHOPS[id].charity); }
  build(r) {
    const E = this.E;
    // opening stock: what the wider area has handed in (a rail's worth each)
    for (const id of this.charities()) for (let k = 0; k < 14; k++) {
      const tmpls = Object.keys(TEMPLATES).filter((t) => !TEMPLATES[t].nosale);
      const t = pick(r, tmpls); const col = pick(r, TEMPLATES[t].cols);
      const it = E.supply.donate(id, garmentId(t, col), 1, 'outside'); if (it) this.stats.outside++;
    }
    for (const ev of CLEAN_EVENTS) this.ctx.bus.on(ev, (p = {}) => { try { this.cleanEvent(p); } catch (e) { console.warn('[econ] clear-out', e); } });
  }
  // a household had a big clean / clear-out (HOMES emits it; we also notice the big-clean chore at 06:00)
  cleanEvent(p) {
    if (p.kind && !/big|clear|wardrobe|declutter/i.test(String(p.kind))) return;
    const E = this.E, id = p.home || p.householdId || p.hh || (p.npc && (typeof p.npc === 'string' ? E.npc(p.npc) : p.npc)?.home);
    const hh = id && E.households.get(id); if (hh && hh.clearDay !== E.clock.day) this.clearOut(hh, 'a big clean');
  }
  morning(wd, sim) {
    const E = this.E;
    for (const hh of E.households.map.values()) {
      if (hh.clearDay === E.clock.day) continue;
      const cleaner = hh.members.map((id) => E.npc(id)).find((n) => n?.life?.today?.chores?.kind === 'big clean');
      if (cleaner && this.C.rng() < 0.6) this.clearOut(hh, 'a big clean', cleaner);
      else if (!cleaner && this.C.rng() < 0.01) this.clearOut(hh, 'a sort-out of the wardrobes');
    }
    if (wd === 0) for (const id of this.charities()) { // Monday: the week's takings go to the cause, keeping a float
      const bal = E.ledger.bal(id) / 100; if (bal <= 650) continue;
      const amt = Math.round(bal - 400); const paid = E.ledger.pay(id, 'outside', amt, `charity: to ${CAUSE[id] || 'the cause'}`);
      if (paid) { this.stats.toCause += paid; E.ledger.note('charity', `${SHOPS[id].title} sent £${amt} to ${CAUSE[id] || 'the cause'}`); E.emit('econ:charity', { placeId: id, amount: amt, cause: CAUSE[id] || null, text: `${SHOPS[id].title} raised £${amt} for ${CAUSE[id] || 'the cause'} this week` }); }
    }
    void sim;
  }
  clearOut(hh, why, who) {
    const E = this.E; hh.clearDay = E.clock.day; hh.bag ||= []; let n = 0;
    for (const id of hh.members) {
      const w = this.C.wardrobe(id); if (!w.spare.length) continue;
      const k = Math.min(w.spare.length, 1 + (this.C.rng() < 0.4 ? 1 : 0));
      const inUse=E.npc(id)?.homeLook?w.laundry?.casual:undefined;
      for(let i=0;i<k;i++){
        const j=w.spare.findIndex(item=>!inUse?.includes(item));
        if(j<0)break;
        hh.bag.push(w.spare.splice(j,1)[0]);n++;
      }
    }
    if (!n) return 0;
    this.stats.clearOuts++;
    const p = who || E.npc(E.households.payer(hh));
    E.ledger.note('clearOut', `${p?.name || 'A household'} filled a bag for the charity shop after ${why} (${hh.bag.length} things)`);
    try { p?.remember?.(`Had a clear-out after ${why}. A bag of clothes for the charity shop by the door.`, { priority: 'low', kind: 'home', valence: 0.2 }); } catch {}
    E.emit('econ:clearOut', { householdId: hh.id, npc: p?.id || null, count: hh.bag.length, text: `bagged up clothes for the charity shop after ${why}` });
    return n;
  }
  nearestCharity(n) {
    const E = this.E, c = E.clock; let best = null, bd = Infinity;
    for (const id of this.charities()) { if (!E.supply.isOpen(id, c.hour, c.wd) || !E.supply.isOpen(id, Math.min(23.9, c.hour + 0.75), c.wd)) continue; const d = E.distTo(n, id); if (d < bd) { bd = d; best = id; } }
    return best;
  }
  // 10:00-17:00: households with a full bag send someone to drop it off (a real trip; they often browse while there)
  dispatch(h) {
    const E = this.E; if (h < 10 || h > 16) return;
    for (const hh of E.households.map.values()) {
      if (!(hh.bag?.length >= 2) || hh.dropDay === E.clock.day) continue;
      const who = hh.members.map((id) => E.npc(id)).find((n) => n && n.age >= 16 && !this.C.onTrip(n.id) && E.shoppers.free(n)); if (!who) continue;
      const place = this.nearestCharity(who); if (!place) continue;
      if (this.C.rng() > 0.35 * (E.api?.appeal?.(place, 'donations') || 1)) continue; // a 'donations wanted' appeal (ECONOMY adverts) brings more bags in
      hh.dropDay = E.clock.day; this.C.send(who, place, 'drop'); return; // one an hour is plenty
    }
  }
  dropOff(n, place) {
    const E = this.E, hh = E.households.of(n.id); if (!hh?.bag?.length) return 0;
    const items = hh.bag.splice(0); let k = 0;
    for (const id of items) if (E.supply.donate(place, id, 1, n.id)) k++;
    this.stats.npc += k; this.stats.bags++;
    const shop = SHOPS[place].title, text = `${n.name} dropped off a bag of ${k} things at ${shop}`;
    E.ledger.note('donation', text); this.log.push({ day: E.clock.day, t: this.ctx.time.clockString(), from: n.id, name: n.name, place, items }); if (this.log.length > 30) this.log.shift();
    try { n.remember?.(`Dropped a bag of clothes off at ${shop}. Felt good to clear the space.`, { priority: 'low', kind: 'town', valence: 0.3 }); } catch {}
    E.emit('econ:donation', { from: n.id, name: n.name, placeId: place, items, count: k, text: `handed in a bag of clothes at ${shop}` });
    return k;
  }
  // ── the player ──────────────────────────────────────────
  // what the "Donate" tab lists: garments in the bag (offer) and what you're wearing (refused until taken off)
  playerOffer() {
    const P = this.ctx.player; if (!P?.inventory) return { bag: [], worn: [] };
    const bag = P.inventory.list().filter((it) => it.wear || isGarment(it.id)).map((it) => ({ id: it.id, name: it.name, icon: it.icon || '👕', desc: it.desc || '', qty: it.qty || 1, price: isGarment(it.id) ? secondHand(it.id) : 1 }));
    const worn = (P.wornItems?.() || []).map((w) => ({ id: w.id, slot: w.sub, name: w.name, icon: w.icon || '👕', canOff: !!w.canOff }));
    return { bag, worn };
  }
  // -> { ok, msg }
  player(placeId, invId) {
    const E = this.E, P = this.ctx.player, d = SHOPS[placeId];
    if (!d?.charity) return { ok: false, msg: 'They only take donations at the charity shops.' };
    const it = P?.inventory?.get(invId);
    if (!it) { if ((P?.wornItems?.() || []).some((w) => w.id === invId)) return { ok: false, msg: 'You are wearing that. Take it off first (your wardrobe, or the Take off button).' }; return { ok: false, msg: 'You do not have that any more.' }; }
    if (!(it.wear || isGarment(invId))) return { ok: false, msg: 'Clothes only at the counter, please. Books and bric-a-brac go in the bin by the door.' };
    ensureGarment(GOODS, ITEMS, invId);
    const r = E.supply.donate(placeId, invId, 1, 'player'); if (!r) return { ok: false, msg: 'The volunteer cannot take that.' };
    P.inventory.remove(invId, 1);
    this.stats.player++;
    const g = garment(invId), name = (g?.name || it.name).toLowerCase();
    E.ledger.note('donation', `The stranger donated a ${name} to ${d.title} (on the rail at £${r.price.toFixed(2)})`);
    this.log.push({ day: E.clock.day, t: this.ctx.time.clockString(), from: 'player', place: placeId, items: [invId] }); if (this.log.length > 30) this.log.shift();
    E.emit('econ:donation', { from: 'player', placeId, items: [invId], count: 1, price: r.price, text: `The stranger handed in a ${name} at ${d.title}` });
    this.ctx.bus.emit('player:donated', { placeId, item: invId, name, price: r.price });
    const staff = E.atCounter(placeId)[0];
    const thanks = this.ctx.time.paused ? `You fold the ${name} on the counter. It will be on the rail by morning, £${r.price.toFixed(2)}.` : `${staff?.first || 'The volunteer'} holds it up to the light. "Oh, that's lovely. That'll go on the rail at £${r.price.toFixed(2)}."`;
    return { ok: true, msg: thanks, price: r.price };
  }
  serialize() { return { st: this.stats }; }
  load(d) { if (d?.st) Object.assign(this.stats, d.st); }
}
