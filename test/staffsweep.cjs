// Staffing sweep: every staffed place at several times of day over a few game days.
// Reports per place: in hours?, open?, staff physically at the till, and the prompt offered.
// Flags "buy offered with nobody at the till" and "open but unstaffed".
//
//   DIST=dist-stf SHOT_PORT=5194 node test/staffsweep.cjs [days=3] [mode=ff|live]   (live: TS=time scale, STEP=game s between samples, START=HH:MM; days may be fractional)
// ff:   fast-forwards (lives debug ff) to 08:00, 11:00, 14:00, 17:30, 20:00 each day, lets people settle
//       for a few real seconds, then samples.
// live: runs the world at a high time scale and samples every 20 game minutes (people really walk).
const { chromium } = require('playwright');
const path = require('path');

const DAYS = +(process.argv[2] || 3), MODE = process.argv[3] || 'ff';
const root = path.join(__dirname, '..');
const PLACES = ['bakery', 'cafe', 'cornershop', 'market', 'pub', 'chippy', 'newsagent', 'gym', 'vet', 'library', 'bank', 'townhall', 'supermarket', 'boutique', 'outfitters', 'hospiceshop', 'lifeboatshop'];

function startServer() {
  const port = +(process.env.SHOT_PORT || 0) || 5300 + Math.floor(Math.random() * 600);
  const env = { PORT: String(port), DIST: process.env.DIST || 'dist' };
  return require('./offline.cjs').ready({ env, cwd: root });
}

// runs in the page
async function sweep({ PLACES, DAYS, MODE, TS, STEP }) {
  const g = window.__game, D = g.debug.lives;
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const tillOf = (p) => g.world?.interiors?.[p]?.till || g.world?.interiors?.[p]?.desk || null;
  const counterSpots = (p) => (g.world?.interiors?.[p]?.spots || []).filter((s) => s.kind === 'counter');
  const shopOpen = (p) => { const d = g.econ?.shops?.[p]; if (!d?.open) return null; const h = g.time.hour, wd = (g.time.day - 1) % 7; return !(d.shut || []).includes(wd) && h >= d.open[0] && h < d.open[1]; };
  const sample = () => {
    const out = [];
    for (const p of PLACES) {
      const svc = g.lives?.service?.(p) || null;
      const tl = tillOf(p);
      const inHours = shopOpen(p) ?? svc?.inHours ?? null;
      // independent physical check: a worker of this place, visible, within 1.5 m of a counter spot (world spots, or their own spot beside one)
      const near = (n) => counterSpots(p).some((s) => Math.hypot(n.position.x - s.x, n.position.z - s.z) < 1.5) || (n.spot?.kind === 'counter' && n.spot.place === p && Math.hypot(n.position.x - n.spot.x, n.position.z - n.spot.z) < 1.5);
      const atTill = g.npcs.list.filter((n) => n.workPlace === p && !n.hidden && n.goalBlock?.kind === 'work' && near(n)).map((n) => n.first);
      const hiddenStaff = g.npcs.list.filter((n) => n.workPlace === p && n.hidden && n.at === p && n.goalBlock?.kind === 'work').length;
      let prompt = null;
      const it = g.interact?.items?.get?.(`shop_${p}`) || g.interact?.items?.get?.(`desk_${p}`);
      if (it) { try { prompt = (it.actions(g) || []).map((a) => a.label).join(' | '); } catch (e) { prompt = `ERR ${e.message}`; } }
      const desk = g.staffing?.desk?.(p) || null;
      out.push({ day: g.time.day, wd: g.time.weekday, t: g.time.hour.toFixed(2), p, inHours, open: svc ? svc.open : null, rostered: svc ? svc.staffed : null, reason: svc?.reason || '', atTill: atTill.length, who: atTill.join(','), hiddenStaff, desk: desk?.state || null, prompt });
    }
    return out;
  };
  const rows = [];
  if (MODE === 'ff') {
    const TIMES = [8, 11, 14, 17.5, 20];
    for (let d = 0; d < DAYS; d++) for (const T of TIMES) {
      let dh = T - g.time.hour; if (dh <= 0.01) dh += 24;
      g.debug.setPaused?.(false); D.ff(dh);
      g.debug.npc.setTime(g.time.hour); // tell npc the jump is handled (no second planAll)
      await wait(3000);
      rows.push(...sample());
    }
  } else {
    g.debug.setPaused?.(false); const t0 = g.time.worldSeconds; g.time.timeScale = TS; let next = g.time.worldSeconds;
    while (g.time.worldSeconds < t0 + DAYS * 86400) {
      if (g.time.worldSeconds >= next) { rows.push(...sample()); next += STEP; }
      await wait(100);
    }
    g.time.timeScale = 20;
  }
  return rows;
}

(async () => {
  const { child, port } = await startServer();
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await (await browser.newContext({ viewport: { width: +(process.env.W || 640), height: +(process.env.H || 400) } })).newPage();
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errors.push(`[${m.type()}] ${m.text()}`); });
  page.on('pageerror', (e) => errors.push(`[pageerror] ${e.message}`));
  await page.goto(`http://127.0.0.1:${port}/index.html?notitle=1&skipprologue=1&q=low&time=${process.env.START || '07:00'}`, { waitUntil: 'load', timeout: 120000 });
  await page.waitForFunction(() => window.__game && window.__game.ready, null, { timeout: 120000 });
  await page.waitForTimeout(2000);
  const rows = await page.evaluate(sweep, { PLACES, DAYS, MODE, TS: +(process.env.TS || 240), STEP: +(process.env.STEP || 1200) });
  let buyNoStaff = 0, openSamples = 0, openUnstaffed = 0, closedInHours = 0;
  const per = {};
  for (const r of rows) {
    const buy = /Buy something|Help yourself/.test(r.prompt || '');
    const flag = [];
    if (buy && !r.atTill) { buyNoStaff++; flag.push('BUY-NO-STAFF'); }
    if (r.inHours) {
      openSamples++;
      if (!r.atTill) { openUnstaffed++; flag.push(r.open === false ? 'SHUT' : 'UNSTAFFED'); }
      if (r.open === false) closedInHours++;
    }
    const k = (per[r.p] ||= { samples: 0, inHours: 0, unstaffed: 0, shut: 0, buyNoStaff: 0 });
    k.samples++; if (r.inHours) { k.inHours++; if (!r.atTill) k.unstaffed++; if (r.open === false) k.shut++; } if (buy && !r.atTill) k.buyNoStaff++;
    if (process.env.VERBOSE || flag.length) console.log(`d${r.day} ${r.wd.slice(0, 3)} ${r.t.padStart(5)} ${r.p.padEnd(10)} hrs=${r.inHours ? 'Y' : 'n'} open=${r.open} rost=${r.rostered} till=${r.atTill}${r.who ? `(${r.who})` : ''} hid=${r.hiddenStaff} desk=${r.desk} "${r.prompt}" ${flag.join(' ')}`);
  }
  console.log('\nper place:'); for (const [p, k] of Object.entries(per)) console.log(`  ${p.padEnd(10)} in-hours ${k.inHours}/${k.samples}  unstaffed ${k.unstaffed}  shut ${k.shut}  buy-no-staff ${k.buyNoStaff}`);
  console.log(`\nTOTAL samples ${rows.length}; in hours ${openSamples}; buy offered with nobody at the till: ${buyNoStaff}; in hours with nobody at the till: ${openUnstaffed} (${(100 * openUnstaffed / Math.max(1, openSamples)).toFixed(1)}%), of which shut (lives says no staff): ${closedInHours}`);
  if (errors.length) { console.log(`--- ${errors.length} console errors/warnings ---`); console.log([...new Set(errors)].slice(0, 30).join('\n')); } else console.log('no console errors');
  child.kill(); await browser.close().catch(() => {}); process.exit(0);
})();
