import { villageText } from '../core/village-name.js';
// AMBITIONS: what a session does while they're at it and once it's done. Fitness and energy from training, the
// pantry for baking, stock for the stall; every 10 game minutes on the spot: market-stall sales (real money from a
// shopper at the market or a day-tripper, `econ:sale`), busking tips, canvassing for votes, hours on the town
// project. Also the market-stall habit that outlives a successful "start a market stall".
import { SESSIONS, clamp01 } from './ambitions-data.js';
import { placeOne } from './ambitions-plan.js';

const LABEL = { gym: 'a gym session', run: 'a run along the prom', bclass: 'a baking class', bake: 'some baking practice', prep: 'a batch for the stall', stall: 'a day on the stall', plan: 'an evening on the accounts',
  stayin: 'a night in to save money', bike: 'a ride on the new bike', social: 'a night out', practise: 'some guitar practice', lesson: 'a guitar lesson', busk: 'an hour busking', study: 'an evening of studying',
  jobhunt: 'a morning job hunting', write: 'a few pages of my book', swot: 'an evening swotting up', veg: 'an hour with the marrows', dogread: 'reading up on rescue dogs', walk: 'a walk with the new dog',
  manifesto: 'an evening on my election leaflet', campaign: 'a stint campaigning', project: 'a shift on the town project', paint: 'an afternoon painting the harbour', dry: 'an evening without the pub', race: 'the Harbour 10k', date: 'a date', meet: 'a catch-up', quiz: 'the pub quiz', show: 'the Merrowby Show', pitch: 'sorting out a pitch', vetvisit: 'a trip to the vet', askvol: 'asking about volunteering' };
export const labelOf = (k) => villageText(LABEL[k]) || 'a bit more';

export function bond(M, a, b, aff) {
  const set = (x, y) => { if (!x?.rel?.get) return; const r = x.rel.get(y.id) || { aff: 0, fam: 0, kind: 'acquaintance' }; r.aff = Math.max(-100, Math.min(100, r.aff + aff)); r.fam = Math.min(1, (r.fam || 0) + 0.2); x.rel.set(y.id, r); x.friends = [...x.rel.entries()].filter(([, q]) => q.aff > 25).map(([id]) => M.npc(id)).filter(Boolean); };
  set(a, b); set(b, a);
}
export const aff = (a, b) => a?.rel?.get?.(b?.id)?.aff ?? 0;

export function adjust(M, n, A, k, sp) {
  const T = M.S.ctx.town;
  if (k === 'project') { let p = null; try { p = T?.projects?.current?.(); } catch {} if (p) { const v = p.venue || p.place; if (v && (M.S.ctx.layout.place?.(v) || ['square', 'park', 'promenade', 'pier', 'marina'].includes(v))) sp.place = v; sp.act = `helping with ${p.title || p.name || 'the town project'}`; } }
  if (k === 'campaign') sp.act = 'campaigning for mayor';
  if (k === 'askvol') sp.place = A.data.volShop || 'hospiceshop';
  if(k==='stall'){
    const r=T?.market?.of(n);
    sp.act='serving at '+(r?.name||'the Covered Market');
    if(r?.premises)sp.place=r.premises;
  }
  if (k === 'race') sp.act = 'running the Harbour 10k';
  return sp;
}
// the session's fee (a class, the pitch, stock, the vet), paid once it's done; false = they couldn't pay
export function pay(M, n, A, s) {
  if(A.id==='stall'&&['pitch','prep','stall'].includes(s.k))return !!s.receipt;
  const slots = M.S.ctx.life?.pets?.dogSp;
  if(s.k==='vetvisit' && !n.__dog && slots && slots.used>=slots.N)return false;
  const c = SESSIONS[s.k]?.cost, E = M.E; if (!c || !E) return true; return (E.pay(n.id, c[0], c[1], c[2]) || 0) > 0; }

export function begin(M, n, A, s) {
  const D = A.data; if (s.k === 'dry') return;
  if (s.k === 'project' && !D.helper) { try { const P = M.S.ctx.town?.projects, p = P?.current?.(); if (p && P.addHelper?.(n.id)) { D.helper = p.id; M.talk.mem(n, `Signed up as a helper for ${p.title}.`, { valence: 0.4, kind: 'news', tell: `${n.name} is helping with ${p.title}` }); } } catch {} }
  if(A.id==='stall'){
    if(s.k==='stall')s.startTakings=M.S.ctx.town?.market?.of(n)?.trade?.revenue||0;
    return;
  }
  let line = null; if (s.k === 'campaign') { try { line = M.S.ctx.town?.election?.stumpLine?.(n.id); } catch {} }
  M.talk.say(n, line || (A.habit ? 'Lovely fresh stock, come and have a look!' : M.talk.claim(A)));
}
export function during(M, n, A, s) {
  const S = M.S, E = M.E, D = A.data, r = M.rng; if (!E) return;
  if (A.id==='stall')return stallSession(M,n,A,s);
  if (s.k === 'busk' && r() < 0.35) {
    const near = S.ff ? [] : S.list.filter((m) => m !== n && m.age >= 12 && !m.hidden && m.position && n.position && Math.hypot(m.position.x - n.position.x, m.position.z - n.position.z) < 22);
    const who = near.length && r() < 0.7 ? near[Math.floor(r() * near.length)] : null, amt = [0.5, 1, 1, 2][Math.floor(r() * 4)];
    const paid = E.pay(who ? who.id : 'outside', n.id, amt, 'busking') || (who ? E.pay('outside', n.id, amt, 'busking') : 0);
    if (paid) { D.tips = +((D.tips || 0) + paid).toFixed(2); if (who && r() < 0.4) M.talk.mem(who, `${n.first} was busking on the prom. Threw them a quid.`, { about: [n.id], valence: 0.3, key: `amb:busk:${n.id}` }); }
  }
  if (s.k === 'campaign' && r() < 0.4) {
    const place = n.at || s.place, here = S.list.filter((m) => m !== n && m.age >= 18 && (S.ff ? S.blockNow(m)?.place === place : m.at === place));
    const who = here.length ? here[Math.floor(r() * here.length)] : null; if (!who) return;
    D.canvassed = (D.canvassed || 0) + 1; const words = (D.platformWords || [villageText('a better Merrowby')]).join(' and ');
    M.talk.mem(who, `${n.name} asked for my vote. Going on about ${words}.`, { about: [n.id], kind: 'news', valence: 0.1, key: `amb:canvass:${n.id}` });
    try { S.ctx.town?.election?.canvass?.(n.id, who.id); } catch {}
  }
  if (s.k === 'project') D.hours = +((D.hours || 0) + 1 / 6).toFixed(2); // (joined as a helper in begin(): ctx.town.projects.addHelper)
}
// A real counter and registered batches now supply every stall sale.
function stallSession(M,n,A,s){
  const hall=M.S.ctx.town?.market;
  if(!hall||M.S.ff||s.receipt)return;
  if(s.k==='pitch'){
    if(hall.inHall(n)&&n.settled&&hall.openBusiness(n))s.receipt=true;
    return;
  }
  const r=hall.of(n);
  if(!r)return;
  if(s.k==='prep'){
    if(hall.trade.prepare(n,r)?.ok)s.receipt=true;
    return;
  }
  if(hall.seller(r)!==n)return;
  hall.trade.open(r);
  if(hall.trade.report(r).stock>0)s.receipt=true;
}
// once a session counts
export function effect(M, n, A, s) {
  const S = M.S, L = n.life, N = n.needs, D = A.data, k = s.k, r = M.rng;
  if (['gym', 'run', 'race', 'bike', 'walk'].includes(k)) { L.fitness = clamp01((L.fitness ?? 0.6) + (k === 'race' ? 0.02 : k === 'walk' ? 0.004 : 0.012)); if (N) { N.energy = clamp01((N.energy ?? 0.7) - (k === 'walk' ? 0.03 : 0.1)); N.stress = clamp01((N.stress ?? 0.3) - 0.06); } }
  if (k === 'bake') { try { M.E?.consume?.(n.home, { food: 1 }); } catch {} D.bakes = (D.bakes || 0) + 1; }
  if(A.id==='stall'){
    const market=S.ctx.town?.market, row=market?.of(n);
    if(!row)return;
    const b=market.trade.report(row);
    D.stock=b.home+b.stock; D.sold=b.sales; D.takings=b.revenue; D.today=b.revenue-(s.startTakings||0);
  }
  if (k === 'write') D.pages = (D.pages || 0) + 3 + Math.floor(r() * 5);
  if (k === 'stayin') D.nightsIn = (D.nightsIn || 0) + 1;
  if (k === 'stall') { D.days = (D.days || 0) + 1; M.talk.mem(n, `${D.today ? `Took £${D.today.toFixed(2)} on the stall today` : 'Not a single sale on the stall today'}. ${D.stock > 0 ? `${D.stock} left over.` : 'Sold the lot.'}`, { valence: D.today ? 0.5 : -0.4, key: 'amb:stall:day' }); M.talk.post(n, D.today > 15 ? `Cracking day on the stall at the Covered Market, thank you all! Back next market day x` : ''); }
  if (k === 'quiz') { const sw = A.sessions; const p = 0.12 + Math.min(0.3, sw * 0.04) + (n.traits?.includes('bookish') ? 0.08 : 0) + A.will * 0.1 + (A.helped ? 0.08 : 0); if (r() < p) { D.won = true; A.cnt = 99; } else M.talk.mem(n, `Came ${['second', 'third', 'fourth', 'fifth'][Math.floor(r() * 4)]} at the pub quiz. So close.`, { valence: -0.1, key: 'amb:quiz:lost' }); }
  if (k === 'date' || k === 'meet') joint(M, n, A, k);
  if (k === 'social') { const o = S.list.find((m) => m !== n && m.age >= 18 && (S.ff ? S.blockNow(m)?.place === 'pub' : m.at === 'pub')); if (o) bond(M, n, o, 4); }
  if (k === 'campaign') { M.talk.post(n, `Out ${s.place === 'pub' ? 'at The Stopped Clock' : 'on Clock Square'} today. ${D.slogan || 'Vote for change.'} Come and say hello.`); }
  M.talk.mem(n, `Did ${labelOf(k)} towards trying to ${A.title}.`, { valence: 0.25, key: `amb:${A.id}` });
}
function joint(M, n, A, k) {
  const o = M.npc(A.data.target); if (!o) return; const r = M.rng, D = A.data;
  if (k === 'date') {
    const good = r() < (D.chem ?? 0.5); D.good = (D.good || 0) + (good ? 1 : 0); bond(M, n, o, good ? 12 : 2);
    const journal=M.S.ctx.town?.memories;
    if(journal){
      const key='date/'+[n.id,o.id].sort().join('/')+'/'+M.S.day();
      for(const [me,other] of [[n,o],[o,n]]){
        const e=journal.get(me,key);
        if(e)M.talk.mem(me,e.text,{kind:'attachment',about:[me.id,other.id],valence:e.feeling==='torn'?-.1:.6,key:'amb:date:'+other.id});
      }
      return;
    }
    M.talk.mem(n, good ? `Lovely evening with ${o.first}. Didn't want it to end.` : `Bit of an awkward evening with ${o.first}. Not sure.`, { about: [n.id, o.id], valence: good ? 0.7 : -0.1, key: `amb:date:${o.id}` });
    M.talk.mem(o, good ? `Went out with ${n.first} again. Really nice, actually.` : `Went out with ${n.first}. Bit awkward.`, { about: [o.id, n.id], valence: good ? 0.6 : -0.1, key: `amb:date:${n.id}` });
  } else {
    const a = 7 + Math.floor(r() * 8) + (A.helped ? 3 : 0); bond(M, n, o, a);
    M.talk.mem(n, `Had a proper catch-up with ${o.first}. ${aff(n, o) > 25 ? 'Feels like old times.' : 'Getting there.'}`, { about: [n.id, o.id], valence: 0.5, key: `amb:meet:${o.id}` });
    M.talk.mem(o, `Met ${n.first} for a catch-up. Nice to see them.`, { about: [o.id, n.id], valence: 0.4, key: `amb:meet:${n.id}` });
  }
}
// a stall-holder keeps trading on market days (most weeks), after the ambition that started it
export function stallHabit(M, n) {
  if(!M.S.ctx.town?.market?.of(n))return;
  const S = M.S, day = S.day(); let H = M.hab.get(n.id);
  if (!H) M.hab.set(n.id, H = { npc: n.id, id: 'stall', habit: true, title: 'run the market stall', data: n.life.stall, sess: null });
  H.data = n.life.stall;
  if (H.sess?.day === day) { if (H.sess.placed && !H.sess.done) M.restore(n, H, H.sess); return; }
  const T = n.life.today || {}; if (T.sick || T.holiday || T.patient || T.caring || n.life.hospital) return;
  if (S.rngFor(n, 83)() > 0.75) { H.sess = { day, k: 'stall', done: true }; return; }
  const sp = adjust(M, n, H, 'stall', { ...SESSIONS.stall }), at = placeOne(S, n, sp, 'stall', S.rngFor(n, 85)());
  H.sess = { day, k: 'stall', here: 0, done: false, placed: !!at, ...(at ? { s: at.s, e: at.e, place: at.place, len: sp.len } : {}) };
}
export function habitDone(M, n, H, s) {
  if (!s.placed || s.here < 40||!s.receipt) return;
  const r=M.S.ctx.town?.market?.of(n);
  if(!r)return;
  const D=H.data;D.days=(D.days||0)+1;
  D.today=(r.trade?.revenue||0)-(s.startTakings||0);
  M.talk.mem(n, D.today ? `Took £${D.today.toFixed(2)} on the stall today.` : 'Quiet day on the stall. Nothing sold.', { valence: D.today ? 0.4 : -0.3, key: 'amb:stall:day' });
}
