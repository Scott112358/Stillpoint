// Supply: stock per shop and item, morning deliveries paid at wholesale, closing-time waste,
// demand tracking, daily repricing from scarcity and surplus, shortages, and supply shocks.
import { GOODS, SHOPS, PRICE_MIN, PRICE_MAX, round5p, shopOpen, fmtH, nextOpen } from './catalog.js';
import { ensureGarment, isGarment, secondHand } from './clothes.js';
import { ITEMS } from '../player/needs.js';

export class Supply {
  constructor(E) {
    this.E = E; this.shops = new Map(); this.shocks = []; // active: { kind, until, place?, cat?, mult? }
    for (const [id, def] of Object.entries(SHOPS)) {
      const items = new Map();
      for (const [iid, base, cap] of def.items) {
        const g = GOODS[iid]; if (!g) continue;
        items.set(iid, { id: iid, base, cap, cap0: cap, mult: 1, price: round5p(base), was: null, stock: Math.round(cap * (g.service ? 1 : 0.8)), ema: cap * 0.6, sold: 0, unmet: 0, wasted: 0, soldOutAt: null, visSold: 0 });
      }
      this.shops.set(id, { id, def, items, lateUntil: null, delivered: -1, till: 0, takings: 0 });
    }
  }
  shop(id) { return this.shops.get(id) || null; }
  item(placeId, itemId) { return this.shops.get(placeId)?.items.get(itemId) || null; }
  price(placeId, itemId) { const it = this.item(placeId, itemId); return it ? it.price : null; }
  // Workshops replace part of the next wholesale order. A local business
  // must have room, money and a reason to restock before it can take goods.
  receiveOrder(shop,item,qty,unit,seller) {
    const E=this.E,it=this.item(shop,item);
    if(!it||!Number.isInteger(qty)||qty<1||!(unit>0)||E.trade?.closed(shop))return;
    const count=Math.min(qty,Math.floor(it.cap-it.stock));
    const price=Math.round(unit*count*100)/100;
    if(count<1||price<=0||E.ledger.pay(shop,seller,price,'wholesale')!==price)return;
    it.stock+=count;
    return {paid:price,qty:count};
  }
  localDelivery(id,shop,item,qty) {
    const E=this.E, it=this.item(shop,item);
    if(!/^partnership-[1-9]\d*$/.test(id)||!E.ledger.hasAccount(id)||!it||it.donated||
        GOODS[item]?.service||!Number.isInteger(qty)||qty<=0||E.trade?.closed(shop))return;
    const unit=Math.min(it.price,it.base)*.65,space=Math.min(qty,Math.floor(it.cap-it.stock));
    if(space<=0)return;
    const R=E.ctx?.town?.rural;
    const order=R?R.joint(id,item,space,unit):{count:space,fee:0};
    if(!order||!order.count)return;
    const {count,fee}=order,price=Math.round(unit*count*100)/100;
    if(price<=fee||E.ledger.balance(shop)<price+50)return;
    if(order.collect&&!order.collect())return;
    // Inputs and carriage come out of the buyer's single agreed price.
    if(fee)E.ledger.pay(shop,R.account(order.from),fee,'local delivery');
    const paid=E.ledger.pay(shop,id,Math.round((price-fee)*100)/100,'local delivery');
    it.stock+=count;
    return {paid,qty:count};
  }
  stockOf(placeId, key) {
    const s = this.shops.get(placeId); if (!s) return 0;
    const it = s.items.get(key); if (it) return it.stock;
    let n = 0; for (const x of s.items.values()) if (GOODS[x.id].cat === key) n += x.stock; return n;
  }
  sellers(cat, filter) { const out = []; for (const s of this.shops.values()) for (const it of s.items.values()) if (GOODS[it.id].cat === cat && (!filter || filter(s, it))) out.push([s, it]); return out; }
  isOpen(placeId, hour, wd) {
    if (this.E.ctx.town?.society?.isClosed(placeId)) return false;
    const s = this.shops.get(placeId); if (!s) return false;
    if (!shopOpen(this.E.trade?.hours(placeId)||s.def, hour, wd)) return false;
    const svc = this.E.ctx.lives?.stub ? null : this.E.ctx.lives?.service?.(placeId);
    return !(svc && svc.open === false);
  }
  opensAt(placeId) { if(this.E.trade?.closed(placeId))return null; const d = this.E.trade?.hours(placeId)||this.shops.get(placeId)?.def; const c = this.E.syncClock?.() || this.E.clock; return d ? nextOpen(d, c.hour, c.wd) : fmtH(9); }
  demandMult(itemId) {
    let m = this.E.market?.pull(itemId)??1; const cat = GOODS[itemId]?.cat;
    m*=1+.18*(this.E.market?.buzz(itemId)||0);
    for (const s of this.shocks) if (s.demand && (s.cat === cat || s.item === itemId)) m *= s.demand;
    return m;
  }
  // Both ordinary and advert-driven visitors must pay before taking stock.
  visitor(id,item,qty) {
    const it=this.item(id,item);
    if(!it) return 0;
    const units=GOODS[item].service ? qty : Math.min(qty,it.stock);
    if(!units) { it.unmet+=qty; return 0; }
    const paid=this.E.ledger.pay('outside',id,it.price*units,'visitors');
    if(!paid)return 0;
    this.E.stats.visitorSpend+=paid;
    return this.take(id,item,qty,'visitor');
  }
  // Take qty from the shelf; records sales and shortages. Returns qty taken.
  take(placeId, itemId, qty, who) {
    const it = this.item(placeId, itemId); if (!it) return 0;
    const svc = GOODS[itemId].service;
    const n = svc ? qty : Math.min(qty, it.stock);
    if (n < qty) it.unmet += qty - n;
    if (n <= 0) return 0;
    if (!svc) it.stock -= n;
    this.E.market?.sold(itemId,who);
    it.sold += n; if (who === 'visitor') it.visSold += n;
    if (it.donated) { this.lastFrom = it.from?.splice(0, n) || []; if (it.stock <= 0) this.shops.get(placeId).items.delete(itemId); return n; } // second-hand: gone when sold
    if (!svc && it.stock <= 0 && it.soldOutAt == null) this.soldOut(placeId, it);
    return n;
  }
  soldOut(placeId, it) {
    const E = this.E; const t = E.clock; it.soldOutAt = t.hour;
    const cat = GOODS[it.id].cat; const name = E.itemLower(it.id); const shop = this.shops.get(placeId).def.title;
    E.ledger.note('shortage', `${shop} sold out of ${name} at ${fmtH(t.hour)}`, t);
    E.emit('econ:shortage', { category: cat, placeId, item: it.id, hour: t.hour, day: t.day, text: `${shop} had sold out of ${name} by ${fmtH(t.hour)}` });
    E.stats.shortages++;
  }
  // ── deliveries (morning) ────────────────────────────────
  deliverDue(hour, day) {
    for (const s of this.shops.values()) {
      const due = s.lateUntil != null ? s.lateUntil : s.def.deliver;
      if (Math.floor(due) !== hour || s.delivered === day) continue;
      if (this.E.trade?.closed(s.id)||this.E.ctx.town?.society?.isClosed(s.id)) { s.delivered = day; this.resetDay(s); continue; }
      if ((s.def.every || 1) > 1 && day % s.def.every !== 0) { s.delivered = day; this.reprice(s); this.resetDay(s); continue; }
      this.deliver(s, day);
    }
  }
  deliver(s, day) {
    const E = this.E; s.delivered = day; s.lateUntil = null;
    this.reprice(s);
    const got = {}; let cost = 0; const short = [];
    const dark=E.trade?.dark(s.id);
    const blocked = this.shocks.find((k) => k.kind === 'storm' && k.until >= day);
    for (const it of s.items.values()) {
      const g = GOODS[it.id]; if (g.service) { it.stock = it.cap; continue; }
      if (blocked && (it.id === 'fish' || it.id === 'fuel')) { short.push(it.id); continue; }
      if (s.def.charity) { if (!it.donated && !isGarment(it.id)) { const n = Math.max(0, Math.min(it.cap, Math.ceil(it.cap * (0.25 + 0.2 * this.E.rng()))) - it.stock); if (n) { it.stock += n; got[it.id] = n; } } continue; } // the public's bags of bric-a-brac (no money changes hands)
      if (it.donated || dark&&g.perish) continue;
      // order: recent demand plus a buffer that grows after a sell-out
      const fri = s.def.friday && E.clock.wd === 4 ? s.def.friday : 1;
      // Fresh lines can shrink to one pack. Do not bin a quarter shelf
      // every night or buy two full buffers on successive hot days.
      const floor=g.perish?1:Math.ceil(it.cap*.25);
      const extra=it.soldOutAt!=null?1.35:g.perish?1.04:1.12;
      const forecast=it.ema*(s.def.every||1)*extra*Math.sqrt(this.demandMult(it.id));
      const want = Math.min(Math.round(it.cap*fri), Math.max(floor,Math.ceil(forecast*fri)));
      const need = Math.max(0, want - it.stock); if (!need) continue;
      const unit = it.base * g.cost * this.costMult(g.cat,it.id);
      const crop=this.shocks.some(x=>x.kind==='harvest'&&x.items.includes(it.id));
      let qty = crop?Math.ceil(need*.62):need;
      const afford = Math.floor(E.ledger.bal(s.id) / Math.max(1, Math.round(unit * 100)));
      if (afford < qty) { qty = Math.max(0, afford); short.push(it.id); }
      if (!qty) continue;
      qty-=E.ctx?.town?.rural?.reserve(s.id,it.id,qty,unit)||0;
      if(!qty)continue;
      const payee = it.id === 'fish' ? null : 'outside';
      const local = it.id === 'newspaper' && E.ventures?.editions.wholesale(s.id,qty,unit);
      const paid = local || (payee ? E.ledger.pay(s.id, 'outside', unit * qty, 'wholesale') : E.payFishers(s.id, unit * qty, day));
      if (paid <= 0) continue;
      it.stock += qty; got[it.id] = qty; cost += paid;
    }
    this.resetDay(s);
    E.emit('econ:restock', { placeId: s.id, items: got, cost: +cost.toFixed(2), short, day });
    if (short.length) E.ledger.note('supply', `${s.def.title}: short delivery (${short.map((i) => E.itemLower(i)).join(', ')})${blocked ? ' - harbour road closed' : ''}`);
  }
  resetDay(s) { s.primed = true; for (const it of s.items.values()) { it.sold = 0; it.unmet = 0; it.wasted = 0; it.soldOutAt = null; it.visSold = 0; } }
  costMult(cat,id) { let m = 1; for (const k of this.shocks) if (k.cost && (!k.cat || k.cat === cat) && (!k.items||k.items.includes(id))) m *= k.cost; return m; }
  // Daily repricing from yesterday's trade: sold out early -> up; lots binned or left -> down; else drift home.
  reprice(s) {
    const E = this.E; if (!s.primed) return; // no trading history yet
    // Review margins while the business is borrowing or behind on pay.
    // Price bands still apply and shoppers can still decline or substitute.
    const debt=E.payroll?.loans?.[s.id]||0;
    const behind=E.payroll?.claims?.some(c=>c.payer===s.id);
    const wages=(E.market?.living.state.terms[s.id]?.rise||0)/100;
    // Recover a fraction of the last week's loss at a time, even before a
    // loan is needed. Market demand and each price band still limit the rise.
    const sales=E.mon?.shopSum?.(s.id,0,7)||0,profit=E.mon?.shopSum?.(s.id,4,7)||0;
    const loss=sales>100&&E.mon.rows.length>=7?Math.min(.26,Math.max(0,-profit/sales)):0;
    const floor=1+Math.min(.38,wages*.45+loss+(behind ? 0.26:Math.min(.22,debt/700*.1)));
    for (const it of s.items.values()) {
      const g = GOODS[it.id]; if (g.service || it.fixed) continue; // (second-hand prices are set by the volunteers)
      const demand = it.sold + it.unmet;
      const premium=E.market?.pressure(s.id,it)||0;
      it.ema = it.ema * 0.55 + demand * 0.45;
      const open = s.def.open, len = open[1] - open[0];
      let m = it.mult;
      if (it.soldOutAt != null) {
        const early = Math.max(0, (open[1] - it.soldOutAt) / len);           // 0 = at close, 1 = at opening
        if (early > 0.1 && it.cap < it.cap0 * 2) { it.cap = Math.min(it.cap0 * 2, Math.ceil(it.cap * 1.15)); E.stats.capUps = (E.stats.capUps || 0) + 1; }
        const miss = Math.min(1, it.unmet / Math.max(1, it.sold));
        m *= 1 + 0.02 + 0.06 * early + 0.04 * miss;
      } else if (it.wasted > it.cap * 0.35 || (demand < it.cap * 0.2 && it.stock > it.cap * 0.6)) { m *= 0.95; if (it.cap > it.cap0) it.cap = Math.max(it.cap0, Math.floor(it.cap * 0.95)); }
      else m += (floor - m) * 0.12;
      // Move towards a temporary target. Never compound a multi-day cost shock.
      const markup=(this.costMult(g.cat,it.id)-1)*.65;
      if(markup||premium)m+=.48*Math.max(0,1+markup+premium-m);
      if((loss||wages||behind)&&m<floor&&!it.wasted){
        m+=.42*(floor-m);
        it.marketNote=[it.marketNote,loss?'trading losses':wages?'higher wages':'unpaid wages'].filter(Boolean).join(', ');
      }
      m = Math.max(g.band?.[0] ?? PRICE_MIN, Math.min(g.band?.[1] ?? PRICE_MAX, m));
      it.mult = m;
      const np = round5p(it.base * m);
      if (np !== it.price) {
        const from = it.price; it.was = from; it.price = np;
        E.emit('econ:price', { item: it.id, placeId: s.id, from, to: np, day: E.clock.day });
        if (Math.abs(np - from) / from >= 0.06) E.ledger.note('price', `${s.def.title}: ${E.itemLower(it.id)} £${from.toFixed(2)} -> £${np.toFixed(2)}`);
        E.stats.priceMoves++;
      } else it.was = null;
    }
  }
  // Closing time: bin perishables, cash up.
  closeDue(hour) {
    const E = this.E;
    for (const s of this.shops.values()) {
      if (Math.ceil((E.trade?.hours(s.id)||s.def).open[1]) % 24 !== hour) continue; // the first hourly pass at or after closing (a 23:30 close is cashed up at 00:00, not 23:00)
      let binned = 0;
      for (const it of s.items.values()) if (GOODS[it.id].perish && it.stock > 0) { it.wasted += it.stock; binned += it.stock * it.base * GOODS[it.id].cost; it.stock = 0; }
      if (binned > 4) E.stats.waste += binned;
      if (s.till > 0) {
        E.ledger.note('till', `${s.def.title} cashed up £${(s.till / 100).toFixed(2)} over. Nobody remembers taking it.`);
        E.emit('econ:tillOver', { placeId: s.id, amount: s.till / 100, staff: E.staffAt(s.id).map((n) => n.id), text: `The till at ${s.def.title} was £${(s.till / 100).toFixed(2)} over at closing, and nobody could say why.` });
        s.till = 0;
      }
    }
  }
  // ── donations (charity shops) ───────────────────────────
  // A garment handed in at a charity shop goes on the rail at a second-hand price (£1-£8) and keeps its look and
  // its donor: from = ['player' | npc id | 'outside', ...] (the next unit sold carries the first donor). -> item
  donate(placeId, itemId, qty = 1, from = 'outside', price = null) {
    const s = this.shops.get(placeId); if (!s || !s.def.charity || qty <= 0) return null;
    const g = GOODS[itemId] || ensureGarment(GOODS, ITEMS, itemId); if (!g) return null;
    let it = s.items.get(itemId);
    if (!it) { const base = price ?? (isGarment(itemId) ? secondHand(itemId) : 1); it = { id: itemId, base, cap: qty, cap0: qty, mult: 1, price: round5p(base), was: null, stock: 0, ema: 0, sold: 0, unmet: 0, wasted: 0, soldOutAt: null, visSold: 0, donated: true, fixed: true, from: [], day: this.E.clock.day }; s.items.set(itemId, it); }
    it.stock += qty; it.cap = Math.max(it.cap, it.stock); (it.from ||= []).push(...Array(qty).fill(from));
    return it;
  }
  donatedAt(placeId) { const s = this.shops.get(placeId); return s ? [...s.items.values()].filter((it) => it.donated && it.stock > 0) : []; }
  // ── shocks ──────────────────────────────────────────────
  expire(day) { this.shocks = this.shocks.filter((k) => k.until >= day); }
  add(shock) { this.shocks.push(shock); }
  // ── reporting ───────────────────────────────────────────
  market() {
    const out = {};
    for (const s of this.shops.values()) for (const it of s.items.values()) {
      const g = GOODS[it.id]; const c = out[g.cat] || (out[g.cat] = { supply: 0, demand: 0, unmet: 0, sold: 0, priceIndex: 0, _w: 0, shortages: [] });
      if (!g.service) c.supply += it.stock;
      c.sold += it.sold; c.unmet += it.unmet; c.demand += it.sold + it.unmet;
      c.priceIndex += it.mult * it.base; c._w += it.base;
      if (!g.service && it.stock <= 0 && this.isOpen(s.id, this.E.clock.hour, this.E.clock.wd)) c.shortages.push({ placeId: s.id, item: it.id });
    }
    for (const c of Object.values(out)) { c.priceIndex = +(c.priceIndex / (c._w || 1)).toFixed(3); delete c._w; }
    out.power = this.E.power();
    return out;
  }
  serialize() {
    const shops = {};
    for (const s of this.shops.values()) shops[s.id] = { d: s.delivered, l: s.lateUntil, t: s.till, p: s.primed, floors: Object.fromEntries([...s.items.values()].filter(it => !it.donated).map(it => [it.id, it.cap0])), notes:[...s.items.values()].filter(it=>it.marketNote).map(it=>[it.id,it.marketNote]), i: [...s.items.values()].map((it) => [it.id, it.stock, +it.mult.toFixed(4), it.price, +it.ema.toFixed(2), it.sold, it.unmet, it.soldOutAt, it.cap, ...(it.donated ? [it.base, 1, it.from || [], it.day ?? 0] : [])]) };
    return { shops, shocks: this.shocks };
  }
  load(d) {
    if (!d) return; this.shocks = d.shocks || [];
    for (const [id, sd] of Object.entries(d.shops || {})) {
      const s = this.shops.get(id); if (!s) continue;
      for (const [iid, it] of [...s.items]) if (it.donated) s.items.delete(iid); // a load replaces second-hand stock (build-time and later donations alike)
      const notes=new Map(sd.notes||[]);for(const it of s.items.values())it.marketNote=notes.get(it.id);
      s.delivered = sd.d; s.lateUntil = sd.l; s.till = sd.t || 0; s.primed = sd.p ?? true;
      for (const [iid, stock, mult, price, ema, sold, unmet, soa, cap, base, dn, from, dday] of sd.i || []) {
        if (dn && !s.items.has(iid) && stock > 0) { const it = this.donate(id, iid, stock, 'outside', base); if (it) { it.from = from || []; it.day = dday || 0; } continue; } // a donated one-off
        const it = s.items.get(iid); if (!it) continue;
        // Never inherit the title village's shelf sizes. Old slots only
        // stored the current capacity, so use that as their starting point.
        it.cap0 = sd.floors?.[iid] ?? cap ?? it.cap0;
        Object.assign(it, { stock, mult, price, ema, sold, unmet, soldOutAt: soa, cap: cap || it.cap0 });
      }
    }
  }
}
