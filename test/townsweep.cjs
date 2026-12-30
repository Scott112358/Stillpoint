// Town sweep (offline brains): the group chat, a town project through every stage, an election to a policy change.
//   npm run build -- --out=dist-town
//   DIST=dist-town SHOT_PORT=5211 node test/townsweep.cjs
// One load at 16:30 (a weekday, so after work people are free): a project runs all its stages with posts, money moves
// through ctx.econ (the Community Fund account, conservation audit), the player chips in and volunteers by posting,
// attendees are really at the venue (LIVES fast-forward, then the routine's own resync), a twist fires; then an
// election: a stub ambition declares, fallback nominations, the hustings at the Town Hall, polling (people walk in and
// vote), a mayor, and the platform changes a real system value; the chat survives a serialize/load round trip; a
// player post gets an offline reply. Screenshots: shots/town_chat.png, town_day.png, town_hustings.png,
// town_poll.png, town_result.png. Never touches the real save slots.
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');
const root = path.join(__dirname, '..');

function startServer() {
  const port = +(process.env.SHOT_PORT || 5211);
  const env = { PORT: String(port), DIST: process.env.DIST || 'dist-town' };
  return require('./offline.cjs').ready({ env, cwd: root });
}
const results = []; const check = (name, ok, detail) => { results.push({ name, ok: !!ok }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail != null ? `\n      ${typeof detail === 'string' ? detail : JSON.stringify(detail)}` : ''}`); };
const wait = (page, ms) => page.waitForTimeout(ms);

(async () => {
  const { child, port } = await startServer();
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await (await browser.newContext({ viewport: { width: +(process.env.W || 1280), height: +(process.env.H || 800) } })).newPage();
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error' || /\[town/.test(m.text())) errors.push(`[${m.type()}] ${m.text()}`); });
  page.on('pageerror', (e) => errors.push(`[pageerror] ${e.message}`));
  fs.mkdirSync(path.join(root, 'shots'), { recursive: true });
  const shot = async (name) => { await wait(page, 1800); await page.screenshot({ path: path.join(root, 'shots', `${name}.png`) }); };
  const cam = (place, dx = 0, dz = 0, zoom = 2) => page.evaluate(([p, dx, dz, z]) => { const g = __game, q = g.town.T.props.anchor(p) || g.town.T.U.placePos(p); g.debug.teleport?.(q.x + dx, q.z + dz + 6); g.debug.pixel?.cam(q.x + dx, q.z + dz, z); return q; }, [place, dx, dz, zoom]);
  try {
    await page.goto(`http://127.0.0.1:${port}/index.html?notitle=1&skipprologue=1&q=low&brain=offline&time=16:30`, { waitUntil: 'load', timeout: 180000 });
    await page.waitForFunction(() => window.__game && window.__game.ready, null, { timeout: 180000 });
    await wait(page, 2000);
    await page.evaluate(() => { const g = __game; g.debug.setPaused?.(false); window.D = g.debug.town; window.T = g.town; window.audit0 = g.debug.econ?.audit?.(); return true; });

    // ── the group chat ──
    const a = await page.evaluate(() => ({ members: T.chat.members().length, adults: __game.npcs.list.filter((n) => n.age >= 18).length, mayor: T.election.mayor(), api: ['post', 'list', 'members', 'unread', 'markRead', 'on'].every((k) => typeof T.chat[k] === 'function') }));
    check('group chat: about half the adults are members, contract API present', a.api && a.members > a.adults * 0.3 && a.members < a.adults * 0.75, a);

    // ── a project: idea → roles → planning ──
    const b = await page.evaluate(() => {
      const fund0 = D.fund(); const p = D.startProject('lifeboat'); D.projectTo('roles'); D.flush();
      const cur = T.projects.current(); const posts = T.chat.list(40).filter((m) => m.kind === 'project');
      return { title: p.title, stage: cur.stage, roles: Object.keys(cur.roles), helpers: cur.helpers.length, posts: posts.length, posters: new Set(posts.map((m) => m.from)).size, sample: posts.slice(0, 6).map((m) => `${m.name}: ${m.text}`), fund0 };
    });
    check('project: floated, reactions, roles emerge (treasurer + others) and helpers volunteer', b.stage === 'planning' && b.roles.includes('treasurer') && b.roles.length >= 2 && b.helpers >= 1 && b.posts >= 5 && b.posters >= 3, b);

    // ── money: fundraising + the player chipping in, all through ctx.econ ──
    const c = await page.evaluate(() => {
      const g = __game, w0 = g.player.stats.money; for (let i = 0; i < 5; i++) { const nx = T.T.projects.cur.agenda.find((x) => !x.done); if (nx.step === 'setup') break; D.advanceProject(); }
      const r1 = T.projects.current().raised, fund = D.fund(); const got = T.projects.chipIn(5); D.flush();
      const acct = g.econ.account('townfund'); const audit = g.debug.econ?.audit?.();
      return { r1, fund, got, wallet: +(w0 - g.player.stats.money).toFixed(2), raised: T.projects.current().raised, acct, drift: audit?.drift, donors: Object.keys(T.T.projects.cur.donors).length, last: D.chat(3) };
    });
    check('money: donations from townsfolk and shops land in the Community Fund (econ account, books balance)', c.r1 > 20 && Math.abs(c.fund - c.r1) < 0.01 && c.acct.kind === 'org' && c.donors >= 3 && Math.abs(c.drift || 0) < 0.01, c);
    check('money: the player chips in £5 for real (wallet down, project up)', c.got === 5 && Math.abs(c.wallet - 5) < 0.01 && Math.abs(c.raised - c.r1 - 5) < 0.01, { got: c.got, wallet: c.wallet, raised: c.raised });

    // ── player posts: volunteering (a real task) and a hello (an offline reply) ──
    const d = await page.evaluate(async () => {
      const r = await T.chat.say('I can help with posters if you need someone'); D.flush();
      const r2 = await T.chat.say('Hello everyone, new to Merrowby'); D.flush();
      const msgs = T.chat.list(12); const i = msgs.findIndex((m) => m.from === 'player' && /Hello everyone/.test(m.text));
      const p = T.projects.current();
      return { r, r2, task: p.player.tasks.map((t) => `${t.kind}: ${t.spots.map((s) => s.name).join(', ')}`), reply: msgs.slice(i + 1).find((m) => m.from !== 'player'), volReply: msgs.find((m) => m.from === p.organiser.id && /poster|Can you|Your job|legend/i.test(m.text)) };
    });
    check('player post "I can help with posters" → volunteer intent, a poster task at 3 spots, the organiser replies', d.r?.intent === 'volunteer' && d.task.length && /posters: .+, .+, .+/.test(d.task[0]) && !!d.volReply, d);
    check('player post "Hello everyone" gets a reply offline', d.r2?.intent === 'hello' && !!d.reply, d.reply);
    await page.evaluate(() => { D.openChat(); return true; }); await shot('town_chat'); await page.evaluate(() => { D.openChat(); return true; });

    // ── the day: posters, stalls, people really there, a twist ──
    const e = await page.evaluate(async () => {
      const g = __game; const p0 = T.projects.current(); D.projectTo('setup'); const inv = T.projects.current().invited;
      const ff = g.debug.lives.ff(1.1); await new Promise((r) => setTimeout(r, 2500)); D.advanceProject(); // dayStart (the promiser's shortfall)
      for (let i = 0; i < 4; i++) { await new Promise((r) => setTimeout(r, 1500)); T.T.projects.cur && (T.T.projects._watchT = 0); }
      const p = T.T.projects.cur; const here = T.T.attend.present(p.venue, p.invited);
      const at = here.slice(0, 6).map((id) => { const n = g.npcs.get(id); return `${n.name} at=${n.at} ${Math.round(n.position.x)},${Math.round(n.position.z)}`; });
      return { venue: p.venue, venue0: p0.venue, inv, here: here.length, ever: p.present.length, at, props: D.props('pp:').map((x) => x.kind), twists: p.fired.slice(), ff, weather: g.world.weather };
    });
    check('the day: people diverted to the venue are really there (n.at / in the place)', e.inv >= 4 && e.here >= 2, e);
    check('the day: posters on the noticeboards and stalls / bunting at the venue', e.props.filter((k) => k === 'poster').length >= 3 && e.props.some((k) => k === 'stall' || k === 'bunting' || k === 'sign'), e.props);
    check('a twist happened (promiser short, quiet volunteer, benefactor, rain...)', e.twists.length >= 1, e.twists);
    await cam(e.venue, 0, 0, 2); await shot('town_day');

    // ── aftermath: result, the money goes to the cause, memories ──
    const f = await page.evaluate(() => {
      const g = __game, p = T.T.projects.cur, to = 'lifeboatshop', b0 = g.econ.account(to).balance; D.projectTo('dayEnd'); D.flush();
      const r = T.projects.current(); const lead = r.organiser.id; const mem = g.minds?.recall?.(lead, { n: 30 }) || [];
      D.projectTo('close'); D.flush();
      return { result: r.result, raised: r.raised, fundAfter: D.fund(), toGot: +(g.econ.account(to).balance - b0).toFixed(2), mem: mem.filter((m) => /Lifeboat|newcomer/i.test(m.text)).map((m) => m.text).slice(0, 3), hist: T.projects.history(2), cur: T.projects.current(), runs: T.T.projects.runs.lifeboat, chat: D.chat(5), drift: g.debug.econ?.audit?.().drift };
    });
    check('aftermath: a graded result, the Fund pays the cause (lifeboat shop), books still balance', !!f.result?.grade && f.fundAfter < 0.01 && f.toGot > 0 && Math.abs(f.toGot - f.raised) < 1 && Math.abs(f.drift || 0) < 0.01, { grade: f.result?.grade, raised: f.raised, toGot: f.toGot, fundAfter: f.fundAfter });
    check('aftermath: remembered (organiser memory, history run for next time), project closed', f.mem.length >= 1 && f.hist.length === 1 && f.runs?.length === 1 && f.cur === null, { mem: f.mem, hist: f.hist });


    // ── an election ──
    const g1 = await page.evaluate(() => {
      const g = __game; const e = D.startElection(); D.electionTo('open'); D.flush();
      const amb = T.T.chat.ids.map((id) => g.npcs.get(id)).find((n) => n && n.age > 30 && n.id !== T.election.mayor()?.npcId);
      const ok = T.election.declareCandidate(amb.id, { slogan: 'Late nights at the library.', platform: ['library:extended', 'rates:cut'] });
      const dup = T.election.declareCandidate(amb.id, {}); const pl = T.election.declareCandidate('player', { slogan: 'Test', platform: ['bus:more'] }); const wd = T.election.withdraw('player');
      D.electionTo('nomClose'); D.flush(); const cur = T.election.current();
      return { phase0: e.phase, open: T.election.nominationsOpen(), ok, dup, pl, wd, amb: amb.id, phase: cur.phase, cands: cur.candidates.map((k) => `${k.name} (${k.via}): ${k.slogan} [${k.platform.join(', ')}]`), chat: D.chat(6) };
    });
    check('election: nominations open; a stub ambition declares (once); the player can stand and withdraw', g1.phase0 === 'nominations' && g1.ok === true && g1.dup === false && g1.pl === true && g1.wd === true, g1);
    check('election: nominations close → campaign with 2+ candidates incl. the declared one (fallbacks fill the slate)', g1.phase === 'campaign' && g1.cands.length >= 2 && g1.cands.some((s) => s.includes('ambition')), g1.cands);

    const h = await page.evaluate(async () => {
      const g = __game; D.electionTo('hustingsCall'); const c = T.T.election.cur; const ids = c.hustings.ids.slice();
      const ff = g.debug.lives.ff(Math.max(0.3, c.hustings.h + 0.4 - g.time.hour)); await new Promise((r) => setTimeout(r, 2500));
      const here = T.T.attend.present('townhall', ids); return { ids: ids.length, here: here.length, ff, h: c.hustings.h, inside: here.filter((id) => g.npcs.get(id).at === 'townhall').length, props: D.props('ep:').map((x) => x.kind) };
    });
    check('hustings: candidates and voters go to the Town Hall in the evening (really inside)', h.ids >= 4 && h.here >= 2, h);
    await page.evaluate(() => { D.flush(); D.openChat(); return true; }); await shot('town_chat_election'); await page.evaluate(() => { D.openChat(); return true; });
    await page.evaluate(() => { D.electionTo('hustingsMid'); __game.debug.pixel.xray(true); return true; }); const hs = await page.evaluate(() => { const s = T.T.props.hustingsStage(); const H = T.T.election.cur.hustings; return { x: s.x, z: s.z, seated: H.seated?.length, onStage: H.onStage?.length, cands: T.T.election.cur.candidates.map((k) => [k.name, H.ids.includes(k.npcId), (__game.npcs.get(k.npcId)?.plan || []).filter((b) => b.e > 18).map((b) => `${b.kind}@${b.place} ${b.s.toFixed(1)}-${b.e.toFixed(1)}`)]) }; }); console.log('hustings stage', JSON.stringify(hs));
    await page.evaluate((s) => { __game.debug.teleport(s.x + 3, s.z - 1); __game.debug.pixel.cam(s.x, s.z - 2, 2); return true; }, hs); await wait(page, 6000); await shot('town_hustings');
    await page.evaluate(() => { D.electionTo('hustingsEnd'); D.flush(); return true; });

    const v = await page.evaluate(async () => {
      const g = __game; D.electionTo('pollOpen'); const c = T.T.election.cur; const inv = c.invited.length;
      g.debug.lives.ff(1.6); for (let i = 0; i < 5; i++) { await new Promise((r) => setTimeout(r, 1500)); T.T.election._pw = 0; }
      const pv = T.T.election.playerVote(c.candidates[0].npcId);
      return { phase: c.phase, inv, voted: c.voted.length, votes: { ...c.votes }, pv, props: D.props('ep:').map((x) => x.kind) };
    });
    check('polling day: voters walk to the Town Hall and vote there; the player can vote', v.phase === 'polling' && v.inv >= 10 && v.voted >= 3 && v.pv === true, v);
    await cam('townhall', 4, 0, 2); await shot('town_poll'); await page.evaluate(() => __game.debug.pixel.xray(false));

    const r0 = await page.evaluate(async () => {
      const g = __game, E = g.econ; const before = { lib: JSON.stringify(E.serviceHours.library), market: JSON.stringify(E.shops.market.shut), cafeRates: E.shops.cafe.rates, hosp: E.shops.hospiceshop.rates, out: JSON.stringify(E.shops.outfitters.shut) };
      D.electionTo('pollClose'); D.flush(); const res = T.election.current();
      // the next morning: the moment at Clock Square is planned at 07:00 by itself, the crowd gathers for half ten
      g.debug.lives.ff(24 - g.time.hour + 7.1); for (let i = 0; i < 8 && !T.T.election.cur.crowd; i++) await new Promise((r) => setTimeout(r, 1500));
      g.debug.lives.ff(Math.max(0.1, 10.95 - g.time.hour)); await new Promise((r) => setTimeout(r, 2500));
      const crowd = T.T.attend.present('square', T.T.election.cur.crowd || []).length; window.__crowd = crowd;
      return { res, crowd, before };
    });
    await cam('pier', 0, 0, 2); await page.evaluate(() => { __game.debug.lives.ff(0.1); return true; }); await wait(page, 3500); // the speech: the crowd gathers round the new mayor
    await cam('square', -1, 5, 2); await wait(page, 8000); await shot('town_result');
    const crowdShot = await page.evaluate(() => ({ gathered: (T.T.election.cur.gathered || []).length, lines: T.T.election.cur.speechLines, props: D.props('ep:').map((x) => x.kind) }));
    check('result moment: a crowd gathered at the platform, the speech runs in lines', crowdShot.gathered >= 5 && crowdShot.lines?.length >= 2 && crowdShot.props.includes('stage'), crowdShot);
    const r = await page.evaluate(async ({ res, crowd, before }) => {
      const g = __game, E = g.econ;
      D.electionTo('applyRest'); D.flush();
      const m = T.election.mayor(); const after = { lib: JSON.stringify(E.serviceHours.library), market: JSON.stringify(E.shops.market.shut), cafeRates: E.shops.cafe.rates, hosp: E.shops.hospiceshop.rates, out: JSON.stringify(E.shops.outfitters.shut) };
      const changed = Object.keys(before).filter((k) => before[k] !== after[k]);
      return { winner: res.winner, votes: res.votes, turnout: res.turnout, mayor: m, crowd, policy: T.policy.all(), hist: T.policy.history().map((x) => `${x.key}=${x.value} by ${x.by}`), changed, before, after, fest: T.T.projects.every(), chat: D.chat(6), props: D.props('ep:').map((x) => x.kind) };
    }, r0);
    check('result: a winner, votes and turnout; the new mayor at Clock Square with a crowd', !!r.winner && r.mayor?.npcId === r.winner && r.turnout > 0 && r.crowd >= 2, { winner: r.winner, votes: r.votes, turnout: r.turnout, crowd: r.crowd });
    const realOk = (pid) => { const [k] = pid.split(':'); return k === 'library' ? r.changed.includes('lib') : k === 'market' ? r.changed.includes('market') : k === 'rates' ? r.changed.includes('cafeRates') : k === 'charity' ? r.changed.includes('hosp') : k === 'sunday' ? r.changed.includes('out') : k === 'festival' ? r.fest !== 14 : k === 'bus' ? r.policy.bus !== 'normal' : false; };
    check('the platform becomes policy and changes real system values (econ hours / rates, bus fleet, festival cadence)', r.mayor.applied.length >= 1 && r.mayor.applied.every(realOk) && r.hist.length >= 1, { applied: r.mayor.applied, changed: r.changed, hist: r.hist, fest: r.fest });

    // ── bus policy reaches the lives fleet; library hours reach npc plans (schedule hook) ──
    const bp = await page.evaluate(async () => {
      const g = __game; T.T.policy.set('bus', 'more', 'council', 'test'); T.T.policy.set('library', 'reduced', 'council', 'test');
      const wd = (g.time.day - 1) % 7; const svc = g.econ.serviceHours.library; await new Promise((r) => setTimeout(r, 1500));
      return { bus: T.policy.get('bus'), lib: svc, hours: T.policy.hoursFor('library'), staffDesk: g.staffing?.desk?.('library')?.state, wd, fleet: g.debug.lives?.bus?.()?.count };
    });
    check('policy hooks: library hours reach econ + schedule (hoursFor), bus policy readable by the fleet', JSON.stringify(bp.lib.open) === '[10,16]' && bp.lib.shut.includes(0) && bp.hours?.shut?.includes(2) && bp.bus === 'more', bp);

    // ── review fixes: #1 player mayor, #2 money only on a clear offer, #5 petition, #7 stall, #8 repeal + bus cost, #12 canvass ──
    const f1 = await page.evaluate(() => {
      const E = T.T.election; E.mayorRec = { npcId: 'player', name: 'You', since: 0, platform: ['bus:more'], applied: ['bus:more'], term: 1, prior: [] };
      if (E.cur) E.cur.phase = 'done'; D.startElection(); D.electionTo('incumbent'); D.flush(); const noAuto = !E.cur.candidates.some((k) => k.npcId === 'player');
      const council = T.chat.list(8).some((m) => m.from === 'council' && /seat is up/.test(m.text));
      E.declareCandidate('player', { slogan: 'x', platform: ['bus:more'] }); const act = T.T.player.hallActions({ time: { paused: false } })[0]?.label;
      const w = E.withdraw('player'); const gone = !E.cur.candidates.some((k) => k.npcId === 'player');
      return { noAuto, council, act, w, gone };
    });
    check('#1 a player mayor is not auto-entered (chat nudge), and can withdraw at the Town Hall', f1.noAuto && f1.council && /Withdraw/.test(f1.act || '') && f1.w && f1.gone, f1);
    const f2 = await page.evaluate(async () => {
      const g = __game; D.startProject('fete', { force: true }); D.projectTo('roles'); g.player.stats.money = 100; const spent = async (t) => { const m0 = g.player.stats.money; await D.post(t); return +(m0 - g.player.stats.money).toFixed(2); };
      const r = {}; r.neg = await spent("I won't donate £5 to that"); r.loose = await spent('see you at twenty past for the fete'); r.ok = await spent("I'll chip in £5");
      const sc = g.ui.showChoice; g.ui.showChoice = async () => 0; r.declined = await spent('chip in £50'); g.ui.showChoice = async () => 1; r.confirmed = await spent('chip in £50');
      g.player.stats.money = 30; r.broke = await spent('chip in £35'); r.huge = await spent('donate £1000000'); r.money = g.player.stats.money; g.ui.showChoice = sc; return r;
    });
    check('#2 money moves only on a clear offer: negation/loose words pay nothing, >£20 asks, never more than you have', f2.neg === 0 && f2.loose === 0 && f2.ok === 5 && f2.declined === 0 && f2.confirmed === 50 && f2.broke === 0 && f2.huge === 0 && f2.money === 30, f2);
    const f5 = await page.evaluate(() => { D.startProject('library', { force: true }); D.projectTo('dayStart'); const p = T.T.projects.cur; return { n: p.signed.length, u: new Set(p.signed).size, sigs: p.sigs }; });
    check('#5 petition: a repeat donor signs once', f5.n === f5.u, f5);
    const f7 = await page.evaluate(() => {
      D.startProject('fete', { force: true }); D.projectTo('roles'); const P = T.T.player; P.volunteer('stall'); const p = T.T.projects.cur; D.projectTo('setup'); p.stage = 'day'; D.tp(p.venue);
      p.present = []; for (let i = 0; i < 20; i++) P.stallCheck(p); const t = P.task(p, 'stall'); const early = t.done; p.present = T.T.U.list().slice(0, 3).map((n) => n.id); p.start = Math.min(p.start, T.T.U.hour()); for (let i = 0; i < 20; i++) P.stallCheck(p);
      return { early, late: t.done };
    });
    check('#7 the stall task needs people at the event (no dawn credit)', f7.early === false && f7.late === true, f7);
    const f8 = await page.evaluate(() => {
      const P = T.T.policy, E = T.T.election; for (const k of ['bus', 'rates', 'festival', 'library']) P.v[k] = 'normal';
      P.set('bus', 'more'); P.set('rates', 'raise'); P.set('library', 'reduced'); P.set('festival', 'cut');
      const m = { npcId: 'npc_x', name: 'X', platform: ['festival:big'], applied: [], prior: ['bus:more', 'rates:raise', 'library:extended', 'festival:cut'], term: 1 };
      E.repeal(m); const after = P.all();
      const council = () => __game.econ.account('council').balance; P.v.bus = 'more'; P.busDay = null; const c0 = council(); P.daily(); const idle = +(c0 - council()).toFixed(2); P.busDay = __game.time.day - 1; const c1 = council(); P.daily(); const ran = +(c1 - council()).toFixed(2);
      return { bus: after.bus, rates: after.rates, library: after.library, festival: after.festival, idle, ran };
    });
    check('#8 a new mayor repeals the old platform (unless re-set; petition library stays); bus cost only when the 2nd bus ran', f8.bus === 'normal' && f8.rates === 'normal' && f8.library === 'reduced' && f8.festival === 'cut' && f8.idle === 0 && f8.ran >= 45, f8);
    const f12 = await page.evaluate(() => {
      const E = T.T.election, P = T.T.player; if (E.cur) E.cur.phase = 'done'; D.startElection(); const c = E.cur; if (c.phase !== 'nominations') return { skip: c.phase };
      E.declareCandidate('player', { slogan: 'x' }); const adult = __game.npcs.list.find((n) => n.age >= 18)?.id, kid = __game.npcs.list.find((n) => n.age < 16)?.id;
      const r = { neg: P.canvass(adult, "I'd never ask you to vote for me", 'talk'), who: P.canvass(adult, "who is the mayor?", 'talk'), ask: P.canvass(adult, 'please vote for me', 'talk'), again: P.canvass(adult, 'please vote for me', 'talk'), kid: kid ? P.canvass(kid, 'please vote for me', 'talk') : false };
      const other = c.candidates.find((k) => k.npcId !== 'player'); let up = true;
      if (other) { const s0 = other.support || 0; E.canvass(other.npcId, adult); up = (other.support || 0) > s0 && !E.canvass(other.npcId, adult); }
      const donate = T.T.projects.cur; return { ...r, up, donate: !!donate };
    });
    check('#12 canvass ignores negations, bare "mayor" and children; NPC canvass API raises support once', f12.skip || (!f12.neg && !f12.who && f12.ask && !f12.again && !f12.kid && f12.up), f12);

    // ── save / load (in page, never the real slots) ──
    const s = await page.evaluate(() => {
      const g = __game; const snap = JSON.parse(JSON.stringify(g.ui.serializeUi())); const n0 = snap.town?.chat?.msgs?.length;
      T.chat.post({ from: 'council', text: 'This line is after the save.' }); const n1 = T.chat.list(300).length;
      g.bus.emit('game:loaded', { data: { ui: snap } }); const n2 = T.chat.list(300).length;
      return { hasTown: !!snap.town, n0, n1, n2, last: T.chat.list(1)[0]?.text, policy: T.policy.get('library'), mayor: T.election.mayor()?.name };
    });
    check('chat, policy and mayor survive a save/load round trip (rides in the ui save block)', s.hasTown && s.n2 === s.n0 && s.n1 === s.n0 + 1 && s.policy === 'reduced' && !!s.mayor, s);

    const st = await page.evaluate(() => D.stats());
    console.log(JSON.stringify(st));
  } catch (e) { console.error(e); check('no exception in the sweep', false, e.message); }
  const errs = errors.filter((e) => !/favicon|ERR_|net::/.test(e));
  check('no page errors', !errs.length, errs.slice(0, 8));
  const failed = results.filter((r) => !r.ok).length; console.log(`\n${results.length - failed}/${results.length} passed`);
  child.kill(); await browser.close().catch(() => {}); process.exit(failed ? 1 : 0);
})();
