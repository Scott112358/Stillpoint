// Who is in the library, who has discovered the Merrowby Press notice, who sits at a computer, who reads.
// DISCOVERY RULE: nobody knows about book-writing until they are physically in the library and sit at a computer
// or notice the poster; from then on that one NPC has a memory of it and can pass it on by ordinary gossip.
// Runs at low frequency (about every 1.2 real seconds) and only does cheap checks.
import { freeWindows } from '../lives/ambitions-plan.js';
import { recommend } from './learning.js';
import { planSubmissions, submitManuscript } from './manuscripts.js';
import { isOpen } from '../npc/schedule.js';

const MARK = 'Merrowby Press:';  // every awareness memory starts with this, so gossip copies are recognisable
const has = (n, ...t) => t.some((x) => n.traits?.includes(x));

export class Presence {
  constructor(L) { this.L = L; this.ctx = L.ctx; this.visits = new Map(); this.stats = { visits: 0, rolls: 0, nudges: 0, reads: 0 }; this.acc = 0; this.nudgedHour = -1; this.lastNudge = {}; }
  get lib() { return this.ctx.world?.interiors?.library || null; }
  reset() { this.visits.clear(); this.lastNudge={}; this.nudgedHour=-1; this.acc=0; }
  manuscript(id) { return Object.values(this.L.state.manuscripts || {}).find(b=>b.authorId===id); }
  inBounds(b, x, z) { return x > b.minX && x < b.maxX && z > b.minZ && z < b.maxZ; }
  // The awareness test every other system should use.
  isAware(id) {
    const L = this.L; if (L.state.aware[id]) return true;
    const n = this.ctx.npcs?.get?.(id);
    if (n?.memory?.some((m) => typeof m.text === 'string' && m.text.startsWith(MARK))) { L.state.aware[id] = { day: this.ctx.time.day, via: 'told' }; return true; }
    try { if (this.ctx.minds?.recall?.(id, { kind: 'news', n: 12 })?.some((m) => m.sid === 'librarypress' || String(m.text || '').startsWith(MARK))) { L.state.aware[id] = { day: this.ctx.time.day, via: 'told' }; return true; } } catch {}
    return false;
  }
  becomeAware(npc, via) {
    const L = this.L; if (L.state.aware[npc.id]) return;
    L.state.aware[npc.id] = { day: this.ctx.time.day, via, clock: this.ctx.time.clockString() };
    const text = via==='book'?MARK+' the guide to the Press says I can publish a book at a library computer with my card.':via === 'duty' ? `${MARK} we on the desk look after the Press: people write books on the computers and we shelve them. There are 100 places on the local shelf.` : via === 'computer' ? `${MARK} sat at a library computer and saw the notice: anyone can write a book there and have it published on the shelves, free.` : `${MARK} noticed a poster by the library computers: you can write your own book on them and it gets published on the shelves, free.`;
    L.mem(npc, text, { priority: 'low', kind: 'news', sid: 'librarypress', valence: 0.3, tell: 'you can write your own book on the computers at the library and they put it on the shelves, free' });
    L.bus.emit('library:discovered', { npc: npc.id, via }); L.log(`${npc.name} discovered the Press (${via})`);
  }
  computerAt(npc) { // the computer anchor this seated NPC is at, if any
    const cs = this.lib?.anchors?.computers; if (!cs) return null;
    const seat = npc.spot?.tag === 'computer' && npc.spot.place === 'library' && npc.settled;
    if (!seat && npc.animMode !== 'sit') return null;
    const p = seat ? npc.spot : npc.position;
    return p && cs.find(c => Math.hypot(c.x - p.x, c.z - p.z) < 0.9) || null;
  }
  tick(dt) {
    const L = this.L, ctx = this.ctx, lib = this.lib; if (!lib || !ctx.npcs?.list) return;
    this.acc += dt; if (this.acc < 1.2) return; this.acc = 0;
    L.loans.tick();
    const T = ctx.time.worldSeconds, hour = ctx.time.hour, open = L.loans.open();
    if (open && L.state.manuscripts) planSubmissions(L);
    for (const npc of ctx.npcs.list) {
      if (npc.carried || npc.life?.dead || npc.life?.hospital || npc.life?.collapsed) {
        this.visits.delete(npc.id);continue;
      }
      const hiddenIn = npc.inside && npc.at === 'library';
      const seen = (hiddenIn && npc.settled && npc.spot?.place === 'library') ||
        (!npc.hidden && (!npc.inside || hiddenIn) && this.inBounds(lib.bounds, npc.position.x, npc.position.z));
      let v = this.visits.get(npc.id);
      if (!hiddenIn && !seen) {
        if (v) { v.seated = v.readingSince = null; if ((v.gone = (v.gone || 0) + 1) > 3) this.visits.delete(npc.id); }
        continue;
      }
      if (!v) { v = { since: T, seated: null, noticed: false, read: false, gone: 0, hidden: hiddenIn && !seen }; this.visits.set(npc.id, v); this.stats.visits++; }
      v.gone = 0;
      // The lesson occupies this visit. No simultaneous automatic reading,
      // manuscript submission or unrelated work on the library computer.
      if(npc.goalBlock?.act==='vocational training'&&npc.goalBlock.place==='library'){
        v.read=true;v.readingSince=v.seated=null;v.book=null;
        continue;
      }
      const research=npc.goalBlock?.act==='research'&&npc.goalBlock.place==='library';
      if(research&&npc.goalBlock.tag!=='computer'){
        v.read=true;v.readingSince=v.seated=null;v.book=null;
      }
      const plan=ctx.town?.agency?.of?.(npc.id)?.plan;
      if(plan?.status==='active'&&plan.steps[plan.index]?.kind==='read'){
        v.read=true;v.seated=null;v.book=null;continue;
      }
      const comp = seen&&(!research||npc.goalBlock.tag==='computer') ? this.computerAt(npc) : null; const aware = this.isAware(npc.id);
      if (comp) {
        if (!open || (!L.loans.status(npc.id).valid && !L.loans.issue(npc.id).ok)) { v.seated = null; continue; }
        v.seated ??= T;
      } else v.seated = null;
      // discovery: the computer screen, or the poster beside it
      if (!aware) {
        if (comp && T - v.seated > 240) this.becomeAware(npc, 'computer');
        else if (!v.noticed && T - v.since > 600) { v.noticed = true; this.stats.rolls++; if (L.rnd() < (v.hidden ? 0.05 : 0.22 + (has(npc, 'bookish') ? 0.2 : 0) + (has(npc, 'nosy', 'chatty') ? 0.08 : 0))) this.becomeAware(npc, 'poster'); }
      } else if (!research && comp && v.seated != null && T - v.seated > 480 && !v.wrote) {
        const ventures = ctx.econ?.ventures, book = this.manuscript(npc.id);
        if (book && !npc.override && npc.goalBlock?.kind === 'leisure' && !npc.goalBlock.amb) {
          v.wrote = submitManuscript(L,npc,book);
        } else if (ventures?.wantsComputer?.(npc.id)) {
          // Keep working at this seat for twenty minutes, including without a remote brain.
          if (T - v.seated >= 1200) v.wrote = !!ventures.computer(npc);
        } else if (!L.press.busy && L.press.canStart()) {
          v.wrote = true;
          L.press.session(npc).then((r) => L.log(`${npc.name} at computer: ${r}`));
        }
      }
      // ordinary reading: seated at a table (not a computer), a book chosen for who they are
      const seated=!research&&open&&!comp&&seen&&!npc.override&&!npc.onBus&&!npc.driving&&
        !['work','school'].includes(npc.goalBlock?.kind)&&!npc.goalBlock?.amb&&
        (npc.animMode==='sit'||npc.settled&&npc.spot?.kind==='seat');
      if(!seated){v.readingSince=null;continue;}
      v.readingSince??=T;
      if(!v.read&&T-v.readingSince>=1200){
        v.read=true;
        if(npc.goalBlock?.act==='reading'||L.rnd()<.3+(has(npc,'bookish')?.4:0)+(['student','child','pupil'].includes(npc.jobKey)?.15:0))
          this.npcReads(npc,v);
      }
      if(v.book&&T>=v.nextPage){
        const page=L.read(npc.id,v.book,v.page);
        if(!page||page.last)v.book=null;
        else{v.page++;v.nextPage=T+300;}
      }
    }
    this.cull(T); if (open) this.nudge(hour);
  }
  cull(T) { if (this.visits.size > 400) for (const [k, v] of this.visits) if (T - v.since > 86400) this.visits.delete(k); }
  // choose something this person would pick up, preferring unread books in their sort of category
  npcReads(npc,visit=this.visits.get(npc.id)) {
    const L=this.L,best=recommend(L,npc)[0];if(!best)return;
    const s = L.loans.status(npc.id);
    if (!s.loan && L.rnd() < (has(npc, 'bookish') ? 0.65 : 0.38)) {
      if (!s.valid) L.loans.issue(npc.id);
      if (s.debt) L.loans.pay(npc.id);
      if (L.loans.borrow(npc.id, best.id).ok) {
        // A reader with a few minutes left at the table can start the
        // loan here. Finishing the journey alone earns no reading credit.
        if(visit) Object.assign(visit,{book:best.id,page:L.loans.out(best.id).page+1,nextPage:this.ctx.time.worldSeconds+300});
        return;
      }
    }
    const page=L.state.reading?.[npc.id]?.pages[best.id]||0;
    const read=L.read(npc.id,best.id,page);
    if(!read)return;
    this.stats.reads++;
    if(visit&&!read.last)Object.assign(visit,{book:best.id,page:page+1,nextPage:this.ctx.time.worldSeconds+300});
  }
  // Now and then a plausible reader (bookish, student, retired, jobless) heads to the library in their free time.
  nudge(hour) {
    const ctx = this.ctx, h = Math.floor(hour), stamp=ctx.time.day*24+h;
    if (stamp === this.nudgedHour) return;
    this.nudgedHour = stamp;
    const wd=(ctx.time.day-1)%7;
    if(!isOpen('library',hour+1.6,wd===6,wd))return;
    if (this.L.rnd() > 0.65 || !ctx.npcs?.list) return;
    const day = ctx.time.day; const near = ctx.player?.position;
    let best = null, bs = 0;
    for (const n of ctx.npcs.list) {
      if (n.age < 14 || n.override || n.carried || n.onBus || n.driving || n.despawned ||
        n.inside && n.at!==n.home || n.role === 'story' || this.lastNudge[n.id] === day || !n.plan ||
        n.life?.today?.sick || n.life?.today?.holiday || n.life?.today?.caring || n._promise) continue;
      const k = n.goalBlock?.kind; if (k === 'work' || k === 'school' || k === 'sleep' || k === 'patrol' || k === 'rounds') continue;
      if (n.goalBlock?.place === 'library' || n.life?.hospital || n.life?.dead || n.life?.collapsed || ctx.justice?.isHeld?.(n.id)) continue;
      // A book to read at home or a manuscript to deliver has its own plan.
      if (this.L.loans.status(n.id).loan || this.manuscript(n.id)) continue;
      if (ctx.town?.society?.reserved?.(n.id, hour, hour + 1.7)) continue;
      if (!freeWindows(n.plan, hour, hour + 1.7).some(([s,e]) => s === hour && e - s > 1.65)) continue;
      // Leave time for the walk and at least twenty minutes in a chair.
      const d=this.lib.door;
      if (d && n.position && Math.hypot(n.position.x-d.x,n.position.z-d.z)*1.25*
        (ctx.time.timeScale||20) > (n.walkSpeed||1.4)*3000) continue;
      let s = (has(n, 'bookish') ? 3 : 0) + (n.jobKey === 'retired' ? 2 : 0) + (n.jobKey === 'jobless' ? 2 : 0) + (n.jobKey === 'parent' ? 0.5 : 0) + (n.jobKey === 'student' ? 2 : 0) + (n.age > 65 ? 1 : 0) + (this.L.state.aware[n.id] ? 1.5 : 0) + (has(n, 'dreamy', 'nostalgic') ? 0.7 : 0);
      if (near && Math.hypot(n.position.x - near.x, n.position.z - near.z) < 70) s += 0.5; // a little more life where the player is
      s += this.L.rnd() * 0.8; if (s > bs) { bs = s; best = n; }
    }
    if (!best || bs < 2) return;
    this.lastNudge[best.id] = day; this.stats.nudges++; this.visitLibrary(best);
  }
  visitLibrary(npc) { // same mechanism the NPC module's own activity nudges use: patch today's plan with a library block
    try {
      const h0 = this.ctx.time.hour + 0.05, h1 = h0 + 1.6, out = [];
      for (const b of npc.plan) { if (b.e <= h0 || b.s >= h1) { out.push(b); continue; } if (b.s < h0) out.push({ ...b, e: h0 }); if (b.e > h1) out.push({ ...b, s: h1 }); }
      out.push({ s: h0, e: h1, kind: 'leisure', place: 'library', act:'reading', tag:'reading', nudged: true }); out.sort((a, b) => a.s - b.s); npc.plan = out;
      this.ctx.bus.emit('npc:planChanged', { npc, place: 'library', why: 'fancied a read' });
    } catch (e) { console.warn('[library] nudge failed', e); }
  }
}
export { MARK };
