// What people buy when they turn up somewhere: meals out, pints, the weekly shop, medicine,
// clothes. Sold-out shelves make them switch shop, substitute, or go without (and say so).
// Also day-trippers (outside money) and the fallback errand runner that sends someone shopping
// when the cupboard is bare (until LIVES schedules shopping itself).
import { inspected, shelfBias } from '../minds/inquiry-effects.js';
import { rememberedAd } from '../minds/notices.js';
import { GOODS, shopOpen } from './catalog.js';
import { line } from './lines.js';
import { consumedAtCounter } from '../lives/meals.js';

const MENU = {
  cafe: { food: ['sandwich', 'cake'], drink: ['coffee', 'tea'] },
  bakery: { food: ['sausage_roll', 'pastry', 'scone'], drink: ['tea', 'coffee'] },
  pub: { food: ['pie', 'ploughmans', 'sandwich'], drink: [] },
  cornershop: { food: ['sandwich', 'crisps', 'chocolate'], drink: ['water'] },
  market: { food: ['apple', 'banana', 'strawberries'], drink: [] },
  chippy: { food: ['fish_chips', 'chips'], drink: [] },
  newsagent: { food: ['chocolate', 'crisps'], drink: ['water'] },
  gym: { food: ['protein_bar'], drink: ['water'] },
};
// The original shelf quantities serve the 100-person village (99 shoppers plus Nell).
const CATALOGUE_RESIDENTS = 99;
const TRADE = 0.75; // day-trippers cover this share of a shop's wages and overheads
const PANTRY_CATS = new Set(['food', 'drink', 'health', 'medicine', 'clothing']);
const has = (n, t) => n.traits?.includes(t);

export class Shoppers {
  constructor(E, rng) { this.E = E; this.rng = rng; this.errands = new Map(); this.sendQ = []; this.sayQ = []; this.hhIdx = 0; }
  // One purchase for an NPC. opts.optional: skip if it looks too dear (price elasticity).
  buy(npc, placeId, itemId, qty = 1, opts = {}) {
    const E = this.E, it = E.supply.item(placeId, itemId); if (!it) return { ok: false, reason: 'not sold' };
    if (opts.optional) {
      const dear = it.price / it.base, poor = E.moneyNeed(npc.id) < 0.25;
      const caution=npc.age<18?npc.development?.careful:npc.lifeStory?.careful;
      const sensitivity=has(npc,'frugal')||caution>=60?4:caution<25?1.6:2.2;
      const p = Math.min(1, 1.15 / Math.pow(dear, sensitivity)) * (poor ? 0.5 : 1);
      if (this.rng() > p) { if (dear > 1.18 && this.rng() < 0.4) this.react(npc, 'pricey', { item: E.itemShort(itemId), price: it.price.toFixed(2) }, placeId, itemId); return { ok: false, reason: 'too dear' }; }
    }
    return E.buy(npc.id, placeId, itemId, qty, { partial: opts.partial, quiet: true });
  }
  visit(npc, placeId, kind, o = {}) {
    const E = this.E; if (!E.supply.shop(placeId) || !npc) return;
    E.stats.visits++;
    if (kind === 'eat') {
      this.eatOut(npc,placeId,placeId!=='pub');
      if(placeId==='pub')E.market?.visit(npc,placeId);
      return;
    }
    if (kind === 'pub') return this.pub(npc);
    if (kind === 'leisure' && placeId === 'gym') { this.buy(npc, 'gym', 'gym_pass', 1, { optional: true }); E.market?.visit(npc,placeId); return; }
    if (kind === 'shop' || kind === 'errand' || kind === 'browse') {
      const h = E.households.of(npc.id);
      // A teenager sent on a specific emergency food run can actually do
      // that shopping. Ordinary visits and adult purchases stay separate.
      if (h && npc.age>=13 && npc.age<16 && kind==='shop' && npc.plan?.some(b=>
        b.errand && b.act==='shopping' && b.place===placeId && b.s<=E.clock.hour && E.clock.hour<b.e)) {
        return this.forList(npc,placeId,h,{...o,essentials:true});
      }
      if (npc.age >= 16 && h) { const big = o.big || (o.sim && npc.plan?.some((b) => b.place === placeId && /big shop/.test(b.text || '') && Math.abs(b.s - E.clock.hour) < 0.25)) || /big shop/.test(`${npc.goalBlock?.text || ''} ${npc.goalBlock?.act || ''}`) || (placeId === 'supermarket' && kind !== 'errand' && this.rng() < 0.5); if (big && E.clothes?.bigShop?.(npc, placeId, h)) { /* the weekly shop: econ/clothes-npc.js */ } else this.forList(npc, placeId, h, o); }
      E.market?.visit(npc,placeId);
      if (npc.age < 18 || this.rng() < 0.25) { const m = MENU[placeId]; if (m?.food.length) this.buy(npc, placeId, m.food[Math.floor(this.rng() * m.food.length)], 1, { optional: true }); }
      if (placeId === 'newsagent' || (placeId === 'cornershop' && this.rng() < 0.3)) if (npc.age > 40 && this.rng() < 0.45) this.buy(npc, placeId, 'newspaper', 1, { optional: true });
    }
  }
  eatOut(npc, placeId, withDrink) {
    const m = MENU[placeId]; if (!m) return;
    const h=this.E.clock.hour, ate=npc.life?.ate;
    const due=(h>=11.5 && h<15 && !ate?.l) || (h>=17.5 && h<21 && !ate?.d);
    const hungry = due || (npc.needs?.hunger ?? 0.5) > 0.35 || this.rng() < 0.5;
    if (hungry && m.food.length) this.pickFrom(npc, placeId, m.food);
    if (withDrink && m.drink.length) this.pickFrom(npc, placeId, m.drink);
  }
  // Try the favourite, then substitutes on the same menu; nothing left = go without.
  pickFrom(npc, placeId, list) {
    const E = this.E; const start = Math.floor(this.rng() * list.length);
    const want = list[start];
    for (let k = 0; k < list.length; k++) {
      const id = list[(start + k) % list.length]; const it = E.supply.item(placeId, id); if (!it) continue;
      if (it.stock <= 0 && !GOODS[id].service) { if (k === 0) it.unmet++; continue; }
      const r = this.buy(npc, placeId, id, 1, { optional: k === 0 });
      if (r.ok) consumedAtCounter(E,npc,id,GOODS[id].cat==='drink');
      if (r.ok) { if (k > 0) { E.stats.substituted++; if (this.rng() < 0.35) this.react(npc, 'substitute', { want: E.itemShort(want), item: E.itemShort(id) }, placeId, want); } return true; }
      if (r.reason === 'too dear' || r.reason === 'cannot afford') return false;
    }
    const s = E.supply.shop(placeId);
    E.emit('econ:soldOut', { npc: npc.id, name: npc.name, placeId, item: want, category: GOODS[want].cat, reaction: 'without', alt: null, text: `${s.def.title} had sold out of what I wanted` });
    this.react(npc, 'without', { item: E.itemShort(want) }, placeId, want);
    return false;
  }
  pub(npc) {
    const r = this.rng;
    this.E.market?.visit(npc,'pub');
    if (this.E.clock.hour >= 12 && this.E.clock.hour < 21 && (npc.needs?.hunger ?? 0) > 0.5) this.pickFrom(npc, 'pub', MENU.pub.food);
    if (r() < 0.25 && this.buy(npc, 'pub', 'crisps', 1, { optional: true }).ok) consumedAtCounter(this.E,npc,'crisps',false);
  }
  // Household shopping at this shop: buy towards each list entry the shop can serve.
  forList(npc, placeId, h, o) {
    const E = this.E; const s = E.supply.shop(placeId); let list = E.households.shoppingList(h).filter((e) => PANTRY_CATS.has(e.cat));
    if (o.essentials) {
      list=list.filter(e=>e.urgent && ['food','drink'].includes(e.cat))
        .map(e=>({...e,qty:Math.min(e.qty,h.members.length*2)}));
      if (!list.length) return;
    }
    if (!list.length && o.kind !== 'errand') { // a routine top-up: bread or milk
      const top = ['milk', 'bread', 'groceries'].filter((id) => s.items.has(id));
      if (top.length && this.rng() < 0.55) list = [{ cat: GOODS[top[0]].cat, qty: 2, urgent: false }];
    }
    // the household purse: a skint shopper uses money from whoever in the house has it
    let buyer = npc.id;
    if (o.essentials) buyer=E.households.payer(h);
    else if (E.ledger.bal(npc.id) < 3000) { const p = E.households.payer(h); if (p && E.ledger.bal(p) > E.ledger.bal(npc.id)) buyer = p; }
    for (const e of list) {
      if (e.cat === 'clothing' && E.clothes?.buyFor) { // a real garment for a real person (econ/clothes-npc.js)
        const r = E.clothes.buyFor(npc, buyer, placeId, h, e); if (r?.broke) { this.broke(npc, h, 'clothing'); break; } if (r?.handled) continue;
      }
      const cands = [...s.items.values()].filter((it) => serves(it.id, e.cat));
      if (!cands.length) continue;
      const value=it=>E.market?.unitValue(npc,it,pv(it.id,e.cat))??it.price/pv(it.id,e.cat);
      cands.sort((a,b)=>value(a)-value(b));
      let need = e.qty, soldOut = true, broke = false;
      for (const it of cands) {
        if (need <= 0) break;
        if (it.stock <= 0) { it.unmet += Math.ceil(need / pv(it.id, e.cat)); continue; }
        soldOut = false;
        const units = Math.min(it.stock, Math.max(1, Math.ceil(need / pv(it.id, e.cat))));
        const r = E.buy(buyer, placeId, it.id, units, { partial: true, quiet: true, afford: true });
        if (!r.ok) { broke = r.reason === 'cannot afford'; break; }
        const got = r.qty || units;
        E.market?.remember(npc,it.id);
        if (e.cat === 'clothing') { if (e.for) { h.wear[e.for] = 0; if (h.want) delete h.want[e.for]; } need = 0; }
        else { E.households.stockUp(h, GOODS[it.id].pantry, got); need -= got * pv(it.id, e.cat); }
      }
      if (broke) { this.broke(npc, h, e.cat); break; }
      if (soldOut && (e.urgent || o.kind === 'errand')) { this.soldOut(npc, placeId, cands[0].id, e, o); break; }
    }
  }
  broke(npc, h, cat) {
    const E = this.E; E.stats.cantAfford++;
    if (h.brokeDay !== E.clock.day) {
      h.brokeDay = E.clock.day;
      E.ledger.note('broke', `${npc.name} couldn't afford the ${cat} shopping`);
      E.emit('econ:cantAfford', { npc: npc.id, householdId: h.id, category: cat, text: `couldn't afford the ${cat} shopping` });
      this.react(npc, 'broke', {}, null, null);
    }
  }
  soldOut(npc, placeId, itemId, entry, o) {
    const E = this.E, h = E.households.of(npc.id), hop = o.hop || 0;
    if (h) h.soldOut[placeId] = E.clock.day;
    const alt = hop < 2 ? this.bestShop(npc, [entry.cat], { exclude: placeId }) : null;
    let p = 0.6 + (entry.urgent ? 0.2 : 0);
    if (has(npc, 'impatient') || has(npc, 'grumpy') || has(npc, 'stubborn')) p -= 0.3;
    if (has(npc, 'careful') || has(npc, 'kind') || has(npc, 'anxious')) p += 0.15;
    const reaction = alt && this.rng() < p ? 'switch' : 'without';
    const shop = E.supply.shop(placeId).def.title, altName = alt ? E.supply.shop(alt).def.title : null;
    const item = E.itemLower(itemId), short = E.itemShort(itemId);
    E.ledger.note('soldOut', reaction === 'switch' ? `${npc.name} found ${shop} out of ${item} and tried ${altName}` : `${npc.name} found ${shop} out of ${item} and went without`);
    E.emit('econ:soldOut', { npc: npc.id, name: npc.name, placeId, item: itemId, category: entry.cat, reaction, alt, text: reaction === 'switch' ? `${shop} was out of ${item}, so I went to ${altName}` : `${shop} was out of ${item}; went without` });
    if (reaction === 'switch') { E.stats.switched++; this.react(npc, 'switch', { item: short, alt: altName }, placeId, itemId); this.send(npc, alt, hop + 1, o.sim); }
    else { E.stats.wentWithoutShop++; this.react(npc, has(npc, 'grumpy') || has(npc, 'impatient') ? 'grumbleWithout' : 'without', { item: short }, placeId, itemId); }
  }
  react(npc, kind, vars, placeId, itemId) {
    const text = line(this.rng, kind, vars); if (!text) return;
    if (!this.E.simulating && npc.say) {
      if (npc.hidden) this.sayQ.push({ npc, text, until: this.E.ctx.time.worldSeconds + 1200 }); // say it on the way out
      else if (npc.distCam != null && npc.distCam < 45) npc.say(text, 3.5);
    }
    this.E.emit('econ:remark', { npc: npc.id, kind, placeId, item: itemId, text });
  }
  // Best open shop for some categories: coverage, then price, then distance. Frugal folk favour the market.
  bestShop(npc, cats, { exclude, trace } = {}) {
    const E = this.E, c = E.clock, h = E.households.of(npc.id);
    if (cats.length === 1 && cats[0] === 'clothing' && E.clothes?.pickShop) { const p = E.clothes.pickShop(npc, null, exclude); if (p) return p; }
    let best = null, bs = -Infinity, ordinary=null, base=-Infinity, positive, negative;
    const checks=E.simulating?[]:inspected(E.ctx,npc);
    const tools=E.ventures?.editions;
    const compare=tools?.used(npc.id,'basket'), checkStock=tools?.used(npc.id,'shops');
    for (const s of E.supply.shops.values()) {
      if (s.id === exclude || !s.def.errand || !E.supply.isOpen(s.id, c.hour, c.wd) || !E.supply.isOpen(s.id, Math.min(23.9, c.hour + 0.5), c.wd)) continue;
      if (h?.soldOut[s.id] === c.day) continue;
      let cover = 0, px = 0, fill = 0;
      for (const cat of cats) { const its = [...s.items.values()].filter((it) => serves(it.id, cat)); if (its.length) { cover++; px += Math.min(...its.map((it) => it.mult)); fill += Math.max(...its.map((it) => (it.cap ? it.stock / it.cap : 1))); } }
      if (!cover) continue;
      const d = E.distTo(npc, s.id);
      const economise=compare||E.market?.plan(npc)==='economise'||E.market?.afford(npc).tight;
      if(economise){
        // Compare prices per portion, not the size of the discount on this shop's own list.
        px=0;
        for(const cat of cats){
          const values=[...s.items.values()].filter(it=>serves(it.id,cat)&&it.stock>0).map(it=>it.price/pv(it.id,cat));
          if(values.length)px+=Math.min(...values);
          else if([...s.items.values()].some(it=>serves(it.id,cat)))px+=5;
        }
      }
      // integrator (round 4): distance matters more, thin shelves put people off, and everyone has a
      // stable personal favourite (hash of npc+shop) so the town doesn't all converge on Patel's.
      const fav = (((hashStr(npc.id + s.id) % 1000) / 1000) - 0.5) * 1.4;
      const score = (checkStock ? Math.min(1,fill/cover) : 0) + rememberedAd(E,npc,cats,s) + cover * 3 - px / cover * (economise?2.3:1.5) - d / 110 + Math.min(0, fill / cover - 0.35) * 3 + fav + (has(npc, 'frugal') && s.id === 'market' ? 0.8 : 0) + (s.id === 'cornershop' ? 0.1 : 0) + (s.def.big ? (cats.length >= 2 ? 0.9 : 0.25) : 0) + Math.log(E.api?.appeal?.(s.id) || 1) * 4;
      const note=checks.find(a=>a.place===s.id);
      const bias=shelfBias(npc,note,s,item=>cats.some(cat=>serves(item,cat)));
      if(score>base){base=score;ordinary=s.id;negative=bias<0?note:null;}
      if(score+bias>bs){bs=score+bias;best=s.id;positive=bias>0?note:null;}
    }
    if(trace&&ordinary!==best&&(positive||negative)){
      trace.event=(positive||negative).event;
      trace.previous=ordinary;
    }
    return best;
  }
  // ── errands (fallback until LIVES schedules shopping) ───
  send(npc, placeId, hop, sim) {
    if (sim || this.E.simulating) { this.visit(npc, placeId, 'errand', { hop, sim: true, kind: 'errand' }); return; }
    this.sendQ.push({ npc, placeId, hop }); // deferred: never re-task an NPC inside its own arrival event
  }
  speak() {
    const now = this.E.ctx.time.worldSeconds;
    this.sayQ = this.sayQ.filter((q) => { if (now > q.until) return false; if (q.npc.hidden) return true; if (q.npc.distCam < 45) q.npc.say(q.text, 3.5); return false; });
  }
  flush() {
    const E = this.E;
    while (this.sendQ.length) {
      const { npc, placeId, hop } = this.sendQ.shift();
      if (!this.free(npc, true)) continue;
      const rec = { placeId, hop, t: E.ctx.time.worldSeconds };
      this.errands.set(npc.id, rec);
      npc.goTo(placeId, { enter: true, then: 'release', econErrand: true }).then((ok) => { if (!ok && this.errands.get(npc.id) === rec) this.errands.delete(npc.id); });
      E.stats.errands++;
    }
  }
  free(npc, continuing) {
    if (!npc || npc.role !== 'townsfolk' || npc.carried || npc.talkingToPlayer || npc.onBus || npc.queueStop) return false;
    if (npc.override && !(continuing && npc.override.econErrand)) return false;
    const h = this.E.ctx.time.hour;
    // A booked pitch shift is a commitment too. Routine errands can wait.
    if (npc.plan?.some(b => b.s < h + 1 && b.e > h &&
      (b.kind === 'work' || b.tag?.startsWith?.('pitch/counter/')))) return false;
    if (this.E.ctx.town?.society?.reserved?.(npc.id,h,h+1)) return false;
    const k = npc.goalBlock?.kind; return continuing || ['home', 'leisure', 'stroll', 'browse', 'visit', 'eat', 'shop'].includes(k);
  }
  arrived(npc, place) {
    const e = this.errands.get(npc.id); if (!e || e.placeId !== place) return false;
    this.errands.delete(npc.id); this.visit(npc, place, 'errand', { hop: e.hop, kind: 'errand' }); return true;
  }
  // Every 10 game minutes, fallback or not: an errand (a fallback trip, or a sold-out hop to the next shop) ends
  // when it has gone on for 2.5 h or the person's shift is starting, so nobody misses work over a newspaper.
  expire() {
    const E = this.E, h = E.ctx.time.hour, now = E.ctx.time.worldSeconds;
    for (const [id, e] of this.errands) {
      const n = E.npc(id), due = n?.plan?.some((b) => b.kind === 'work' && b.s <= h + 0.25 && b.e > h);
      if (now - e.t > 9000 || due) { this.errands.delete(id); if (n?.override?.econErrand) n.setOverride(null); }
    }
  }
  // Every 10 game minutes: look at a few households; send someone out if the cupboard is bare.
  dispatch(sim) {
    const E = this.E, c = E.clock;
    if (c.hour < 8 || c.hour >= 20) return;
    if (!sim && this.errands.size >= 5) return;
    const hs = [...E.households.map.values()]; if (!hs.length) return;
    for (let k = 0; k < 10; k++) {
      const h = hs[this.hhIdx++ % hs.length];
      if (h.errandDay === c.day && (h.errandsToday || 0) >= 2) continue;
      const list = E.households.shoppingList(h).filter((e) => PANTRY_CATS.has(e.cat) && (e.urgent || this.rng() < 0.12));
      if (!list.length) continue;
      const npc = h.members.map((id) => E.npc(id)).filter((n) => n && n.age >= 16 && (sim || this.free(n)))[0];
      if (!npc) continue;
      const place = this.bestShop(npc, list.map((e) => e.cat)); if (!place) continue;
      if (h.errandDay !== c.day) { h.errandDay = c.day; h.errandsToday = 0; } h.errandsToday++;
      if (sim) this.visit(npc, place, 'errand', { hop: 0, sim: true, kind: 'errand' }); else { this.send(npc, place, 0); if (this.errands.size + this.sendQ.length >= 5) return; }
    }
  }
  // Fuel: car households fill up at the marina pump on the way to or from work.
  fuel(h, panic) {
    const E = this.E; if (!h.car || (h.tank >= 10 && !(panic && h.tank < 32))) return;
    const npc = E.npc(E.households.payer(h)); if (!npc) return;
    const want = Math.round(42 - h.tank);
    const r = E.buy(npc.id, 'marina', 'fuel', want, { partial: true, quiet: true, afford: true });
    if (r.ok) h.tank += r.qty;
    else if (r.reason === 'sold out' && h.fuelDry !== E.clock.day) {
      h.fuelDry = E.clock.day;
      E.emit('econ:soldOut', { npc: npc.id, name: npc.name, placeId: 'marina', item: 'fuel', category: 'fuel', reaction: 'without', alt: null, text: 'the marina pump had run dry' });
      E.ledger.note('soldOut', `${npc.name} found the marina pump dry`); E.stats.wentWithoutShop++;
    }
  }
  // Footfall from outside is scaled per shop so that, in average weather, day-trippers cover its wage
  // bill and overheads (TRADE x). What locals spend, and what shortages and waste cost, decide profit or loss.
  calibrate(npcs, JOBS, WAGES, worksToday, opening=false) {
    const E = this.E;
    for (const s of E.supply.shops.values()) {
      const d = s.def;
      // Size household staples once, before the visitor forecast. Replanning
      // or loading a slot must never refill shelves or compound this factor.
      if (opening && d.errand && npcs.length > CATALOGUE_RESIDENTS) {
        for (const [id, , base] of d.items) {
          const it = s.items.get(id);
          if (!it || it.donated || !GOODS[id].pantry) continue;
          const cap = Math.round(base * npcs.length / CATALOGUE_RESIDENTS);
          it.cap = it.cap0 = cap;
          it.stock = Math.round(cap * 0.8);
          it.ema = cap * 0.6;
        }
      }
      if (!d.visitors) { s.scale = 0; continue; }
      let wages = 0;
      for (const n of npcs) { const w = WAGES[n.jobKey], j = JOBS[n.jobKey]; if (!w || w[1] !== s.id || !j?.shift) continue; let days = 0; for (let k = 0; k < 7; k++) if (worksToday(j, k)) days++; wages += w[0] * (j.shift[1] - j.shift[0]) * days / 7; }
      const over = (d.rates || 0) + (d.power || 0) + (d.staffCost || 0);
      const pool = [...s.items.values()].filter((it) => !GOODS[it.id].npc && !it.donated);
      // Forecast at normal prices and advertised hours. A temporary
      // closure today must not imply zero trading hours for the week.
      let wsum = 0, msum = 0; for (const it of pool) { const w = 1 / Math.sqrt(it.base); wsum += w; msum += w * it.base * (1 - GOODS[it.id].cost) * (it.id === 'fuel' ? 25 : 1); }
      const margin = msum / Math.max(1e-6, wsum);
      let curve = 0; for (let h = 0; h < 24; h++) for (let wd = 0; wd < 7; wd++) if (shopOpen(d, h + 0.5, wd)) curve += this.curve(s.id, h + 0.5) * (wd >= 5 ? 1.55 : 1) / 7;
      // Passes and consultations serve a wider catchment than high street shops.
      const need = (wages + over) * (d.charity||['gym','vet'].includes(s.id) ? 1 : TRADE);
      s.scale = Math.max(1, need / Math.max(0.5, margin * curve * d.visitors));
      // size the shelves for the expected trade: day-trippers' share of each line, plus locals
      for (const it of pool) {
        const exp = (curve * d.visitors * s.scale) * (1 / Math.sqrt(it.base)) / wsum * (it.id === 'fuel' ? 25 : 1);
        if (GOODS[it.id].service) continue;
        const cap = Math.max(it.cap, Math.ceil(exp * 1.5 * (d.every || 1)));
        if (cap > it.cap) { it.cap = it.cap0 = cap; if(opening) it.stock = Math.round(cap * 0.8); }
        if(opening) it.ema = Math.max(it.ema, exp * 1.2);
      }
      s.calib = { wages: +wages.toFixed(0), over, margin: +margin.toFixed(2), perDay: +(curve * d.visitors * s.scale).toFixed(1) };
    }
  }
  curve(placeId, h) { return placeId === 'pub' ? (h >= 17 ? 1.5 : 0.5) : placeId === 'chippy' ? (h >= 17 && h < 20 ? 1.6 : h >= 12 && h < 14 ? 1.1 : 0.4) : (h >= 10 && h < 15 ? 1 : 0.55); }
  // Day-trippers: outside money, real stock. Sunny weekends clear the bakery shelves.
  visitors(placeId) {
    const E = this.E, s = E.supply.shop(placeId), c = E.clock; if (!s || !s.def.visitors) return;
    if (!E.supply.isOpen(placeId, c.hour, c.wd)) return;
    const h = c.hour, w = E.weather;
    const curve = this.curve(placeId, h);
    const seaside = ['bakery', 'cafe', 'chippy', 'newsagent', 'market', 'marina'].includes(placeId);
    let wx = w === 'clear' ? (seaside ? 1.25 : 1) : w === 'rain' ? (placeId === 'cafe' || placeId === 'pub' ? 1.3 : 0.6) : w === 'storm' ? 0.3 : 0.85;
    if (E.shockActive('heatwave') && seaside) wx *= 1.6;
    const mean = s.def.visitors * (s.scale || 1) * curve * wx * (c.wd >= 5 ? 1.55 : 1);
    let n = Math.floor(mean + this.rng()); // cheap dithered rounding
    const pool = [...s.items.values()].filter((it) => !GOODS[it.id].npc);
    while (n-- > 0 && pool.length) {
      let tot = 0; const ws = pool.map((it) => { const v = E.supply.demandMult(it.id) / Math.sqrt(it.price) / Math.max(0.7, it.mult) * (E.api?.appeal?.(placeId, it.id) || 1) * (it.donated ? 0.25 : 1); tot += v; return v; });
      let r = this.rng() * tot, pick = pool[0];
      for (let i = 0; i < pool.length; i++) { r -= ws[i]; if (r <= 0) { pick = pool[i]; break; } }
      const q = pick.id === 'fuel' ? 25 : 1;
      if(!E.trade?.work.divert(placeId,pick))E.supply.visitor(placeId,pick.id,q);
    }
  }
}
function pv(id, cat) { const p = GOODS[id].pantry; return (p && p[cat]) || 1; }
// Does this item meet a household need of this category? (clothing: what people actually wear out)
function serves(id, cat) { const g = GOODS[id]; if (!g) return false; return cat === 'clothing' ? g.cat === 'clothing' && id !== 'umbrella' : !!g.pantry?.[cat]; }

function hashStr(str) { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
