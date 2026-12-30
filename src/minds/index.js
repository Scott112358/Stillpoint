// MINDS — every townsperson's memory file: a fixed persona, mutable facts, and memories they add, merge,
// pass on and compact. Memories change what people do (who they stop, who they visit, where they shop)
// and what they say. Entry: init(ctx) → ctx.minds. See NOTES-minds.md for the API and the file format.
import { Links } from './links.js';
import { dayAccounts } from './day-accounts.js';
import { Knowledge } from './knowledge.js';
import { personalClaims, checkClaim } from './inquiry-rumours.js';
import { clearAccounts } from './accounts.js';
import { observeDetails } from './notices.js';
import { MindFile, normalise, compact, toDisk, fromDisk, parseRel, stamp, salience, CAP, HIGH_WATER, MAX_RELS } from './store.js';
import { saveTies, restoreTies } from './ties.js';
import { Persist } from './persist.js';
import { spreadPersonas, personaBlock, seedFacts, seedStoryCircle, routineOf } from './seed.js';
import { Gossip } from './gossip.js';
import { wireEvents } from './events.js';
import { wireEncounters } from './encounters.js';
import { Reputation } from './reputation.js';
import { Approach } from './approach.js';
import { Behave } from './behave.js';
import { makeDebug } from './debug.js';
import { Rumours } from './rumours.js';
import { Fixations } from './fixations.js';
import { Claims } from './claims.js';
import { fadeFile } from './fade.js';
import { chainOf } from './whispers.js';
import { mindDebug } from './debug-mind.js';
import { fixCoat, neutral } from '../core/describe.js';

export async function init(ctx) {
  const m = new Minds(ctx);
  await m.start();
  return m.api;
}

const SELF_KINDS = new Set(['health', 'news', 'money', 'career', 'hospital', 'family', 'life']);
const KIND_BASE = { partner: 0.9, family: 0.75, 'close friend': 0.6, friend: 0.45, colleague: 0.3, classmate: 0.3, neighbour: 0.25, acquaintance: 0.15 };

export class Minds {
  constructor(ctx) {
    this.links = new Links(this); this.knowledge = new Knowledge(this);
    this.ctx = ctx; this.files = new Map(); this.sidN = 1; this.log = []; this.vclock = null;
    this.rng = ctx.rng.fork(5150); this.rnd = () => this.rng();
    this.stats = { added: 0, merged: 0, shared: 0, sharedHigh: 0, sharedLow: 0, dropped: 0, compactions: 0, flushed: 0, approaches: 0, visits: 0, avoided: 0, haikuGists: 0 };
    this.perf = { ms: 0, max: 0 }; this.flushQ = null; this.flushAcc = 0;
    this.ioHeld = 0; this.inflight = new Set(); this.preload = null; this.loaded = false; // see "saves" below
    this.live = false; // no disk writes until a game is running: before that every file here is a blank fresh one, and writing them over the real files wipes the player's memories
  }
  get sys() { return this.ctx.debug?.npc?.sys || null; }
  async start() {
    const ctx = this.ctx, sys = this.sys;
    this.persist = new Persist(ctx);
    if (sys) {
      spreadPersonas(sys.list, ctx.rng.fork(777));
      for (const n of sys.list) if (n.role === 'story' && !n.id.startsWith('story_')) seedStoryCircle(n, sys, ctx.rng.fork(778));
      for (const n of sys.list) this.file(n.id);
    }
    this.gossip = new Gossip(this); this.rep = new Reputation(this); this.approach = new Approach(this); this.behave = new Behave(this);
    this.rumours = new Rumours(this); this.fixations = new Fixations(this); this.claims = new Claims(this);
    this.api = this.makeApi();
    wireEvents(this);
    wireEncounters(this);
    observeDetails(this);
    ctx.bus.on('game:start', (p) => { if (!p?.continued) this.newGame(); else if (!this.loaded) { this.dropPending(); this.live = true; this.loadFromDisk(); } else this.live = true; }); // loaded: ui.loadGame already brought the files back
    ctx.bus.on('time:hour', (e) => { if ((e?.hour ?? ctx.time.hour | 0) % 2 === 0) this.queueFlush(); });
    ctx.bus.on('time:day', () => this.onDay());
    try { window.addEventListener('pagehide', () => { if (!this.ioHeld) this.flushNow(true); }); } catch {}
    this.persist.probe().then(() => this.queueFlush());
    ctx.debug.minds = { ...makeDebug(this), ...mindDebug(this) };
  }
  // ── clock (a virtual one during fast-forward) ──
  now() { const v = this.vclock; if (v) return { t: v.t, day: v.day, hour: v.hour }; const t = this.ctx.time; return { t: t.worldSeconds, day: t.day, hour: t.hour }; }
  npc(id) { return typeof id === 'object' && id ? id : this.sys?.byId.get(id) || this.ctx.npcs?.get?.(id) || null; }
  first(id) { if (id === 'player') return 'the stranger'; const n = this.npc(id); if (n) return n.first; const p = this.ctx.layout?.place?.(id); return p ? p.name : null; }
  // ── files ──
  file(id) {
    if (id && typeof id === 'object') id = id.id; if (!id || id === 'player') return null;
    let f = this.files.get(id); if (f) return f;
    const n = this.npc(id); if (!n) return null;
    f = new MindFile(id, n.name); f.age = n.age; f.persona = personaBlock(n);
    const facts = seedFacts(n, this.sys); for (const k of Object.keys(facts)) { f.facts[k] = facts[k]; f.factSrc[k] = 'seed'; }
    this.files.set(id, f); return f;
  }
  // ── relationships (the live store is npc.rel in the social sim; the file is its readable view) ──
  closenessOfRel(r) {
    if (!r) return 0; if (r.aff < -20) return Math.max(0, 0.1 + r.aff / 250);
    const base = KIND_BASE[r.kind] ?? KIND_BASE.acquaintance;
    return Math.max(0, Math.min(1, base + (r.aff / 100) * 0.35 + (r.fam || 0) * 0.05));
  }
  closeness(a, b) {
    if (a === b) return 1; const A = this.npc(a), B = this.npc(b);
    if (b === 'player' || b?.id === 'player') return A ? Math.max(0, Math.min(1, A.relationshipWithPlayer / 100)) : 0;
    if (a === 'player' || a?.id === 'player') return B ? Math.max(0, Math.min(1, B.relationshipWithPlayer / 100)) : 0;
    if (!A || !B) return 0; return this.closenessOfRel(A.rel.get(B.id));
  }
  relsOf(id) {
    const n = this.npc(id), S = this.sys?.social; if (!n || !S) return {};
    const arr = [];
    for (const [oid, r] of n.rel) { const o = this.npc(oid); if (!o) continue; arr.push([oid, { label: S.label(n, o), closeness: +this.closenessOfRel(r).toFixed(2), name: o.name }]); }
    if (n.metPlayer || Math.abs(n.relationshipWithPlayer) > 5) arr.push(['player', { label: n.relationshipWithPlayer > 30 ? 'the stranger (fond of them)' : n.relationshipWithPlayer < -20 ? 'the stranger (wary)' : 'the stranger in town', closeness: +this.closeness(n, 'player').toFixed(2), name: null }]);
    arr.sort((x, y) => (y[1].label === 'partner' || y[1].label === 'family') - (x[1].label === 'partner' || x[1].label === 'family') || y[1].closeness - x[1].closeness);
    return Object.fromEntries(arr.slice(0, MAX_RELS));
  }
  setRelationships(id, rels) { // from setFact: {id: {label, closeness}} → npc.rel
    const n = this.npc(id); if (!n || !rels || typeof rels !== 'object') return;
    for (const [oid, v] of Object.entries(rels)) {
      const o = this.npc(oid); if (!o || o === n) continue; const r0 = typeof v === 'string' ? parseRel(v) : v; if (!r0) continue;
      const kind = /partner|wife|husband/.test(r0.label) ? 'partner' : /family|mum|dad|son|daughter|sister|brother|parent|child|gran/.test(r0.label) ? 'family' : /colleague/.test(r0.label) ? 'colleague' : /neighbour/.test(r0.label) ? 'neighbour' : /friend/.test(r0.label) ? 'friend' : 'acquaintance';
      const base = KIND_BASE[kind] ?? 0.15, aff = Math.max(-100, Math.min(100, ((+r0.closeness || 0) - base) / 0.35 * 100));
      const r = n.rel.get(oid) || { aff: 0, fam: 0.5, kind }; r.kind = kind; r.aff = Number.isFinite(aff) ? aff : r.aff; n.rel.set(oid, r);
    }
    n.friends = [...n.rel.entries()].filter(([, r]) => r.aff > 25).map(([k]) => this.npc(k)).filter(Boolean);
  }
  // ── adding memories ──
  newSid() { return `s${(this.sidN++).toString(36)}`; }
  add(id, mem, { quiet = false } = {}) {
    const f = this.file(id); if (!f || !mem) return null;
    const m = normalise(typeof mem === 'string' ? { text: mem } : mem, this.now()); if (!m) return null;
    m.text = neutral(m.text); if (m.tell) m.tell = neutral(m.tell); // memories never bake clothing in (core/describe.js): you are "the stranger"
    if (!m.about.length && SELF_KINDS.has(m.kind)) m.about = [id]; // "my news" (LIVES/PHONES/ECON) is about them, so it can travel to people who care // the player's actual outfit (tell stays generic; it is fixed when spoken)
    const { mem: stored, merged } = f.add(m);
    this.stats[merged ? 'merged' : 'added']++;
    const n = this.npc(id);
    if (n && !merged) { // the npc module's short list (story and library read it)
      n.memory.push({ t: stored.t, day: stored.day, text: stored.text, notable: stored.priority === 'high', about: stored.about.includes('player') ? 'player' : stored.about[0] || null, source: stored.source !== 'self' ? stored.source : null, hops: stored.heardFrom?.length || 0, heardFrom: [], kind: stored.kind, sid: stored.sid });
      if (n.memory.length > 14) n.memory.splice(0, n.memory.length - 14);
    }
    if (f.lineCount(this.relCount(id)) > HIGH_WATER) this.compactFile(f);
    if (stored.about.length) this.rep.dirty = true;
    if (!quiet) this.ctx.bus.emit('minds:memory', { npc: id, memory: stored, merged });
    return stored;
  }
  relCount(id) { const n = this.npc(id); return Math.min(MAX_RELS, (n?.rel?.size || 0) + (n && (n.metPlayer || Math.abs(n.relationshipWithPlayer) > 5) ? 1 : 0)); }
  compactFile(f, force = false) {
    const weights = new Map(this.links.rank(f.id).map(r=>[r.m,r.score]));
    const r = compact(f, this.relCount(f.id), this.now().day, (id) => this.first(id), { force, weights }); if (!r) return null;
    this.stats.compactions++;
    this.note(`compacted ${f.name}: ${r.before} → ${r.after} lines (${r.removed} memories into ${r.gists} gists)`);
    this.ctx.bus.emit('minds:compacted', { npc: f.id, before: r.before, after: r.after, removed: r.removed, gists: r.gists });
    for (const h of r.highGists) this.haikuGist(f, h);
    return r;
  }
  // optional: Haiku rewrites a big-things gist as one sentence (ambient tier, rare). The deterministic text stays if not.
  haikuGist(f, { gist, from }) {
    const b = this.ctx.brain, now = performance.now();
    if (!b?.online || this.vclock || (this._gistT && now - this._gistT < 120000)) return; this._gistT = now;
    b.ask({ system: 'Summarise these diary notes of one person in a small British seaside town into ONE plain first-person sentence under 30 words. Keep names. Reply ONLY JSON {"gist":"..."}', messages: [{ role: 'user', content: from.join('\n') }], json: true, tier: 'ambient', maxTokens: 500, temperature: 0.5, timeoutMs: 15000 })
      .then((r) => { const g = r?.json?.gist; if (typeof g === 'string' && g.length > 10) { gist.text = `${gist.text.split(':')[0]}: ${g.replace(/\s*\|\s*/g, ' / ').slice(0, 200)}`; f.dirty = true; this.stats.haikuGists++; } }).catch(() => {});
  }
  // ── facts ──
  fact(id, key) { if (key === 'relationships') return this.relsOf(id); return this.file(id)?.facts[key] ?? null; }
  setFact(id, key, value, src = 'api') {
    const f = this.file(id); if (!f || !key) return false;
    if (key === 'relationships') { this.setRelationships(id, value); f.dirty = true; return true; }
    f.facts[key] = value; f.factSrc[key] = src; f.dirty = true;
    this.ctx.bus.emit('minds:fact', { npc: id, key, value });
    return true;
  }
  onDay() { // seeded facts that drift: the routine (plans change daily); beliefs can shift with experience
    for (const f of this.files.values()) {
      const n = this.npc(f.id); if (!n) continue;
      for (const r of n.rel.values()) if (r.kind !== 'partner' && r.kind !== 'family' && r.aff > 10) r.aff -= (r.aff - 10) * 0.03; // friendships fade without contact
      if (f.factSrc.routine === 'seed') { const r = routineOf(n, (id) => this.sys?.placeName(id) || id); if (r !== f.facts.routine) { f.facts.routine = r; f.dirty = true; } }
      this.behave.beliefDrift(f, n);
    }
    try { this.rumours.onDay(); this.fixations.onDay(); } catch (e) { console.warn('[minds] day', e); }
    const day = this.now().day; for (const f of this.files.values()) this.fadeFile(f, day);
    this.queueFlush();
  }
  fadeFile(f, day = this.now().day) { return fadeFile(this, f, day); }
  note(s) { const c = this.now(); this.log.push(`${stamp(c.day, c.t)} ${s}`); if (this.log.length > 200) this.log.shift(); }
  // ── persistence: encode a few dirty files per frame, then one batched POST ──
  queueFlush() { if (!this.flushQ && this.persist.enabled) this.flushQ = { ids: [...this.files.values()].filter((f) => f.dirty).map((f) => f.id), parts: [] }; }
  disk(f) { const c = this.now(); const d = toDisk(f, this.relsOf(f.id), stamp(c.day, c.t)); d.meta.lines = f.lineCount(Object.keys(d.facts.relationships).length); return d; }
  stepFlush() {
    // Only encode another batch once disk IO has caught up. During fast
    // forward several village days can pass before the browser gets a turn.
    const q = this.flushQ; if (!q || this.ioHeld || !this.live || this.inflight.size) return;
    // one file per frame, posted in batches of 24
    for (let k = 0; k < 1 && q.ids.length; k++) { const f = this.files.get(q.ids.shift()); if (f) { q.parts.push(`${JSON.stringify(f.id)}:${JSON.stringify(this.disk(f))}`); (q.pids ||= []).push(f.id); f.dirty = false; } }
    if (q.parts.length >= 24 || (!q.ids.length && q.parts.length)) { const parts = q.parts, pids = q.pids || []; q.parts = []; q.pids = []; this.track(this.persist.writeParts(parts),parts.length).then((w) => { this.stats.flushed += w; if (w < parts.length) for (const id of pids) { const f = this.files.get(id); if (f) f.dirty = true; } }); } // a failed or partial write leaves them dirty, so the next flush retries
    if (!q.ids.length) this.flushQ = null;
  }
  flushNow(sync = false) {
    if (!this.live) return Promise.resolve(0);
    for (const id of this.flushQ?.pids || []) { const f = this.files.get(id); if (f) f.dirty = true; } // encoded for the next batch but not posted yet: dropping the queue must not lose them
    const out = {}; for (const f of this.files.values()) if (f.dirty || sync === 'all') { out[f.id] = this.disk(f); f.dirty = false; } this.flushQ = null;
    const ids = Object.keys(out);
    // A delayed older batch must never overwrite the newer save.
    const write = this.inflight.size ? this.settled().then(() => this.persist.write(out)) : this.persist.write(out);
    return this.track(write,ids.length).then((w) => { if (this.persist.enabled && w < ids.length) for (const id of ids) { const f = this.files.get(id); if (f) f.dirty = true; } return w; });
  }
  // ── saves: a save waits for the writes in flight, so the server's snapshot of the folder matches what the save says; a load drops
  // anything queued and reads the files BEFORE any module loads, so memories, rumours and fixations all change in one frame ──
  track(p,expected=0) {
    const t = Promise.resolve(p).catch(() => 0);
    t.expected=expected;
    this.inflight.add(t); t.then(() => this.inflight.delete(t)); return t;
  }
  // Save captures the exact batches posted through serialize(), including any
  // earlier writes still in flight. A settled partial batch is unsafe to copy.
  async snapshotReady() {
    const pending=[...this.inflight];
    const live=this.live, counts=await Promise.all(pending);
    return live && counts.every((count,i)=>count===pending[i].expected);
  }
  settled() { return Promise.all([...this.inflight]); }
  dropPending() { this.flushQ = null; for (const f of this.files.values()) f.dirty = false; }
  forgetTransient() { const b = this.behave; b.pending.length = 0; b.grudges.clear(); b.left.clear(); this.heard?.clear(); } // visits, rows and lines from the session before: not in any save
  // A save with no snapshot reads whatever is on disk, which can be ahead of it or from another game. A rumour or fixation memory whose
  // id this save never reached (or that belongs to a different story with that id) didn't happen here, and a later rumour must not merge into it.
  reconcile() {
    for (const f of this.files.values()) {
      const n0 = f.mems.length;
      f.mems = f.mems.filter((m) => {
        const k = /^(?:rumour|rumourtruth|embarrassed|fixation):([rx])(\d+)$/.exec(m.key || ''); if (!k) return true;
        const S = k[1] === 'r' ? this.rumours : this.fixations, it = S.items.find((x) => x.id === k[1] + k[2]);
        if (+k[2] < S.idN && !(it && m.sid && m.sid !== it.sid && m.sid !== it.truthSid)) return true;
        if (m.sid) f.heard.delete(m.sid); return false;
      });
      if (f.mems.length !== n0) f.dirty = true;
      if (f.facts.fixation && !this.fixations.of(f.id)) { delete f.facts.fixation; delete f.factSrc.fixation; f.dirty = true; }
    }
  }
  async newGame() {
    this.flushQ = null; this.live = false; // the old folder is archived whole, before anything new is written
    this.knowledge.reset();
    for (const f of this.files.values()) { clearAccounts(f); f.mems = []; f.gists = []; f.heard.clear(); f.approached.clear(); f.compactions = 0; f.dirty = true; }
    this.sidN = 1; this.loaded = false; this.rumours.load({}); this.fixations.load({});
    await this.track(this.settled().then(()=>this.persist.reset()));
    this.live = true; this.queueFlush();
  }
  async loadFromDisk() { const all = await this.persist.readAll(); this.ingest(all); }
  // replace: this is the whole truth, so anyone without a file now remembers nothing (and nothing queued from before survives)
  ingest(all, replace = false) {
    let n = 0;
    if (replace) {
      // Different villages reuse numeric ids. Seed from the restored roster
      // before checking file names so no one inherits a previous slot's facts.
      this.flushQ = null;
      this.files.clear();
      for (const person of this.ctx.npcs.list) this.file(person.id);
    }
    for (const [id, obj] of Object.entries(all || {})) {
      const f = this.file(id); if (!f || (obj.name && obj.name !== f.name)) continue;
      fromDisk(obj, f); if (f.loadedRels) { this.setRelationships(id, f.loadedRels); f.loadedRels = null; }
      for (const m of f.mems) { const k = parseInt(String(m.sid || '').slice(1), 36); if (k >= this.sidN) this.sidN = k + 1; }
      n++;
    }
    this.rep.dirty = true; return n;
  }
  // ── per frame: cheap accumulators only ──
  update(dt) {
    const t0 = performance.now();
    const t = this.ctx.time;
    const P = this.perf.parts ||= { life: 0, approach: 0, flush: 0 }; let a = t0, b;
    if (t.simDt > 0) {
      this.gossip.acc += t.worldDt; if (this.gossip.acc >= 1800) { this.gossip.acc = 0; this.gossip.lifeTick(false); }
      this.behave.tick(t.worldDt); this.rumours.tick(t.worldDt);
    }
    this.fixations.tick(dt);
    b = performance.now(); P.life = Math.max(P.life * 0.999, b - a); a = b;
    this.approach.tick(dt);
    b = performance.now(); P.approach = Math.max(P.approach * 0.999, b - a); a = b;
    this.stepFlush();
    b = performance.now(); P.flush = Math.max(P.flush * 0.999, b - a);
    const ms = performance.now() - t0; this.perf.ms = this.perf.ms * 0.98 + ms * 0.02; this.perf.max = Math.max(this.perf.max * 0.999, ms);
  }
  makeApi() {
    const M = this;
    return {
      update: (dt) => M.update(dt), knowledge: M.knowledge.api,
      personalClaims:id=>personalClaims(M,id),checkClaim:(id,other,event)=>checkClaim(M,id,other,event),
      refreshPersona(n) {
        const f=M.file(n.id);
        if(f){f.age=n.age;f.persona=personaBlock(n);f.dirty=true;}
      },
      file: (id) => { const f = M.file(id); if (!f) return null; return { persona: { ...f.persona }, facts: { ...f.facts, relationships: M.relsOf(id) }, memories: f.mems.slice(), gists: f.gists.slice(), meta: { lines: f.lineCount(M.relCount(id)), cap: CAP, compactions: f.compactions, updated: f.updated } }; },
      add: (id, mem) => M.add(id, mem),
      newStory: () => M.newSid(),
      fact: (id, key) => M.fact(id, key),
      setFact: (id, key, value) => M.setFact(id, key, value, 'api'),
      recall: (id, o = {}) => M.links.recall(id,o),
      review: (id,since,until) => M.links.review(id,since,until),
      graph: (id,selected) => M.links.graph(id,selected),
      motivation: id => M.links.motivation(id),
      noticed: (id,k) => !!M.file(id)?.find(k),
      closeness: (a, b) => M.closeness(a, b),
      share: (from, to, opts) => M.gossip.share(from, to, opts),
      pickShare: (from, to) => M.gossip.prepare(from, to),
      // ── human imperfections (rumours, whispers, fixations, over-claiming) ──
      rumours: { list: () => M.rumours.list(), get: (id) => { const r = M.rumours.get(id); return r ? M.rumours.view(r) : null; }, start: (o) => { const r = M.rumours.start(o); return r ? M.rumours.view(r) : null; }, hearPlayer: (npc, text) => M.rumours.hearPlayer(npc, text), setRate: (perWeek) => { M.rumours.rate = +perWeek || 0; } },
      fixations: { list: () => M.fixations.list(), of: (id) => { const f = M.fixations.of(id); return f ? M.fixations.view(f) : null; }, start: (id, kind) => { const f = M.fixations.start(id, kind); return f ? M.fixations.view(f) : null; }, line: (id) => M.fixations.line(id), hearPlayer: (npc, text) => M.fixations.hearPlayer(npc, text), setRate: (perWeek) => { M.fixations.rate = +perWeek || 0; } },
      rumourFacts: (id) => [...M.rumours.facts(id), ...M.fixations.facts(id)].join(' '), // for prompts: "WHAT YOU'VE HEARD (may be wrong)" / fixation; '' when none
      // the dialogue layer calls this per player line; the npc:dialogueEnd scan then skips lines already heard (see heardLive)
      hearPlayer: (npc, text) => { const k = `${M.npc(npc)?.id}|${text}`; (M.heard ??= new Map()).set(k, Date.now()); if (M.heard.size > 60) M.heard.delete(M.heard.keys().next().value); const r = M.rumours.hearPlayer(npc, text); return { ...r, eased: M.fixations.hearPlayer(npc, text) }; },
      claim: (npc, actual, o) => M.claims.claim(npc, actual, o),
      callout: (by, claim, o) => M.claims.callout(by, claim, o),
      whispers: (sid) => chainOf(M, sid),
      fame: (id) => M.rep.get(id).fame,
      reputation: (id) => M.rep.get(id),
      placeMood: (npcId, placeId) => M.behave.placeMood(npcId, placeId),
      avoids: (a, b) => M.behave.avoids(a, b),
      salience,
      dayAccounts: day => dayAccounts(M.files.values(), day),
      serialize: () => { M.flushNow(); return { v: 2, playerAccounts:M.knowledge.save(), ties:saveTies(M.ctx.npcs.list), sidN: M.sidN, rumours: M.rumours.save(), fixations: M.fixations.save(), files: M.persist.server ? null : Object.fromEntries([...M.files.values()].map((f) => [f.id, M.disk(f)])) }; },
      load: (d) => {
        if (!d) return; M.sidN = Math.max(M.sidN, d.sidN || 1); M.rumours.load(d.rumours || {}); M.fixations.load(d.fixations || {}); M.forgetTransient(); M.loaded = true; M.live = true;
        M.knowledge.reset(d.playerAccounts);
        const restored=()=>{
          // A legacy slot without a snapshot may fall back to the current disk folder.
          if(!d.playerAccounts)for(const f of M.files.values()){
            if(f.accounts.length||f.told.length)f.dirty=true;
            clearAccounts(f);
          }
          restoreTies(M,d.ties); M.reconcile();
        };
        if (d.files) { M.ingest(d.files, true); restored(); for (const f of M.files.values()) f.dirty = true; M.queueFlush(); } // carried in the save (no server when it was made): the folder catches up
        else if (M.preload) { const all = M.preload; M.preload = null; M.ingest(all, true); restored(); }
        else M.loadFromDisk().then(restored); // a direct call, without prepareLoad
      },
      // ui/save.js: ioHold stops the per-frame flush for the length of a save or load. prepareLoad reads the files ahead of load().
      ioHold: (on) => { M.ioHeld = Math.max(0, M.ioHeld + (on ? 1 : -1)); }, ioReady: () => M.persist.probe(), settled: () => M.settled(), dropPending: () => M.dropPending(),
      onServer: () => !!(M.persist.enabled && M.persist.server), snapshotReady: () => M.snapshotReady(),
      prepareLoad: async (d,files) => { M.preload = files ?? (d && !d.files ? await M.persist.readAll() : null); },
      allFiles: () => Object.fromEntries([...M.files.values()].map((f) => [f.id, M.disk(f)])), // for a local copy of the save when the server is down
      stats: () => ({ ...M.stats, files: M.files.size, io: M.persist.stats, perf: { avgMs: +M.perf.ms.toFixed(3), maxMs: +M.perf.max.toFixed(2) } }),
    };
  }
}
