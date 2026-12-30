// Ledger: every account in pence. Money is conserved: each pay() moves pence from one
// account to another. 'outside' is the finite reserve shared by wholesalers,
// visitors, the state and out-of-town employers. After initial allocation,
//   sum(all town accounts, player included) + outside === GRAND   at all times.
// The player's account is a bridge onto player.stats.money (the one source of truth for the wallet).

const venture = id => typeof id === 'string' && id.startsWith('venture_');
const emptyExchange = () => ({ count: 0, payments: [], trades: [] });

export const CASH_PER_PLACE = 8000; // £ per resident place, fixed when the village is founded
export class Ledger {
  constructor(ctx) {
    this.ctx = ctx;
    this.acc = new Map();      // id -> { id, kind, name, p }
    this.outside = 0;
    this.capacity = 0;
    this.grand = 0;            // the conserved constant
    this.exchange = emptyExchange();
    this.transfers = { moved:0, wages:0 }; // cleared payments only, in pence
    this.flows = new Map();    // today's flows: reason -> pence
    this.history = [];         // past days: { day, total, outside, flows }
    this.log = [];             // interesting events: { day, t, kind, text }
    this.playerTx = [];        // last player transactions for the bank
    this.inPay = false;
    this.playerP = this.readPlayer();
    this.pnl = new Map();
    this.dayPnl = new Map();   // today's P&L by account and reason (pence), for the monitor (stats.js)
    this.lastDayPnl = new Map();
  }
  // ── accounts ────────────────────────────────────────────
  open(id, kind, name, pounds = 0) {
    if (this.acc.has(id)) return this.acc.get(id);
    const a = { id, kind, name: name || id, p: 0 };
    this.acc.set(id, a);
    const requested = Math.round(pounds * 100);
    const p = Number.isSafeInteger(requested) && requested>0 ? Math.min(requested,this.capacity ? this.outside : requested) : 0;
    if (p) { a.p = p; this.outside -= p; this.bump('opening balances', p); }
    return a;
  }
  readPlayer() { const m = this.ctx.player?.stats?.money; return Number.isFinite(m) ? Math.round(m * 100) : 0; }
  // Pence for any id ('player' reads the wallet).
  bal(id) {
    if (id === 'player') return this.readPlayer();
    if (id === 'outside') return this.outside;
    return this.acc.get(id)?.p ?? 0;
  }
  balance(id) { return this.bal(id) / 100; }
  // Balance direct wallet changes from other modules against outside.
  reconcilePlayer(note) {
    let now = this.readPlayer();
    // Legacy story rewards sometimes write the wallet directly. They draw
    // from the same reserve and cannot create money when it runs dry.
    if (this.capacity && now-this.playerP>this.outside) {
      now=this.playerP+this.outside;
      this.ctx.player.stats.money=now/100;
    }
    const d = now - this.playerP;
    if (!d) return 0;
    this.playerP = now; this.outside -= d;
    this.bump(note || (d > 0 ? 'player: untracked income' : 'player: untracked spend'), Math.abs(d));
    this.ptx(d / 100, note || 'elsewhere');
    return d;
  }
  _add(id, p) {
    if (id === 'outside') { this.outside += p; return; }
    if (id === 'player') {
      const pl = this.ctx.player; if (!pl?.addMoney) { this.outside += p; return; }
      this.reconcilePlayer();
      this.inPay = true; try { pl.addMoney(p / 100); } finally { this.inPay = false; }
      const now = this.readPlayer(); const actual = now - this.playerP; this.playerP = now;
      if (actual !== p) this.outside += p - actual; // wallet clamped or rounded: keep the books exact
      return;
    }
    let a = this.acc.get(id); if (!a) a = this.open(id, 'misc', id, 0);
    a.p += p;
  }
  hasAccount(id) {
    return id === 'outside' || (id === 'player' ? typeof this.ctx.player?.addMoney === 'function' : this.acc.has(id));
  }
  // Keep the names as they were when money moved, even after a firm closes.
  // A change in the quoted value of a holding is never a payment.
  noteExchange(from, to, pence, reason, holding) {
    const name = id => id === 'outside' ? 'Trade reserve' : id === 'player' ? 'You' : this.acc.get(id).name;
    const entry = { day: this.now().day, from: name(from), to: name(to), pence, reason };
    const rows = holding ? this.exchange.trades : this.exchange.payments;
    if (holding) {
      entry.firm = holding.name;
      if (holding.stake) entry.cost = Math.round(holding.stake.paid * 100);
    }
    rows.unshift(entry);
    if (rows.length > (holding ? 4 : 8)) rows.pop();
    this.exchange.count++;
  }
  // Move `amount` pounds. Returns the pounds actually moved (0 if refused).
  // opts.partial: move what the payer has, including the reserve.
  pay(from, to, amount, reason = 'misc', opts = {}) {
    let p = Math.round(amount * 100);
    if (!Number.isSafeInteger(p) || !(p > 0) || from === to) return 0;
    // Reject stale offers. An old venture ID must never be reopened as a
    // miscellaneous account after its cash has been distributed.
    const exchange = venture(from) || venture(to);
    if (exchange && (!this.hasAccount(from) || !this.hasAccount(to))) return 0;
    if (from==='player'||to==='player'||from==='outside') this.reconcilePlayer();
    if (from !== 'outside' || this.capacity) {
      const have = this.bal(from);
      if (have < p) { if (!opts.partial || have <= 0) return 0; p = have; }
    }
    this._add(from, -p); this._add(to, p);
    this.bump(reason, p);
    this.transfers.moved+=p;
    if(reason==='wages'||reason==='back pay'||reason?.startsWith?.('Relief wages · '))this.transfers.wages+=p;
    this.track(from, -p, reason); this.track(to, p, reason);
    if (exchange) this.noteExchange(from, to, p, reason, opts.holding);
    if (from === 'player') this.ptx(-p / 100, reason, to);
    if (to === 'player') this.ptx(p / 100, reason, from);
    return p / 100;
  }
  now() { if (this.clockFn) return this.clockFn(); const t = this.ctx.time; return { day: t.day, time: t.clockString() }; }
  // Profit and loss by reason for businesses and organisations (cumulative since pnlReset).
  track(id, p, reason) {
    const a = this.acc.get(id); if (!a || a.kind === 'npc') return;
    let m = this.pnl.get(id); if (!m) this.pnl.set(id, (m = new Map()));
    m.set(reason, (m.get(reason) || 0) + p);
    let d = this.dayPnl.get(id); if (!d) this.dayPnl.set(id, (d = new Map()));
    d.set(reason, (d.get(reason) || 0) + p);
  }
  ptx(amount, reason, other) {
    const t = this.now();
    this.playerTx.push({ day: t.day, time: t.time, amount, reason, other: other || null });
    if (this.playerTx.length > 24) this.playerTx.shift();
  }
  bump(reason, p) { this.flows.set(reason, (this.flows.get(reason) || 0) + p); }
  // ── totals and audit ────────────────────────────────────
  townTotal() { let s = this.readPlayer(); for (const a of this.acc.values()) s += a.p; return s; }
  audit() {
    this.reconcilePlayer();
    const town = this.townTotal();
    return { town: town / 100, outside: this.outside / 100, grand: (town + this.outside) / 100, expected: this.grand / 100, drift: (town + this.outside - this.grand) / 100 };
  }
  seal(capacity = this.ctx.generations?.cap || this.ctx.npcs?.list?.filter(n=>n.role==='townsfolk').length || 1) {
    if(this.capacity) return;
    this.capacity=Math.max(1,capacity);
    const town=this.townTotal();
    // An old uncapped village may already hold more. Protect all existing
    // balances and leave one operating float on migration, once only.
    this.grand=Math.max(this.capacity*CASH_PER_PLACE*100,town+this.capacity*50000);
    this.outside=this.grand-town;
    this.playerP=this.readPlayer();
  }
  rollDay(day) {
    const flows = {}; for (const [k, v] of this.flows) flows[k] = v / 100;
    const a = this.audit();
    this.history.push({ day, town: a.town, outside: a.outside, drift: a.drift, flows, transfers:this.transfers });
    this.transfers={moved:0,wages:0};
    if (this.history.length > 21) this.history.shift();
    this.flows = new Map();
    this.lastDayPnl = this.dayPnl; this.dayPnl = new Map();
  }
  note(kind, text, extra) {
    const t = this.now(); void extra;
    const e = { day: t.day, t: t.time, kind, text };
    this.log.push(e); if (this.log.length > 400) this.log.shift();
    return e;
  }
  serialize() {
    this.reconcilePlayer();
    return { transfers:{...this.transfers}, flows:[...this.flows], exchange: structuredClone(this.exchange), acc: [...this.acc.values()].map((a) => [a.id, a.kind, a.name, a.p]), capacity:this.capacity, outside: this.outside, grand: this.grand, playerP: this.readPlayer(), log: this.log.slice(-120), tx: this.playerTx, hist: this.history.slice(-7) };
  }
  load(s) {
    if (!s) return;
    this.exchange = structuredClone(s.exchange || emptyExchange());
    this.flows=new Map(s.flows||[]);
    this.transfers={moved:0,wages:0,...s.transfers};
    this.dayPnl.clear();this.lastDayPnl.clear();
    this.acc.clear(); for (const [id, kind, name, p] of s.acc || []) this.acc.set(id, { id, kind, name, p });
    this.outside = s.outside || 0; this.grand = s.grand || 0; this.log = s.log || []; this.playerTx = s.tx || []; this.history = s.hist || [];
    const capacity=this.capacity;
    this.capacity=s.capacity||0;
    if(!this.capacity) { this.seal(capacity || undefined); return; }
    // The player module restored the wallet itself; book any difference against outside.
    this.playerP = s.playerP ?? this.readPlayer(); this.reconcilePlayer('player: wallet on load');
  }
}
