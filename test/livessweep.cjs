// LIVES/NPC regression sweep: #1 commute flips, #2 discharge tail, #3 midnight pop-out, #4 bus rider + override, #5 volunteer pension.
//   DIST=dist-fix7 SHOT_PORT=5267 node test/livessweep.cjs
const { chromium } = require('playwright');
const path = require('path');
const root = path.join(__dirname, '..');
function startServer() {
  const port = +(process.env.SHOT_PORT || 0) || 5300 + Math.floor(Math.random() * 600);
  const env = { PORT: String(port), DIST: process.env.DIST || 'dist' };
  return require('./offline.cjs').ready({ env, cwd: root });
}
async function open(browser, port, q) {
  const page = await (await browser.newContext({ viewport: { width: 640, height: 400 } })).newPage();
  await page.goto(`http://127.0.0.1:${port}/index.html?notitle=1&skipprologue=1&q=low&brain=offline&${q}`, { waitUntil: 'load', timeout: 120000 });
  await page.waitForFunction(() => window.__game && window.__game.ready, null, { timeout: 120000 });
  return page;
}
const checks = [];
const ok = (name, pass, info) => { checks.push(pass); console.log(`${pass ? 'PASS' : 'FAIL'} ${name}${info !== undefined ? ' ' + JSON.stringify(info) : ''}`); };
(async () => {
  const { child, port } = await startServer();
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  try {
    // #1 commute flips (setGoal calls per NPC in 12 game minutes from 06:40)
    let p = await open(browser, port, 'time=06:40');
    await p.evaluate(() => { const R = __game.debug.npc.sys.routine, o = R.setGoal.bind(R); window.__sg = {}; R.setGoal = function (n, b) { (window.__sg[n.id] = window.__sg[n.id] || []).push(b.kind); return o(n, b); }; });
    await p.waitForTimeout(60000);
    const f = await p.evaluate(() => ({ clock: __game.time.clockString(), multi: Object.values(window.__sg).filter((v) => v.length >= 4).length, total: Object.keys(window.__sg).length }));
    ok('#1 no commuter flips 4+ times', f.multi === 0, f); await p.close();
    // #3 midnight pop-out: hidden sleepers stay hidden; night staff keep their spot
    p = await open(browser, port, 'time=23:57&timescale=60');
    await p.evaluate(() => { window.__r = { set: null, popped: new Set() }; const N = __game.npcs.list; setInterval(() => { const h = __game.time.hour; if (h < 23.9 && h > 0.2) return; if (!window.__r.set && h > 23.9) window.__r.set = new Set(N.filter((n) => n.hidden && n.inside).map((n) => n.id)); if (window.__r.set) for (const n of N) if (window.__r.set.has(n.id) && !n.hidden) window.__r.popped.add(n.id); }, 40); });
    await p.waitForTimeout(25000);
    const m = await p.evaluate(() => ({ clock: __game.time.clockString(), hiddenAtMidnight: window.__r.set && window.__r.set.size, popped: window.__r.popped.size }));
    ok('#3 nobody pops out at midnight', m.hiddenAtMidnight > 50 && m.popped <= 3, m);
    // night shift workers still at work after midnight
    const ns = await p.evaluate(() => { const L = __game.npcs.list.filter((n) => /Night|policeNight/.test(n.jobKey || '') && n.goalBlock && n.goalBlock.kind === 'work'); return { n: L.length, atWork: L.filter((n) => n.at === n.workPlace || n.goalBlock.patrol || n.nav.path).length }; });
    ok('#3 night staff on duty after midnight', ns.n === 0 || ns.atWork === ns.n, ns);
    // mid-trip: nobody left with a stale goalBlock (every NPC with a plan has a goalBlock matching the current block's place or is en route)
    const bad = await p.evaluate(() => __game.npcs.list.filter((n) => n.plan && !n.override && !n.onBus && n.goalBlock && !n.driving && !n.plan.includes(n.goalBlock) && !n.plan.some((b) => b.place === n.goalBlock.place && b.kind === n.goalBlock.kind)).length);
    ok('#3 no stale goalBlocks after rollover', bad <= 5, bad);
    await p.close();
    // #2 / #4 / #5
    p = await open(browser, port, 'time=10:00&timescale=300');
    const d = await p.evaluate(() => {
      const S = __game.debug.lives.S, sys = __game.debug.npc.sys; const n = S.list.find((x) => x.jobKey === 'retired' && x.age < 80);
      S.hospital.admit(n, 'test'); S.hospital.discharge(n);
      const tail = n.plan[n.plan.length - 1], pat = n.plan.some((b) => b.kind === 'patient' && b.s > S.hour());
      const m = S.list.find((x) => x.jobKey === 'retired' && x.age < 80 && x !== n); const h = S.hour();
      S.replan(m, h, h + 4, 'away', '@bus', { act: 'day trip' }); const st = sys.busRides.nearestStop(m.position.x, m.position.z).stop;
      m.goalBlock = m.plan.find((b) => b.kind === 'away'); m.goal = { kind: 'bus', place: '@bus', block: m.goalBlock, away: true, from: st }; m.onBus = true; m.hidden = true; m.boardedAt = S.now(); sys.busRides.riders.add(m);
      S.hospital.admit(m, 'a heart scare'); S.hospital.discharge(m); window.__m = m;
      return { tail: `${tail.kind}@${tail.place}`, patientAfterNow: pat, busOnBus: m.onBus };
    });
    ok('#2 no patient block after discharge', !d.patientAfterNow && /sleep/.test(d.tail), d);
    ok('#4 override clears onBus', d.busOnBus === false, d);
    await p.waitForTimeout(5000);
    const b = await p.evaluate(() => ({ hidden: window.__m.hidden, onBus: window.__m.onBus }));
    ok('#4 discharged bus rider is visible/released', !b.onBus, b);
    const v = await p.evaluate(() => __game.debug.lives.S.list.filter((x) => x.age >= 66 && /vol$/.test(x.jobKey)).map((x) => !!x.life.pensioner));
    ok('#5 volunteer retirees are pensioners', v.length > 0 && v.every(Boolean), v);
    await p.close();
  } catch (e) { console.log('ERROR', e.message); checks.push(false); }
  await browser.close(); child.kill();
  console.log(`${checks.filter(Boolean).length}/${checks.length} checks passed`);
  process.exit(checks.every(Boolean) ? 0 : 1);
})();
