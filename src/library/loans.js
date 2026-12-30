// Circulation lives in the save. The book itself stays in Store so there is just one
// copy, with one set of readers, and an outstanding loan protects it from archiving.
import { isOpen } from '../npc/schedule.js';
import { freeWindows } from '../lives/ambitions-plan.js';
import { walkHours } from './visits.js';

const failure = text => ({ ok: false, text });
const pounds = n => '£' + n.toFixed(2);
const late = (loan, day) => loan ? Math.max(0, day - loan.due) : 0;
const fee = days => Math.min(5, days * 0.5);

export class Loans {
  constructor(L) { this.L = L; this.ctx = L.ctx; }
  get data() { return this.L.state.circulation ??= { members: {}, out: {}, serial: 0 }; }
  get day() { return this.ctx.time.day; }
  open() {
    const wd = (this.day - 1) % 7;
    return this.ctx.lives?.service?.('library')?.open ?? isOpen('library', this.ctx.time.hour, wd === 6, wd);
  }
  person(id) { return id === 'player' ? this.ctx.player : this.ctx.npcs?.get?.(id); }
  here(id = 'player') {
    const n = this.person(id), b = this.L.presence.lib?.bounds;
    if (!n || n.carried || n.onBus || n.driving || n.despawned || n.life?.dead || n.life?.hospital ||
        n.life?.collapsed || this.ctx.justice?.isHeld?.(id)) return false;
    if (id !== 'player' && n.inside) return n.at === 'library' && !!n.settled;
    return !!(b && n.position && !n.hidden && this.L.presence.inBounds(b, n.position.x, n.position.z));
  }
  atComputer() {
    if (!this.here()) return false;
    const p = this.ctx.player.position;
    return !!this.L.presence.lib.anchors?.computers?.some(c =>
      Math.hypot(c.x - p.x, c.z - p.z) <= 1.45 &&
      !this.ctx.npcs?.list?.some(n => !n.despawned && !n.life?.dead && (this.L.presence.computerAt(n) === c ||
        n.spot?.tag === 'computer' && n.spot.place === 'library' && Math.hypot(c.x-n.spot.x,c.z-n.spot.z)<.45)));
  }
  out(book) { return this.data.out[book] || null; }
  status(id = 'player') {
    const m = this.data.members[id], loan = m?.book ? this.out(m.book) : null;
    const overdue = late(loan, this.day), debt = m?.debt || 0;
    return { card: m ? { number: m.number, expires: m.expires } : null, valid: !!m && m.expires > this.day,
      loan: loan && { ...loan }, overdue, debt, fine: debt + fee(overdue) };
  }
  issue(id = 'player') {
    if (!this.here(id) || !this.open()) return failure('Visit the library during opening hours.');
    const m = this.data.members[id] ??= { number: ++this.data.serial, debt: 0 };
    if (m.expires > this.day) return failure('This card is still valid.');
    m.expires = this.day + 28;
    this.L.bus.emit('library:card', { member: id, expires: m.expires });
    return { ok: true, text: 'Card valid through day ' + (m.expires - 1) + '.' };
  }
  canRead(id, book) {
    const l = this.out(book);
    return l ? l.borrower === id : this.here(id);
  }
  borrow(id, book) {
    if (!this.here(id) || !this.open()) return failure('Visit the library during opening hours.');
    const b = this.L.catalogue.get(book), s = this.status(id);
    if (!s.valid) return failure('Get a valid library card first.');
    if (s.loan) return failure('Return your current book first.');
    if (s.debt) return failure('Pay your outstanding fine first.');
    if (b?.desk) return failure('The index stays at the desk.');
    if (!b || this.out(book)) return failure('This copy is unavailable.');
    const l = this.data.out[book] = { id: 'loan-' + ++this.data.serial, book, title: b.title, borrower: id,
      start: this.day, due: this.day + 7, page: (this.L.state.reading?.[id]?.pages?.[book]||0)-1, opportunities: 0 };
    this.data.members[id].book = book;
    const counts = this.data.counts ??= {};
    counts[book] = (counts[book] || 0) + 1;
    this.L.bus.emit('library:borrowed', { ...l });
    return this.message(l, 'Borrowed “' + b.title + '”. Return by day ' + l.due + '.');
  }
  message(l, text) {
    if (l.borrower === 'player') this.ctx.ui?.toast?.(text, { secs: 6 });
    else {
      const n = this.person(l.borrower);
      if (n) this.L.mem(n, text, { kind: 'library', priority: 'normal' });
    }
    return { ok: true, text };
  }
  pay(id = 'player') {
    const m = this.data.members[id];
    if (!m?.debt) return failure('No outstanding balance.');
    const paid = this.ctx.econ?.pay?.(id, 'council', m.debt, 'library fine');
    if (!paid) return failure('Not enough money. You can pay later.');
    m.debt -= paid;
    return { ok: true, text: 'Paid ' + pounds(paid) + ' to the council for the library fine.' };
  }
  giveBack(id = 'player') {
    const l = this.out(this.data.members[id]?.book);
    if (!l || !this.here(id)) return failure('Bring the book back to the library.');
    return this.close(l);
  }
  recover(loanId) {
    const l = Object.values(this.data.out).find(l => l.id === loanId);
    return !!l && this.close(l).ok;
  }
  close(l, waive = false) {
    const m = this.data.members[l.borrower], fine = waive ? 0 : fee(late(l, this.day));
    delete m.book; delete this.data.out[l.book];
    m.debt += fine;
    if (l.caseId) this.ctx.justice?.resolveLibraryTheft?.(l.caseId);
    this.L.bus.emit('library:returned', { ...l, fine });
    if (waive) return { ok: true };
    const paid = fine && l.borrower !== 'player' && this.pay(l.borrower).ok;
    return this.message(l, 'Returned “' + l.title + '”.' + (fine ? ' Late fee ' + pounds(fine) + (paid ? ' paid.' : ' due.') : ''));
  }
  // A reader can only make progress while actually at home and awake.
  readAtHome(n, l, now) {
    if (!n.inside || n.at !== n.home || n.settled===false || n.carried || n.onBus || n.driving ||
      n.goalBlock?.kind === 'sleep' || n.animMode === 'sleep' || n.override) return;
    const b = this.L.catalogue.get(l.book);
    if (l.page >= b.pages.length - 1 || now < (l.nextPage || 0)) return;
    const r = this.L.read(n.id, l.book, l.page + 1, { home: true });
    if (r) { l.page = r.page; l.nextPage = now + 300; }
  }
  // Give a return trip a real free slot. No teleporting or overwriting work, visits or a booked gathering.
  planReturn(n, l, now) {
    if (n.life?.today?.sick || n.life?.today?.holiday || now < (l.retry || 0) || n.override || n.carried || n.onBus || n.goalBlock?.place === 'library') return;
    l.retry = now + 1800;
    const h = this.ctx.time.hour, from = h + 0.04, until = from + Math.max(.85,Math.min(2.4,walkHours(this.L,n)+.45));
    if (!freeWindows(n.plan, from, until).some(([s,e]) => s === from && e === until)) return;
    if (this.ctx.town?.society?.reserved?.(n.id, from, until)) return;
    if (this.ctx.lives?.divert?.(n.id, { kind: 'leisure', place: 'library', from, until, reason: 'return library book' })) {
      l.retry = now + 5400;
      l.attempts = (l.attempts || 0) + 1;
    }
  }
  tick() {
    const now = this.ctx.time.worldSeconds, day = this.day, open = this.open();
    for (const l of Object.values(this.data.out)) {
      const id = l.borrower, n = this.person(id), player = id === 'player';
      const health = player ? this.ctx.wellbeing?.status?.('player') : null;
      // A borrower may already have left the roster between two circulation ticks.
      const gone = !player && (n?.despawned || (!n && this.ctx.npcs?.get && this.ctx.npcs.list?.length));
      if (gone || n?.life?.dead || health?.dead || !this.L.catalogue.get(l.book)) { this.close(l, true); continue; }
      if (!n || health?.care || n.life?.hospital || n.life?.collapsed || this.ctx.justice?.isHeld?.(id)) continue;
      const overdue = late(l, day);
      if (!player) {
        if (day > l.start && this.here(id)) { this.close(l); continue; }
        this.readAtHome(n, l, now);
        if (open && day >= l.due - 2) this.planReturn(n, l, now);
      }
      if (!overdue && day >= l.due - 1 && !l.reminded) {
        l.reminded = true;
        this.message(l, '“' + l.title + '” is due back on day ' + l.due + '.');
      }
      if (!overdue || l.caseId) continue;
      if (!l.warned) {
        l.warned = day;
        this.message(l, '“' + l.title + '” is overdue. Return it now to stop the 50p daily fine and avoid a theft report.');
        continue;
      }
      // Count actual days with a chance to return after notice. A jump in game time,
      // a locked library or a spell in hospital must never itself trigger a report.
      if (!open || day <= l.warned || l.lastChance === day) continue;
      if (day > (l.lastChance || l.warned) + 2) l.opportunities = 0;
      l.lastChance = day;
      if (++l.opportunities < 3 || overdue < 7 || (!player && !l.attempts)) continue;
      l.caseId = this.ctx.justice?.reportLibraryTheft?.({ id: l.id, borrower: id, book: l.book, title: l.title }) || null;
      if (l.caseId) this.message(l, 'The library has reported “' + l.title + '” as stolen.');
    }
  }
}
