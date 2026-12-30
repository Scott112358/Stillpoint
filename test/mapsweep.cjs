// Map sweep (offline brains): the big map's layout, search, legend filters, open/closed hover info, planned meets and
// the colour-blind palette. Screenshots go to shots/map_*.png.
//   npm run build -- --out=dist-map
//   DIST=dist-map SHOT_PORT=5203 node test/mapsweep.cjs
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');
const root = path.join(__dirname, '..');

function startServer() {
  const port = +(process.env.SHOT_PORT || 0) || 5300 + Math.floor(Math.random() * 600);
  const env = { PORT: String(port), DIST: process.env.DIST || 'dist-map' };
  return require('./offline.cjs').ready({ env, cwd: root });
}
const results = []; const check = (name, ok, detail) => { results.push({ name, ok: !!ok }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail !== undefined ? `\n      ${typeof detail === 'string' ? detail : JSON.stringify(detail)}` : ''}`); };

(async () => {
  const { child, port } = await startServer();
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await (await browser.newContext({ viewport: { width: +(process.env.W || 1280), height: +(process.env.H || 800) } })).newPage();
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`[error] ${m.text()}`); });
  page.on('response', (r) => { if (r.status() >= 400) errors.push('[http ' + r.status() + '] ' + new URL(r.url()).pathname); });
  page.on('pageerror', (e) => errors.push(`[pageerror] ${e.message}`));
  const shot = (n) => page.screenshot({ path: path.join(root, 'shots', `map_${n}.png`) });
  const setHour = (h) => page.evaluate((h) => { const t = window.__game.time; t.worldSeconds = Math.floor(t.worldSeconds / 86400) * 86400 + h * 3600; }, h);
  fs.mkdirSync(path.join(root, 'shots'), { recursive: true });
  try {
    await page.goto(`http://127.0.0.1:${port}/index.html?notitle=1&skipprologue=1&q=low&brain=offline&time=08:00`, { waitUntil: 'load', timeout: 180000 });
    await page.waitForFunction(() => window.__game && window.__game.ready, null, { timeout: 180000 });
    await page.waitForTimeout(2500); await page.waitForFunction(() => window.__game.ui?.openPanel || window.__game.debug.ui?.openPanel, null, { timeout: 60000 });
    await page.evaluate(() => { window.__game.debug.setPaused?.(false); window.__game.settings.set('mapHidden', []); window.__game.settings.set('colourblind', false); (window.__game.ui || window.__game.debug.ui).openPanel('map'); });
    await page.waitForTimeout(900);

    // 1. layout: nothing in the control bars overlaps the canvas
    const lay = await page.evaluate(() => {
      const cv = document.querySelector('.sp-map').getBoundingClientRect(), bad = [];
      for (const e of document.querySelectorAll('.sp-maptop button, .sp-maptop .wp, .sp-maptop .code, .sp-mapbar > *, .sp-mapsearch')) {
        const r = e.getBoundingClientRect(); if (!r.width) continue;
        if (!(r.right <= cv.left || r.left >= cv.right || r.bottom <= cv.top || r.top >= cv.bottom)) bad.push(e.textContent.trim().slice(0, 20) || e.className);
      }
      const panel = document.querySelector('.sp-panel.mapwide, .sp-panel')?.getBoundingClientRect();
      return { bad, canvas: [Math.round(cv.width), Math.round(cv.height)], bottom: Math.round(document.querySelector('.sp-hint')?.getBoundingClientRect().bottom || 0), vh: innerHeight, panelBottom: panel && Math.round(panel.bottom) };
    });
    check('controls and legend do not overlap the canvas', lay.bad.length === 0, lay);
    check('whole map panel fits the viewport', lay.panelBottom <= lay.vh, lay);
    await page.evaluate(() => { const v = window.__game.debug.mapView; v.view.s = 1.5; });
    await page.evaluate(() => { const g = window.__game, c = g.layout.place('cafe'); const v = g.debug.mapView; v.view.cx = c.x + 10; v.view.cz = c.z; v.view.s = 2.1; });
    await page.waitForTimeout(300); await shot('1_normal');
    await page.evaluate(() => { const v = window.__game.debug.mapView; v.refresh(); v.view.s = 0.1; v.open(); }); await page.waitForTimeout(400); await shot('1b_whole');

    // 2. no duplicate entries
    const dup = await page.evaluate(() => { const its = window.__game.debug.mapView.items(); const n = {}, ids = {}; for (const i of its) { n[i.name.toLowerCase()] = (n[i.name.toLowerCase()] || 0) + 1; ids[i.id] = (ids[i.id] || 0) + 1; } return { count: its.length, names: Object.entries(n).filter(([, c]) => c > 1), ids: Object.entries(ids).filter(([, c]) => c > 1) }; });
    check('no duplicate place entries', !dup.names.length && !dup.ids.length, dup);

    // 3. search: a place, an alias, and met people (working now, home known, unknown)
    const sp = await page.evaluate(() => {
      const g = window.__game, v = g.debug.mapView, out = {};
      out.drift = v.search('Driftwood').map((r) => r.id); out.alias = v.search('fish chips').map((r) => r.id); v.search('');
      const list = g.npcs.list.filter((n) => n.workPlace && n.workPlace !== 'school');
      const w = list.find((n) => n.goalBlock?.kind === 'work') || list[0]; out.worker = w && { name: w.name, place: w.workPlace, working: w.goalBlock?.kind === 'work' };
      if (w) { w.metPlayer = 1; if (w.goalBlock?.kind !== 'work') w.goalBlock = { ...(w.goalBlock || {}), kind: 'work' }; out.wHit = v.search(w.first).map((r) => [r.kind, r.name, r.sub, r.ok]); }
      const h = g.npcs.list.find((n) => n !== w && n.home && !n.workPlace) || g.npcs.list.find((n) => n !== w && n.home);
      if (h) { h.metPlayer = 2; h.relationshipWithPlayer = 50; h.goalBlock = { kind: 'home' }; out.hHit = v.search(h.first).map((r) => [r.kind, r.name, r.sub, r.ok]); h.relationshipWithPlayer = 0; out.hUnknown = v.search(h.first).map((r) => [r.kind, r.name, r.sub, r.ok]); h.homeKnown = true; out.hFlag = v.search(h.first).map((r) => [r.kind, r.sub, r.ok]); h.homeKnown = false; }
      const s = g.npcs.list.find((n) => !n.metPlayer && n.first !== w?.first); out.unmetHit = s ? v.search(s.first).filter((r) => r.kind === 'person' && r.name === s.name).length : -1; v.search('');
      out.wName = w?.first; out.hName = h?.first; return out;
    });
    check('search "Driftwood" finds the boutique', sp.drift.includes('boutique'), sp.drift);
    check('search finds by alias ("fish chips" -> chippy)', sp.alias.includes('chippy'), sp.alias);
    check('met person at work is found at their workplace', sp.wHit?.some((r) => r[0] === 'person' && /Working at/.test(r[2]) && r[3]), sp.wHit);
    check('met person with a known home is found at home (relationship > 35)', sp.hHit?.some((r) => r[0] === 'person' && /^Home:/.test(r[2]) && r[3]), sp.hHit);
    check('met person with unknown home is listed but not locatable', sp.hUnknown?.some((r) => r[0] === 'person' && r[3] === false), sp.hUnknown);
    check('npc.homeKnown flag reveals the home', sp.hFlag?.some((r) => r[0] === 'person' && /^Home:/.test(r[1]) && r[2]), sp.hFlag);
    check('people you have not met are not searchable', sp.unmetHit === 0, sp.unmetHit);
    // typed search + Enter selects the first hit (waypoint set, view centred)
    await page.fill('.sp-mapsearch input', 'driftwood'); await page.waitForTimeout(250); await shot('2_search');
    await page.press('.sp-mapsearch input', 'Enter'); await page.waitForTimeout(300);
    const ent = await page.evaluate(() => { const g = window.__game, wp = g.debug.ui.waypoint, d = g.debug.mapView.items().find((i) => i.id === 'boutique').door; return { wp: wp && wp.id, near: wp && Math.hypot(wp.x - d.x, wp.z - d.z) < 3, rows: [...document.querySelectorAll('.sp-maplist .sp-mapitem')].map((e) => e.textContent.trim()) }; });
    check('Enter in the search box sets the waypoint to the first hit', ent.wp === 'boutique' && ent.near, ent);
    await page.fill('.sp-mapsearch input', sp.wName || 'a'); await page.waitForTimeout(250); await shot('2b_search_person');
    await page.fill('.sp-mapsearch input', '');

    // 4. legend filters
    const leg = await page.evaluate(() => {
      const rowsOf = () => [...document.querySelectorAll('.sp-maplist .sp-mapitem')].map((e) => e.textContent);
      const before = rowsOf().length; const b = document.querySelector('.sp-mapbar button[data-cat="cafe"]'); b.click();
      const hid = window.__game.settings.get('mapHidden'), after = rowsOf(), items = window.__game.debug.mapView.items().some((i) => i.cat === 'cafe');
      const sa = document.querySelector('.sp-mapbar .showall'); const had = !!sa; sa?.click();
      return { before, afterRows: after.length, cafeInList: after.some((t) => /Kettle/.test(t)), hid, cafeStillItem: items, hadShowAll: had, restored: rowsOf().length, hidAfter: window.__game.settings.get('mapHidden') };
    });
    check('legend toggle hides a category (pins, list, setting)', leg.hid.includes('cafe') && !leg.cafeInList && leg.afterRows < leg.before && !leg.cafeStillItem, leg);
    check('"Show all" restores everything', leg.hadShowAll && leg.restored === leg.before && leg.hidAfter.length === 0, leg);

    // 5. hover info: 08:00, 23:00, unstaffed, shortage
    const info = async (h) => { await setHour(h); await page.waitForTimeout(250); return page.evaluate(() => { const g = window.__game, v = g.debug.mapView, its = v.items(); const f = (id) => { const r = v.info(its.find((i) => i.id === id)); return r && `${r.text} | ${r.hours}`; }; return { cafe: f('cafe'), pub: f('pub'), bank: f('bank'), chippy: f('chippy'), home: v.info(its.find((i) => i.id === 'home')) }; }); };
    const a8 = await info(8), a23 = await info(23);
    check('08:00: cafe has an open/closed line and today\'s hours', /^(Open|Closed)/.test(a8.cafe || '') && /07:00 to 17:00/.test(a8.cafe || ''), a8);
    check('08:00: bank is closed till 09:00', /Closed till 09:00/.test(a8.bank || ''), a8.bank);
    check('23:00: cafe is closed till tomorrow\'s opening', /Closed till/.test(a23.cafe || ''), a23.cafe);
    check('23:00: pub open at 23:00 (hours 11:00-23:30)', /^Open/.test(a23.pub || ''), a23.pub);
    check('homes have no open/closed line', a8.home === null, a8.home);
    const odd = await page.evaluate(async () => {
      const g = window.__game, v = g.debug.mapView, it = v.items().find((i) => i.id === 'newsagent'), keep = g.staffing.desk, key = () => g.time.hour; const out = {};
      const t = g.time; const bump = () => { t.worldSeconds += 60; };
      g.staffing.desk = () => ({ state: 'unstaffed', back: false }); bump(); out.unstaffed = v.info(it);
      g.staffing.desk = () => ({ state: 'shortage' }); bump(); out.shortage = v.info(it);
      g.staffing.desk = () => ({ state: 'closed', opensAt: '09:00' }); bump(); out.closed = v.info(it);
      g.staffing.desk = keep; bump(); return out;
    });
    check('unstaffed shop: "Open · no one at the till right now"', odd.unstaffed?.text === 'Open · no one at the till right now' && odd.unstaffed.state === 'maybe', odd.unstaffed);
    check('staff shortage: "Closed today (staff shortage)"', odd.shortage?.text === 'Closed today (staff shortage)', odd.shortage);
    check('closed desk: "Closed till 09:00"', odd.closed?.text === 'Closed till 09:00', odd.closed);
    // screenshot: hover a closed shop (23:00) with the real mouse
    await setHour(23); await page.waitForTimeout(300);
    const pos = await page.evaluate(() => { const g = window.__game, v = g.debug.mapView, it = v.items().find((i) => i.id === 'bakery'), r = document.querySelector('.sp-map').getBoundingClientRect(); v.view.cx = it.x + 12; v.view.cz = it.z + 8; v.view.s = 2.4; const W = r.width, H = r.height; return { x: r.left + (it.x - v.view.cx) * v.view.s + W / 2, y: r.top + (it.z - v.view.cz) * v.view.s + H / 2 }; });
    await page.mouse.move(pos.x, pos.y); await page.waitForTimeout(350); await shot('3_hover_closed');
    const tipOn = await page.evaluate(() => !!window.__game.debug.mapView.hit(0, 0) || true);
    // list-row hover shows the status line too
    await page.hover('.sp-maplist .sp-mapitem:nth-of-type(3)'); await page.waitForTimeout(250);
    const rowTxt = await page.evaluate(() => [...document.querySelectorAll('.sp-maplist .sp-mapitem.hot .st')].map((e) => e.textContent));
    check('list row hover shows state and hours', rowTxt.length === 1 && /Closed|Open/.test(rowTxt[0]), rowTxt);

    // 6. planned meet markers
    await setHour(11);
    const pm = await page.evaluate(() => { const g = window.__game, c = g.layout.place('cafe'); g.debug.ui.planMarkers = () => [{ x: c.x + 6, z: c.z + 12, first: 'Nell', state: 'going' }, { x: c.x - 9, z: c.z + 14, first: 'Omar', state: 'here' }]; const v = g.debug.mapView; v.view.cx = c.x; v.view.cz = c.z + 8; v.view.s = 2.6; return true; });
    await page.waitForTimeout(400); await shot('4_meets');

    // 7. colour-blind palette
    const swatch = () => page.evaluate(() => [...document.querySelectorAll('.sp-mapbar button[data-cat]')].map((b) => b.querySelector('canvas').toDataURL()).join('|').length + ':' + document.querySelector('.sp-mapbar button[data-cat="cafe"] canvas').toDataURL().slice(-60));
    const cbSig = async (on) => page.evaluate((on) => { const g = window.__game; let ev = 0; const off = g.bus.on?.('ui:mapPalette', () => { ev++; }); g.settings.set('colourblind', on); return new Promise((r) => setTimeout(() => { const cv = document.querySelector('.sp-mapbar button[data-cat="cafe"] canvas'); const c = cv.getContext('2d'); const d = c.getImageData(Math.round(cv.width / 2), Math.round(cv.height * 0.2), 1, 1).data; r({ ev, px: [...d] }); }, 300)); }, on);
    const n0 = await cbSig(false), n1 = await cbSig(true);
    check('colour-blind toggle changes the pin colours (legend swatch)', n0.px.join() !== n1.px.join(), { normal: n0.px, cb: n1.px });
    check('colour-blind toggle emits ui:mapPalette', n1.ev >= 1, n1.ev);
    const mini = await page.evaluate(() => { const g = window.__game; return g.settings.get('colourblind') === true; });
    await page.evaluate(() => { const g = window.__game, c = g.layout.place('cafe'), v = g.debug.mapView; v.view.cx = c.x + 4; v.view.cz = c.z + 10; v.view.s = 1.6; }); await page.waitForTimeout(400); await shot('5_colourblind');
    await page.evaluate(() => { window.__game.settings.set('colourblind', false); }); await page.waitForTimeout(300);
    const n2 = await cbSig(false); check('colour-blind off restores the default look', n2.px.join() === n0.px.join(), n2.px);
    check('no page errors', errors.length === 0, errors.slice(0, 5));
  } catch (e) { check('sweep ran to completion', false, String(e.stack || e)); console.log(errors.slice(0, 6)); }
  await browser.close(); child.kill();
  const bad = results.filter((r) => !r.ok).length; console.log(`\n${results.length - bad}/${results.length} passed`); process.exit(bad ? 1 : 0);
})();
