import { custody } from './custody.js';
import { patrol } from './patrol.js';
import { policeDesk } from './desk.js';
import { seekReport, witnessCrime } from './eyewitness.js';

const empty = () => ({ seq: 0, cases: [], holds: [], fines: [], aid: [], nextRisk: 0 });
const fail = text => ({ ok: false, text });
const valid = n => n && !n.hidden && !n.despawned && !n.life?.dead && !n.life?.hospital &&
  !n.life?.collapsed && !n.carried && !n.onBus && n.role !== 'story' && n.age >= 18;
export function init(ctx) {
  const now = () => ctx.time.worldSeconds;
  const person = id => id === 'player' ? ctx.player : id == null ? null : ctx.npcs.get(id);
  const pos = n => ({ x: n.position.x, z: n.position.z });
  const distance = (a, b) => {
    const p = a?.position || a, q = b?.position || b;
    return p && q ? Math.hypot(p.x - q.x, p.z - q.z) : Infinity;
  };
  const toast = text => ctx.ui?.toast?.(text, { secs: 5 });
  const open = c => c.status === 'reported' || c.status === 'wanted';
  const J = { data: empty(), nextCheck: 0, now, person, pos, distance, toast, open };
  const C = J.custody = custody(ctx, J), P = patrol(ctx, J);
  const desk = policeDesk(ctx, J, { surrender, canReport, call });
  J.stop = P.stop;
  const rng = ctx.rng.fork(3759);
  let nextTick = 0;

  function call(c, caller, atDesk = false) {
    c.reported = now(); c.search = now() + 2400;
    if (c.status !== 'wanted') c.status = 'reported';
    c.caller = caller;
    const service = { service: 'police', kind: c.kind, at: c.last, reason: c.summary };
    if (!atDesk) {
      if (ctx.phones?.call) ctx.phones.call(caller, '999', service);
      else ctx.life?.dispatch?.request?.({ ...service, caller });
    }
    ctx.bus.emit('justice:report', { caseId: c.id, caller, offender: c.offender, at: c.last });
  }
  function canReport(c) {
    if (C.held('player') || c.offender === 'player' || c.offender == null) return false;
    return c.saw && (c.status === 'witnessed' ||
      (c.status === 'wanted' && now() - c.reported > 240 && P.see(ctx.player, person(c.offender), 12)));
  }
  function report(id) {
    const c = J.data.cases.find(c => c.id === id);
    if (!c || !canReport(c)) return fail('No new information to report.');
    if (c.status === 'wanted') c.last = pos(person(c.offender));
    call(c, 'player');
    person(c.victim)?.remember?.('The person in the red coat reported what happened to me.', { about: 'player', rel: 5, kind: 'help' });
    return { ok: true, text: 'Report logged. Police have the last sighting.' };
  }
  // The desk has the named borrower's loan slip. No eyewitness, invented
  // last sighting or emergency call. A return can stop an open search.
  function reportLibraryTheft({ id, borrower, book, title }) {
    const old = J.data.cases.find(c => c.libraryLoan === id);
    if (!id || !person(borrower)) return null;
    if (old) return old.id;
    const door = ctx.layout.place('library')?.entrance;
    if (!door) return null;
    const at = { x: door.x, z: door.z }, t = now();
    const c = { id: 'case-' + ++J.data.seq, time: t, kind: 'theft', libraryLoan: id, book, goods: title,
      victim: null, offender: borrower, at, last: at, status: 'reported', caller: 'library',
      summary: 'The library reported a missing copy of “' + title + '”.', reported: t, search: t + 2400 };
    file(c);
    ctx.bus.emit('justice:report', { caseId: c.id, caller: c.caller, offender: borrower, at });
    return c.id;
  }
  function resolveLibraryTheft(caseId) {
    const c = J.data.cases.find(c => c.libraryLoan && c.id === caseId);
    if (!c) return false;
    c.returned = true;
    if (open(c)) { P.stop(c); c.status = 'returned'; c.closed = now(); }
    return true;
  }
  function file(c) {
    J.data.cases.unshift(c);
    if (J.data.cases.length > 60) {
      const i = J.data.cases.findLastIndex(r => r.closed != null || r.status === 'closed');
      if (i > 0) J.data.cases.splice(i, 1);
    }
  }
  function record(kind, offender, victim, extra = {}) {
    const at = pos(victim), unidentified = ctx.time.paused && offender === 'player';
    const who = unidentified ? 'Someone' : offender === 'player' ? 'The stranger' : person(offender).name;
    const act = kind === 'assault' ? 'assaulted ' + victim.name : 'stole ' + extra.goods + ' from ' + victim.name;
    const summary = who + ' ' + act + '.';
    const c = { id: 'case-' + ++J.data.seq, time: now(), kind, at, last: at, summary, victim: victim.id,
      offender: unidentified ? null : offender, status: unidentified ? 'missing' : 'witnessed', ...extra };
    file(c);
    if (unidentified) return c;
    witnessCrime(ctx,J,P,c);
    if (kind === 'assault') ctx.wellbeing?.injure?.(victim, 0.36 + rng() * 0.34, 'assault');
    if (offender !== 'player' && c.victimSaw) {
      const rel = victim.rel?.get(offender) || { fam: 0, aff: 0 };
      rel.aff = Math.max(-100, rel.aff - 30); victim.rel?.set(offender, rel);
    }
    if (c.saw) toast(c.summary + ' You can report it.');
    ctx.bus.emit('justice:crime', { ...c,offender:c.victimSaw?c.offender:null });
    return c;
  }

  function check(n) {
    if (ctx.time.hold||C.held('player') || ctx.player.driving || ctx.player.riding || !valid(n) || n.noInteract || C.held(n.id) || !P.see(ctx.player, n, 3.2))
      return fail('You need to be close to an available adult.');
    if (J.data.cases.some(c => (c.offender === 'player' || c.status === 'missing'||c.status==='unidentified') && c.victim === n.id && now() - c.time < 120))
      return fail('Give them some space.');
    return null;
  }
  function steal(n, id) {
    const problem = check(n);
    if (problem) return problem;
    const item = ctx.trade?.contents(n)?.find(i => i.id === id && i.qty > 0);
    if (!item || !ctx.trade.take(n, id)) return fail('You could not take that item.');
    const c = record('theft', 'player', n, { goods: item.name.toLowerCase(), item: id });
    return { ok: true, text: 'You took ' + n.first + '’s ' + item.name.toLowerCase() + '. ' + (c.victimSaw ? n.name + ' noticed.' : c.offender?'Someone saw you.':'Nobody saw you move.') };
  }
  function assault(n) {
    if (ctx.time.paused) return fail('Let time run before confronting someone.');
    const problem = check(n);
    if (problem) return problem;
    const c=record('assault', 'player', n);
    return { ok: true, text: 'You hurt ' + n.name + '.'+(c.victimSaw?' They recognised you.':'') };
  }
  ctx.bus.on('npc:took', ({ npc, item }) => {
    if (npc && item) record('theft', 'player', npc, { goods: item.name, item: item.id });
  });
  function opportunity() {
    if (now() < J.data.nextRisk || ctx.story?._story?.inScene) return;
    J.data.nextRisk = now() + 900;
    const adults = ctx.npcs.list.filter(n => valid(n) && !n.inside && !n.override && !n.noInteract && n.goalBlock?.kind !== 'work');
    for (const n of adults) {
      if (n.jobKey?.startsWith('police') || J.data.cases.some(c => c.offender === n.id && (open(c) || now() - c.time < 2 * 86400))) continue;
      const broke = n.needs?.money < 0.14, quarrel = n.life?.happy < 0.45;
      if (!broke && !quarrel && !n.chatWith) continue;
      const other = adults.find(p => p !== n && p.home !== n.home && P.see(n, p, 3) && (n.rel?.get(p.id)?.aff || 0) < 10);
      if (!other || ctx.town?.society?.initiatives?.watching(other.position)) continue;
      const aff = n.rel?.get(other.id)?.aff || 0;
      if (aff < -15 && (quarrel || n.chatWith) && rng() < 0.18) record('assault', n.id, other);
      else if (broke && rng() < 0.045 && ctx.econ?.pay?.(other.id, n.id, 5, 'stolen cash')) {
        record('theft', n.id, other, { cash: 5, goods: '£5' });
      } else continue;
      J.data.nextRisk = now() + 14400;
      break;
    }
  }
  function update() {
    if (ctx.time.hold || ctx.time.paused || now() < nextTick) return;
    nextTick = now() + 4;
    C.tick();
    for (const c of J.data.cases) {
      if (c.status === 'missing') {
        c.status = 'unidentified'; c.closed = now();
        const v=person(c.victim);
        if(v&&!v.life?.dead)ctx.minds?.knowledge?.record(v.id,{event:c.id,topic:'missing',kind:'event',version:'missing',
          mode:'seen',partial:true,confidence:.94,about:[v.id],valence:-.4,intent:'verify',
          text:v.name+' noticed '+c.goods+' was missing.',reaction:'Did I drop it somewhere?'});
      }
      if (c.status === 'witnessed' && c.due <= now()) {
        seekReport(ctx,J,c,call);
      }
    }
    desk.tick(); P.tick(); opportunity();
  }
  function load(data) {
    for (const c of [...J.data.cases, ...J.data.aid]) P.stop(c);
    for (const h of J.data.holds) C.leave(h, true);
    J.data = { ...empty(), ...structuredClone(data || {}) };
    for (const c of [...J.data.cases, ...J.data.aid]) c.officer = null;
    for (const h of J.data.holds) C.place(h);
    nextTick = J.nextCheck = 0;
  }
  function recollection(n, text) {
    if (!/\b(stol\w*|steal\w*|nick\w*|theft|hit|attack\w*|assault\w*|police|arrest\w*|robbed|thief)\b/i.test(text))return null;
    const c=J.data.cases.find(c=>c.victimSaw!==false && c.offender==='player' && c.victim===n.id && now()-c.time<7*86400);
    if(!c)return null;
    const action=c.kind==='theft'?'stole my '+c.goods.toLowerCase():'hit me';
    return 'I spoke to the stranger who '+action+'.'+(c.returned?' The police got it back for me.':'');
  }
  const cases = () => J.data.cases.map(c => ({ ...c, canReport: canReport(c) }));
  function status(id = 'player') {
    const h = C.held(id), own = cases().filter(c => c.offender === id);
    return { cases: own, held: !!h, wanted: own.some(c => c.status === 'wanted'), pending: own.some(c => c.status === 'reported' || c.status === 'witnessed'),
      minutes: h ? Math.max(0, Math.ceil((h.until - now()) / 60)) : 0, fine: C.debt(id)?.amount || 0 };
  }
  function surrender(officer) {
    if (ctx.time.paused) return fail('Let time run to give yourself up.');
    for (const c of J.data.cases) if (c.status === 'witnessed' && c.offender === 'player') c.status = 'reported';
    return C.arrest('player', officer) || fail('No outstanding case to surrender for.');
  }
  return { update, load, serialize: () => structuredClone(J.data), steal, assault, report, surrender, payFine: () => C.pay('player'),
    cases, status, recollection, reportLibraryTheft, resolveLibraryTheft, isHeld: id => !!C.held(id ?? 'player'), assist: P.assist, canAssist: P.canAssist };
}
