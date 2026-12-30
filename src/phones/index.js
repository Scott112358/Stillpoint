// PHONES (round 4): mobile phones for Merrowby. Adults (and teens 14+) text and ring family and friends;
// parents sort out a sick child or the school run between them; St Agnes rings the next of kin; anyone
// who sees trouble may ring 999 and real police cars, ambulances and the fire engine come (life/dispatch.js).
// The player gets a phone too (ui/phone.js). Contract: ROUND4.md `ctx.phones`. See NOTES-phones.md.
import { People } from './people.js';
import { Network } from './core.js';
import { Family } from './family.js';
import { Emergency } from './emergency.js';
import { PlayerPhone } from './player.js';
import { createPhoneAudio } from './audio.js';
import { Plans } from './plans.js';
import { PhoneChat } from './chat.js';
import { createPhoneUI } from '../ui/phone.js';

export async function init(ctx) {
  const logs = [];
  const log = (s) => { const t = ctx.time; const line = `[d${t.day} ${t.clockString?.() ?? ''}] ${s}`; logs.push(line); if (logs.length > 400) logs.shift(); if (ctx.qp('phoneslog', '0') === '1') console.log('[phones]', line); };
  const P = new People(ctx), net = new Network(ctx, P, log);
  const fam = new Family(ctx, P, net, log), em = new Emergency(ctx, P, net, log), me = new PlayerPhone(ctx, P, net, log);
  const audio = createPhoneAudio(ctx);
  const plans = new Plans(ctx, P, net, log), chat = new PhoneChat(ctx, P, net, me, log); me.plans = plans; // commitments + the player's typed texts/calls
  const timers = []; // game-time callbacks (frozen with the world)
  const after = (gameSec, fn) => timers.push({ at: ctx.time.worldSeconds + gameSec, fn });
  em.after = after; me.after = after;
  const D = () => ctx.life?.dispatch || null;
  if (D()) D().say = ((orig) => function (text) { orig.call(this, text); log(`DISPATCH ${text}`); })(D().say);

  const api = {
    // ── contract ──
    has: (id) => P.has(id),
    text: (from, to, text, meta = {}) => net.text(from, to, text, meta),
    call(from, to, o = {}) {
      if (to === '999') { const r = em.call999(from, { service: o.service, reason: o.reason, at: o.at, kind: o.kind }); return Promise.resolve(r); }
      return net.call(from, to, o);
    },
    inbox: (id) => (id === 'player' ? me.list().flatMap((t) => t.msgs.filter((m) => m.who === 'them').map((m) => ({ from: t.id, text: m.text, clock: m.clock, day: m.day, kind: m.kind }))) : (net.inboxes.get(id) || []).map((m) => ({ id: m.id, from: m.from, text: m.text, t: m.t, day: m.day, clock: m.clock, read: m.read, kind: m.meta.kind }))),
    contacts: (id) => (id === 'player' ? me.contacts() : P.contacts(id).map((n) => ({ id: n.id, name: n.name }))),
    // ── extras ──
    people: P, network: net, family: fam, emergency: em, player: me, audio, plans, chat,
    arrangeCare: (childId, o) => fam.sickChild(childId, o),   // LIVES may call this from requestCare when nobody is home
    incident: (p) => em.incident(p, p?.source || 'api'),
    dispatch: () => D(),
    openPhone: (screen) => ui?.open(screen), get ui() { return ui; },
    get log() { return logs; },
    stats: () => ({ net: net.stats, family: fam.stats, emergency: em.stats, player: me.stats, plans: plans.stats, chat: chat.stats, dispatch: D()?.stats || null, ui: ui?.stats || null }),
    update(dt) {
      const t0 = performance.now();
      audio.update(dt); audio.tickRing(dt); ui?.update?.(dt); chat.tickCall(dt);
      plans.update(dt); chat.update(); // game time inside (frozen with the world)
      if (em.pausedCalls?.length && !ctx.time.paused && !ctx.time.hold) em.onPlay(); // a call made in the stillness connects once the world moves
      if (ctx.time.worldDt > 0) {
        acc += ctx.time.worldDt;
        if (acc >= 20) { // every 20 game seconds (one real second at the default 20x)
          const g = acc; acc = 0;
          net.tick(); em.tick(g); em.tickLater(); fam.tick(); me.tick();
          for (let i = timers.length - 1; i >= 0; i--) if (ctx.time.worldSeconds >= timers[i].at) { const f = timers[i].fn; timers.splice(i, 1); try { f(); } catch (e) { console.warn('[phones] timer', e); } }
        }
      }
      perf.ms = perf.ms * 0.98 + (performance.now() - t0) * 0.02; perf.n++;
    },
    serialize() {
      return { v: 1, requests:net.saveRequests(), emergency:em.saveCalls(), crashT, threads: me.list().map((t) => ({ id: t.id, name: t.name, unread: t.unread, last: t.last, msgs: t.msgs.slice(-30).map((m) => ({ id: m.id, who: m.who, text: m.text, clock: m.clock, day: m.day, kind: m.kind, replies: m.replies, chosen: m.chosen, data: m.data })) })), sent: [...me.sentKinds], invites: me.invites, plans: plans.serialize(), people: ui?.serialize?.() || null, jobs: chat.pending() };
    },
    load(d) {
      chat.reset(); em.reset(); timers.length = 0; acc = 0; ui?.hangUpAll?.(); // nothing in flight (a reply, a call, a queued 999, an incident) belongs to the save being loaded
      crashT = Number.isFinite(d?.crashT) ? d.crashT : -1e9;
      net.loadRequests(d?.v === 1 ? d.requests : null);
      if (!d || d.v !== 1) { plans.load(null); return; }
      em.restoreCalls(d.emergency);
      me.threads.clear();
      for (const t of d.threads || []) me.threads.set(t.id, { ...t });
      me.sentKinds = new Set(d.sent || []); me.invites = d.invites || []; plans.load(d.plans); chat.restore(d.jobs); if (d.people) ui?.load?.(d.people); // the People app's talks and the homes you've been in
    },
    // internal hooks used by life/dispatch.js through ctx.phones
    _loadPatient: (job) => em.loadPatient(job), _statement: (job) => em.statement(job), _admitted: (p) => onAdmitted(p),
  };
  let acc = 0; const perf = { ms: 0, n: 0 };
  const ui = createPhoneUI(ctx, api);

  // ── events ──
  const guard = (pr) => pr?.catch?.((e) => { log(`ERROR ${e?.message}`); console.warn('[phones]', e); });
  ctx.bus.on('game:loaded', e => { if (!e?.data?.phones) net.loadRequests(null); });
  const onAdmitted = (p) => { const id = p?.npc?.id ?? p?.npc ?? p?.id; if (id) guard(fam.admitted(id, { reason: p.reason || 'unwell' })); };
  ctx.bus.on('lives:incident', (p) => em.incident(p, p?.source || 'lives'));
  ctx.bus.on('lives:admitted', onAdmitted);
  ctx.bus.on('lives:sick', (p) => { if (fam.livesReal()) return; /* LIVES negotiates who stays home (texts come through us) */ const id = p?.npc?.id ?? p?.npc ?? p?.id; const n = P.npc(id); if (n && (n.age ?? 30) < 16) guard(fam.sickChild(id, { where: p.where })); });
  const storyAt = new Map();
  ctx.bus.on('story:event', (e) => {
    if (!e?.id) return; if (e.at) storyAt.set(e.id, e.at); const at = e.at || storyAt.get(e.id); if (!at) return;
    const map = { live: { fire: ['fire', 1, false], bank: ['robbery', 1], pickpocket: ['theft', 1] }, failed: { pram: ['injury', 1], flowerpot: ['injury', 1], fire: ['injury', 2] } };
    const m = map[e.state]?.[e.id]; if (!m) return;
    em.incident({ kind: m[0], at: { x: at.x, z: at.z }, severity: m[1], flames: m[2] ?? true }, `story:${e.id}`);
  });
  let crashT = -1e9;
  ctx.bus.on('player:crash', (e) => { if (!e || (e.impact ?? 0) < 9 || ctx.time.worldSeconds - crashT < 1800) return; crashT = ctx.time.worldSeconds; em.incident({ kind: 'crash', at: { x: e.x, z: e.z }, severity: e.impact > 13 ? 2 : 1 }, 'player:crash'); });
  ctx.bus.on('phones:dispatch', (j) => { if (j.stage === 'onscene' && j.caller === 'player') em.arrived(j); if (j.stage === 'onscene') { const job = D()?.jobs.find((x) => x.id === j.id); if (job?.v && job.service === 'ambulance' && job.patient) job.v.moment = `Two paramedics kneeling by ${P.name(job.patient)}, one talking softly, one reading a monitor.`; } if (j.stage === 'handover') { const job = D()?.jobs.find((x) => x.id === j.id); if (job) em.handover(job); } });

  // ── test hooks ──
  ctx.debug.phones = {
    onLog: null,
    log: (n = 40, f) => logs.filter((l) => !f || l.includes(f)).slice(-n),
    stats: () => api.stats(),
    perf: () => ({ avgMs: +perf.ms.toFixed(4), frames: perf.n }),
    stage: (kind, o) => { const i = em.stage(kind, o || {}); return i ? { id: i.id, kind: i.kind, at: i.at, npc: i.npc, where: i.where } : null; },
    call999: (service, o = {}) => em.call999(o.caller ?? 'player', { service, at: o.at || ctx.player?.position && { x: ctx.player.position.x, z: ctx.player.position.z } }),
    jobs: () => (D()?.jobs || []).map((j) => ({ ...D().pub(j), x: j.v ? +j.v.x.toFixed(1) : null, z: j.v ? +j.v.z.toFixed(1) : null, speed: j.v ? +j.v.speed.toFixed(1) : null, stageT: +j.stageT.toFixed(1) })),
    done: () => (D()?.done || []).map((j) => ({ id: j.id, service: j.service, response: j.response && +j.response.toFixed(1), crew: j.crew, mutual: j.mutual, resolved: j.resolved })),
    crew: (svc, n) => { const d = D(); if (!d) return null; d.crewOverride = d.crewOverride || {}; if (n === null) delete d.crewOverride[svc]; else if (n != null) d.crewOverride[svc] = n; return { police: d.crew('police'), ambulance: d.crew('ambulance'), fire: d.crew('fire') }; },
    // run the world forward N sim seconds right now (traffic + dispatch + phones ticks), for slow headless tests
    run(sec, worldScale = 20) {
      const L = ctx.life; if (!L) return null; const dt = 0.05;
      for (let t = 0; t < sec; t += dt) {
        L.signalCtl.update(dt); L.traffic.update(dt); L.solid.update(dt); L.dispatch.update(dt);
        ctx.time.worldSeconds += dt * worldScale; acc += dt * worldScale;
        if (acc >= 20) { const g = acc; acc = 0; net.tick(); em.tick(g); em.tickLater(); fam.tick(); me.tick(); for (let i = timers.length - 1; i >= 0; i--) if (ctx.time.worldSeconds >= timers[i].at) { const f = timers[i].fn; timers.splice(i, 1); try { f(); } catch {} } }
      }
      ctx.life.vehicles && (L.traffic.listDirty = true); return api.debugState();
    },
    // staging picks three different households: [0] sick child, [1] pick-up, an adult with no young kids for admission
    families: () => { const homes = []; for (const n of P.list) if (n.jobKey === 'child' && P.carers(n).length >= 2 && !homes.includes(n.home)) homes.push(n.home); return homes; },
    sick: (childId, where) => guard(fam.sickChild(childId || P.list.find((n) => n.jobKey === 'child' && n.home === ctx.debug.phones.families()[0])?.id, { where })),
    pickup: () => { fam.pickupDay = -1; const h = ctx.debug.phones.families()[1]; const kids = P.list.filter((n) => n.home === h && n.jobKey === 'child'); return kids.length ? guard(fam.pickup(kids, h)) : null; },
    admit: (id, reason) => { const used = ctx.debug.phones.families().slice(0, 2); return guard(fam.admitted(id || P.list.find((n) => P.adult(n) && !used.includes(n.home) && !P.dependants(n).length && P.nextOfKin(n).length)?.id, { reason: reason || 'a fall' })); },
    textPlayer: (kind) => me.generate(true),
    ui: () => ui,
    fx: () => D()?.fx?.fires.map((f) => ({ x: f.x, z: f.z, intensity: +f.intensity.toFixed(2), water: !!f.water, out: f.out })),
  };
  ctx.debug.promises = plans.debug(chat); // list() / force(id, 'depart'|'arrive'|'time') / make() / history() / clear() / eta() / parse() / ask() / thread() / grid (plans-debug.js)
  ctx.debug.promises.text = (npcId, text) => chat.send(npcId, text); // the player texts someone (as if typed)
  ctx.debug.promises.jobs = () => [...chat.jobs.values()].map((j) => ({ id: j.id, state: j.state, readAt: j.readAt, replyAt: j.replyAt }));
  api.debugState = () => ({ jobs: ctx.debug.phones.jobs(), done: ctx.debug.phones.done(), fires: ctx.debug.phones.fx() });
  return api;
}
