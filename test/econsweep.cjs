// Econ review sweep: node test/econsweep.cjs   (DIST=dist-fix6 SHOT_PORT=5266)
// Checks: #1 load replaces charity stock, #2 re-wearing refused, #3 stale trips expire, #5 half-hour closing, audit drift 0.
const { chromium } = require('playwright'); const path = require('path');
const root = path.join(__dirname, '..'), port = +(process.env.SHOT_PORT || 5266);
(async () => {
  const { child } = await require('./offline.cjs').ready({ env: { PORT: String(port), DIST: process.env.DIST || 'dist' }, cwd: root });
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await (await b.newContext({ viewport: { width: 960, height: 600 } })).newPage();
  const url = `http://127.0.0.1:${port}/index.html?notitle=1&skipprologue=1&q=low&brain=offline`;
  const ready = async () => { await page.goto(url, { waitUntil: 'load', timeout: 120000 }); await page.waitForFunction(() => window.__game && window.__game.ready, null, { timeout: 120000 }); await page.waitForTimeout(1500); };
  const res = []; const ok = (n, c, x) => { res.push([n, !!c, x]); console.log(c ? 'PASS' : 'FAIL', n, x === undefined ? '' : JSON.stringify(x)); };
  await ready();
  const a = await page.evaluate(() => { const e = __game.econ, id = e.charityRail('hospiceshop')[0].id; e.buy('player', 'hospiceshop', id, 1, { paused: true }); const gone = !e.charityRail('hospiceshop').some((x) => x.id === id); localStorage.s = JSON.stringify(e.serialize()); localStorage.id = id; return { gone }; });
  ok('#1 sold line gone before save', a.gone);
  await ready();
  const c1 = await page.evaluate(() => { const e = __game.econ; e.load(JSON.parse(localStorage.s)); return { back: e.charityRail('hospiceshop').some((x) => x.id === localStorage.id) }; });
  ok('#1 sold line stays gone after load', !c1.back);
  const w = await page.evaluate(() => { const p = __game.player, id = 'cl.woolcoat.9c1a2c'; p.inventory.add({ id, name: 'Red coat', icon: '', desc: '', wear: { sub: 'coat', style: 'long', color: '#9c1a2c' } }, 1); const r = p.wearItem(id); return { r, n: p.inventory.count(id) }; });
  ok('#2 re-wear refused, spare kept', w.r.ok === false && w.n === 1, w);
  const t = await page.evaluate(() => { const C = __game.debug.shops.C, ws = __game.time.worldSeconds; C.trips.set('x1', { place: 'boutique', kind: 'clothes', day: 1, t: ws }); C.trips.set('x2', { place: 'boutique', kind: 'clothes', day: 1, t: ws - 20000 }); return { fresh: C.onTrip('x1'), stale: C.onTrip('x2'), gone: !C.trips.has('x2') }; });
  ok('#3 stale trip expires, fresh stays', t.fresh && !t.stale && t.gone, t);
  const k = await page.evaluate(() => { const E = __game.debug.shops.C.E, S = E.supply, s = S.shop('pub'), it = s.items.get('sandwich'); it.stock = 5; E.syncClock(); S.closeDue(23); const at23 = it.stock; S.closeDue(0); return { at23, at0: it.stock }; });
  ok('#5 pub not binned at 23:00, binned at 00:00', k.at23 === 5 && k.at0 === 0, k);
  const g = await page.evaluate(() => { const e = __game.econ; return { gym: e.shopItems('gym').some((i) => i.id === 'gym_pass') }; });
  ok('#4 gym pass hidden', !g.gym);
  const s6 = await page.evaluate(() => { const e = __game.econ; __game.player.addMoney(20); const d0 = e.monitor().takings.pl; const E = __game.debug.shops.C.E; E.player.forced = { fame: 0.9, warmth: 0.9 }; E.ctx.time.paused = false; const r = e.buy('player', 'cafe', 'tea', 1, { paused: false }); return { ok: r.ok, comp: r.comp, price: r.price, d0, d1: e.monitor().takings.pl }; });
  ok('#6 comp not counted as takings', s6.ok && (!s6.comp || s6.d1 === s6.d0), s6);
  const d = await page.evaluate(() => { const x = __game.debug.econ; x.simulate(5); return x.audit(); });
  ok('audit drift 0 after simulate', d.drift === 0, d);
  await b.close(); child.kill();
  process.exit(res.every((r) => r[1]) ? 0 : 1);
})();
