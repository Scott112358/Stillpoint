import { villageName } from '../core/village-name.js';
// TOWN: Merrowby's civic life. The "Merrowby Community" group chat, town projects (fundraisers, fetes, petitions,
// clean-ups...) with real money, real attendance and real consequences, mayoral elections whose winners change real
// policy (buses, market days, library hours, Sunday trading, business rates, charity relief, the festival budget).
// ctx.town = { update, chat, projects, election, policy, electionLinesFor, promptFacts, serialize, load, ... }.
// Sim work runs on game time every TICK game seconds (nothing happens while time is stopped); per frame it is one
// comparison, plus a stump-line check every few real seconds while a campaign is on.
import { resumeEvents } from './joint-events.js';
import { Land } from './land.js';
import { Rural } from '../rural/index.js';
import { CoveredMarket } from './covered-market.js';
import { Agency } from './agency.js';
import { Awareness } from './awareness.js';
import { Commitments } from './commitments.js';
import { makeU } from './util.js';
import { Chat } from './chat.js';
import { TownAI } from './ai.js';
import { Policy } from './policy.js';
import { Projects } from './projects.js';
import { Council } from './council.js';
import { personalPledge, politicalFact } from './campaigns.js';
import { Election } from './election.js';
import { Streets } from './streets.js';
import { Districts } from './districts.js';
import { Gatherings } from './gatherings.js';
import { Society } from './society.js';
import { Attend } from './attend.js';
import { Props } from './props.js';
import { TownPlayer } from './player.js';
import { attachDebug } from './debug.js';
import { interest } from './election-vote.js';
import { money } from './util.js';

const TICK = 120, QTICK = 30;

export async function init(ctx) {
  const U = makeU(ctx);
  const T = { U, R: ctx.rng?.fork ? ctx.rng.fork(8801) : Math.random, recentNews: [] };
  T.policy = new Policy(T); T.chat = new Chat(T); T.ai = new TownAI(T); T.attend = new Attend(T); T.props = new Props(T);
  T.gatherings = new Gatherings(T);
  T.society = new Society(T);
  T.projects = new Projects(T); T.election = new Election(T); T.player = new TownPlayer(T);
  T.council = new Council(T);
  T.districts = new Districts(T);
  T.streets = new Streets(T);
  T.agency = new Agency(ctx);
  T.market = new CoveredMarket(ctx);
  T.rural = new Rural(ctx);
  T.land = new Land(T);
  T.commitments = ctx.commitments = new Commitments(ctx);
  T.awareness = ctx.awareness = new Awareness(ctx);
  T.chat.build(); T.policy.snapshot(); T.projects.init(); T.election.init();
  try { T.player.init(); } catch (e) { console.warn('[town] player hooks', e); }

  // what's going on, in plain words (the brain's TOPICS; promptFacts for dialogue)
  T.topics = (speakers) => {
    const out = [], p = T.projects.cur, e = T.election.cur, m = T.election.mayorRec;
    if (p && p.stage !== 'done') out.push(`${p.title} for ${p.cause}, organised by ${U.name(p.lead)}: ${p.stage === 'day' ? `happening today at ${U.placeName(p.venue)}` : p.stage === 'aftermath' ? `finished: ${p.result?.good ? 'it went well' : 'it went badly'}, ${money(p.raised)} raised, ${p.present.length} came` : `${U.when(U.at(p.dayOf, p.start))} at ${U.placeName(p.venue)}; ${money(p.raised)} raised of ${money(p.target.money)}`}${p.fired.includes('promiser') && p.roles.promiser ? `; ${U.first(p.roles.promiser)} promised ${p.promise.n} ${p.promise.item} and brought ${p.promise.got}` : ''}`);
    if (e && e.phase !== 'done') out.push(`Mayoral election (${e.phase}): ${e.candidates.map((k) => `${k.npcId === 'player' ? 'the newcomer' : k.name} ("${k.slogan}", wants ${T.election.platformWords(k)})`).join('; ') || 'no candidates yet'}; polling day ${U.when(U.at(e.pollDay, 7))}`);
    else if (m) out.push(`${m.npcId === 'player' ? 'The newcomer' : m.name} is mayor${m.applied.length ? `; changes: ${m.applied.map((x) => T.policy.label(x)).join(', ')}` : ''}`);
    const land=T.land.s.history[0];
    if(land&&U.day()-land.day<2)out.push('Woodland register · '+land.text);
    const decision=T.council.state.archive[0];
    if(decision&&U.day()-decision.day<=2)out.push('Council, day '+decision.day+' · '+decision.text);
    for (const h of T.policy.hist.slice(-2)) if (U.now() - h.t < 3 * 86400) out.push(`New town policy: ${T.policy.describe(h.key, h.value)}`);
    for (const n of T.recentNews.slice(-3)) if (U.now() - n.t < 6 * 3600 && T.chat.shared(n,speakers||[])) out.push(`Earlier public notice (not witnessed by members): ${n.text}`);
    return out;
  };
  // offline chatter about the project / election for the ambient hour (true if something was posted)
  T.topicPost = () => {
    const p = T.projects.cur, e = T.election.cur, R = T.R, C = T.chat;
    if (e && e.phase === 'campaign' && R() < 0.45) { T.election._chatter(e); return true; }
    if (p && ['planning', 'roles'].includes(p.stage) && R() < 0.5) {
      const who = C.speaker([p.lead]); if (!who) return false;
      C.later(who, [`Is the ${p.title} still ${U.when(U.at(p.dayOf, p.start))}?`, `What can I bring to the ${p.title}?`, `How much have we raised for ${p.cause} now?`][Math.floor(R() * 3)], 'project', 120, { project: p.id });
      C.later(p.roles.treasurer || p.lead, `${money(p.raised)} so far! ${U.placeName(p.venue)}, ${U.when(U.at(p.dayOf, p.start))}`, 'project', 900 + R() * 900, { project: p.id });
      return true;
    }
    return false;
  };
  // the town reacts to a new policy: those it helps and those it costs say so, and remember it
  T.reactPolicy = (k, v, repeal = false, actor = 'The new mayor') => {
    const pid = `${k}:${v}`, sc = T.chat.ids.map((id) => [id, (repeal ? -1 : 1) * interest(U, U.npc(id), pid)]).filter(([, s]) => Math.abs(s) > 0.25).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])).slice(0, 3);
    sc.forEach(([id, s], i) => {
      T.chat.later(id, repeal ? (s > 0 ? ['Good riddance', 'Thank goodness that is gone'] : ['Why scrap that?', 'That was working fine'])[i % 2] : s > 0 ? ['About time!', 'Best news I\'ve had all week', 'Well, that\'s a promise kept'][i % 3] : ['Who asked for this?', 'That\'s going to hurt', 'Wasn\'t on MY list'][i % 3], 'election', 600 + i * 700, { policy: pid });
      U.remember(id, `${repeal ? `${actor} scrapped ${T.policy.label(pid)}` : `${actor} brought in ${T.policy.describe(k, v)}`}. ${s > 0 ? 'Good for me.' : 'Not good for me.'}`, { valence: s > 0 ? 0.4 : -0.4, key: `pol:${pid}` });
    });
  };

  // ── real things happening in town ──
  const bus = ctx.bus, live = (fn) => (e) => { if (e?.sim) return; try { fn(e || {}); } catch (er) { console.warn('[town] bus', er); } };
  bus.on('life:fire', live((e) => { if (e.story && e.state !== 'out') return; if (e.state === 'start') T.chat.news('fire', e, 0.95, 1200); else if (e.state === 'out') T.chat.news('fireOut', e, 0.7, 1200); }));
  bus.on('econ:shortage', live((e) => T.chat.news('shortage', e, 0.35, 5400)));
  bus.on('econ:advert', live((e) => T.chat.news('advert', e, 0.4, 7200)));
  bus.on('lives:serviceChanged', live((e) => { if (e.was?.open && !e.open && e.inHours) T.chat.news(e.placeId === 'bus' ? 'bus' : 'closed', e, 0.45, 5400); }));
  bus.on('world:weather', live((e) => T.chat.news('weather', e, 0.6, 3600)));
  bus.on('econ:shock', live((e) => T.chat.news('shock', e, 0.7, 7200)));
  bus.on('npc:arrived', (e) => { try { if (!e?.npc || !e.place) return; T.player.tinArrival(e.npc, e.place); const p = T.projects.cur; if (p?.kind === 'petition' && ['idea', 'roles', 'planning', 'day'].includes(p.stage) && e.place === p.venue0 && !p.signed.includes(e.npc.id) && (e.npc.age ?? 0) >= 16 && T.R() < 0.5) { p.sigs++; p.signed.push(e.npc.id); } if (T.election.cur?.phase === 'polling' && e.place === 'townhall' && T.election.cur.invited.includes(e.npc.id)) T.election.vote(e.npc.id); } catch {} });
  bus.on('time:day', () => { try { T.policy.daily(); } catch (er) { console.warn('[town] daily', er); } });
  bus.on('econ:ready', () => { T.policy.snapshot(); T.policy.apply(); });

  // ── the loop ──
  let lastTick = U.now(), lastQ = U.now(), lastPromise = -1, stumpT = 0; const said = new Map();
  function update(dt) {
    const now = U.now();
    if(!ctx.time.paused&&!ctx.time.hold&&Math.floor(now)!==lastPromise){
      lastPromise=Math.floor(now);
      T.commitments.tick();
    }
    T.districts.tick();
    T.streets.tick();
    T.rural.move();
    if(T.rural.s.player)T.rural.checkPlayer();
    if (now - lastQ >= QTICK) {
      lastQ = now;
      try { T.gatherings.tick(); } catch (e) { console.warn('[town] outing', e); }
      try { T.society.tick(); } catch (e) { console.warn('[town] society', e); }
      try { T.market.tick(); } catch(e) { console.warn('[town] market',e); }
      try { T.agency.tick(); } catch (e) { console.warn('[town] personal plans', e); }
      try { T.chat.tick(); } catch (e) { console.warn('[town] chat', e); }
    }
    if (now - lastTick >= TICK) {
      T.land.tick();
      lastTick = now; const t0 = ctx.perf?.on ? performance.now() : 0;
      try { T.projects.tick(); } catch (e) { console.warn('[town] projects', e); }
      try { T.council.tick(); } catch (e) { console.warn('[town] council', e); }
      try { T.election.tick(); } catch (e) { console.warn('[town] election', e); }
      try { T.chat.hourly(); } catch (e) { console.warn('[town] ambient', e); }
      try { const p = T.projects.cur; if (p?.stage === 'day') T.player.stallCheck(p); } catch {}
      if (t0) ctx.perf.lap('town.tick', t0);
    }
    // stump lines: a candidate near you says their piece (once a game day each), real time, never while still
    if ((stumpT -= dt) <= 0) {
      stumpT = 1.5; const c = T.election.cur, P = ctx.player?.position;
      if (P && !ctx.time.paused) { try { T.election.perform(P); } catch (e) { console.warn('[town] perform', e); } }
      if (c?.phase === 'campaign' && P && !ctx.time.paused && !ctx.ui?.dialogueOpen) for (const k of c.candidates) {
        const n = U.npc(k.npcId); if (!n || n.hidden || said.get(k.npcId) === U.day()) continue;
        if (Math.hypot(n.position.x - P.x, n.position.z - P.z) < 9) { said.set(k.npcId, U.day()); U.say(k.npcId, T.election.stumpLine(k.npcId), 5); break; }
      }
    }
  }

  // Standalone UI snapshots include town. Full saves already have a separate town key.
  const serialize = () => ({ v: 1, streets:T.streets.serialize(), districts:T.districts.serialize(), agency:T.agency.serialize(), market:T.market.serialize(), commitments:T.commitments.serialize(), rural:T.rural.serialize(), land:structuredClone(T.land.s), council: structuredClone(T.council.state), society: T.society.serialize(), gatherings: T.gatherings.serialize(), chat: T.chat.serialize(), policy: T.policy.serialize(), projects: T.projects.serialize(), election: T.election.serialize(), props: T.props.serialize() });
  let loadedFrom = null;
  const load = (d) => { if (!d || d === loadedFrom) return; loadedFrom = d; T.districts.load(d.districts); T.streets.load(d.streets); T.agency.load(d.agency); T.market.load(d.market); T.commitments.load(d.commitments); lastPromise=-1; T.land.load(d.land); T.rural.load(d.rural); try { T.council.load(d.council); T.gatherings.load(d.gatherings); T.policy.load(d.policy); T.chat.load(d.chat); T.projects.load(d.projects); T.election.load(d.election); T.props.load(d.props); T.society.load(d.society); } catch (e) { console.warn('[town] load', e); } lastTick = lastQ = U.now(); };
  const ui = ctx.ui; if (ui && typeof ui.serializeUi === 'function' && !ui.serializeUi.__town) {
    const s0 = ui.serializeUi; ui.serializeUi = Object.assign(options => options?.separateTown ? s0() : { ...(s0() || {}), town: serialize() }, { __town: true });
  }
  bus.on('game:loaded', (e) => { const d = e?.data, town=d?.town || d?.ui?.town; if(town) load(town); else if(d) { loadedFrom=null; T.chat.load(); T.streets.load(); T.districts.load(); T.society.load(); T.agency.load(); T.market.load(); T.commitments.load(); lastPromise=-1; T.land.load(); T.rural.load(); } });
  bus.on('game:loaded', () => resumeEvents(T.agency.joint));
  // a new game: a fresh chat and fresh timers from the new game's clock (the title screen's minutes don't count)
  const welcome = () => { const m = T.election.mayorRec; T.chat.post({ from: 'council', text: `Welcome to ${villageName()} Community, the town's group chat. Be kind, keep it local, no selling.${m ? ` Your mayor is ${m.name}.` : ''}`, kind: 'news' }); };
  bus.on('game:start', (e) => { if (e?.continued) return; T.streets.load(); T.districts.load(); T.agency.load(); T.market.load(); T.commitments.load(); lastPromise=-1; T.land.load(); T.rural.load(); T.gatherings.load(); T.council.load(); loadedFrom=null; T.chat.load(); if (T.projects.cur?.stage === 'idea') T.projects.cur = null; if (!T.projects.cur) T.projects.nextAt = U.now() + 2.5 * 3600; if (!T.election.cur) T.election.nextAt = U.at(Math.max(U.day() + 1, 3), 9); welcome(); lastTick = lastQ = U.now(); });
  if (!T.chat.msgs.length) welcome();

  const api = {
    update, T, serialize, load, streets:T.streets, districts:T.districts, rural:T.rural, land:T.land, agency:T.agency, market:T.market, gatherings: T.gatherings, society: T.society,
    awareness:T.awareness, commitments:T.commitments, support:T.agency.support, attachment:T.agency.attachment,
    memories:T.agency.memories, heritage:T.agency.heritage, possessions:T.agency.possessions,
    chat: { post: (m) => T.chat.post(m), list: (n) => T.chat.list(n), members: () => T.chat.members(), unread: () => T.chat.unread(), markRead: () => T.chat.markRead(), on: (fn) => T.chat.on(fn), say: (text) => T.player.post(text) },
    council: { affordable:T.council.affordable, stage:id=>T.council.office.planning.stage(id),
      tenure:home=>T.land.home(home)||T.council.office.planning.tenure(home), bedLimit:home=>T.land.home(home)?4:T.council.office.planning.bedLimit(home),
      planning:home=>T.council.office.planning.planning(home), oversight:()=>T.council.office.view(),
      expand:()=>{if(!ctx.generations?.immigration?.expand())return false;T.council.office.stamp=-1;T.council.changed();return true;}, vote:(id,choice)=>T.council.office.vote(id,choice), view:()=>T.council.view(), challenge:pid=>T.council.open(pid), sign:()=>T.council.sign(),
      pledge:n=>personalPledge(T,n), fact:n=>politicalFact(T,n), profile:n=>T.council.priorities.profile(n) },
    projects: { current: () => T.projects.current(), history: (n) => T.projects.history(n), templates: () => T.projects.templates(), donate: (a) => T.player.donate(a), chipIn: (a) => T.player.chipIn(a), volunteer: (k) => T.player.volunteer(k), sign: () => T.player.sign(), addHelper: (id) => T.projects.addHelper(id) },
    election: { board:()=>T.election.board(), current: () => T.election.current(), nominationsOpen: () => T.election.nominationsOpen(), declareCandidate: (id, o) => T.election.declareCandidate(id, o), withdraw: (id) => T.election.withdraw(id), mayor: () => T.election.mayor(), canvass: (candId, voterId) => T.election.canvass(candId, voterId), endorse: (id) => T.election.endorse(id), history: () => T.election.hist.slice() },
    policy: { busRan: () => T.policy.busRan(), get: (k) => T.policy.get(k), all: () => T.policy.all(), history: () => T.policy.history(), describe: (k, v) => T.policy.describe(k, v), hoursFor: (id) => T.policy.hoursFor(id) },
    canvass: (npcId, text, o = {}) => { try { return T.player.canvass(npcId, text, o.via || 'talk'); } catch { return false; } },
    electionLinesFor: (npc) => { try { return T.election.linesFor(npc); } catch { return ''; } },
    // one or two short lines for any NPC prompt: the town project they're part of or know about, and the election
    promptFacts: (npc, cue = '') => {
      try {
        const n = typeof npc === 'string' ? U.npc(npc) : npc; if (!n) return ''; const p = T.projects.cur, out = [];
        if (p && p.stage !== 'done' && (T.chat.ids.includes(n.id) || p.invited.includes(n.id))) { const role = Object.entries(p.roles).find(([, id]) => id === n.id)?.[0] || (p.lead === n.id ? 'organiser' : p.helpers.includes(n.id) ? 'helper' : null); out.push(`TOWN PROJECT: ${p.title} (${p.cause}) ${p.stage === 'aftermath' ? `just happened: ${p.result?.good ? 'a success' : 'a disappointment'}, ${money(p.raised)}` : `${U.when(U.at(p.dayOf, p.start))} at ${U.placeName(p.venue)}, ${money(p.raised)} raised so far`}${role ? `; you are the ${role}` : ''}.`); }
        // The dialogue prompt has a 280-character limit. Prioritise what this person knows.
        const life = T.society.fact(n.id); if (life) out.unshift(life);
        const fact = T.gatherings.fact(n.id); if (fact) out.unshift(fact);
        const goal=T.agency.fact(n);
        if(goal)out.unshift(goal);
        const course=ctx.econ?.education?.fact?.(n.id);
        if(course)out.unshift(course);
        const move=ctx.generations?.moves?.fact?.(n.id);
        const pension=ctx.econ?.pensions?.fact?.(n.id);
        if(/housing|rent|mortgage|pension|retire|home|move|house|live/i.test(cue)){
          const q=ctx.econ?.mortgages?.quote(n.home);
          if(q&&q.owner===n.id)out.unshift('You own your home. Mortgage balance £'+q.debt+'. Equity £'+q.equity+'.');
          if(move)out.unshift(move);
          if(pension)out.unshift(pension);
        }
        if(/neighbou?r|area|street|rent|home|mortgage|deposit|petition|district|where.*live/i.test(cue)){
          const area=T.districts.describe(n.home);
          if(area)out.unshift('Where you live · '+area);
        }
        if(/mural|garden|graffiti|litter|clean|repair|outside|neighbou?r|window|street|decorat|plaque|flowers|memorial|gallery/i.test(cue)){
          const detail=T.streets.fact(n);
          if(detail)out.unshift(detail);
        }
        const el = T.election.linesFor(n);
        if (/\b(elections?|mayor|council|politic\w*|vot\w+|ballot|candidates?|campaign\w*|tax\w*|landlords?|rent\w*|strikes?|wages?|pay|petitions?|polic(?:y|ies))\b/i.test(cue)) {
          if (el) out.unshift(el);
          const civic = politicalFact(T, n); if (civic) out.unshift(civic);
        } else if (el) out.push(el);
        return out.join(' ');
      } catch { return ''; }
    },
  };
  attachDebug(ctx, T, api);
  return api;
}
