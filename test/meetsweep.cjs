// Meets sweep (offline brains): arranging to meet by text, travel-aware answers, every named place, map codes.
//   npm run build -- --out=dist-meet
//   DIST=dist-meet SHOT_PORT=5196 node test/meetsweep.cjs
// Two loads: 22:40 (a: "come to the pier now" from far away → too late, a counter for tomorrow; "ok" → a plan for
// tomorrow; c: "meet me at the cinema" → don't know it, send the map code) and 11:00 (b: "meet me at Tidemark" →
// agreed with an ETA; forced arrival → an arrival text; d: map codes round-trip over the whole world, a text with a code
// → a plan to that spot, arrival text mentions it, save round-trip; e: "Driftwood" → the boutique). Screenshots of the
// map panel (code tooltip + code bar) and the phone with the code pre-filled go to shots/meet_*.png.
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');
const root = path.join(__dirname, '..');

function startServer() {
  const port = +(process.env.SHOT_PORT || 0) || 5300 + Math.floor(Math.random() * 600);
  const env = { PORT: String(port), DIST: process.env.DIST || 'dist-meet' };
  return require('./offline.cjs').ready({ env, cwd: root });
}
const results = []; const check = (name, ok, detail) => { results.push({ name, ok: !!ok }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `\n      ${typeof detail === 'string' ? detail : JSON.stringify(detail)}` : ''}`); };

// in the page: helpers shared by both runs
const HELPERS = () => {
  const g = window.__game; g.debug.setPaused?.(false);
  window.M = {
    g, D: g.debug.promises,
    // adults with a phone, free now and for the next hour, far enough from `p`
    candidates(p, minD = 90) {
      const h = g.time.hour, busy = (n, hh) => { const b = (n.plan || []).find((x) => hh >= x.s && hh < x.e); return b && ['work', 'school', 'sleep', 'away'].includes(b.kind); };
      return g.npcs.list.filter((n) => (n.age ?? 30) >= 20 && (n.age ?? 30) < 70 && g.phones.has(n.id) && n.role !== 'story' && !n.life?.today?.sick && Math.hypot(n.position.x - p.x, n.position.z - p.z) > minD && !busy(n, h) && !busy(n, h + 1) && !(n.traits || []).includes('restless'))
        .sort((a, b) => (a.id < b.id ? -1 : 1));
    },
    prep(n) { n.relationshipWithPlayer = 30; n.metPlayer = 1; n._arr = null; g.debug.promises.clear(); },
    place(id) { const p = g.layout.place(id) || g.world.W.extraPlaces.find((q) => q.id === id); return p.entrance || p.center; },
  };
  return true;
};

async function run(page, port, time, body) {
  await page.goto(`http://127.0.0.1:${port}/index.html?notitle=1&skipprologue=1&q=low&brain=offline&time=${time}`, { waitUntil: 'load', timeout: 180000 });
  await page.waitForFunction(() => window.__game && window.__game.ready, null, { timeout: 180000 });
  await page.waitForTimeout(2500); await page.evaluate(HELPERS);
  await body();
}

(async () => {
  const { child, port } = await startServer();
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await (await browser.newContext({ viewport: { width: +(process.env.W || 1280), height: +(process.env.H || 800) } })).newPage();
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`[error] ${m.text()}`); });
  page.on('pageerror', (e) => errors.push(`[pageerror] ${e.message}`));
  page.on('response', (r) => { if (r.status() >= 400) errors.push(`[http ${r.status()}] ${new URL(r.url()).pathname}`); });
  fs.mkdirSync(path.join(root, 'shots'), { recursive: true });
  try {
    // ── night ──
    await run(page, port, '22:40', async () => {
      const a = await page.evaluate(async () => {
        const { g, D } = M, pier = M.place('pier'); const out = { tries: [] };
        for (const n of M.candidates(pier, 220).slice(0, 4)) {
          M.prep(n); const say = await D.ask(n.id, 'come to the pier now');
          const offer = n._arr?.offer; out.tries.push({ who: n.name, say, offer: offer ? { place: offer.place.id, day: Math.floor(offer.at / 86400) + 1, h: +((offer.at % 86400) / 3600).toFixed(2) } : null, eta: D.eta(n.id, 'pier') });
          if (!offer) continue;
          const ok = await D.ask(n.id, 'ok'); const list = D.list();
          Object.assign(out, { who: n.name, say, ok, today: g.time.day, plan: list[0] || null, thread: D.thread(n.id, 4) }); break;
        }
        return out;
      });
      console.log(JSON.stringify(a, null, 1));
      check('(a) late "come to the pier now" from far away → too late, counter for tomorrow', a.plan && /tomorrow/i.test(a.say) && /(gone|late|walk|midnight)/i.test(a.say), a.say);
      check('(a) "ok" → a plan at the pier tomorrow', a.plan && a.plan.place === 'pier' && a.plan.day === a.today + 1 && +a.plan.at.slice(0, 2) >= 9 && +a.plan.at.slice(0, 2) <= 20, a.plan && `${a.ok} → ${a.plan.placeName} day ${a.plan.day} ${a.plan.at}`);
      const c = await page.evaluate(async () => {
        const { D } = M, n = M.candidates(M.place('square'), 0)[5] || M.g.npcs.list.find((x) => x.age > 25 && M.g.phones.has(x.id)); M.prep(n);
        const say = await D.ask(n.id, 'meet me at the cinema');
        const code = D.grid.encode(M.place('park').x + 8, M.place('park').z + 12);
        const say2 = await D.ask(n.id, `here you go ${code}`);
        const off = n._arr?.offer; return { who: n.name, say, partial: !!n._arr?.partial, say2, plan: D.list()[0] || null, offerCode: off?.place?.code || null, code, airport: D.parse(n.id, 'meet me at the airport'), bowling: D.parse(n.id, 'can you meet me at the bowling alley at 8') };
      });
      console.log(JSON.stringify(c, null, 1));
      check('(c) "meet me at the cinema" → doesn\'t know it, asks for the map code', /map code/i.test(c.say) && /(never heard|no cinema|not sure|don't)/i.test(c.say), c.say);
      check('(c) then the code → completes the half-made plan to that spot (at this hour: a counter offer there)', (c.plan && c.plan.code === c.code) || c.offerCode === c.code, c.plan ? `${c.say2} → ${c.plan.placeName}` : `${c.say2} [offer at ${c.offerCode}]`);
      check('(c) "the bowling alley at 8" → unknown place (nothing invented)', c.bowling?.place?.unknown === 'nowhere', c.bowling);
      check('(c) the airport coach at the station resolves as a real village meeting point', c.airport?.place?.id === 'airport', c.airport?.place);
    });
    // ── day ──
    await run(page, port, '11:00', async () => {
      const b = await page.evaluate(async () => {
        const { g, D } = M, tm = M.place('supermarket'); const out = { tries: [] };
        for (const n of M.candidates(tm, 120).slice(0, 6)) {
          M.prep(n); const say = await D.ask(n.id, 'meet me at Tidemark'); const pl = D.list()[0];
          out.tries.push({ who: n.name, say });
          if (!pl) continue;
          D.force(pl.id, 'arrive'); await new Promise((r) => setTimeout(r, 300));
          Object.assign(out, { who: n.name, say, plan: pl, after: D.list()[0] || D.history(1)[0], thread: D.thread(n.id, 4), eta: D.eta(n.id, 'supermarket') }); break;
        }
        return out;
      });
      console.log(JSON.stringify(b, null, 1));
      check('(b) daytime "meet me at Tidemark" → agreed with an ETA', b.plan && b.plan.place === 'supermarket' && /(minutes|be there for|there for)/i.test(b.say), b.say);
      check('(b) forced arrival → the player gets an arrival text', b.thread && /tidemark/i.test(b.thread[b.thread.length - 1] || '') && /^them/.test(b.thread[b.thread.length - 1] || ''), b.thread);
      const d = await page.evaluate(async () => {
        const { g, D } = M, sweep = D.grid.sweep(), spot = { x: 60, z: g.layout.SEA_Z - 14 }, code = D.grid.encode(spot.x, spot.z), dec = D.grid.decode(code);
        const tolerant = ['GULL', 'x'].length && D.grid.decode(code.replace(/^\/+/, '').replace(/\./g, ' ').toUpperCase());
        let out = { sweep, code, dec, tolerantOk: !!tolerant && tolerant.code === code, tries: [] };
        for (const n of M.candidates(spot, 150).slice(0, 6)) {
          M.prep(n); const say = await D.ask(n.id, `can you meet me at ${code}`); const pl = D.list()[0]; out.tries.push({ who: n.name, say });
          if (!pl) continue;
          const saved = JSON.parse(JSON.stringify(g.phones.serialize())); g.phones.load(saved); const reloaded = D.list()[0];
          D.force(reloaded.id, 'arrive'); await new Promise((r) => setTimeout(r, 300));
          Object.assign(out, { who: n.name, say, plan: pl, reloaded, thread: D.thread(n.id, 3) }); break;
        }
        const e = M.g.npcs.list.find((n) => n.age > 25 && n.age < 60 && g.phones.has(n.id));
        out.drift = D.parse(e.id, 'fancy meeting at Driftwood at 3?'); out.lifeboat = D.parse(e.id, 'meet me at the Harbour Lifeboat Shop'); out.hall = D.parse(e.id, 'meet me outside the town hall at 2');
        out.etaDrift = D.eta(e.id, 'Driftwood');
        // knowledge: who knows Quayside Outfitters; "Gareth's house" → Gareth's home
        const adults = g.npcs.list.filter((n) => n.age >= 18 && g.phones.has(n.id));
        const dunno = adults.filter((n) => D.parse(n.id, 'meet me at Quayside Outfitters at 3')?.place?.unknown === 'npc');
        out.know = { adults: adults.length, dontKnowOutfitters: dunno.length, example: dunno[0] ? M.g.npcMind.remote(dunno[0], [{ role: 'user', content: 'meet me at Quayside Outfitters at 3' }], 'text') : null };
        if (out.know.example) out.know.example = (await out.know.example).say;
        const t = adults.find((n) => n.home && n.first.length > 3 && adults.filter((o) => o.first === n.first).length === 1), asker = adults.find((n) => n !== t && n.home !== t.home);
        const ph = D.parse(asker.id, `meet me at ${t.first}'s house at 6`); out.home = { target: t.first, home: t.home, got: ph?.place };
        return out;
      });
      console.log(JSON.stringify(d, null, 1));
      check('(d) every map square round-trips and codes are unique', d.sweep.bad === 0 && d.sweep.unique === d.sweep.n, d.sweep);
      check('(d) tolerant parse (no slashes, spaces, capitals)', d.tolerantOk, d.code);
      check('(d) a text with a code → a plan to that x,z', d.plan && d.plan.code === d.code && Math.hypot(d.plan.x - d.dec.x, d.plan.z - d.dec.z) < 3, d.plan && `${d.say} → ${d.plan.placeName} @ ${d.plan.x},${d.plan.z}`);
      check('(d) the plan survives a save/load with its code', d.reloaded && d.reloaded.code === d.code, d.reloaded);
      check('(d) the arrival text mentions the spot', d.thread && d.thread.some((t) => t.startsWith('them') && t.includes(d.code)), d.thread);
      check('(e) "Driftwood" → Driftwood Clothing (boutique)', d.drift?.place?.id === 'boutique' && d.drift.when === '15:00', d.drift);
      check('(e) "Harbour Lifeboat Shop" → lifeboatshop (not the marina)', d.lifeboat?.place?.id === 'lifeboatshop', d.lifeboat?.place);
      check('(e) "town hall at 2" → townhall 14:00', d.hall?.place?.id === 'townhall' && d.hall.when === '14:00', d.hall);
      check('knowledge: a few adults (not most) don\'t know Quayside Outfitters and ask for the map code', d.know.dontKnowOutfitters > 0 && d.know.dontKnowOutfitters < d.know.adults * 0.4 && /map code/i.test(d.know.example || ''), d.know);
      check('"<name>\'s house" → that person\'s home', d.home.got?.id === d.home.home, d.home);
      // the map panel: hover tooltip + clicked code bar, then "Text it…" → the phone with the code in the box
      await page.evaluate(() => { M.g.ui.openPanel('map'); });
      await page.waitForTimeout(1200);
      const pts = await page.evaluate(() => {
        const v = M.g.debug.mapView.view, cv = document.querySelector('canvas.sp-map'), r = cv.getBoundingClientRect();
        v.s = 2.2; v.cx = 0; v.cz = 160;
        const P = (x, z) => ({ x: r.left + (x - v.cx) * v.s + r.width / 2, y: r.top + (z - v.cz) * v.s + r.height / 2 });
        return { click: P(-20, 170), hover: P(30, 205) };
      });
      await page.mouse.move(pts.click.x, pts.click.y); await page.mouse.down(); await page.mouse.up();
      await page.waitForTimeout(400); await page.mouse.move(pts.hover.x, pts.hover.y); await page.waitForTimeout(700);
      await page.screenshot({ path: path.join(root, 'shots', 'meet_map.png') });
      const bar = await page.evaluate(() => document.querySelector('.sp-mapcode')?.innerText || '');
      check('map: clicking a spot shows its code with Copy / Text it…', /\/\/\/[a-z]+\.[a-z]+\.[a-z]+/.test(bar) && /Copy/.test(bar) && /Text it/.test(bar), bar.replace(/\n/g, ' | '));
      await page.evaluate(() => [...document.querySelectorAll('.sp-mapcode button')].find((b) => /Text it/.test(b.textContent))?.click());
      await page.waitForTimeout(800);
      const ph = await page.evaluate(() => { const row = document.querySelector('.ph-view [data-th]'); const pre = document.querySelector('.ph-prefill')?.innerText || ''; if (row && !row.matches('[data-dial]')) row.click(); return pre; });
      await page.waitForTimeout(800);
      await page.screenshot({ path: path.join(root, 'shots', 'meet_phone.png') });
      const box = await page.evaluate(() => document.querySelector('.ph-inp input')?.value || '');
      check('phone: "Text it…" opens Contacts with the code, picking someone puts it in the box', /\/\/\//.test(ph) && /^\/\/\/[a-z]+\.[a-z]+\.[a-z]+$/.test(box), `${ph.replace(/\n/g, ' ')} → box "${box}"`);
    });
  } catch (e) { console.log('ERROR', e.stack || e.message); results.push({ name: 'harness', ok: false }); }
  const failed = results.filter((r) => !r.ok).length;
  console.log(`\n${results.length - failed}/${results.length} passed`);
  if (errors.length) { console.log(`--- ${errors.length} console errors ---`); console.log([...new Set(errors)].slice(0, 20).join('\n')); } else console.log('no console errors');
  child.kill(); await browser.close().catch(() => {}); process.exit(failed ? 1 : 0);
})();
