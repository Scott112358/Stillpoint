// Quest sweep (offline brains): the map's Quests tab and the phone's Quests app list your quests; choosing one follows it
// (gold star on the map, the minimap and in the world, the top-left tracker changes), a marker on the map says what it
// is and can be clicked, the choice survives a save, and when the followed quest ends the next one takes over.
//   npm run build -- --out=dist-q
//   DIST=dist-q SHOT_PORT=5230 node test/questsweep.cjs
// Screenshots: shots/quest_map.png, quest_hover.png, quest_followed.png, quest_phone.png, quest_world.png, quest_toast.png
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');
const root = path.join(__dirname, '..');

function startServer() {
  const port = +(process.env.SHOT_PORT || 0) || 5300 + Math.floor(Math.random() * 600);
  const env = { PORT: String(port), DIST: process.env.DIST || 'dist-q' };
  return require('./offline.cjs').ready({ env, cwd: root });
}
const results = []; const check = (name, ok, detail) => { results.push({ name, ok: !!ok }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `\n      ${typeof detail === 'string' ? detail : JSON.stringify(detail)}` : ''}`); };

(async () => {
  const { child, port } = await startServer();
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`[error] ${m.text()}`); });
  page.on('pageerror', (e) => errors.push(`[pageerror] ${e.message}`));
  fs.mkdirSync(path.join(root, 'shots'), { recursive: true });
  const shot = (n) => page.screenshot({ path: path.join(root, 'shots', `quest_${n}.png`) });
  const ev = (fn, arg) => page.evaluate(fn, arg);
  try {
    await page.goto(`http://127.0.0.1:${port}/index.html?storyquests=1&notitle=1&skipprologue=1&q=low&brain=offline&time=11:00`, { waitUntil: 'load', timeout: 180000 });
    await page.waitForFunction(() => window.__game && window.__game.ready, null, { timeout: 180000 });
    await page.waitForTimeout(2500);

    // two more quests, at real places
    await ev(() => {
      const G = window.__game, Q = G.story._story.quests, L = G.layout, p = G.player.position;
      Q.start('chalk', { marker: { x: p.x + 40, z: p.z - 30 } });
      const pier = L.place('pier')?.center || { x: p.x - 60, z: p.z + 40 };
      Q.start('watchmaker', { marker: { x: pier.x, z: pier.z } });
      Q.setMarker('chalk', { x: p.x + 40, z: p.z - 30 }); Q.setMarker('watchmaker', { x: pier.x, z: pier.z });
    });
    await page.waitForTimeout(900);
    await shot('toast');
    const toast = await ev(() => { const t = [...document.querySelectorAll('.sp-toast')].find((x) => /New quest/.test(x.textContent)); return t ? { text: t.textContent, click: t.classList.contains('click'), pe: getComputedStyle(t).pointerEvents } : null; });
    check('a new quest toast names it, says where to look and can be clicked', toast?.click && toast.pe === 'auto' && /Click to see/.test(toast.text), toast);
    const first = await ev(() => { const u = window.__game.ui; return { tracked: u.trackedQuest()?.id, unseen: u.questUnseen(), count: u.quests().filter((q) => q.state === 'active').length, k: document.querySelector('.sp-quest .k')?.textContent }; });
    check('with no choice made, the first active quest is followed; the tracker counts them', first.tracked && first.count >= 2 && /OF/.test(first.k), first);

    // the map's Quests tab
    await ev(() => window.__game.ui.openQuests());
    await page.waitForTimeout(1400);
    await shot('map');
    const tabs = await ev(() => ({ tab: window.__game.debug.mapView.tab, rows: [...document.querySelectorAll('.sp-qrow')].map((r) => ({ id: r.dataset.q, text: r.textContent, on: r.classList.contains('on') })), search: getComputedStyle(document.querySelector('.sp-mapsearch')).display }));
    check('clicking the tracker or toast opens the map on its Quests tab, listing them', tabs.tab === 'quests' && tabs.rows.length >= 2 && tabs.search === 'none', tabs.rows.map((r) => r.id));
    check('each row says what to do and how far', tabs.rows.some((r) => /away|Close by/.test(r.text)), tabs.rows.map((r) => r.text.slice(0, 80)));
    check('opening the tab clears the "new" count', (await ev(() => window.__game.ui.questUnseen())) === 0);

    // hover a marker on the canvas: it says which quest it is
    const box = await page.locator('canvas.sp-map').boundingBox();
    const at = await ev(() => { const v = window.__game.debug.mapView, Q = window.__game.ui.quests().find((q) => q.id === 'chalk'), cv = document.querySelector('canvas.sp-map'); return { x: (Q.marker.x - v.view.cx) * v.view.s + cv.clientWidth / 2, y: (Q.marker.z - v.view.cz) * v.view.s + cv.clientHeight / 2 }; });
    await page.mouse.move(box.x + at.x, box.y + at.y); await page.waitForTimeout(500);
    await shot('hover');
    check('the map finds a quest marker under the mouse', (await ev((a) => window.__game.debug.mapView.questAt(a.x, a.y)?.id, at)) === 'chalk');

    // click it: followed, gold
    await page.mouse.click(box.x + at.x, box.y + at.y); await page.waitForTimeout(900);
    await page.mouse.move(box.x + 5, box.y + 5); await page.waitForTimeout(500);
    await shot('followed');
    const after = await ev(() => { const u = window.__game.ui; return { tracked: u.trackedQuest()?.id, on: document.querySelector('.sp-qrow.on')?.dataset.q, active: u.activeQuest()?.title }; });
    check('clicking a marker follows that quest; its row is highlighted', after.tracked === 'chalk' && after.on === 'chalk', after);
    const row = await page.locator('.sp-qrow[data-q="watchmaker"]');
    await row.click(); await page.waitForTimeout(500);
    check('clicking a row in the list follows it', (await ev(() => window.__game.ui.trackedQuest()?.id)) === 'watchmaker');
    await page.keyboard.press('Escape'); await page.waitForTimeout(600);

    // the tracker and the world pointer
    const world = await ev(() => { const e = document.querySelector('.sp-wp.quest'); return { on: e.classList.contains('on'), name: e.querySelector('.n').textContent, dist: e.querySelector('small').textContent, tracker: document.querySelector('.sp-quest .q').textContent }; });
    const title = await ev(() => window.__game.ui.quests().find((q) => q.id === 'watchmaker').title);
    check('the top-left tracker and the world pointer show the followed quest', world.on && world.name === title && world.tracker === title && /m|km/.test(world.dist), world);
    await shot('world');
    const clicked = await ev(() => { document.querySelector('.sp-quest').click(); return window.__game.debug.mapView.tab; });
    check('the tracker can be clicked', clicked === 'quests'); await page.waitForTimeout(500); await page.keyboard.press('Escape'); await page.waitForTimeout(400);

    // the phone
    await page.keyboard.press('p'); await page.waitForTimeout(900);
    check('the phone has a Quests app', (await page.locator('.ph-app[data-go="quests"]').count()) === 1);
    await page.locator('.ph-app[data-go="quests"]').click(); await page.waitForTimeout(500);
    const cards = await ev(() => ({ n: document.querySelectorAll('.pq-card').length, on: document.querySelector('.pq-card.on b')?.textContent }));
    check('the Quests app lists them with the followed one marked', cards.n >= 2 && cards.on === title, cards);
    await page.locator('[data-pq="follow"][data-qid="chalk"]').click(); await page.waitForTimeout(400);
    await shot('phone');
    check('Follow in the phone changes the followed quest', (await ev(() => window.__game.ui.trackedQuest()?.id)) === 'chalk');
    await page.locator('[data-pq="map"][data-qid="chalk"]').click(); await page.waitForTimeout(1000);
    check('Map in the phone closes it and opens the Quests tab', await ev(() => window.__game.debug.mapView.tab === 'quests' && !document.querySelector('.ph-frame.on, .sp-phone.on')));
    await page.keyboard.press('Escape'); await page.waitForTimeout(400);

    // the choice survives a save; the next quest takes over when it ends
    const saved = await ev(() => { const u = window.__game.ui, s = u.serializeUi(); u.setTrackedQuest('watchmaker'); u.loadUi(s); return { in: s.questFollowed, now: u.trackedQuest()?.id }; });
    check('the followed quest is saved and restored', saved.in === 'chalk' && saved.now === 'chalk', saved);
    await ev(() => window.__game.story._story.quests.complete('chalk')); await page.waitForTimeout(900);
    const next = await ev(() => { const u = window.__game.ui; return { t: u.trackedQuest()?.id, done: u.quests().find((q) => q.id === 'chalk')?.state }; });
    check('when the followed quest ends, another active one takes over', next.done === 'done' && next.t && next.t !== 'chalk', next);
    await ev(() => window.__game.ui.openQuests()); await page.waitForTimeout(900);
    check('finished quests are listed under Finished', await ev(() => [...document.querySelectorAll('.sp-qdone')].some((x) => /Done/.test(x.textContent))));
    await page.keyboard.press('Escape');
    // the Journal can choose too
    await ev(() => window.__game.ui.openPanel('journal')); await page.waitForTimeout(500);
    check('the Journal marks the followed quest and offers Follow on the others', await ev(() => /FOLLOWING/.test(document.querySelector('.sp-panel .sp-pb').textContent) && !!document.querySelector('[data-follow]')));
  } catch (e) { check('sweep ran', false, e.message); }
  const real = errors.filter((e) => !/404|Failed to load resource/.test(e));
  check('no page errors', !real.length, real.slice(0, 4));
  console.log(`\n${results.filter((r) => r.ok).length}/${results.length} passed`);
  await browser.close(); child.kill();
  process.exit(results.every((r) => r.ok) ? 0 : 1);
})();
