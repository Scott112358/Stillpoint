import { villageText } from '../core/village-name.js';
// Owners: the people who run Merrowby's shops, and the ones among them who choose to play the market.
// An engaged owner (by temperament: chatty, proud, restless folk engage; shy, dreamy, anxious ones mostly don't)
// reviews the business every 3-4 days at closing time, looking back over the week: what sold, what sold out,
// what went in the bin, takings and footfall against the week before, cash in hand. They then make ONE change:
// order more or less of a line, nudge a price, run an offer, advertise (window, board, noticeboard, Gazette),
// try a new line, or leave it be. The choice is a TypeSafe Jev decision (ctx.brain.decide) over the candidates
// the rules found, with the rules' own pick as the offline fallback. Every owner (engaged or not) also notices
// the player buying a lot of one thing and orders more of it. Owners who don't engage carry on as before.
import { GOODS, OWNERS, WAGES, round5p, fmtH } from './catalog.js';
import { CHANNELS } from './ads.js';
import { ownerSay, ownerWire, slogan } from './owners-lines.js';

const SKIP = new Set(['hospital', 'marina']);
const ENGAGE = { chatty: 0.15, proud: 0.15, cheerful: 0.08, restless: 0.14, nosy: 0.05, funny: 0.06, careful: 0.06, frugal: 0.04, generous: 0.04, stubborn: -0.04, shy: -0.2, dreamy: -0.14, anxious: -0.08, gentle: -0.04, bookish: -0.06 };
const NEW_LINES = { bakery: ['cake', 'sandwich'], cafe: ['scone', 'pastry', 'sausage_roll'], cornershop: ['strawberries', 'magazine', 'banana'], newsagent: ['sandwich', 'apple', 'umbrella'], pub: ['chips', 'pie'], chippy: ['pie', 'water'], market: ['bread', 'milk'], gym: ['banana', 'apple'], vet: ['flea_drops'] };
const has = (n, t) => !!n?.traits?.includes(t);
const hash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
const cap1 = (s) => String(s).charAt(0).toUpperCase() + String(s).slice(1);

export class Owners {
  constructor(E) { this.E = E; this.rng = E.ctx.rng.fork(7330); this.st = {}; this.log = []; this.lines = {}; this.pb = {}; this.reacted = {}; this._mgr = { day: -1, map: new Map() }; this.pending = new Set(); this.aiStats = { asked: 0, answered: 0 }; }
  // ── who runs it ──────────────────────────────────────────
  manager(placeId) {
    if(this.E.trade?.closed(placeId))return null;
    const owner=this.E.trade?.owner(placeId); if(owner)return owner;

    const E = this.E, day = E.clock.day; if (this._mgr.day !== day) this._mgr = { day, map: new Map() };
    if (this._mgr.map.has(placeId)) return this._mgr.map.get(placeId);
    let best = null, bw = -1;
    for (const n of E.npcList()) {
      if (OWNERS[n.jobKey] === placeId) { best = n; break; }
      const w = WAGES[n.jobKey]; if (w?.[1] === placeId && (w[0] > bw || (w[0] === bw && n.age > best.age))) { best = n; bw = w[0]; }
    }
    this._mgr.map.set(placeId, best); return best;
  }
  state(placeId) { return this.st[placeId] || (this.st[placeId] = { next: null, force: null }); }
  engagement(placeId) {
    const n = this.manager(placeId); if (!n || SKIP.has(placeId) || this.E.supply.shop(placeId)?.def.selfService) return 0;
    let s = 0.42 + (OWNERS[n.jobKey] === placeId ? 0.15 : 0); for (const t of n.traits || []) s += ENGAGE[t] || 0;
    return Math.max(0, Math.min(1, s + ((hash(n.id + ':econ') % 100) / 100 - 0.5) * 0.24));
  }
  engaged(placeId) { const f = this.state(placeId).force; return f != null ? f : this.engagement(placeId) >= 0.5; }
  // ── the clock (Monitor.slot → every 10 game minutes) ─────
  tick(c, sub, sim) {
    if (sub !== 2) return;
    for (const s of this.E.supply.shops.values()) {
      if (this.E.trade?.closed(s.id)||Math.floor((this.E.trade?.hours(s.id)||s.def).open[1]) !== Math.floor(c.hour) || !this.engaged(s.id)) continue;
      const st = this.state(s.id); if (st.next == null) st.next = c.day + (hash(s.id) % 2);
      if (c.day >= st.next) this.review(s.id, { sim });
    }
  }
  newDay(day) { for (const k of Object.keys(this.pb)) { this.pb[k] = this.pb[k].filter((x) => x[0] > day - 4); if (!this.pb[k].length) delete this.pb[k]; } }
  // ── the week in numbers ──────────────────────────────────
  dossier(placeId) {
    const E = this.E, M = E.mon, s = E.supply.shop(placeId), td = M.todayShop(placeId), hist = Math.min(7, M.rows.length);
    const items = [...s.items.values()].filter((it) => !GOODS[it.id]?.service).map((it) => {
      const w = M.itemUnits(placeId, it.id, 7);
      return { id: it.id, name: E.itemShort(it.id), u7: w.u + it.sold, unmet7: w.unmet + it.unmet, waste7: w.waste + (it.wasted || 0), soldOutDays: w.soldOutDays + (it.soldOutAt != null ? 1 : 0), price: it.price, base: it.base, base0: M.cat0?.get(`${placeId}.${it.id}`) ?? it.base, mult: it.mult, cap: it.cap, cap0: it.cap0, stock: it.stock };
    });
    const days = hist + 1, prevDays = Math.min(7, Math.max(0, M.rows.length - 7));
    const tk = M.shopSum(placeId, 0, 7) + td.tk, tkPrev = M.shopSum(placeId, 0, 7, 7), foot = M.shopSum(placeId, 7, 7) + td.foot, footPrev = M.shopSum(placeId, 7, 7, 7);
    const trend = prevDays >= 2 && tkPrev > 0 ? (tk / days) / (tkPrev / prevDays) - 1 : 0;
    return { placeId, title: E.orgName(placeId), items, days, tk, tkPrev, foot, footPrev, trend, profit: M.shopSum(placeId, 4, 7), bal: E.ledger.bal(placeId) / 100, ads: E.ads.active(placeId), lines: (this.lines[placeId] || []).length };
  }
  // ── candidate changes, each with a rule score ────────────
  options(D, n) {
    const E = this.E, out = [], t = (k) => (has(n, k) ? 1 : 0), adsOn = D.ads.filter((a) => a.kind === 'ad').length, offerOn = D.ads.some((a) => a.kind === 'offer');
    const sellers = D.items.filter((i) => i.u7 > 0).sort((a, b) => b.u7 - a.u7);
    const hot = D.items.filter((i) => i.soldOutDays >= 1 || i.unmet7 > i.u7 * 0.08).sort((a, b) => b.soldOutDays - a.soldOutDays || b.unmet7 - a.unmet7)[0];
    const charity = !!E.supply.shop(D.placeId)?.def.charity; // stock comes from donations: no ordering, no new lines
    if (hot && !charity && hot.cap < hot.cap0 * 2.1) out.push({ action: 'stock_up', item: hot.id, score: Math.min(0.88, 0.5 + 0.1 * hot.soldOutDays + t('careful') * 0.05), desc: `Order more ${hot.name}: sold ${hot.u7} this week, sold out ${hot.soldOutDays} day(s), ${hot.unmet7} customers missed out` });
    if (hot && hot.soldOutDays >= 2 && hot.base < hot.base0 * 1.3) out.push({ action: 'price_up', item: hot.id, score: 0.36 + t('proud') * 0.1 + t('blunt') * 0.05 - t('kind') * 0.08 - t('generous') * 0.1, desc: `Put ${hot.name} up about 6% (now £${hot.price.toFixed(2)}): it sells out anyway` });
    const slow = D.items.filter((i) => i.waste7 >= Math.max(3, (i.u7 + i.waste7) * 0.3) || (i.u7 < i.cap * 0.25 * D.days && i.stock > i.cap * 0.6)).sort((a, b) => (b.waste7 - a.waste7) || (a.u7 - b.u7))[0];
    if (slow && slow.id !== hot?.id) {
      if (!charity && slow.cap > slow.cap0 * 0.55) out.push({ action: 'cut_back', item: slow.id, score: 0.4 + t('careful') * 0.15 + t('frugal') * 0.1, desc: `Order less ${slow.name}: sold ${slow.u7}, binned ${slow.waste7} this week` });
      if (slow.base > slow.base0 * 0.8) out.push({ action: 'price_down', item: slow.id, score: 0.3 + t('kind') * 0.06, desc: `Cut ${slow.name} by about 7% (now £${slow.price.toFixed(2)}) to shift it` });
      if (!offerOn) out.push({ action: 'offer', item: slow.id, score: 0.36 + t('generous') * 0.12 + t('cheerful') * 0.1 + t('funny') * 0.05, desc: `Run an offer: ${slow.name} 20% off for 4 days, chalked up outside` });
    }
    if (adsOn < 2) {
      const focus = D.lines && this.lines[D.placeId]?.length ? this.lines[D.placeId].at(-1)[0] : D.trend < -0.05 ? (sellers[0]?.id || null) : (slow?.id || sellers[0]?.id || null);
      const sc = 0.3 + (D.trend < -0.05 ? 0.3 : D.trend < 0.03 ? 0.08 : 0) + (D.footPrev && D.foot < D.footPrev ? 0.08 : 0) + (t('chatty') + t('proud') + t('cheerful') + t('funny')) * 0.08 - (t('frugal') + t('shy')) * 0.15 - (D.bal < 250 ? 0.4 : 0) + (D.bal > 1500 ? 0.08 : 0);
      const why = D.trend < -0.05 ? `trade is down ${Math.abs(Math.round(D.trend * 100))}% on last week` : D.footPrev && D.foot < D.footPrev ? 'fewer customers than last week' : 'trade is steady';
      out.push({ action: 'advertise', item: focus, score: sc, desc: `Advertise ${focus ? E.itemShort(focus) : 'the shop'} to bring more people in (${why}): a window poster, pavement board, noticeboard card or Gazette slot for a few days, £2 to £18` });
      if (slow && slow.id !== focus && !out.some((o) => o.action === 'advertise' && o.item === slow.id)) out.push({ action: 'advertise', item: slow.id, score: sc - 0.08 + t('cheerful') * 0.04, desc: `Advertise ${slow.name}, which isn't selling (sold ${slow.u7}, binned ${slow.waste7}), so more people know you have it: £2 to £18` });
    }
    const cand = (NEW_LINES[D.placeId] || this.genericLines(D.placeId)).filter((id) => GOODS[id] && !E.supply.item(D.placeId, id) && this.townPrice(id));
    if (charity && adsOn < 2 && !D.ads.some((a) => a.item === 'donations')) {
      let st = 0, cap = 0; for (const i of D.items) { st += i.stock; cap += i.cap; }
      const thin = cap ? st / cap : 1; if (thin < 0.45) out.push({ action: 'advertise', item: 'donations', score: 0.5 + (0.45 - thin) * 1.2 + (t('chatty') + t('kind')) * 0.06, desc: `Put up a "donations wanted" appeal: the rails are thin (${st} things left of ${cap})` });
    }
    if (!charity && cand.length && D.bal > 600 && D.trend > -0.08 && D.lines < 2) { const id = cand[hash(D.placeId + E.clock.day) % cand.length]; out.push({ action: 'new_line', item: id, score: 0.26 + t('restless') * 0.15 + t('dreamy') * 0.1 + t('proud') * 0.05, desc: `Start selling ${E.itemShort(id)} (about £${(this.townPrice(id) * 1.04).toFixed(2)}, sold elsewhere in town)` }); }
    out.push({ action: 'hold', item: null, score: 0.22 + (t('careful') + t('anxious')) * 0.1 + t('shy') * 0.08 + (D.bal < 150 ? 0.2 : 0), desc: 'Change nothing this week' });
    const prev = this.log.filter((r) => r.placeId === D.placeId && r.action !== 'player').at(-1); // owners vary what they try
    for (const o of out) { o.score += (this.rng() - 0.5) * 0.12; if (prev && prev.action === o.action && o.action !== 'hold') o.score -= prev.item === o.item ? 0.3 : 0.18; }
    return out.sort((a, b) => b.score - a.score);
  }
  genericLines(placeId) { const s = this.E.supply.shop(placeId), cats = new Set([...s.items.values()].map((it) => GOODS[it.id]?.cat)); return Object.keys(GOODS).filter((id) => cats.has(GOODS[id].cat) && !GOODS[id].npc && !GOODS[id].service && !GOODS[id].noPlayer).slice(0, 6); }
  townPrice(id) { let s = 0, k = 0; for (const sh of this.E.supply.shops.values()) { const it = sh.items.get(id); if (it) { s += it.base; k++; } } return k ? s / k : 0; }
  channelFor(D, n) {
    if (this.E.supply.shop(D.placeId)?.def.charity) return D.bal > 500 && !D.ads.some((a) => a.channel === 'window') ? 'window' : 'noticeboard';
    if (D.bal > 1200 && (has(n, 'chatty') || has(n, 'proud'))) return 'paper';
    if (has(n, 'frugal') || D.bal < 400) return 'noticeboard';
    if (['cafe', 'bakery', 'chippy', 'pub', 'market'].includes(D.placeId)) return D.ads.some((a) => a.channel === 'board') ? 'window' : 'board';
    return D.ads.some((a) => a.channel === 'window') ? 'board' : 'window';
  }
  // ── the review ───────────────────────────────────────────
  review(placeId, { sim = false, ai = null } = {}) {
    const E = this.E, n = this.manager(placeId); if (!n || this.pending.has(placeId)) return null;
    const st = this.state(placeId); st.next = E.clock.day + 3 + (hash(placeId + E.clock.day) % 2);
    const D = this.dossier(placeId), opts = this.options(D, n);
    const rules = { opt: opts[0], channel: this.channelFor(D, n) };
    const useAi = ai ?? (!sim && !E.simulating && E.ctx.brain?.online);
    if (!useAi) return this.apply(placeId, n, D, rules.opt, rules.channel, 'rules', null);
    this.pending.add(placeId); this.aiStats.asked++;
    // the AI sees a fair menu: up to 5 of the best, always an advert when trade is slow or a line isn't selling, always "change
    // nothing", in an order that doesn't simply mirror the rules' ranking (o1 is not always the rules' favourite)
    let top = opts.slice(0, 5);
    const ad = opts.find((o) => o.action === 'advertise'), slowTrade = D.trend < 0.03 || D.items.some((i) => i.waste7 >= 3);
    if (ad && slowTrade && !top.some((o) => o.action === 'advertise')) top[top.length - 1] = ad;
    if (!top.some((o) => o.action === 'hold')) top.push(opts.find((o) => o.action === 'hold'));
    top = top.map((o, i) => [o, hash(`${placeId}:${E.clock.day}:${i}`)]).sort((a, b) => a[1] - b[1]).map((x) => x[0]);
    const crit = {}; top.forEach((o, i) => { crit[`o${i + 1}`] = o.desc; });
    const items = [...D.items].sort((a, b) => b.u7 - a.u7).slice(0, 8).map((i) => `${i.name}: sold ${i.u7}${i.soldOutDays ? `, sold out ${i.soldOutDays}d` : ''}${i.waste7 ? `, binned ${i.waste7}` : ''}, £${i.price.toFixed(2)}`).join('; ');
    const state = {
      trading:E.trade?.view(placeId),
      business: `${D.title}, a shop in ${villageText('Merrowby')} (a small British seaside village)`,
      owner: `${n.name}, ${n.age}, ${(n.traits || []).join(', ') || 'steady'}`,
      week: `Takings £${Math.round(D.tk)} over ${D.days} days (the week before: £${Math.round(D.tkPrev)}); customers ${D.foot} (before: ${D.footPrev}); cash in the till account £${Math.round(D.bal)}`,
      lines: items,
      advertising: D.ads.length ? D.ads.map((a) => `${CHANNELS[a.channel].short}${a.item ? ` for ${E.itemShort(a.item)}` : ''} until day ${a.until}`).join('; ') : 'none running',
      town: `Cost of living index ${E.mon.cpi().toFixed(1)} (100 = normal)`,
    };
    const questions = {
      action: { type: 'choice', instructions: 'You are this shop owner, reviewing your week at closing time. Pick the ONE change you will actually make, in character. Weigh what sells out, what gets binned, cash in hand, the trend and your temperament. Ordering more fixes sell-outs; spending a little on advertising is a normal way to win customers when trade is slow, a line is not selling, or you want to push what sells best; changing nothing is fine when the week went well.', criteria: crit },
      channel: { type: 'choice', instructions: 'If you advertise, where? Pick what suits the business, your cash and your temperament.', criteria: { window: 'A poster in the shop window: £6 for 6 days, catches passers-by', board: 'A sandwich board on the pavement: £12 for 5 days, very visible', noticeboard: 'A card on the town noticeboards: £2 for 7 days, cheap and local', paper: villageText('An advert in the Merrowby Gazette: £18 for 4 days, the whole town sees it') } },
    };
    const brain = E.ctx.brain;
    const p = brain?.decide ? brain.decide({ state, questions }).catch(() => null) : Promise.resolve(null);
    return p.then((r) => {
      this.pending.delete(placeId);
      const ch = r?.answers?.action?.choice, k = ch ? +String(ch).replace(/\D/g, '') - 1 : -1, pick = top[k];
      const chan = r?.answers?.channel?.choice; const channel = CHANNELS[chan] && chan !== 'offer' ? chan : rules.channel;
      if (!pick) return this.apply(placeId, n, D, rules.opt, rules.channel, 'rules', null);
      this.aiStats.answered++;
      return this.apply(placeId, n, D, pick, channel, 'ai', r?.answers?.action?.confidence ?? null);
    }).catch((e) => { this.pending.delete(placeId); console.warn('[econ owners] review', e); return null; });
  }
  apply(placeId, n, D, opt, channel, via, conf) {
    if(this.manager(placeId)!==n)return null;
    const E = this.E, it = opt.item ? E.supply.item(placeId, opt.item) : null, c = E.clock;
    let action = opt.action, extra = {};
    if (action === 'stock_up' && it) { it.cap = Math.min(Math.ceil(it.cap0 * 2.2), Math.ceil(it.cap * 1.25) + 1); it.ema *= 1.2; extra.n = D.items.find((i) => i.id === it.id)?.soldOutDays || 1; }
    else if (action === 'cut_back' && it) { it.cap = Math.max(Math.ceil(it.cap0 * 0.5), Math.floor(it.cap * 0.8)); it.ema *= 0.85; }
    else if ((action === 'price_up' || action === 'price_down') && it) { const from = it.price; it.base = +(it.base * (action === 'price_up' ? 1.06 : 0.93)).toFixed(3); it.price = round5p(it.base * it.mult); it.was = from; extra.pence = Math.max(5, Math.round(Math.abs(it.price - from) * 100)); }
    else if (action === 'offer' && it) { const a = E.ads.start(placeId, { channel: 'offer', item: it.id, cut: 0.2, npc: n.id, text: slogan(this.rng, 'offer', this.vars(placeId, n, it.id, { cut: 20 })) }); if (!a) action = 'hold'; extra.cut = 20; }
    else if (action === 'advertise') {
      const kind = opt.item === 'donations' ? 'donations' : opt.item && this.lines[placeId]?.some((l) => l[0] === opt.item) ? 'new_line' : opt.item ? 'item' : 'shop';
      const text = slogan(this.rng, kind, this.vars(placeId, n, opt.item));
      let a = E.ads.start(placeId, { channel, item: opt.item, npc: n.id, text });
      if (!a && channel !== 'noticeboard') { channel = 'noticeboard'; a = E.ads.start(placeId, { channel, item: opt.item, npc: n.id, text }); }
      if (!a) action = 'hold'; else { extra.cost = a.cost.toFixed(0); extra.chan = CHANNELS[channel].label; extra.ad = a; if (via === 'ai') this.aiSlogan(a, placeId, n); }
    }
    else if (action === 'new_line' && opt.item && !E.supply.item(placeId, opt.item)) this.addLine(placeId, opt.item);
    else action = 'hold';
    const v = this.vars(placeId, n, opt.item, { sellouts: (extra.n || 1) === 1 ? 'a sell-out' : `${extra.n} sell-outs`, n: extra.n || 1, pence: extra.pence || 5, cut: extra.cut || 20, cost: extra.cost || 0, chan: extra.chan || '', focus: opt.item ? E.itemShort(opt.item) : 'the shop' });
    const words = action === 'advertise' && opt.item === 'donations' ? 'donations' : action;
    const text = ownerSay(this.rng, words, v), wire = ownerWire(this.rng, words, v);
    const rec = { day: c.day, t: fmtH(c.hour), placeId, npc: n.id, name: n.name, action, item: opt.item || null, channel: action === 'advertise' ? channel : null, via, conf, text, wire, sim: !!E.simulating };
    this.log.push(rec); if (this.log.length > 80) this.log.shift();
    E.ledger.note('owner', `${n.name} (${E.orgName(placeId)}): ${text}`);
    E.mon.post(wire, { kind: 'owner', tone: action === 'hold' ? 'neutral' : 'good', placeId, sim: action !== 'hold' });
    E.emit('econ:decision', { placeId, npc: n.id, action, item: rec.item, channel: rec.channel, via, text, wire });
    if (!E.simulating) { try { E.ctx.npcs?.remember?.(n.id, text, { kind: 'work' }); } catch {} if (n.say && !n.hidden && n.distCam != null && n.distCam < 45) n.say(text, 4.5); }
    return rec;
  }
  vars(placeId, n, item, more = {}) { const s = item ? this.E.itemShort(item) : ''; return { shop: this.E.orgName(placeId), first: n?.first || n?.name?.split(' ')[0] || 'the owner', item: s, Item: cap1(s), ...more }; }
  aiSlogan(a, placeId, n) {
    const E = this.E; if (!E.ctx.brain?.ask) return;
    E.ctx.brain.ask({ tier: 'ambient', json: true, maxTokens: 60, temperature: 0.9, timeoutMs: 8000, system: 'You write tiny, warm, slightly cheeky British small-town shop adverts. Reply ONLY JSON {"line":"..."} with at most 8 words, no hashtags, no emoji.', messages: [{ role: 'user', content: `${E.orgName(placeId)} (run by ${n.name}) is advertising ${a.item ? E.itemShort(a.item) : 'the shop'} with ${CHANNELS[a.channel].label}.` }] })
      .then((r) => { const l = r?.json?.line; if (typeof l === 'string' && l.length > 3 && l.length < 70) a.text = l.replace(/["#]/g, '').trim(); }).catch(() => {});
  }
  // A new line on the counter (arrives with the next delivery). Kept in this.lines so a save restores it.
  addLine(placeId, id, saved) {
    const E = this.E, s = E.supply.shop(placeId); if (!s || s.items.has(id) || !GOODS[id]) return null;
    const base = saved?.[1] ?? +(this.townPrice(id) * 1.04).toFixed(2); let capE = 0, k = 0; for (const sh of E.supply.shops.values()) { const o = sh.items.get(id); if (o) { capE += o.cap0; k++; } }
    const cap = saved?.[2] ?? Math.max(6, Math.round((k ? capE / k : 12) * 0.5));
    const it = { id, base, cap, cap0: cap, mult: 1, price: round5p(base), was: null, stock: saved?.[3] ?? 0, ema: cap * 0.5, sold: 0, unmet: 0, wasted: 0, soldOutAt: null, visSold: 0 };
    s.items.set(id, it);
    const L = this.lines[placeId] || (this.lines[placeId] = []); if (!L.some((l) => l[0] === id)) L.push([id, base, cap, 0, E.clock.day]);
    if (E.mon.cat0 && !E.mon.cat0.has(`${placeId}.${id}`)) E.mon.cat0.set(`${placeId}.${id}`, base);
    return it;
  }
  // ── the player as a customer ─────────────────────────────
  onPlayerBuy(placeId, itemId, n) {
    const E = this.E, day = E.clock.day, key = `${placeId}.${itemId}`, L = this.pb[key] || (this.pb[key] = []);
    const last = L.at(-1); if (last && last[0] === day) last[1] += n; else L.push([day, n]);
    const sum = L.reduce((a, x) => a + (x[0] > day - 3 ? x[1] : 0), 0);
    if (sum < 4 || (this.reacted[key] ?? -99) > day - 3) return;
    const it = E.supply.item(placeId, itemId), mg = this.manager(placeId); if (!it || GOODS[itemId]?.service) return;
    this.reacted[key] = day;
    it.cap = Math.min(Math.ceil(it.cap0 * 2.5), it.cap + Math.max(3, Math.ceil(it.cap * 0.2))); it.ema += sum;
    const v = this.vars(placeId, mg, itemId, { n: sum }), text = ownerSay(this.rng, 'player', v), wire = ownerWire(this.rng, 'player', v);
    const rec = { day, t: fmtH(E.clock.hour), placeId, npc: mg?.id || null, name: mg?.name || null, action: 'player', item: itemId, via: 'rules', text, wire, n: sum };
    this.log.push(rec); if (this.log.length > 80) this.log.shift();
    E.mon.foot.reactions.push({ day, placeId, item: itemId, n: sum, name: mg?.name || null, text }); if (E.mon.foot.reactions.length > 20) E.mon.foot.reactions.shift();
    E.mon.post(wire, { kind: 'player', tone: 'player', placeId });
    E.emit('econ:decision', { placeId, npc: mg?.id || null, action: 'player', item: itemId, via: 'rules', text });
    if (mg) { try { E.ctx.npcs?.remember?.(mg.id, text, { about: 'player' }); } catch {} }
  }
  serialize() { return { st: this.st, log: this.log.filter((r) => !r.sim).slice(-50), lines: Object.fromEntries(Object.entries(this.lines).map(([pid, L]) => [pid, L.map(([id]) => { const it = this.E.supply.item(pid, id); return [id, it?.base, it?.cap, it?.stock || 0, +(it?.mult || 1).toFixed(4)]; })])), pb: this.pb, reacted: this.reacted }; }
  load(d) {
    if (!d) return; this.st = d.st || {}; this.log = d.log || []; this.pb = d.pb || {}; this.reacted = d.reacted || {};
    for (const [pid, L] of Object.entries(d.lines || {})) for (const l of L) { const it = this.addLine(pid, l[0], l); if (it && l[4]) { it.mult = l[4]; it.price = round5p(it.base * it.mult); } }
  }
}
