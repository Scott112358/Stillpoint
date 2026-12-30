// Settings & onboarding sweep: tips, Things to try, text size, colour-blind, key rebinding, save slots, old-save compatibility.
//   npm run build -- --out=dist-set && DIST=dist-set SHOT_PORT=5204 node test/settingsweep.cjs
// Runs its own server against a TEMPORARY saves folder (SAVES_DIR), so real saves are never touched. Shots go to shots/set_*.png.
const { chromium } = require('playwright');
const fs = require('fs'), os = require('os'), path = require('path');
const root = path.join(__dirname, '..');
const PORT = +(process.env.SHOT_PORT || 5204), DIST = process.env.DIST || 'dist-set';
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'sp-saves-'));
let pass = 0, fail = 0;
const ok = (c, m, extra) => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (extra !== undefined ? '  -> ' + JSON.stringify(extra) : '')); } };

function startServer() {
  const env = { PORT: String(PORT), DIST, SAVES_DIR: tmp };
  return require('./offline.cjs').ready({ saveDir: env.SAVES_DIR, env, cwd: root }).then(result => result.child);
}
const URL = `http://127.0.0.1:${PORT}/index.html?notitle=1&skipprologue=1&q=low&time=10:00&npcs=40`;
const shot = (page, n) => page.screenshot({ path: path.join(root, 'shots', `set_${n}.png`) });

(async () => {
  fs.mkdirSync(path.join(root, 'shots'), { recursive: true });
  let server = await startServer();
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
  const bctx = await browser.newContext({ viewport: { width: 960, height: 600 } });
  const page = await bctx.newPage(); const errors = [];
  page.on('pageerror', (e) => errors.push('[pageerror] ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push('[console] ' + m.text()); });
  const boot = async (q = '') => { await page.goto(URL + q, { waitUntil: 'load' }); await page.waitForFunction(() => window.__game && window.__game.ready && window.__game.ui?.gameStarted, null, { timeout: 120000 }); await page.waitForTimeout(600); };
  const ev = (fn, arg) => page.evaluate(fn, arg);

  await boot();
  // other tips may be due too (real town events); drain them and see whether the one we want comes out
  const sees = (id) => page.evaluate((i) => { const got = []; for (let k = 0; k < 12; k++) { __game.debug.tips.hide(); const r = __game.debug.tips.tick(true); if (!r) break; got.push(r); } return got.includes(i) ? i : got; }, id);
  console.log('tips');
  await ev(() => { const T = __game.debug.tips; T.reset(); T.setSeconds(40); });
  await page.waitForTimeout(1500); // the 1 Hz poll shows it by itself
  const first = await ev(() => __game.debug.tips.current);
  ok(first === 'stop', 'stop-time tip appears by itself 30 s into the game', first);
  ok(await ev(() => document.querySelector('.sp-tip.on')?.textContent.includes('Press Q')), 'card shows the key (Q) in its text');
  ok(await ev(() => !!document.querySelector('.sp-tip.on kbd')), 'card has a key cap');
  await shot(page, 'tip');
  ok((await ev(() => { __game.debug.tips.setSeconds(120); return __game.debug.tips.tick(); })) === null, 'a second tip is held back for 45 s');
  await ev(() => document.querySelector('.sp-tip .x').click());
  ok(await ev(() => !document.querySelector('.sp-tip.on')), 'x dismisses the card');
  ok(await ev(() => __game.settings.get('tipsSeen').stop > 0), 'seen tip stored in settings.tipsSeen');
  await boot();
  await ev(() => __game.debug.tips.setSeconds(40));
  ok((await ev(() => __game.debug.tips.tick())) !== 'stop', 'after a reload the stop tip does not come back');
  ok(await ev(() => __game.debug.tips.seen('stop')), 'seen survives reload');
  await ev(() => { __game.settings.set('tips', false); __game.debug.tips.hide(); __game.debug.tips.setSeconds(500); });
  ok((await ev(() => __game.debug.tips.tick(true))) === null, "'Show tips' off silences them");
  await ev(() => { __game.settings.set('tips', true); __game.debug.tips.hide(); });
  // poll tip near something: fake a prompt target for the news rack
  await ev(() => __game.debug.tips.setSeconds(50));
  await ev(() => { __game.debug.tips.setNear({ id: 'econ_ledger_rack' }, []); });
  ok((await sees('ledger')) === 'ledger', 'the Ledger tip appears near the Merrowby News rack');
  await ev(() => { __game.debug.tips.hide(); __game.debug.tips.setNear({ id: 'shop_cornershop' }, [{ key: 'E', label: 'No one at the till · Ring the bell' }]); });
  ok((await sees('bell')) === 'bell', 'the bell tip appears at an empty till');
  await ev(() => { __game.debug.tips.hide(); __game.debug.tips.setNear(null); __game.bus.emit('phones:plan', { id: 'x', npc: 'a', state: 'travel', kind: 'meet' }); });
  ok((await sees('plan')) === 'plan', 'plan tip: they will text you when they arrive');
  await ev(() => { __game.debug.tips.hide(); __game.player.stats.energy = 10; });
  ok((await sees('sleep')) === 'sleep', 'low energy tip');
  await ev(() => { __game.player.stats.energy = 80; __game.debug.tips.hide(); });

  console.log('things to try');
  await ev(() => { __game.settings.set('tried', {}); });
  ok(!(await ev(() => __game.ui.tried('phone'))), 'phone not ticked yet');
  await ev(() => __game.bus.emit('phones:ui', { open: true }));
  ok(await ev(() => __game.ui.tried('phone')), 'opening the phone ticks it');
  await ev(() => { __game.time.setPaused(true, 'player'); });
  ok(await ev(() => __game.ui.tried('stop')), 'stopping time ticks it');
  await ev(() => { __game.time.setPaused(false, 'player'); __game.bus.emit('shop:bought', { placeId: 'bakery', id: 'bread', price: 1.2 }); __game.bus.emit('shop:bought', { placeId: 'pub', id: 'pint', price: 4.2 }); });
  ok(await ev(() => __game.ui.tried('bakery') && __game.ui.tried('pint')), 'bakery and pint tick from shop:bought');
  await ev(() => __game.ui.toast('You ring the bell on the counter. Sam is on the way through.'));
  ok(await ev(() => __game.ui.tried('bell')), 'ringing the bell ticks it');
  await ev(() => { __game.bus.emit('phones:text', { from: 'player', to: 'x', text: 'meet me at tide.salt.gull' }); });
  ok(await ev(() => __game.ui.tried('text')), 'texting ticks it');
  await ev(() => __game.ui.openPanel('tryit'));
  await page.waitForTimeout(500);
  const rows = await ev(() => ({ ok: [...document.querySelectorAll('.try-row.ok')].map((r) => r.dataset.id), all: document.querySelectorAll('.try-row').length }));
  ok(rows.ok.includes('phone') && rows.ok.includes('stop') && rows.all >= 18, 'Things to try page lists items and shows ticks', rows);
  await shot(page, 'tryit');
  await ev(() => __game.ui.closePanel());

  console.log('colour-blind');
  const cb = await ev(() => { const got = []; __game.bus.on('settings:changed', (e) => got.push(e)); __game.settings.set('colourblind', true); return { got, stored: JSON.parse(localStorage.getItem('stillpoint.settings')).colourblind }; });
  ok(cb.stored === true && cb.got.some((e) => e.key === 'colourblind' && e.value === true), 'colourblind stores and emits settings:changed', cb);
  await ev(() => __game.settings.set('colourblind', false));

  console.log('key rebinding');
  await ev(() => { __game.ui.openPanel('controls'); });
  await page.waitForTimeout(500);
  await shot(page, 'controls');
  await page.click('button.kb-key[data-id=map]'); await page.keyboard.press('k'); await page.waitForTimeout(200);
  ok((await ev(() => __game.keys.code('map'))) === 'KeyK', 'map key rebound to K');
  await page.click('button.kb-key[data-id=journal]'); await page.keyboard.press('k'); await page.waitForTimeout(200);
  ok(await ev(() => !!document.querySelector('.kb-warn [data-swap]')), 'binding a used key warns with a swap option');
  await shot(page, 'controls_conflict');
  await page.click('.kb-warn [data-cancel]');
  ok((await ev(() => __game.keys.code('journal'))) === 'KeyJ', 'cancel leaves the other binding alone');
  await page.click('button.kb-key[data-id=bag]'); await page.keyboard.press('Escape'); await page.waitForTimeout(150);
  ok(await ev(() => __game.ui.openPanelName === 'controls'), 'Esc while waiting cancels the rebind but not the page');
  await ev(() => __game.ui.closePanel());
  await page.keyboard.press('m'); await page.waitForTimeout(250);
  ok(await ev(() => __game.ui.openPanelName !== 'map'), 'old M no longer opens the map');
  await page.keyboard.press('k'); await page.waitForTimeout(350);
  ok(await ev(() => __game.ui.openPanelName === 'map'), 'K opens the map');
  await page.keyboard.press('Escape'); await page.waitForTimeout(250);
  await boot();
  ok((await ev(() => __game.keys.code('map'))) === 'KeyK', 'rebinding survives a reload');
  await page.keyboard.press('k'); await page.waitForTimeout(350);
  ok(await ev(() => __game.ui.openPanelName === 'map'), 'K still opens the map after reload');
  await page.keyboard.press('Escape'); await page.waitForTimeout(250);
  // pause key rebinding reaches the player module
  await ev(() => __game.keys.set('pause', 'KeyT'));
  await page.keyboard.press('t'); await page.waitForTimeout(200);
  ok(await ev(() => __game.time.paused === true), 'rebound pause key (T) stops time through player/input.js');
  await page.keyboard.press('t'); await page.waitForTimeout(200);
  await ev(() => __game.keys.reset());
  ok((await ev(() => __game.keys.code('map'))) === 'KeyM', 'Reset to defaults restores M');

  console.log('text size');
  await ev(() => __game.settings.set('textSize', 'large'));
  ok((await ev(() => getComputedStyle(document.documentElement).getPropertyValue('--sp-z').trim())) === '1.15', 'Large sets the zoom to 1.15');
  const fits = async (sel) => ev((s) => { const e = document.querySelector(s); if (!e) return null; const r = e.getBoundingClientRect(); return { l: Math.round(r.left), t: Math.round(r.top), r: Math.round(r.right), b: Math.round(r.bottom), w: innerWidth, h: innerHeight }; }, sel);
  const settle = async (sel) => { let prev = '', r; for (let i = 0; i < 24; i++) { await page.waitForTimeout(400); r = await fits(sel); const k = JSON.stringify(r); if (k === prev) return r; prev = k; } return r; }; // wait out the slide-in transition
  const inside = (r) => r && r.l >= -1 && r.t >= -1 && r.r <= r.w + 1 && r.b <= r.h + 1;
  for (const size of ['large', 'xl']) {
    await ev((s) => __game.settings.set('textSize', s), size);
    await ev(() => { __game.ui.openPanel('settings'); }); await page.waitForTimeout(500);
    const sp = await fits('.sp-scrim.on .sp-panel'); ok(inside(sp), `settings panel fits the screen at ${size}`, sp);
    if (size === 'large') await shot(page, 'large_settings');
    await ev(() => __game.ui.closePanel());
    await ev(() => __game.ui.openPanel('map')); await page.waitForTimeout(700);
    const mp = await fits('.sp-scrim.on .sp-panel'); ok(inside(mp), `map panel fits at ${size}`, mp);
    const click = await ev(() => { const c = document.querySelector('.sp-scrim.on canvas'); return c ? { ok: true, w: c.getBoundingClientRect().width } : null; });
    ok(!!click, `map canvas present at ${size}`);
    if (size === 'large') await shot(page, 'large_map');
    await ev(() => __game.ui.closePanel());
    await page.keyboard.press('p');
    const ph = await settle('.ph-wrap'); ok(inside(ph) && ph.r - ph.l >= 295, `phone fits at ${size} (960x600)`, ph);
    if (size === 'large') await shot(page, 'large_phone');
    await page.keyboard.press('p'); await page.waitForTimeout(800);
    await shot(page, `${size}_hud`);
  }
  await page.setViewportSize({ width: 1280, height: 800 }); await ev(() => __game.settings.set('textSize', 'xl')); await page.waitForTimeout(300);
  await page.keyboard.press('p');
  const tall = await settle('.ph-wrap'); ok(inside(tall) && tall.r - tall.l > 330, 'phone grows with Extra large on a taller screen and still fits (1280x800)', tall);
  await shot(page, 'xl_phone_tall');
  await page.keyboard.press('p'); await page.waitForTimeout(800);
  await page.setViewportSize({ width: 960, height: 600 });
  await ev(() => __game.settings.set('textSize', 'normal'));

  console.log('save slots');
  await ev(() => { __game.player.stats.money = 123.45; });
  const saved = await ev(() => __game.ui.save('2'));
  ok(!!saved, 'save to slot 2', saved);
  ok(await ev(() => !!document.querySelector('.sp-saving.on')), 'saving indicator shows');
  await shot(page, 'indicator');
  ok(fs.existsSync(path.join(tmp, 'manual2.json')), 'manual2.json written to the (temporary) saves folder');
  await ev(() => { __game.player.stats.money = 5; });
  ok(await ev(() => __game.ui.loadGame('2')), 'load slot 2');
  ok((await ev(() => __game.player.stats.money)) === 123.45, 'slot 2 restores the money (123.45)');
  const slots = await ev(() => __game.ui.listSlots());
  ok(slots.find((s) => s.slot === '2')?.exists && slots.find((s) => s.slot === '2').meta?.day >= 1 && !slots.find((s) => s.slot === '1').exists, 'listSlots: slot 2 has day/time meta, slot 1 empty', slots);
  await ev(() => __game.ui.save('auto'));
  await ev(() => __game.ui.openPanel('saves')); await page.waitForTimeout(700);
  await shot(page, 'saves');
  const savesTxt = await ev(() => document.querySelector('.sp-saves').innerText);
  ok(/Autosave/.test(savesTxt) && /Slot 2/.test(savesTxt) && /Day \d+/.test(savesTxt), 'Save & load page shows autosave and slot names with in-game day', savesTxt.slice(0, 120));
  await page.click('[data-do=del][data-s="2"]'); await page.waitForFunction(() => /Delete this save/.test(document.querySelector('.sp-saves').innerText), null, { timeout: 8000 }).catch(() => {}); // the page repaints after a fetch, which can take a while on a busy machine
  ok(await ev(() => /Delete this save/.test(document.querySelector('.sp-saves').innerText)), 'delete asks for confirmation');
  await shot(page, 'saves_confirm');
  await page.click('[data-do=no]'); await page.waitForTimeout(200);
  ok(fs.existsSync(path.join(tmp, 'manual2.json')), 'Keep leaves the file alone');
  await page.click('[data-do=del][data-s="2"]'); await page.waitForTimeout(200); await page.click('[data-do=delete]'); await page.waitForTimeout(500);
  ok(!fs.existsSync(path.join(tmp, 'manual2.json')) && fs.readdirSync(path.join(tmp, 'deleted')).filter((f) => !f.includes('.snapshot')).length === 1, 'confirmed delete moves the file to saves/deleted/ (recoverable)');
  await ev(() => __game.ui.closePanel());

  console.log('old single save');
  await ev(() => { __game.player.stats.money = 77.7; });
  await ev(() => __game.ui.save('auto'));
  const legacy = JSON.parse(fs.readFileSync(path.join(tmp, 'slot1.json'), 'utf8')); delete legacy.meta; delete legacy.savedAt; // what the old game wrote
  server.kill(); await new Promise((r) => setTimeout(r, 400));
  for (const f of fs.readdirSync(tmp)) if (f !== 'minds' && f !== 'library') fs.rmSync(path.join(tmp, f), { recursive: true, force: true });
  fs.writeFileSync(path.join(tmp, 'slot1.json'), JSON.stringify(legacy));
  server = await startServer();
  ok(fs.existsSync(path.join(tmp, 'backup', 'slot1-before-slots.json')), 'server backed the old save up before anything else');
  await boot();
  ok(await ev(() => __game.ui.hasSave()), 'old save is found');
  const ls = await ev(() => __game.ui.listSlots());
  ok(ls[0].exists && ls[0].slot === 'auto' && ls[0].worldSeconds != null, 'old save appears as the autosave', ls[0]);
  await ev(() => { __game.player.stats.money = 1; });
  ok(await ev(() => __game.ui.loadGame()), 'old single save loads (Continue)');
  ok((await ev(() => __game.player.stats.money)) === 77.7, 'old save restored the money (77.7)');
  const before = fs.readFileSync(path.join(tmp, 'backup', 'slot1-before-slots.json'), 'utf8');
  await ev(() => __game.ui.save('auto'));
  ok(JSON.parse(fs.readFileSync(path.join(tmp, 'backup', 'slot1-before-slots.json'), 'utf8')).time.worldSeconds === legacy.time.worldSeconds && before.length > 100, 'the pre-migration backup is untouched by later saves');
  const bk = fs.readdirSync(path.join(tmp, 'backup'));
  ok(bk.some((f) => /^auto-\d+\.json$/.test(f)), 'overwriting the autosave keeps a rolling backup', bk);

  console.log('diary, town save, new tips');
  ok(await ev(() => __game.keys.code('diary') === 'KeyN' && !!document.querySelector('body')), 'diary action is bound to N by default');
  ok(await ev(() => !['moveUp', 'moveDown', 'moveLeft', 'moveRight', 'sprint', 'jump', 'interactE', 'interactF', 'interactG', 'pause', 'indL', 'indR', 'map', 'journal', 'bag', 'ledger', 'phone', 'menu', 'xray', 'perf'].some((a) => __game.keys.code(a) === 'KeyN')), 'N clashes with no other action');
  await ev(() => __game.ui.openPanel('menu')); await page.waitForTimeout(500);
  const menuTxt = await ev(() => document.querySelector('.sp-menu').innerText);
  ok(/The Merrowby Diary/.test(menuTxt) && /Things to try/.test(menuTxt), 'Esc menu has The Merrowby Diary', menuTxt.slice(0, 160));
  await shot(page, 'menu');
  await page.evaluate(() => [...document.querySelectorAll('.sp-menu .sp-btn')].find((b) => /Diary/.test(b.innerText))?.click()); await page.waitForTimeout(800);
  ok(await ev(() => !__game.ui.openPanelName && __game.ui.modalOpen), 'Diary menu entry closes the menu and opens the diary');
  await shot(page, 'diary');
  await page.keyboard.press('Escape'); await page.waitForTimeout(600);
  ok(await ev(() => !__game.ui.modalOpen), 'Esc closes the diary');
  await page.keyboard.press('n'); await page.waitForTimeout(800);
  ok(await ev(() => __game.ui.modalOpen && !__game.ui.openPanelName), 'N opens the diary');
  await page.keyboard.press('Escape'); await page.waitForTimeout(600);
  const T0 = await ev(() => { const T = __game.town; T.chat.say ? 0 : 0; return { n: T.chat.list(300).length, has: !!T.serialize }; });
  ok(T0.has, 'town module present with serialize()');
  await ev(() => { __game.town.chat.post({ from: 'player', text: 'saved-line', kind: 'chat' }); });
  const n1 = await ev(() => __game.town.chat.list(300).length), pj = await ev(() => JSON.stringify(__game.town.projects.current() || null));
  await ev(() => __game.ui.save('3'));
  const saved3 = JSON.parse(fs.readFileSync(path.join(tmp, 'manual3.json'), 'utf8'));
  ok(!!saved3.town, 'save file has a top-level town block');
  await ev(() => { __game.town.chat.post({ from: 'player', text: 'after-save-line', kind: 'chat' }); });
  ok(await ev(() => __game.ui.loadGame('3')), 'load slot 3');
  await page.waitForTimeout(500);
  const n2 = await ev(() => __game.town.chat.list(300).length), pj2 = await ev(() => JSON.stringify(__game.town.projects.current() || null));
  ok(n2 === n1 && pj2 === pj, 'town round-trip: chat and project state restored, not duplicated', { n1, n2 });
  ok(!(await ev(() => __game.town.chat.list(300).some((m) => m.text === 'after-save-line'))), 'post-save chat line is gone after load');
  await ev(() => { __game.debug.tips.hide(); __game.debug.tips.setNear(null); { const t = { ...__game.settings.get('tipsSeen') }; delete t.waitUntil; __game.settings.set('tipsSeen', t); } __game.debug.tips.setSeconds(50); __game.bus.emit('phones:plan', { id: 'y', npc: 'a', state: 'travel', kind: 'meet' }); });
  const wu = await sees('waitUntil'); ok(wu === 'waitUntil', 'Wait until tip after a plan is agreed', wu);
  await ev(() => { __game.debug.tips.hide(); __game.bus.emit('minds:rumour', { id: 'r1', state: 'started', claim: 'x' }); });
  ok((await sees('rumour')) === 'rumour', 'rumour tip: not everything you hear is true');
  await ev(() => { __game.debug.tips.hide(); __game.bus.emit('town:election', { phase: 'polling' }); });
  ok((await sees('polling')) === 'polling', 'polling day tip');
  await ev(() => { __game.debug.tips.hide(); __game.bus.emit('ui:wait', { state: 'start' }); });
  ok(await ev(() => __game.ui.tried('wait')), 'waiting until a meet-up ticks Things to try');

  console.log('population note');
  await ev(() => __game.ui.openPanel('settings')); await page.waitForTimeout(400);
  ok(await ev(() => /100 people: smoother on modest PCs\. 130: every job filled/.test(document.querySelector('.sp-set').innerText)), 'settings shows the 100 / 130 people note');
  await shot(page, 'settings');

  console.log(errors.length ? `\npage errors:\n${[...new Set(errors)].slice(0, 10).join('\n')}` : '\nno page errors');
  console.log(`\n${pass} passed, ${fail} failed`);
  await browser.close(); server.kill();
  fs.rmSync(tmp, { recursive: true, force: true });
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); try { fs.rmSync(tmp, { recursive: true, force: true }); } catch {} process.exit(2); });
