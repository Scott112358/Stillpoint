import { villageText } from '../core/village-name.js';
// Merrowby Library has permanent editions, a circulating shelf of 100 and public computers where townsfolk who
// have discovered "Merrowby Press" can write and publish a book (50 pages max), the staff who archive books
// when the shelves are full, and the book reader for the player. See NOTES-library.md.
// Contract (ROUND4.md): ctx.library = { books(), get(id), read(readerId, id, page), categories } + events
// library:published / library:archived / library:read.
import { CATEGORIES, VIRTUAL, MAX_BOOKS, MAX_PAGES, catName } from './categories.js';
import { enquiry } from './enquiry.js';
import { Catalogue, INDEX, overview } from './catalogue.js';
import { recommend, study, notebook, evidence, influence, marketSkills } from './learning.js';
import { Store } from './store.js';
import { Press } from './writer.js';
import { Curate } from './curate.js';
import { reference } from './reference.js';
import { Loans } from './loans.js';
import { Presence } from './presence.js';
import { offerManuscript } from './manuscripts.js';
import { seedShelf } from './seedshelf.js';
import { setupInteractions } from './interact.js';
import { createBookReader } from '../ui/bookreader.js';

export async function init(ctx) {
  const L = new Library(ctx); await L.start(); return L.api;
}

class Library {
  constructor(ctx) {
    this.ctx = ctx; this.bus = ctx.bus; this.store = new Store(); this.rnd = ctx.rng.fork(4141);
    this.state = { aware: {}, drafts: {}, notices: [], lastSession: null, pending: [], serial: 0 };
    this.catalogue = new Catalogue(this);
    this.epoch = 0; this.loading = false; // epoch: bumped by a load or a New Game; async work started before it must not touch what comes after
    this.events = []; this.press = new Press(this); this.curate = new Curate(this); this.presence = new Presence(this); this.loans = new Loans(this);
  }
  async start() {
    const ctx = this.ctx; await this.store.init();
    this.api = this.makeApi(); ctx.library = this.api;
    try { ctx.ui && createBookReader(ctx, ctx.ui, document.getElementById('ui-root'), this.api); } catch (e) { console.warn('[library] reader failed', e); }
    try { setupInteractions(ctx, this); } catch (e) { console.warn('[library] interactions failed', e); }
    this.bus.on('game:start', (p) => { if (!p?.continued) this.newGame().catch((e) => console.warn('[library] new game failed', e)); });
    this.bus.on('minds:share', (p) => this.onShare(p));
    ctx.debug.library = this.debug();
  }
  makeApi() {
    const L = this, ctx = this.ctx;
    return {
      update: (dt) => { if (ctx.time.simDt > 0 && !L.loading) { L.presence.tick(ctx.time.simDt); L.curate.tick(); } },
      loans: {
        status: id => L.loans.status(id), here: () => L.loans.here(), open: () => L.loans.open(),
        issue: id => L.loans.issue(id), borrow: (id, book) => L.loans.borrow(id, book),
        giveBack: id => L.loans.giveBack(id), recover: loanId => L.loans.recover(loanId),
        due:book=>L.loans.out(book)?.due, canRead: (id, book) => L.loans.canRead(id, book), pay: id => L.loans.pay(id),
        atComputer: () => L.loans.atComputer()
      },
      publishAtComputer: draft => L.publishAtComputer(draft),
      computerReady: npc => {
        const visit = L.presence.visits.get(npc.id);
        return !L.loading && visit?.seated != null && !visit.wrote && ctx.time.worldSeconds - visit.seated >= 1200 &&
          L.presence.isAware(npc.id) && L.loans.open() && L.loans.here(npc.id) &&
          L.loans.status(npc.id).valid && !!L.presence.computerAt(npc);
      },
      offerCopy: (npc, draft) => L.api.computerReady(npc) && L.publish(draft, npc),
      offerManuscript: (id,draft) => offerManuscript(L,id,draft),
      awaitingSubmission: id => L.presence.manuscript(id)?.title,
      manuscript: () => ({ ...L.state.manuscript }),
      saveManuscript: ({ title, category, text, blurb }) => {
        if (L.loans.atComputer() && L.loans.status().valid) L.state.manuscript = { title, category, text, blurb };
      },
      books: () => L.catalogue.all().map(b=>L.summary(b)), get: id=>L.catalogue.get(id),
      index: INDEX, overview:id=>{const b=L.catalogue.get(id);return b?overview(b):'';},
      shortlist:(n,query)=>recommend(L,n,query,true).slice(0,3).map((b,i)=>({
        entry:i+1,title:b.title,by:b.author,about:overview(b),pages:b.pages.length
      })),
      enquire:(n,s)=>enquiry(L,n,s), search: (q,options) => L.catalogue.rank(q,options).map(({b})=>L.summary(b)),
      related: id=>L.catalogue.related(id).map(b=>L.summary(b)),
      recommend: (id,q)=>{const n=ctx.npcs.get(id);return n?recommend(L,n,q).slice(0,8).map(b=>L.summary(b)):[];},
      occupation:(id,job)=>{
        const m=notebook(L,id).find(m=>m.id==='ref_job_'+job);
        return m&&{title:m.title,lesson:m.lesson,day:m.day};
      },
      notebook: id=>structuredClone(notebook(L,id)), evidence:(id,cue)=>evidence(L,id,cue),
      marketSkills:id=>marketSkills(L,id),
      influence:(id,steps)=>influence(L,id,steps), categories: CATEGORIES, virtual: VIRTUAL, catName,
      read: (readerId, id, page = 0, o) => L.read(readerId, id, page, o), count: () => L.store.count+L.catalogue.bound.size+1, max: MAX_BOOKS+L.catalogue.bound.size+1,
      notices: () => L.state.notices.slice(), archived: () => L.store.archived.slice(), isAware: (id) => L.presence.isAware(id),
      wantsComputer: id => !!L.presence.manuscript(id) || !!ctx.econ?.ventures?.wantsComputer?.(id) ||
        (L.presence.isAware(id) && !L.press.busy && !!L.press.brain?.online && L.press.spentLastHour() < 0.03 && L.rnd() < 0.6),
      awareList: () => Object.keys(L.state.aware),
      drafts: () => Object.values(L.state.drafts).map((d) => ({ id: d.id, author: d.author, title: d.title, pages: d.pages.length, target: d.target })), pending: () => L.state.pending.map((b) => L.summary(b)),
      byAuthor: (npcId) => L.store.list().filter((b) => b.authorId === npcId).map((b) => L.summary(b)),
      snapshotShelf: () => L.store.snapshot(),
      reference: id => reference(L,id),
      referenceList: () => (L.state.reserve||[]).map(({id,title,author})=>({id,title,author})),
      serialize: () => {
        L.store.flush();
        return { v: 2, state: structuredClone(L.state), shelf: L.api.onServer() ? undefined : L.store.snapshot() };
      },
      load: d => {
        L.press.busy = false; L.curate.reset(); L.presence.reset();
        L.store.restore(d?.shelf);
        L.state = { aware:{}, drafts:{}, notices:[], lastSession:null, pending:[], serial:0, ...structuredClone(d?.state || {}) };
        L.catalogue.reset();
      },
      // ui/save.js: the books are files, so a save waits for the page-turn counts in flight and a load that restored a snapshot re-reads the shelf
      settled: () => L.store.idle(), onServer: () => !!L.store.server && !L.store.embedded,
      canRestoreServer: () => !!L.store.server,
      // ui/save.js, around a load. From beginLoad on, a writing session or staff decision still waiting on the AI drops its result.
      beginLoad: () => { L.store.flush(); L.epoch++; L.loading = true; L.press.busy = false; L.curate.active = null; }, endLoad: () => { L.loading = false; },
      dropPending: () => { clearTimeout(L.store._timer); L.store._timer = 0; L.store.dirty.clear(); },
      prepareLoad: async (d, restored, books) => {
        if(books){L.store.restore({books});L.store.embedded=!L.store.server;return;}
        if (restored || (!d?.shelf && L.store.embedded)) {
          L.store.books.clear(); L.store.archived = []; await L.store.init();
        }
      },
      stats: () => ({ shelved: L.api.count(), local: L.store.count, permanent:L.catalogue.bound.size, archived: L.store.archived.length, aware: Object.keys(L.state.aware).length, press: L.press.stats, presence: L.presence.stats, spentLastHour: +L.press.spentLastHour().toFixed(5), server: L.store.server }),
    };
  }
  summary(b) { return { id: b.id, title: b.title, author: b.author, authorId: b.authorId || null, category: b.category, permanent:!!b.permanent, desk:!!b.desk, tags:b.tags, due: this.loans.out(b.id)?.due || null, borrowed: this.loans.data.counts?.[b.id] || 0, pages: b.pages.length, blurb: overview(b), reads: Object.keys(b.readers || {}).length || b.reads || 0, published: b.published || null, seed: !!b.seed }; }
  newId() { return `b${Date.now().toString(36)}${(this.state.serial++).toString(36)}${Math.floor(this.rnd() * 1296).toString(36)}`; }
  log(s) { const l = (this.ctx.debug.library ||= {}); (l.log ||= []).push(`${this.ctx.time.clockString()} ${s}`); if (l.log.length > 80) l.log.shift(); }
  recall(npc, n = 3) { // a few recent memories as plain strings, from MINDS when present, else the NPC's own list
    try { const r = this.ctx.minds?.recall?.(npc.id, { n }); if (Array.isArray(r) && r.length) return r.map((m) => String(m.text || m).slice(0, 140)).filter((t) => !t.startsWith('Merrowby Press:')); } catch {}
    return (npc.memory || []).slice(-n).map((m) => String(m.text || '').slice(0, 140)).filter((t) => t && !t.startsWith('Merrowby Press:') && !/ library\.?$|on the shelves/.test(t));
  }
  mem(npc, text, o = {}) { // a memory for an NPC: MINDS when it exists, otherwise the NPC module's own memory list
    const ctx = this.ctx, id = npc.id; if (!id) return;
    const m = { t: ctx.time.worldSeconds, day: ctx.time.day, text, priority: o.priority || 'low', kind: o.kind || 'library', about: o.about || [], valence: o.valence ?? 0.1, source: 'library', ...(o.sid ? { sid: o.sid } : {}), ...(o.tell ? { tell: o.tell } : {}) };
    try { if (typeof ctx.minds?.add === 'function') return ctx.minds.add(id, m); } catch (e) { console.warn('[library] minds.add failed', e); }
    try { ctx.npcs?.remember?.(id, text, { notable: m.priority === 'high' }); } catch {}
  }
  notice(text, kind = 'notice') { const t = this.ctx.time; this.state.notices.unshift({ day: t.day, clock: t.clockString(), text, kind }); if (this.state.notices.length > 40) this.state.notices.pop(); this.log(text); this.bus.emit('library:notice', { text, kind }); }

  // ── publishing ──
  async publishAtComputer({ title, category, text, blurb }) {
    if (!this.loans.atComputer() || !this.loans.open() || !this.loans.status().valid || this.loading)
      return { ok: false, why: 'Use a free library computer with a valid card during opening hours.' };
    title = String(title || '').trim(); text = String(text || '').trim();
    if (!title || title.length > 80 || !text || text.length > 12000 || !CATEGORIES.some(c => c.id === category))
      return { ok: false, why: 'Give the book a title, category and some text.' };
    if ([...this.catalogue.all(), ...this.state.pending, ...this.state.reserve||[], ...Object.values(this.state.manuscripts||{})].some(b => b.title.toLowerCase() === title.toLowerCase()))
      return { ok: false, why: 'That title is already in the catalogue.' };
    const pages = [];
    while (text.length > 900) {
      const i = text.lastIndexOf(' ', 900), end = i >= 450 ? i : 900;
      pages.push(text.slice(0, end)); text = text.slice(end).trimStart();
    }
    if (text) pages.push(text);
    const submitted = this.state.manuscript;
    const result = await this.publish({ title, category, pages, authorId: 'player', author: this.ctx.player.name || 'The stranger', blurb: overview({blurb,pages}) });
    if ((result.ok || result.queued) && this.state.manuscript === submitted) delete this.state.manuscript;
    return result;
  }
  async publish(draft, authorNpc) {
    const t = this.ctx.time; const book = { id: draft.id || this.newId(), title: draft.title, author: authorNpc?.name || draft.author, authorId: authorNpc?.id || draft.authorId || null, category: draft.category, blurb: draft.blurb || '', pages: (draft.pages || []).slice(0, MAX_PAGES), published: { day: t.day, clock: t.clockString() }, reads: 0, readers: {}, quality: draft.quality ?? 0.6, seed: !!draft.seed };
    if (this.store.full) { this.curate.request(book, authorNpc); this.log(`shelves full: "${book.title}" waits for staff`); return { ok: false, queued: true }; }
    const ep = this.epoch, res = await this.store.save(book);
    if (ep !== this.epoch) return { ok: false, stale: true }; // a load came in meanwhile: no notice, no memories, nothing queued in the loaded state
    if (res.full) { this.curate.request(book, authorNpc); return { ok: false, queued: true }; }
    if (!res.ok) return res;
    this.afterShelved(res.book); return res;
  }
  afterShelved(b) {
    const a = b.authorId ? this.ctx.npcs?.get?.(b.authorId) : null;
    if (!b.seed) {
      this.notice(`New on the shelves: "${b.title}" by ${b.author} (${catName(b.category)}, ${b.pages.length} page${b.pages.length === 1 ? '' : 's'}).`, 'published');
      if (a) this.mem(a, `My book "${b.title}" is now on the shelves at the library. It is ${b.pages.length} page${b.pages.length === 1 ? '' : 's'} long.`, { priority: 'high', kind: 'library_published', valence: 0.8 });
      for (const st of this.curate.staff()) if (st.id !== b.authorId) this.mem(st, `${b.author} has a new book on our shelves: "${b.title}".`, { priority: 'low', kind: 'library_published', about: b.authorId ? [b.authorId] : [], valence: 0.4 }); // staff shelved it: it counts towards the author's fame
    }
    this.press.stats.published++; this.bus.emit('library:published', { book: this.summary(b), author: b.authorId });
  }
  // ── reading ──
  read(readerId, id, page = 0, o = {}) {
    const b = this.catalogue.get(id); if (!b || !this.loans.canRead(readerId, id)) return null;
    const loan = this.loans.out(id);
    const p = Math.max(0, Math.min(b.pages.length - 1, page | 0)); const first = !b.readers[readerId];
    if (loan) loan.page = p;
    if (first&&!b.desk) {
      b.readers[readerId] = this.ctx.time.day; b.reads = Object.keys(b.readers).length;
      if(b.permanent)(this.state.referenceReads??={})[id]=b.readers;
      else this.store.touch(b.id);
      const rd = readerId === 'player' ? null : this.ctx.npcs?.get?.(readerId);
      this.bus.emit('library:read', { reader: readerId, book: b.id, title: b.title, author: b.author, authorId: b.authorId, category: b.category, studying:true });
      if (rd) this.mem(rd, `Started reading "${b.title}" by ${b.author} ${o.home ? 'at home' : 'at the library'}.`, { priority: 'low', kind: 'library_read', about: b.authorId ? [b.authorId] : [], valence: 0.3 });
      // The catalogue counts readers. Opening a page doesn't notify the author.
    }
    if(readerId!=='player')study(this,this.ctx.npcs?.get?.(readerId),b,p);
    else if(b.permanent&&b.skill)study(this,{id:'player'},b,p);
    return { id: b.id, title: b.title, author: b.author, category: b.category, page: p, pages: b.pages.length, text: b.pages[p], last: p === b.pages.length - 1 };
  }
  // ── game flow ──
  async newGame() {
    const ep = ++this.epoch; await this.store.idle(); await this.store.reset();
    if (ep !== this.epoch) return; // a load came in: the state and shelf are the loaded game's now
    this.state = { aware: {}, drafts: {}, notices: [], lastSession: null, pending: [], serial: 0 };
    this.press.busy = false; this.curate.reset(); this.presence.reset();
    this.catalogue.reset();
    await seedShelf(this.ctx, this); if (ep === this.epoch) this.notice(villageText('The shelves are stocked. Welcome to Merrowby Library.'), 'info');
  }
  onShare(p) { // MINDS gossip stored the Press news for the listener (the stored text is "X told me ...", the sid stays): aware
    try { const m = p?.memory || p?.mem; const to = p?.to || p?.toId || p?.listener; const press = p?.sid === 'librarypress' || m?.sid === 'librarypress' || String(m?.text || '').startsWith('Merrowby Press:'); if (press && to && p?.priority !== 'dropped' && !this.state.aware[to]) { this.state.aware[to] = { day: this.ctx.time.day, via: 'told', from: p.from || null }; this.log(`${this.ctx.npcs?.get?.(to)?.name || to} was told about the Press by ${this.ctx.npcs?.get?.(p.from)?.name || p.from}`); } } catch {}
  }
  debug() {
    const L = this, ctx = this.ctx;
    const npc = (id) => ctx.npcs?.get?.(id) || ctx.npcs?.byName?.(id);
    return {
      L, api: () => L.api, log: [],
      // sit an NPC at computer n (teleports them, as a story override would)
      sit: (id, n = 0) => { const p = npc(id), c = L.presence.lib?.anchors?.computers?.[n]; if (!p || !c) return 'no npc/computer'; p.inside = false; p.hidden = false; p.at = 'library'; p.setOverride?.({ type: 'sit', at: { x: c.x, z: c.z }, seatY: 0.45 }); p.position.y = c.y; p.yaw = Math.PI / 2 * 1; return `${p.name} at computer ${n}`; },
      stand: (id) => { const p = npc(id); p?.setOverride?.(null); return 'released'; },
      // run a writing session right now for this NPC (ignores the town-wide rate limit); resolves a result string
      write: async (id, force = true) => { const p = npc(id); if (!p) return 'no npc'; L.state.lastSession = null; return L.press.session(p, force); },
      aware: (id) => L.presence.isAware(npc(id)?.id || id),
      forceAware: (id, via = 'computer') => { const p = npc(id); if (p) L.presence.becomeAware(p, via); return !!p; },
      // fill the shelf with n stub books (debug only) so the full-shelf flow can be tested
      fill: async (n = 100, o = {}) => { const names = (ctx.npcs?.list || []).filter((x) => x.age > 17); let k = 0; for (let i = 0; i < n && L.store.count < MAX_BOOKS; i++) { const a = names[i % Math.max(1, names.length)], c = CATEGORIES[i % CATEGORIES.length]; const r = await L.store.save({ id: L.newId(), title: `Stub volume ${L.store.count + 1}`, author: a?.name || 'Anon', authorId: a?.id || null, category: c.id, blurb: 'Debug stub.', pages: [`Debug page about ${c.name}. `.repeat(12)], published: { day: ctx.time.day - (o.old ?? (i % 9)), clock: '09:00' }, reads: i % 5, readers: Object.fromEntries(Array.from({ length: i % 5 }, (_, q) => [`x${q}`, 1])), quality: 0.5, seed: true }); if (r.ok) k++; } return { added: k, shelved: L.store.count }; },
      // publish a finished book straight away (as if an author had just finished it)
      publishStub: async (id, title = 'A Test Book') => { const p = npc(id); return L.publish({ title, category: 'fiction', blurb: 'A debug book.', pages: ['One page of debug text. '.repeat(20)], authorId: p?.id, author: p?.name }, p); },
      lastPrompt: () => L.press.lastPrompt, forceYes: (v = true) => { L.press.forceYes = !!v; return !!v; }, forceTarget: (n) => { L.press.forceTarget = n || 0; return n; }, cost: () => ({ brain: ctx.brain.stats.cost, press: L.press.spentLastHour(), asks: L.press.stats.asks }),
      reset: () => L.newGame(), flush: () => L.store.flush(), shelf: () => L.store.list().length,
      // let the curate discussion end now
      finishDiscussion: async () => { if (L.curate.active) L.curate.active.until = 0; await L.curate.resolve(); return { shelved: L.store.count, notices: L.state.notices.slice(0, 3) }; },
    };
  }
}
