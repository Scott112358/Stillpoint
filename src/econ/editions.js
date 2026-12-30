// The account lives in Ventures. Only release data and paid licences live here.
// A load replaces V.state wholesale, so never hold a product across a frame.
import { freeWindows } from '../lives/ambitions-plan.js';
import { ventureDecision as decide } from './decisions.js';
import { makeRelease, writeIssue, tools } from './edition-content.js';
import { active, available } from './trades.js';

const limits = { developer: 4, author: 3, artist: 4 };
const fail = text => ({ ok: false, text });
const healthy = n => n && !n.despawned && !n.life?.dead && !n.life?.hospital && !n.life?.collapsed;
const paid = (p, id, day) => !!p.buyers[id] && (!p.period || p.buyers[id].until > day);
const team = f => [f.owner, ...f.staff];

export class Editions {
  constructor(V) { this.V = V; this.E = V.E; }
  get state() { return this.V.state.editions ??= {}; }
  get products() { return this.state.products ??= []; }
  get day() { return this.V.day; }
  firm(p) { return this.V.firms().find(f => f.id === p.firm); }
  add(f, content) {
    const id = f.id + '/' + (this.state.serial = (this.state.serial || 0) + 1);
    const p = { id, firm: f.id, day: this.day, period: 0, price: f.price, buyers: {}, ...content };
    this.products.push(p);
    return p;
  }
  ready(f) {
    if (!limits[f.kind]) return false;
    const prior = this.products.filter(p => p.firm === f.id);
    return prior.length < limits[f.kind] && prior.every(p => this.day - p.day >= 4);
  }
  project(id) { return this.V.firms().find(f => team(f).includes(id) && this.ready(f)); }
  wantsComputer(id) { return !!this.project(id); }
  computer(n) {
    const f = this.project(n.id), L = this.E.ctx.library;
    if (!f || !available(this.E,n) || !L?.computerReady(n)) return false;
    const prior = this.products.filter(p => p.firm === f.id);
    const work = makeRelease(this.E, f, n, prior);
    this.add(f, { ...work, creator: n.id });
    delete f.project;
    // Original manuscripts go through ordinary one-copy lending and shelf curation.
    // Reissues and digital-only follow-ups never create another circulating copy.
    if (work.category && !prior.length) {
      L.offerCopy(n, { ...work, blurb: work.description })?.catch?.(e => console.warn('[editions] shelf', e));
    }
    this.V.news(f, n.name + ' released “' + work.title + '” through ' + f.name + ' after working at the library.');
    return true;
  }
  plan(f, h) {
    const ctx = this.E.ctx, from = ctx.time.hour + .04, until = from + 1.15;
    if (h < 9 || h > 15 || Math.floor(ctx.time.hour) !== h || !ctx.library?.loans.open() || !this.ready(f)) return;
    const visits = this.state.visits ??= {};
    if (visits[f.id] === this.day) return;
    for (const id of team(f)) {
      const n = this.E.npc(id);
      if (!available(this.E,n) || n.onBus || n.override || n.life?.today?.holiday || n.life?.holiday?.away ||
        n.goalBlock?.place === 'library' || ctx.town?.society?.reserved?.(id, from, until)) continue;
      if (!freeWindows(n.plan, from, until).some(([s,e]) => s === from && e === until)) continue;
      if (ctx.lives?.divert?.(id, { kind: 'leisure', place: 'library', tag: 'computer', from, until, reason: 'Working on a release for ' + f.name })) {
        visits[f.id] = this.day;
        return;
      }
    }
  }
  chooseProject(f) {
    if(f.kind!=='developer'||f.project||!this.ready(f)||f.considered===this.day)return;
    const n=this.E.npc(f.owner);if(!available(this.E,n))return;
    f.considered=this.day;
    const choices=tools.filter(([id])=>!this.products.some(p=>p.firm===f.id&&p.app===id));
    if(!choices.length)return;
    const peers=this.products.filter(p=>p.firm!==f.id&&p.app&&this.firm(p)).map(p=>p.app);
    const best=choices.find(([id])=>!peers.includes(id))||choices[0];
    const options=Object.fromEntries(choices.map(([id,,description,period])=>[id,description+(period?' Weekly subscription':' One-off purchase')]));
    const day=this.day;
    return decide(this.E,[{n,question:'What would you like to build next at the library? Choose a tool that would be useful to neighbours.',
      options,details:{alreadyOfferedLocally:peers,weather:this.E.weather,price:f.price},
      reasons:['demand','interest','income'],fallback:best[0],reason:'demand',
      apply:pick=>{
        if(this.day===day&&this.V.current(f)&&n.id===f.owner&&this.ready(f)&&!this.products.some(p=>p.app===pick&&p.firm===f.id))
          f.project=pick;
      }}]);
  }
  hour(h) {
    for (const f of this.V.firms()) {
      if(h===8)this.chooseProject(f);
      this.plan(f, h);
    }
    if (![8,13,19,21].includes(h)) return;
    for (const p of this.products) for (const id of Object.keys(p.buyers)) {
      if (id !== 'player' && p.buyers[id].used !== this.day) this.use(id, p.id);
    }
  }
  interest(n,id) {
    const p=this.products.find(p=>p.id===id);if(!p)return 0;
    const reading=n.traits?.includes('bookish')||n.life?.hobbies?.includes('reading');
    if(p.app&&this.products.some(q=>q.app===p.app&&paid(q,n.id,this.day)))return 0;
    switch(p.app||p.kind){
      case 'weather':return ['rain','storm'].includes(this.E.weather) ? .77 : .33;
      case 'basket':return this.E.market.afford(n).tight ? .81 : .44;
      case 'shops':return n.life?.drives ? .55 : .46;
      case 'shelves':case 'book':return reading ? .84 : .28;
      case 'paper':return n.age>45||n.traits?.includes('nosy') ? .67 : .33;
      default:return n.traits?.includes('creative') ? .75 : .31;
    }
  }
  used(id,app){
    return this.products.some(p=>p.app===app&&p.buyers[id]?.used===this.day&&paid(p,id,this.day));
  }
  use(id, product) {
    const p = this.products.find(a => a.id === product), n = this.E.npc(id);
    if (!p || !paid(p,id,this.day) || !healthy(n) || n.override || n.life?.shift || n.onBus ||
      ['sleep','school','work','patrol','rounds'].includes(n.goalBlock?.kind)) return false;
    const r = p.buyers[id];
    if (r.used === this.day || (r.used && !['app','paper'].includes(p.kind)) || (r.home && n.at !== r.home)) return false;
    r.used = this.day;
    if(p.kind==='paper'){
      this.V.people?.paper(n);
      this.E.ctx.town?.market?.voice?.read(n,p);
    }
    if(p.app==='shelves'){
      const loan=this.E.ctx.library?.loans.status?.(id)?.loan;
      if(loan)this.E.ctx.npcs?.remember?.(id,'Book Scout reminded me to take my book back by day '+loan.due+'.');
    }
    const verb = p.app ? 'Used' : p.art ? 'Looked at' : 'Read';
    const text = verb + ' “' + p.title + '”.' + (p.kind === 'paper' ? ' ' + p.pages[0].split('\n\n')[1].slice(0,130) : '');
    this.E.ctx.npcs?.remember?.(id, text, { notable: false });
    if (n.needs) n.needs.stress = Math.max(0,(n.needs.stress || 0) - .025);
    return true;
  }

  // One dated issue per publisher. Wholesale and home rounds share the same
  // printing bill. Shops own and sell their copies through the normal till.
  issue(f) {
    const p = this.products.find(a => a.firm === f.id);
    if (p?.day === this.day) return;
    const people = team(f).map(id => this.E.npc(id)).filter(n => available(this.E,n));
    const reporter = people[this.day % people.length];
    if (!reporter) return;
    const issue = { ...writeIssue(this.E, f, reporter, this.day), shops: {}, printed: 0, homes: 0, marketAds: [] };
    if (p) Object.assign(p, issue);
    else this.add(f, issue);
  }
  print(f,p,id,qty,amount,home) {
    const cost = Math.round(qty * (home ? 55 : 34)) / 100;
    if (!active(this.E.npc(f.owner)) || this.E.ledger.balance(id) < amount ||
      !this.V.cost(f,'outside',cost,home ? 'print and deliver' : 'printing')) return false;
    if(!this.V.sale(f,id,amount,home ? 'paper round' : 'wholesale',team(f).includes(p.reporter) ? p.reporter : f.owner))return false;
    p.printed += qty;
    if(p.printed===qty)this.E.ctx.town?.market?.voice?.print(this.V,f,p);
    return true;
  }
  wholesale(shop,qty,unit) {
    if (this.E.simulating || !Number.isSafeInteger(qty) || qty <= 0) return 0;
    const amount = Math.round(unit * qty * 100) / 100;
    const issues = this.products.filter(p => p.kind === 'paper' && p.day === this.day && this.firm(p));
    if (!(amount > 0) || !issues.length || issues.some(p => p.shops[shop])) return 0;
    const p = issues.reduce((a,b) => a.printed <= b.printed ? a : b);
    if (!this.print(this.firm(p),p,shop,qty,amount,false)) return 0;
    p.shops[shop] = qty;
    return amount;
  }
  sold(id,shop) {
    const p = this.products.find(p => p.kind === 'paper' && p.day === this.day && p.shops[shop]);
    if (p && !paid(p,id,this.day)) p.buyers[id] = { until: this.day + 1, shop, renew: false };
  }
  keep(id,p,r) {
    if (id === 'player') return true;
    const n = this.E.npc(id), budget = this.E.market.afford(n);
    // Keep money for household bills. Drop a missed paper or an app left
    // unopened for the last three days of its paid week.
    return available(this.E,n) && !budget.tight && budget.cash >= r.price + Math.max(10,2 * budget.buffer) &&
      r.used >= this.day - Math.min(3,p.period);
  }
  daily() {
    for (const f of this.V.firms()) if (f.kind === 'paper') this.issue(f);
    for (const p of this.products) {
      const f = this.firm(p);
      for (const [id,r] of Object.entries(p.buyers)) {
        const n = this.E.npc(id);
        if (id !== 'player' && (!n || n.life?.dead || n.despawned)) { delete p.buyers[id]; continue; }
        if (!f) r.renew = false;
        if (!p.period || r.until > this.day) continue;
        if (r.renew && this.keep(id,p,r) && this.checkout(id,p,r.price).ok) continue;
        if (r.renew && id === 'player') this.E.ctx.ui?.toast?.('Subscription ended: ' + p.title);
        delete p.buyers[id];
      }
    }
    this.state.products = this.products.filter(p => this.firm(p) || Object.keys(p.buyers).length);
    this.state.visits = {};
  }
  view(id, unownedOnly=false) {
    const out = [];
    for (const p of this.products) {
      const f = this.firm(p), owned = paid(p,id,this.day), r = p.buyers[id];
      if (owned && unownedOnly) continue;
      if (!owned && (!f || (p.kind === 'paper' && p.day !== this.day))) continue;
      const item = { id: p.id, firm: p.firm, title: p.title, kind: p.kind, description: p.description,
        price: r?.price ?? f?.price ?? p.price, period: p.period, owned, renew: !!(f && r?.renew), until: r?.until || 0 };
      if (owned) {
        if (p.pages) item.pages = [...p.pages];
        if (p.app) item.app = p.app;
        if (p.art) item.art = structuredClone(p.art);
      }
      out.push(item);
    }
    return out;
  }
  buy(id,product) {
    const p = this.products.find(a => a.id === product);
    if (!p || paid(p,id,this.day)) return fail('Already owned or no longer available.');
    return this.checkout(id,p,this.firm(p)?.price);
  }
  checkout(id,p,price) {
    const f = this.firm(p);
    if (!f || team(f).includes(id) || !Number.isFinite(price) || price <= 0 ||
      (id !== 'player' && !this.E.npc(id))) return fail('Unavailable.');
    const r = { price, renew: !!p.period, until: p.period ? this.day + p.period : 0 };
    if (p.kind === 'paper') {
      r.home = id === 'player' ? 'home' : this.E.npc(id).home;
      if (!r.home || p.day !== this.day) return fail('No delivery available today.');
      if (!this.print(f,p,id,1,price,true)) return fail('Unable to pay for this delivery.');
      p.homes++;
    } else if (!this.V.sale(f,id,price,p.kind + ' sale',team(f).includes(p.creator) ? p.creator : f.owner)) return fail('Not enough money.');
    p.buyers[id] = r;
    if (id === 'player' && r.home) this.restore();
    return { ok: true, text: r.home ? 'Delivered to your door. Also on your phone.' : 'Added to your phone.' };
  }
  cancel(id,product) {
    const p = this.products.find(a => a.id === product), r = p?.buyers[id];
    if (!r?.renew) return fail('No renewal scheduled.');
    r.renew = false;
    return { ok: true, text: 'Cancelled. You still have access through day ' + (r.until - 1) + '.' };
  }
  restore() {
    this.unregister?.();
    const ctx = this.E.ctx, door = ctx.world?.doorOf?.('home') || ctx.layout?.place?.('home')?.entrance;
    if (!door || !this.products.some(p => p.buyers.player?.home)) return;
    this.unregister = ctx.interact?.register?.({ id: 'paper-round', kind: 'item', radius: 2, height: .5, priority: 2,
      getPosition: o => o.set(door.x, door.y || 0, door.z),
      actions: () => this.products.filter(p => p.buyers.player?.home && !p.buyers.player.used && paid(p,'player',this.day))
        .slice(0,1).map(p => ({ key: 'E', label: 'Collect ' + p.title, run: () => {
          if (!this.products.includes(p) || !paid(p,'player',this.day) || !p.buyers.player.home || p.buyers.player.used) return;
          if (!ctx.player.inventory?.add('newspaper')) return;
          p.buyers.player.used = this.day;
          ctx.ui?.toast?.('Collected your paper.');
        } }))
    });
  }
}
