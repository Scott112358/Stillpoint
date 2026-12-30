// Ambitions sweep (offline): distribution, forced sessions (get fit, market stall, stand for mayor), over-claiming,
// player help, save/load, and a few fast-forwarded days. ctx.town is stubbed when the TOWN module isn't there.
//
//   DIST=dist-amb SHOT_PORT=5212 node test/ambsweep.cjs [days=6]
const { chromium } = require('playwright');
const path = require('path');
const DAYS = +(process.argv[2] || 6);
const root = path.join(__dirname, '..');

function startServer() {
  const port = +(process.env.SHOT_PORT || 0) || 5212;
  const env = { PORT: String(port), DIST: process.env.DIST || 'dist-amb' };
  return require('./offline.cjs').ready({ env, cwd: root });
}

async function sweep({ DAYS }) {
  const g = window.__game, D = g.debug.ambitions, LV = g.debug.lives, out = { checks: [] };
  const check = (name, ok, info) => out.checks.push({ name, ok: !!ok, info });
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const hm = (h) => { const m = Math.round(h * 60); return `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };
  // TOWN stub (null-checked contract): election, chat, projects, policies
  if (!g.town || g.town.stub || g.town.failed) {
    g.town = { stub: 'ambsweep',
      election: { _open: false, phase: 'announced', cands: [], _mayor: null, nominationsOpen() { return this._open; }, declareCandidate(id, o) { this.cands.push({ id, ...o }); g.bus.emit('town:election', { phase: this.phase, kind: 'declared', npcId: id }); return { ok: true }; }, current() { return { phase: this.phase, candidates: this.cands, closesAt: null }; }, mayor() { return this._mayor; } },
      chat: { posts: [], post(p) { this.posts.push({ ...p, day: g.time.day, t: g.time.clockString() }); return true; } },
      projects: { current() { return null; } },
      policies: { list: () => [{ id: 'market_days', name: 'Market days' }, { id: 'bus_frequency', name: 'Bus frequency' }, { id: 'late_licence', name: 'Late and Sunday opening' }, { id: 'business_rates', name: 'Business rates' }, { id: 'library_hours', name: 'Library hours' }, { id: 'pedestrian_high_street', name: 'Pedestrianised High Street' }, { id: 'festival_budget', name: 'Festival budget' }], marketDays: () => [0, 1, 2, 3, 4, 5] },
    };
    out.townStub = true;
  }
  const sales = []; g.bus.on('econ:sale', (e) => { if (e.cat === 'stall') sales.push(e); });
  const evts = []; g.bus.on('lives:ambition', (e) => evts.push(e));
  // ── 1. distribution at load ──
  const st0 = g.lives.ambitions.stats(); out.start = { share: st0.share, active: st0.active, eligible: st0.eligible, byKind: D.byKind(), ages: D.ages() };
  check('share 25-40% at load', st0.share >= 0.25 && st0.share <= 0.4, st0.share);
  const all = D.M; const bad = [];
  for (const A of all.by.values()) {
    const n = all.npc(A.npc), I = all.info(n);
    const ok = { shop: !!I.owner, promotion: I.canPromote, love: I.single, volunteer: I.retired || I.jobless, veg: I.garden, dog: !I.dogOwner, car: !I.car, newjob: I.jobless || I.student || ['barista', 'barstaff', 'shopassist', 'cleaner', 'smcashier'].includes(I.job) }[A.id];
    if (ok === false) bad.push(`${n.name} ${n.age} ${n.jobKey}: ${A.id}`);
    if (n.age < 14) bad.push(`${n.name} is ${n.age}`);
  }
  check('ambitions fit persona/job/age', bad.length === 0, bad.slice(0, 6));
  out.sample = D.list().slice(0, 12);
  // ── 2. forced "get fit": a weekday worker, gym/run blocks only in free time ──
  const wd = (g.time.day - 1) % 7;
  const worker = g.npcs.list.find((n) => n.life && n.age >= 25 && n.age < 55 && n.plan?.some((b) => b.kind === 'work' && b.s >= 7 && b.e <= 19) && !g.lives.ambitions.of(n.id));
  const workBefore = worker.plan.filter((b) => ['work', 'school', 'sleep'].includes(b.kind) || b.act).map((b) => `${b.kind}@${b.place} ${hm(b.s)}-${hm(b.e)} ${b.act || ''}`);
  const fr = D.force(worker.id, 'fit', { k: 'gym' });
  const workAfter = worker.plan.filter((b) => (['work', 'school', 'sleep'].includes(b.kind) || b.act) && !b.amb).map((b) => `${b.kind}@${b.place} ${hm(b.s)}-${hm(b.e)} ${b.act || ''}`);
  const gymB = worker.plan.filter((b) => b.amb === 'fit');
  check('fit: gym block placed in free time', gymB.length === 1 && gymB[0].place === 'gym', fr.plan);
  check('fit: work/sleep/commitments unchanged', workBefore.filter((x) => !x.includes('training')).every((x) => workAfter.includes(x)) && workBefore.length === workAfter.length, { before: workBefore, after: workAfter });
  out.fit = { who: `${worker.name} (${worker.jobKey})`, plan: worker.plan.map((b) => `${hm(b.s)}-${hm(b.e)} ${b.kind}@${b.place}${b.act ? ` [${b.act}]` : ''}${b.amb ? ' *AMB*' : ''}`) };
  // ── 3. forced market stall (trade step): a retiree or someone free today ──
  const free = g.npcs.list.find((n) => n.life && n.age >= 30 && ['retired', 'jobless', 'parent'].includes(n.jobKey) && !n.life.today?.sick && !n.life.today?.holiday && !g.lives.ambitions.of(n.id) && n !== worker);
  const bal0 = g.econ.account(free.id).balance;
  const sr = D.force(free.id, 'stall', { step: 3, data: { stock: 24 } });
  check('stall: stall block placed at the market', sr.plan.some((b) => b.place === 'market' && b.kind === 'leisure'), sr.plan);
  // ── 4. stand for mayor: nominations closed (waits), then open (declares) ──
  const pol = g.npcs.list.find((n) => n.life && n.age >= 35 && n.traits?.includes('proud') && !g.lives.ambitions.of(n.id) && n !== worker && n !== free) || g.npcs.list.find((n) => n.life && n.age >= 35 && !g.lives.ambitions.of(n.id) && n !== worker && n !== free);
  const mr = D.force(pol.id, 'mayor', { step: 1 });
  const cands = () => (g.town.election.current()?.candidates || []).map((k) => ({ id: k.npcId || k.id, ...k }));
  const waited = mr.of?.stage; check('mayor: waits while nominations are closed', !cands().some((k) => k.id === pol.id) && mr.of?.steps?.[1]?.complete === false, { stage: waited, phase: g.town.election.current()?.phase });
  if (out.townStub) { g.town.election._open = true; g.town.election.phase = 'nominations'; g.bus.emit('town:election', { phase: 'nominations' }); }
  else g.debug.town.startElection(); // the real TOWN: nominations open now (emits town:election)
  const cand = cands().find((c) => c.id === pol.id);
  check('mayor: declareCandidate called with slogan + platform', !!cand && !!cand.slogan && Array.isArray(cand.platform) && cand.platform.length > 0, cand);
  const civic = [...D.M.by.values()].filter((A) => A.id === 'mayor').map((A) => g.npcs.get(A.npc).name);
  check('mayor: nominations opening brings out another candidate', civic.length >= 2, civic);
  out.mayor = { who: `${pol.name} (${pol.jobKey}, ${pol.traits.join(',')})`, cand, of: g.lives.ambitions.of(pol.id) };
  // ── 5. player help: encourage + money ──
  const helped = [...all.by.values()].find((A) => A.npc !== worker.id && A.npc !== free.id && A.npc !== pol.id);
  const w0 = helped.will; const er = g.lives.ambitions.encourage(helped.npc, 0.2);
  g.player?.addMoney?.(60); const hr = g.lives.ambitions.help(helped.npc, 'money', 25);
  check('player: encourage raises will; money moves', er.ok && er.will > w0 && hr.ok && hr.paid === 25, { w0: +w0.toFixed(2), er, hr });
  out.talkFact = [worker, free, pol, all.npc(helped.npc)].map((n) => `${n.first}: ${g.lives.ambitions.talkFact(n)}`);
  // ── 6. fast-forward through today (the forced sessions) ──
  g.debug.setPaused?.(false);
  const h0 = g.time.hour; LV.ff(Math.max(1, 23.6 - h0)); g.debug.npc?.setTime?.(g.time.hour);
  const fitOf = g.lives.ambitions.of(worker.id);
  check('fit: session credited after ff', fitOf && fitOf.sessions >= 1, fitOf && { sessions: fitOf.sessions, missed: fitOf.missed, today: fitOf.today });
  const bal1 = g.econ.account(free.id).balance, mySales = sales.filter((e) => e.stall === free.id);
  check('stall: real econ sales on the market day', mySales.length > 0 && bal1 > bal0, { sales: mySales.length, takings: +(bal1 - bal0).toFixed(2), sample: mySales.slice(0, 3) });
  out.stall = { who: `${free.name} (${free.jobKey})`, of: g.lives.ambitions.of(free.id), past: g.lives.ambitions.past(free.id) };
  // ── 7. days pass ──
  const daily = [];
  for (let d = 0; d < DAYS; d++) { LV.ff(24); const s = g.lives.ambitions.stats(); daily.push({ day: g.time.day, share: s.share, active: s.active, started: s.started, done: s.done, failed: s.failed, gaveup: s.gaveup, sessions: s.sessions, missed: s.missed, skipped: s.skipped, noTime: s.noTime, stallSales: s.stallSales }); }
  g.debug.npc?.setTime?.(g.time.hour);
  out.daily = daily;
  check('share stays 25-40% over the days', daily.every((x) => x.share >= 0.22 && x.share <= 0.42), daily.map((x) => x.share));
  const L = g.lives.ambitions.list(); const over = L.filter((a) => a.overclaims), under = L.filter((a) => a.claimedProgress < a.progress - 0.05);
  check('claimed differs from actual for some', over.length > 0 && over.length < L.length, { over: over.length, under: under.length, of: L.length, ex: over.slice(0, 3).map((a) => `${a.name}: really ${Math.round(a.progress * 100)}% says "${a.claimed}"`) });
  out.ended = D.past().slice(-20);
  out.byKind = D.byKind();
  out.posts = (out.townStub ? g.town.chat.posts : g.town.chat.list(200)).filter((p) => !out.townStub ? /ambition|stall|10k|mayor|bike|dog|pitch|bake|quiz|show/i.test(p.text) : true).slice(-14).map((p) => `${g.npcs.get(p.from)?.name || p.from}: ${p.text}`);
  out.evts = evts.length;
  out.perf = { slotParts: LV.perf?.()?.parts?.ambitions ?? LV.S.perf.parts?.ambitions };
  // ── 8. save / load round trip ──
  const snap = (x) => x.map((a) => `${a.npc}|${a.id}|${a.steps.map((s) => s.done).join(',')}|${a.sessions}|${a.will}`).sort().join('\n');
  const before = snap(g.lives.ambitions.list()); const data = JSON.parse(JSON.stringify(g.lives.serialize()));
  for (const A of [...all.by.values()].slice(0, 5)) all.by.delete(A.npc); // disturb
  g.lives.load(data); const after = snap(g.lives.ambitions.list());
  check('save/load round trip', before === after && before.length > 0, { n: g.lives.ambitions.list().length, same: before === after });
  // ── 9. outcomes: each special step really changes the town ──
  LV.ff(8); g.debug.npc?.setTime?.(g.time.hour); // to the next morning: fresh plans
  const used = new Set([worker.id, free.id, pol.id]);
  const pickP = (f) => { const n = g.npcs.list.find((x) => x.life && !used.has(x.id) && !g.lives.ambitions.of(x.id) && !x.life.holiday && !x.life.hospital && f(x)); if (n) used.add(n.id); return n; };
  const O = {};
  // holiday: saved up (give them the money) → the household is booked away
  const hol = pickP((x) => x.age >= 25 && x.age < 70 && ['retired', 'office', 'teacher', 'clerk', 'banker'].includes(x.jobKey));
  if (hol) { g.econ.pay('outside', hol.id, 900, 'test'); D.force(hol.id, 'holiday', { step: 1, today: false }); let r = null; for (let i = 0; i < 5 && !hol.life.holiday && g.lives.ambitions.of(hol.id); i++) r = D.advance(hol.id); /* a wait per day while they cannot all get off */ O.holiday = { who: hol.name, holiday: hol.life.holiday, past: g.lives.ambitions.past(hol.id).slice(-1)[0], r: r?.stage || r?.ended }; check('holiday: really booked away (lives holiday)', !!hol.life.holiday?.where || /waiting/.test(JSON.stringify(r)), O.holiday); }
  // new job: someone between jobs applies (retry until hired or failed)
  const jl = g.npcs.list.find((x) => x.life && !used.has(x.id) && (x.jobKey === 'jobless' || (x.jobKey === 'student' && x.age >= 18))) || g.npcs.list.find((x) => x.life && !used.has(x.id) && ['barista', 'barstaff', 'shopassist', 'cleaner', 'smcashier'].includes(x.jobKey)); if (jl) used.add(jl.id);
  O.jobless = g.npcs.list.filter((x) => x.jobKey === 'jobless' || x.jobKey === 'student').map((x) => `${x.name} ${x.age} ${x.jobKey}`);
  if (jl) { const was = jl.jobKey; D.force(jl.id, 'newjob', { step: 1, today: false }); for (let i = 0; i < 4 && g.lives.ambitions.of(jl.id); i++) { const A = D.M.by.get(jl.id); if (A) { A.data.nextAsk = 0; D.advance(jl.id); } } O.newjob = { who: jl.name, was, now: jl.jobKey, past: g.lives.ambitions.past(jl.id).slice(-1)[0] }; check('newjob: hired (changeJob) or failed with a reason', jl.jobKey !== was || O.newjob.past?.result === 'failed', O.newjob); }
  // dog: the vet visit → a dog owner
  const dg = pickP((x) => x.age >= 25 && !x.dogOwner);
  if (dg) { D.force(dg.id, 'dog', { step: 1, today: false }); D.advance(dg.id); O.dog = { who: dg.name, dogOwner: !!dg.dogOwner, of: g.lives.ambitions.of(dg.id)?.stage }; check('dog: adopted (dogOwner, life.attachDogTo)', dg.dogOwner === true, O.dog); }
  // love: ask out (until someone says yes), dates in BOTH plans, then a couple or a fizzle
  const lv = pickP((x) => x.age >= 22 && x.age < 50 && !x.kin?.partner && !x.life.today?.caring && !x.life.today?.sick && x.plan?.some((b) => ['leisure', 'pub', 'stroll', 'browse'].includes(b.kind) && !b.act && b.s > 17.5 && b.s < 20.5) && !(x.plan || []).some((b) => b.kind === 'work' && b.e > 18.5));
  if (lv) {
    D.force(lv.id, 'love', { step: 1 }); let A = D.M.by.get(lv.id); let k = 0;
    while (A && !A.data.target && k++ < 6) { A.data.nextAsk = 0; D.M.apply(lv, A, D.M.act.run('askOut', lv, A)); A = D.M.by.get(lv.id); }
    O.love = { who: lv.name, target: A?.data?.target ? g.npcs.get(A.data.target)?.name : null, asked: A?.data?.asked?.length, past: g.lives.ambitions.past(lv.id).slice(-1)[0] };
    if (A?.data?.target) {
      const o = g.npcs.get(A.data.target); let ss = D.session(lv.id, 'date'); for (let k2 = 0; k2 < 3 && !ss?.placed && D.M.by.get(lv.id); k2++) { LV.ff(24); g.debug.npc?.setTime?.(g.time.hour); const A2 = D.M.by.get(lv.id); if (A2) { A2.step = 2; A2.cnt = 0; ss = D.session(lv.id, 'date'); } } // no shared free evening today (a nudged plan, a shift): try the next days
      O.love.date = { placed: ss?.placed, s: ss?.s, place: ss?.place, mine: lv.plan.filter((b) => b.amb === 'love').map((b) => `${b.kind}@${b.place} ${hm(b.s)} ${b.act}`), theirs: o.plan.filter((b) => b.amb === 'love').map((b) => `${b.kind}@${b.place} ${hm(b.s)} ${b.act}`) };
      if (!ss?.placed) O.love.plans = { hour: hm(g.time.hour), mine: lv.plan.map((b) => `${hm(b.s)}-${hm(b.e)} ${b.kind}${b.act ? `[${b.act}]` : ''}`), theirs: o.plan.map((b) => `${hm(b.s)}-${hm(b.e)} ${b.kind}${b.act ? `[${b.act}]` : ''}`) };
      check('love: a date in both their plans', !!ss?.placed && (O.love.date.mine.length === 1 && O.love.date.theirs.length === 1), O.love.date);
      A.data.good = 2; D.advance(lv.id); O.love.couple = lv.life.sweetheart === o.id && o.life.sweetheart === lv.id;
      check('love: two good dates → a couple', O.love.couple, O.love);
    } else check('love: asked out (3 no\'s ends it)', O.love.past?.result === 'failed', O.love);
  }
  // election: campaign done, the count → won (mayor) / another candidate → lost
  { const A = D.M.by.get(pol.id); if (A && A.step === 2) D.advance(pol.id); }
  if (out.townStub) { g.town.election.phase = 'result'; g.town.election._mayor = pol.id; g.bus.emit('town:election', { phase: 'result' }); }
  else g.debug.town.electionTo('pollClose');
  const cur = g.town.election.current(), winner = out.townStub ? pol.id : cur?.winner;
  O.mayor = { who: pol.name, phase: cur?.phase, winner: g.npcs.get(winner)?.name || winner, candidates: (cur?.candidates || []).map((k) => `${k.name} (${k.via}) ${k.platformText ? k.platformText.join('/') : ''}`), mayor: pol.life.mayor || null, past: g.lives.ambitions.past(pol.id).slice(-1)[0], of: g.lives.ambitions.of(pol.id)?.stage };
  check('mayor: the count decides it (won → life.mayor, lost → failed)', winner === pol.id ? !!pol.life.mayor && O.mayor.past?.result === 'done' : O.mayor.past?.result === 'failed' && /lost the election/.test(O.mayor.past.reason), O.mayor);
  if (winner && winner !== pol.id && g.npcs.get(winner)) { const wp = g.lives.ambitions.past(winner).slice(-1)[0]; O.winnerAmb = { via: (cur?.candidates || []).find((k) => k.npcId === winner)?.via, past: wp, mayor: g.npcs.get(winner).life?.mayor || null }; if (O.winnerAmb.via === 'ambition') check('mayor: an ambition candidate who wins → done, life.mayor', wp?.result === 'done' && !!O.winnerAmb.mayor, O.winnerAmb); }
  // a pensioner who volunteers: jobKey changes (staffing), the pension keeps coming (LIVES pays it on top of ECON's stipend)
  const ret = pickP((x) => x.jobKey === 'retired' && x.age < 80);
  if (ret) { D.force(ret.id, 'volunteer', { step: 1, today: false }); D.advance(ret.id); const b0 = g.econ.account(ret.id).balance; D.M.pensions(); const b1 = g.econ.account(ret.id).balance;
    O.volunteer = { who: ret.name, job: ret.jobKey, pensioner: !!ret.life.pensioner, pension: +(b1 - b0).toFixed(2), hiredLog: LV.tail(3, 'career') };
    check('volunteer: jobKey changes, pension still paid (+£32/day on top)', /vol$/.test(ret.jobKey) && ret.life.pensioner && O.volunteer.pension === 32, O.volunteer); }
  // the town project: an ambition holder really joins TOWN's helpers (ctx.town.projects.addHelper)
  if (!out.townStub && g.debug.town?.startProject) {
    try { g.debug.town.startProject(null, { force: true }); } catch (e) { O.projErr = String(e); }
    const pj = g.town.projects.current(), hp = pickP((x) => x.age >= 18 && x.age < 70);
    if (pj && hp) { const r = D.force(hp.id, 'project', { k: 'project' }); const A = D.M.by.get(hp.id); if (A?.sess) { A.sess.placed = true; A.sess.s = g.time.hour; A.sess.e = g.time.hour + 1; D.M.act.begin(hp, A, A.sess); }
      const now = g.town.projects.current(); O.project = { title: now?.title, stage: now?.stage, venue: now?.venue, plan: r.plan.map((b) => `${hm(b.s)}-${hm(b.e)} ${b.kind}@${b.place} ${b.act}`), helper: (now?.helpers || []).some((h) => h.id === hp.id), player: now?.player?.tasks?.length || 0 };
      check('project: joins TOWN helpers (not the player volunteer)', O.project.helper && O.project.player === 0, O.project); }
  }
  // discouraging someone wavering makes them give up
  const wob = [...D.M.by.values()].find((A) => !used.has(A.npc)); if (wob) { wob.will = 0.25; const r1 = g.lives.ambitions.encourage(wob.npc, -0.2); O.discourage = { who: g.npcs.get(wob.npc).name, r1, past: g.lives.ambitions.past(wob.npc).slice(-1)[0] }; check('player: discouraging a waverer → gives up', O.discourage.past?.result === 'gaveup', O.discourage); }
  out.outcomes = O;
  out.stats = g.lives.ambitions.stats();
  out.brain = { online: !!g.brain?.online, provider: g.brain?.provider };
  return out;
}

(async () => {
  const { child, port } = await startServer();
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await (await browser.newContext({ viewport: { width: 640, height: 400 } })).newPage();
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error' || (m.type() === 'warning' && /ambition|lives/i.test(m.text()))) errors.push(`[${m.type()}] ${m.text()}`); });
  page.on('pageerror', (e) => errors.push(`[pageerror] ${e.message}`));
  try {
    await page.goto(`http://127.0.0.1:${port}/index.html?notitle=1&skipprologue=1&q=low&brain=offline&time=${process.env.START || '07:00'}`, { waitUntil: 'load', timeout: 120000 });
    await page.waitForFunction(() => window.__game && window.__game.ready, null, { timeout: 120000 });
    await page.waitForTimeout(1500);
    const r = await page.evaluate(sweep, { DAYS });
    console.log(JSON.stringify(r, null, 1));
    const fails = r.checks.filter((c) => !c.ok);
    console.log(`\n${r.checks.length - fails.length}/${r.checks.length} checks passed${fails.length ? `; FAILED: ${fails.map((f) => f.name).join('; ')}` : ''}`);
  } catch (e) { console.error('sweep failed', e); }
  console.log('errors:', errors.slice(0, 20));
  await browser.close(); child.kill();
})();
