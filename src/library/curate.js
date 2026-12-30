// When the shelves are full (100) and someone has a book to publish, library staff hold a short discussion and
// decide which book to archive. Scoring is deterministic (reads, age, category balance, quality); Jev picks
// among the weakest few when available. The outcome is posted on the noticeboard and emitted as library:archived.
import { catName, MAX_BOOKS } from './categories.js';
import { keepReference } from './reference.js';

const DISCUSS_SECS = 1500; // ~25 game minutes of staff discussion
const PROTECT_DAYS = 3;    // books younger than this are never archived

export class Curate {
  constructor(L) { this.L = L; this.ctx = L.ctx; this.reset(); }
  reset() { this.active = null; this._busy = false; this.tryAfter = 0; }
  staff() {
    const ctx = this.ctx; let list = [];
    try { const s = ctx.lives?.staff?.('library'); if (Array.isArray(s)) list = s.map((x) => (typeof x === 'string' ? ctx.npcs?.get?.(x) : x)).filter(Boolean); } catch {}
    if (ctx.lives?.staff) list=list.filter(n=>n.at==='library' && !n.carried && !n.onBus &&
      !n.life?.dead && !n.life?.hospital && !n.life?.collapsed);
    else list = (ctx.npcs?.list || []).filter((n) => n.jobKey === 'librarian' || n.work === 'library' && n.jobKey !== 'student');
    return list.slice(0, 3);
  }
  // Called by publish() when the store is full. The book waits (state.pending) until the discussion ends.
  request(book, author) {
    const L = this.L; if (!L.state.pending.some((b) => b.id === book.id)) L.state.pending.push(book);
    if (!this.active && !this._busy) this.begin(author);
  }
  begin() {
    const L = this.L, t = this.ctx.time.worldSeconds; const staff = this.staff();
    if (L.state.reserveFull) { this.tryAfter = t+3600; return; }
    if (this.ctx.lives?.staff && (!staff.length || !L.loans.open())) {this.tryAfter=t+300;return;}
    this.active = { start: t, until: t + DISCUSS_SECS, staff: staff.map((s) => s.id), said: 0, beats: [t + DISCUSS_SECS * 0.3, t + DISCUSS_SECS * 0.65] };
    const names = staff.map((s) => s.first || s.name);
    for (const s of staff) L.presence.becomeAware(s, 'duty'); // the people at the desk are in the building: they know
    const who = staff[0];
    if (who) { try { who.say?.('The shelves are full again. Something will have to go.', 4.5); } catch {} }
    L.notice(`The local writing shelf is full (${MAX_BOOKS} books). ${names.length ? `${names.join(' and ')} ${names.length > 1 ? 'are' : 'is'} deciding` : 'Library staff are deciding'} which book to archive to make room for "${L.state.pending[0]?.title}".`, 'discussion');
    L.bus.emit('library:discussion', { staff: this.active.staff, pending: L.state.pending[0]?.id });
  }
  // Score a shelved book: higher = more worth keeping.
  keepScore(b, counts, avg) {
    const age = Math.max(0, this.ctx.time.day - (b.published?.day ?? 1));
    const reads = Object.keys(b.readers || {}).length || b.reads || 0;
    let s = reads * 1.6 + (b.quality ?? 0.6) * 1.2 - age * 0.12;
    if ((counts[b.category] || 0) > avg) s -= 0.8; else s += 0.8; // keep the shelves balanced
    if (b.seed) s -= 0.3; // the founding stock is the first to be weeded
    return s;
  }
  weakest(n = 4) {
    const L = this.L, day = this.ctx.time.day; const counts = {}; for (const b of L.store.list()) counts[b.category] = (counts[b.category] || 0) + 1;
    const avg = L.store.count / Math.max(1, Object.keys(counts).length);
    return L.store.list().filter((b) => !L.loans.out(b.id) && (day - (b.published?.day ?? 1) >= PROTECT_DAYS || b.seed)).map((b) => ({ b, s: this.keepScore(b, counts, avg) })).sort((a, c) => a.s - c.s).slice(0, n);
  }
  present(a) {
    return !this.ctx.lives?.staff || (this.L.loans.open() && this.staff().some(n=>a.staff.includes(n.id)));
  }
  // Keep the head in the save until shelving succeeds. A second tick must
  // not archive a second copy while the first decision is still pending.
  async resolve() {
    if (!this.active || this._busy) return;
    const a=this.active; this.active=null;
    if (!this.present(a)) return;
    await this.process(a);
  }
  async process(a) {
    const L=this.L, pend=L.state.pending[0], ep=L.epoch;
    if (!pend || this._busy) return;
    const token=this._busy={};
    try {
      if (a && !await this.archive(a,pend,ep)) return;
      if (ep!==L.epoch) return;
      const res=await L.store.save(pend);
      if (ep!==L.epoch || !res.ok) return;
      L.state.pending.shift(); L.afterShelved(res.book);
    } finally {
      if (this._busy===token) {
        this._busy=false;
        if (L.state.pending[0]===pend) this.tryAfter=this.ctx.time.worldSeconds+600;
      }
    }
  }
  async archive(a,pend,ep) {
    const L=this.L;
    const cand = this.weakest(4); if (!cand.length) return false;
    let pick = cand[0].b, via = 'staff vote';
    const crit = {}; for (const c of cand) crit[c.b.id] = `"${c.b.title}" (${catName(c.b.category)}): read ${Object.keys(c.b.readers || {}).length || c.b.reads} time(s), on the shelf ${Math.max(0, this.ctx.time.day - (c.b.published?.day ?? 1))} day(s)`;
    const r = await this.ctx.brain?.decide?.({ state: { situation: `The local writing shelf is full at ${MAX_BOOKS} books and a new one must be shelved.`, new_book: `"${pend.title}" (${catName(pend.category)})`, staff: this.ctx.npcs ? a.staff.map((id) => this.ctx.npcs.get(id)?.name).filter(Boolean).join(', ') : '' }, questions: { archive: { type: 'choice', instructions: 'Which one should the librarians archive to make room? Favour little-read, older books, and keep the categories balanced.', criteria: crit } } }).catch(() => null);
    if (ep!==L.epoch || !this.present(a)) return false;
    const ch = r?.answers?.archive?.choice; if (ch && crit[ch]) { pick = L.store.get(ch) || pick; via = 'staff discussion'; }
    // A reader may have checked it out while the staff were deciding.
    if (L.loans.out(pick.id)) return false;
    const reads = Object.keys(pick.readers || {}).length || pick.reads || 0, age = Math.max(0, this.ctx.time.day - (pick.published?.day ?? 1));
    if (!keepReference(L,pick)) return false;
    const reserve=L.state.reserve;
    if (!await L.store.archive(pick.id, `archived for "${pend.title}"`)) {reserve.shift();return false;}
    if (ep!==L.epoch) return false;
    const names = a.staff.map((id) => this.ctx.npcs?.get?.(id)?.first).filter(Boolean);
    L.notice(`${names.length ? names.join(' and ') : 'The library staff'} decided to archive "${pick.title}" by ${pick.author} (${reads} read${reads === 1 ? '' : 's'} in ${age} day${age === 1 ? '' : 's'} on the shelf) to make room for "${pend.title}" by ${pend.author}.`, 'archived');
    L.bus.emit('library:archived', { book: L.summary(pick), reason: via, by: a.staff, replacedBy: pend.id });
    for (const id of a.staff) L.mem({ id }, `We archived "${pick.title}" at the library to make room for "${pend.title}". It was the least borrowed.`, { priority: 'low', kind: 'library_curate', about: pick.authorId ? [pick.authorId] : [], valence: 0 });
    if (pick.authorId) L.mem({ id: pick.authorId }, `My book "${pick.title}" was archived from the library to make room for another. It had ${reads} read${reads === 1 ? '' : 's'}.`, { priority: 'low', kind: 'library_fame', valence: -0.3 });
    return true;
  }
  // The staff talk it over aloud (templated lines; the pick itself is made in resolve()). Two voices if two staff.
  chat(a) {
    const T = this.ctx.time.worldSeconds; if (!a.beats?.length || T < a.beats[0]) return; a.beats.shift(); const k = a.said++;
    const who = a.staff.map((id) => this.ctx.npcs?.get?.(id)).filter(Boolean); if (!who.length) return;
    const c = this.weakest(2).map((x) => x.b), q = (b) => (b ? `"${b.title}"` : 'that one');
    const lines = [`${q(c[0])} has hardly been off the shelf. ${c[1] ? `And ${q(c[1])}, come to that.` : ''}`.trim(), 'Mind the balance, though. We cannot clear a whole category. Let us go for the one nobody borrows.'];
    try { who[k % who.length].say?.(lines[Math.min(k, 1)], 5); } catch {}
  }
  tick() {
    const a = this.active, L = this.L;
    if (this._busy || this.ctx.time.worldSeconds<this.tryAfter) return;
    if (a && !this.present(a)) { this.active=null; return; }
    if (a) { this.chat(a); if (this.ctx.time.worldSeconds >= a.until) this.resolve().catch((e) => console.warn('[library] archive failed', e)); return; }
    if (!L.state.pending.length) return;
    if (L.store.full) { this.begin(); return; } // a book is waiting and the shelves are still full: the staff meet again
    this.process(null).catch(e=>console.warn('[library] shelving failed',e));
  }
}
