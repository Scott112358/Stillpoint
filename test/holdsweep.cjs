// Hold sweep (offline brains): time.hold has owners, so it is true while anything non-live is open and false once all of
// it is closed, whichever way it closed. Panel keys do nothing over the phone, diary, wait dialog or a thought; the quest
// tracker, quest toasts and the clock do nothing over other modals or cutscenes; Esc from a slider, select or checkbox;
// the Esc > Settings > Controls back chain; rebinding reaches the hints and the wait; the picker's resize leak; focus
// after closing; a load or the title clears every owner; Wait until after the Present ending.
//   npm run build -- --out=dist-fix1
//   DIST=dist-fix1 SHOT_PORT=5261 node test/holdsweep.cjs
const { chromium } = require('playwright');
const path = require('path');
const root = path.join(__dirname, '..');

function startServer() {
  const port = +(process.env.SHOT_PORT || 0) || 5300 + Math.floor(Math.random() * 600);
  const env = { PORT: String(port), DIST: process.env.DIST || 'dist-fix1' };
  return require('./offline.cjs').ready({ env, cwd: root });
}
const results = []; const check = (name, ok, detail) => { results.push({ name, ok: !!ok }); console.log(`${ok ? 'PASS' : `FAIL  ${JSON.stringify(detail)}\n     `}  ${name}`); };

(async () => {
  const { child, port } = await startServer();
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
  const errors = [], warns = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`[error] ${m.text()}`); if (m.type() === 'warning' && /\[time\]/.test(m.text())) warns.push(m.text()); });
  page.on('pageerror', (e) => errors.push(`[pageerror] ${e.message}`));
  const ev = (fn, arg) => page.evaluate(fn, arg);
  const wait = (ms = 250) => page.waitForTimeout(ms);
  const press = async (k) => { await page.keyboard.press(k); await wait(); };
  const st = () => ev(() => { const g = window.__game, u = g.ui; return { hold: g.time.hold, holders: [...g.time.holders], panel: u.openPanelName, phone: !!g.phones?.ui?.isOpen, diary: !!document.querySelector('.dy-scrim.on'), waitDlg: !!u.waitDialogOpen, pick: !!u.pickOpen, shop: !!u.shopOpen, dlg: !!u.dialogueOpen, modal: !!u.modalOpen, hard: !!u.hardModal }; });
  const allClosed = (s) => !s.hold && !s.holders.length && !s.panel && !s.phone && !s.diary && !s.waitDlg && !s.pick && !s.shop && !s.modal;
  // does the world clock move right now?
  const moving = async () => { const a = await ev(() => window.__game.time.worldSeconds); await wait(500); return (await ev(() => window.__game.time.worldSeconds)) > a; };
  try {
    await page.goto(`http://127.0.0.1:${port}/index.html?notitle=1&skipprologue=1&q=low&brain=offline&time=11:00`, { waitUntil: 'load', timeout: 180000 });
    await page.waitForFunction(() => window.__game && window.__game.ready, null, { timeout: 180000 });
    await wait(2500);
    await ev(() => { const G = window.__game, p = G.player.position; G.story._story.quests.start('chalk', { marker: { x: p.x + 40, z: p.z - 30 } }); });
    await wait(400);
    check('nothing open: no hold, the world runs', allClosed(await st()) && await moving(), await st());

    console.log('-- 1. panel keys under other modals');
    for (const [k, name] of [['i', 'bag'], ['j', 'journal'], ['m', 'map'], ['l', 'ledger']]) {
      await press('p'); const a = await st();
      await press(k); const b = await st();
      await press('p'); const c = await st();
      check(`phone, ${k.toUpperCase()}: no ${name} under it; closing the phone leaves nothing held`, a.phone && a.hold && !b.panel && b.phone && b.hold && allClosed(c), { a, b, c });
    }
    await page.click('.sp-clockcard'); await wait(); const w1 = await st();
    await press('j'); const w2 = await st();
    await press('Escape'); const w3 = await st();
    check('clock card opens the wait dialog (held); J does nothing; Esc closes all', w1.waitDlg && w1.hold && w2.waitDlg && !w2.panel && allClosed(w3), { w1, w2, w3 });
    check('the world runs again after the wait dialog', await moving());
    await press('n'); const d1 = await st();
    await press('j'); const d2 = await st();
    await press('p'); const d3 = await st();
    await press('Escape'); const d4 = await st();
    check('diary (held): J and P do nothing; Esc closes all', d1.diary && d1.hold && !d2.panel && d2.diary && !d3.phone && d3.hold && allClosed(d4), { d1, d2, d3, d4 });
    await ev(() => { const g = window.__game; g.time.setPaused(true, 'player'); const n = g.npcs.list[0]; g.ui.showThought({ npc: n, name: n.name, text: 'test', deep: () => ({ name: n.name, thought: 'test', you: { word: 'nobody' } }) }); g.ui.thoughtApi.open(); });
    await wait(); const t1 = await ev(() => document.querySelector('.th-deep.on') != null);
    await press('j'); const t2 = await st();
    await press('Escape'); const t3 = await st(); const t4 = await ev(() => document.querySelector('.th-deep.on') != null);
    await ev(() => window.__game.time.setPaused(false, 'player')); await wait();
    check('frozen mind: J does nothing; Esc lets go, no menu opens', t1 && !t2.panel && !t3.panel && !t4, { t1, t2, t3, t4 });

    console.log('-- 2. tracker, toast, clock, chips over other modals and cutscenes');
    let tn = 0;
    const clicks = async () => ev((n) => { const g = window.__game; const t = g.ui.toast(`A quest ${n}`, { kind: 'quest', secs: 1 }); t.click(); document.querySelector('.sp-quest').click(); return g.ui.openPanelName; }, ++tn);
    const closedBehind = async (label, open, close, expectHold = true, panel = null) => {
      await ev(open); await wait();
      const a = await st(); const p = await clicks(); await ev(() => document.querySelector('.sp-clockcard').click()); await wait(); const b = await st();
      await ev(close); await wait(); const c = await st();
      check(`${label}: tracker, toast and clock do nothing; closing it leaves nothing held`, a.hold === expectHold && p === (panel || null) && b.panel === (panel || null) && (label === 'wait dialog' ? b.waitDlg : !b.waitDlg) && b.hold === expectHold && allClosed(c), { a, p, b, c });
    };
    await closedBehind('dialogue', () => { const g = window.__game; g.ui.openDialogue({ npc: g.npcs.list[0], title: 'Test', opening: 'Hello', onPlayerSay: async () => 'Yes', suggestions: [], allowFreeText: true }); }, () => window.__game.ui.closeDialogue(), false);
    await closedBehind('bus-stop picker', () => { const g = window.__game, p = g.player.position; window.__pick = g.ui.pickOnMap({ title: 'T', points: [{ id: 'a', label: 'A', x: p.x, z: p.z }] }); }, () => window.__game.ui.closePick());
    await closedBehind('shop', () => { window.__game.ui.openShop({ title: 'T', items: [], onBuy: () => true }); }, () => window.__game.ui.closeShop());
    await closedBehind('wardrobe', () => { window.__game.ui.openWardrobe(); }, () => window.__game.ui.closeWardrobe());
    await closedBehind('wait dialog', () => { window.__game.ui.openWait(); }, () => window.__game.ui.closeWait());
    await closedBehind('phone', () => { window.__game.phones.ui.open(); }, () => window.__game.phones.ui.close());
    await closedBehind('diary', () => { window.__game.diary.open(); }, () => window.__game.diary.close());
    await closedBehind('Esc menu', () => { window.__game.ui.openPanel('menu'); }, () => window.__game.ui.closePanel(), true, 'menu');
    for (const flag of ['inScene', 'prologueRunning']) {
      await ev((f) => { window.__game.story._story[f] = true; }, flag);
      const p = await clicks(); await ev(() => document.querySelector('.sp-clockcard').click()); await wait(); const b = await st();
      await ev((f) => { window.__game.story._story[f] = false; }, flag);
      check(`story.${flag}: tracker, toast and clock do nothing`, !p && allClosed(b), { p, b });
    }
    await ev(() => document.querySelector('.sp-quest').click()); await wait(); const q1 = await ev(() => ({ panel: window.__game.ui.openPanelName, tab: window.__game.debug.mapView.tab, hold: window.__game.time.hold }));
    await ev(() => { const g = window.__game; g.debug.mapView.setTab('places'); g.ui.toast('Another quest', { kind: 'quest', secs: 1 }).click(); }); await wait(); const q2 = await ev(() => ({ panel: window.__game.ui.openPanelName, tab: window.__game.debug.mapView.tab }));
    await press('Escape'); const q3 = await st();
    check('with nothing up the tracker opens the Quests tab; over the map a toast switches tab', q1.panel === 'map' && q1.tab === 'quests' && q1.hold && q2.panel === 'map' && q2.tab === 'quests' && allClosed(q3), { q1, q2, q3 });
    await ev(() => window.__game.ui.openPanel('journal')); await wait(); const j0 = await ev(() => { const g = window.__game; g.ui.toast('A third quest', { kind: 'quest', secs: 1 }).click(); return g.ui.openPanelName; }); await wait();
    await press('Escape');
    check('over the journal a quest toast swaps to the map', j0 === 'map' && allClosed(await st()), { j0 });
    await ev(() => { document.querySelector('.sp-quest').classList.add('none'); });
    const pe = await ev(() => getComputedStyle(document.querySelector('.sp-quest')).pointerEvents);
    await ev(() => { document.querySelector('.sp-quest').classList.remove('none'); });
    check('9. an empty quest tracker takes no clicks', pe === 'none', pe);

    console.log('-- 3. Esc from form controls');
    for (const [label, sel] of [['slider', '[data-k=volMaster]'], ['select', '[data-q]']]) {
      await ev(() => window.__game.ui.openPanel('settings')); await wait(400);
      await ev((s) => document.querySelector(s).focus(), sel); await wait(100);
      await press('Escape'); const s = await st(); const f = await ev(() => document.activeElement === document.body || document.activeElement == null);
      check(`Esc with a ${label} focused closes the panel and blurs it`, allClosed(s) && f, { s, f });
    }
    await ev(() => { const g = window.__game; g.ui.openPanel('settings'); const c = document.createElement('input'); c.type = 'checkbox'; c.id = 'hs-cb'; document.querySelector('.sp-scrim.on .sp-pb').appendChild(c); c.focus(); }); await wait(300);
    await press('Escape'); check('Esc with a checkbox focused closes the panel', allClosed(await st()), await st());
    await ev(() => { window.__game.ui.openPanel('settings'); }); await wait(400);
    await ev(() => document.querySelector('[data-model=chat]').focus()); await page.keyboard.type('j'); await press('Escape'); const ty = await st();
    await ev(() => { const i = document.querySelector('[data-model=chat]'); i.value = i.value.slice(0, -1); i.blur(); window.__game.ui.closePanel(); }); await wait();
    check('Esc and letters stay in a text box', ty.panel === 'settings' && allClosed(await st()), ty);

    console.log('-- 4. the back chain');
    await ev(() => { window.__seen = []; window.__game.bus.on('ui:panel', (e) => window.__seen.push(e.name)); });
    await press('Escape'); const b0 = await st();
    await ev(() => [...document.querySelectorAll('.sp-menu button')].find((b) => /Settings/.test(b.textContent)).click()); await wait(); const b1 = await st();
    await ev(() => document.querySelector('[data-controls]').click()); await wait(); const b2 = await st();
    const seen = await ev(() => window.__seen.slice());
    await press('Escape'); const b3 = await st();
    await press('Escape'); const b4 = await st();
    await press('Escape'); const b5 = await st();
    check('Esc > Settings > Controls opens directly, no wasted menu in between', b0.panel === 'menu' && b1.panel === 'settings' && b2.panel === 'controls' && seen.join() === 'menu,settings,controls', { seen });
    check('Esc, Esc, Esc walks controls > settings > menu > play, held until the end', b2.hold && b3.panel === 'settings' && b3.hold && b4.panel === 'menu' && b4.hold && allClosed(b5), { b3, b4, b5 });
    await press('Escape'); await ev(() => [...document.querySelectorAll('.sp-menu button')].find((b) => /^Map/.test(b.textContent)).click()); await wait(); const m1 = await st();
    await press('Escape'); check('Esc menu > Map: held; Esc goes straight back to play', m1.panel === 'map' && m1.hold && allClosed(await st()), m1);

    console.log('-- owners');
    await ev(() => window.__game.ui.openPanel('ledger')); await wait(); const l1 = await st();
    check('the live Ledger does not hold', l1.panel === 'ledger' && !l1.hold && await moving(), l1);
    await press('Escape');
    await ev(() => { const g = window.__game; g.ui.openPanel('journal'); g.debug.hud.away(true); }); await wait(); const a1 = await st();
    await ev(() => window.__game.ui.closePanel()); await wait(); const a2 = await st();
    await ev(() => window.__game.debug.hud.away(false)); await wait(); const a3 = await st();
    check('away and a panel hold apart: one letting go leaves the other', a1.holders.length === 2 && a2.hold && a2.holders.join() === 'away' && allClosed(a3), { a1, a2, a3 });
    await ev(() => { const g = window.__game; g.time.holdBy('nobody', true); });
    await page.waitForFunction(() => !window.__game.time.hold, null, { timeout: 15000 }).catch(() => {}); const h1 = await st();
    check('a holder with no modal is let go', !h1.hold, h1);
    await ev(() => { const g = window.__game; g.ui.openPanel('journal'); g.ui.popModal('panel:journal'); }); const h2 = await st();
    await ev(() => window.__game.ui.closePanel()); await wait();
    check('popping a modal releases its hold', !h2.holders.includes('panel:journal') && allClosed(await st()), h2);

    console.log('-- 5/6. rebinding');
    await ev(() => { const K = window.__game.keys; K.set('pause', 'KeyT'); K.set('map', 'KeyK'); K.set('journal', 'KeyU'); K.set('bag', 'KeyB'); K.set('moveUp', 'KeyO'); }); await wait(300);
    const hints = await ev(() => { const g = window.__game; g.time.setPaused(true, 'player'); return { hints: document.querySelector('.sp-hints').textContent, title: document.querySelector('.sp-pausebtn').title, mm: document.querySelector('.sp-mm-btn').title, mmT: document.querySelector('.sp-mm-btn').textContent, block: g.ui.waitBlocked() }; });
    await wait(400);
    const cap = await ev(() => document.querySelector('.sp-pf-cap').textContent);
    await ev(() => window.__game.time.setPaused(false, 'player')); await wait();
    check('hint bar, pause button, minimap and wait message follow the rebinding', /TPause/.test(hints.hints) && /UJournal/.test(hints.hints) && /KMap/.test(hints.hints) && /BBag/.test(hints.hints) && /\(T\)/.test(hints.title) && /\(K\)/.test(hints.mm) && hints.mmT === 'K' && /press T/.test(hints.block), hints);
    check('pause caption says the rebound key', /T RESUMES/.test(cap), cap);
    const startWait = () => ev(() => { const g = window.__game; g.ui.waitUntil(g.time.worldSeconds + 3600 * 6, { reason: 'test' }); return g.ui.waiting; });
    await startWait(); await press('w'); await press('q'); const w5 = await ev(() => window.__game.ui.waiting);
    await press('o'); const w6 = await ev(() => window.__game.ui.waiting);
    await startWait(); await press('t'); const w7 = await ev(() => ({ w: window.__game.ui.waiting, p: window.__game.time.paused })); await ev(() => window.__game.time.setPaused(false, 'player'));
    await startWait(); await press('ArrowUp'); const w8 = await ev(() => window.__game.ui.waiting);
    check('the wait stops on the rebound keys and arrows, not the old ones', w5 && !w6 && !w7.w && !w8, { w5, w6, w7, w8 });
    await ev(() => { const g = window.__game; const R = g.debug.activities.A.run; R.start({ id: 'hs', cancel: true, dur: null }); R.cur.t = 1; }); await wait(); // past the half second that ignores the key that started it
    await press('w'); const r1 = await ev(() => window.__game.debug.activities.A.run.busy);
    await press('o'); const r2 = await ev(() => window.__game.debug.activities.A.run.busy);
    if (r2) await ev(() => window.__game.debug.activities.A.run.stop('test'));
    check('an activity cancels on the rebound move key, not the old one', r1 && !r2, { r1, r2 });
    await ev(() => window.__game.keys.reset()); await wait(200);
    const rs = await ev(() => document.querySelector('.sp-hints').textContent);
    check('Reset puts the hints back', /QPause/.test(rs) && /MMap/.test(rs), rs);

    console.log('-- 7. the picker leak');
    const leak = await ev(async () => { const g = window.__game, p = g.player.position, n0 = g.onResize?.length; for (let i = 0; i < 3; i++) { const pr = g.ui.pickOnMap({ title: 'T', points: [{ id: 'a', label: 'A', x: p.x, z: p.z }] }); await new Promise((r) => setTimeout(r, 120)); g.ui.closePick(); await pr; } return { n0, n1: g.onResize?.length, hold: g.time.hold }; });
    check('three pickers leave ctx.onResize as it was', leak.n0 != null && leak.n0 === leak.n1 && !leak.hold, leak);

    console.log('-- 8. focus after closing');
    await ev(() => window.__game.ui.openPanel('settings')); await wait(400);
    await page.click('[data-t=minimap]'); await wait(100); const v0 = await ev(() => window.__game.settings.get('minimap'));
    await press('Escape'); await press('Enter'); const v1 = await ev(() => window.__game.settings.get('minimap'));
    await ev((v) => window.__game.settings.set('minimap', !!v), !v0);
    check('Enter after closing Settings flips nothing', v0 === v1, { v0, v1 });
    const bag = await ev(() => { const g = window.__game, I = g.player.inventory; if (!I.has('water')) I.add({ id: 'water', name: 'Water', energy: 1 }, 2); g.ui.openPanel('bag'); return I.get?.('water')?.qty ?? 0; }); await wait(300);
    const eatBtn = await ev(() => { const r = [...document.querySelectorAll('.sp-bag .sp-item')].find((c) => /Water/.test(c.textContent)); r?.querySelector('button')?.setAttribute('data-hs', '1'); return !!r; });
    if (eatBtn) { await page.click('[data-hs="1"]'); await wait(150); }
    const q0 = await ev(() => window.__game.player.inventory.get?.('water')?.qty ?? 0);
    await ev(() => { const b = document.querySelector('.sp-bag button'); b?.focus(); });
    await press('Escape'); await press('Enter'); const q1b = await ev(() => window.__game.player.inventory.get?.('water')?.qty ?? 0);
    check('the bag button works, and Enter after closing does not re-trigger it', eatBtn && q0 < bag && q1b === q0, { bag, q0, q1b });

    console.log('-- 10. Wait until after the Present ending');
    const pre = await ev(async () => { const g = window.__game; g.story._story.prologueRunning = true; const a = g.ui.waitBlocked(); g.story._story.prologueRunning = false; return a; });
    check('refused during the prologue', /Not now/.test(pre || ''), pre);

    console.log('-- save / load / title');
    const saved = await ev(() => window.__game.ui.save('1'));
    check('saved to a slot (temp folder)', !!saved, saved);
    await ev(() => window.__game.diary.open()); await wait();
    const lo = await ev(async () => { const g = window.__game; const ok = await g.ui.loadGame('1'); return { ok, hold: g.time.hold, holders: [...g.time.holders], modal: g.ui.modalOpen }; }); await wait();
    check('loading over the open diary closes it and clears every owner', lo.ok && !lo.hold && !lo.holders.length && !lo.modal && allClosed(await st()), lo);
    await ev(() => { window.__game.phones.ui.open(); }); await wait();
    await ev(async () => { await window.__game.ui.loadGame('1'); }); await wait();
    check('loading over the phone closes it and clears every owner', allClosed(await st()), await st());
    await press('Escape'); await ev(() => [...document.querySelectorAll('.sp-menu button')].find((b) => /Save/.test(b.textContent)).click()); await page.waitForSelector('.sp-saves [data-do=load][data-s="1"]', { timeout: 30000 });
    await ev(() => document.querySelector('.sp-saves [data-do=load][data-s="1"]').click());
    await page.waitForFunction(() => !window.__game.ui.openPanelName, null, { timeout: 60000 }).catch(() => {}); await wait(); const sv = await st(); // a load takes a while: it settles the mind store first
    check('Load from Esc > Save & load ends in play, not back on the menu', allClosed(sv), sv);
    check('the world runs after a load', await moving());

    // the Present ending last but one: it takes the power away for good
    await ev(() => { window.__game.story.playEnding('present'); }); await wait(600);
    const after = await ev(() => { const g = window.__game; return { playing: !!g.story._story.endings.playing, opened: g.ui.openWait() }; }); // an ending is a cutscene
    await ev(() => { const g = window.__game; g.story._story.endings.playing = false; document.querySelector('.story-credits')?.remove(); g.ui.letterbox(false); }); await wait();
    const after2 = await ev(() => { const g = window.__game; return { canPause: g.time.canPause, blocked: g.ui.waitBlocked(), hold: g.time.hold, opened: g.ui.openWait(), dlg: g.ui.waitDialogOpen }; });
    await ev(() => window.__game.ui.closeWait());
    check('after the Present ending canPause is off but Wait until still works', after.playing && !after.opened && !after2.canPause && !after2.blocked && after2.opened && after2.dlg, { after, after2 });

    await press('Escape'); await ev(() => [...document.querySelectorAll('.sp-menu button')].find((b) => /Quit/.test(b.textContent)).click()); await wait(900);
    const ti = await st(); const tt = await ev(() => window.__game.ui.titleOpen);
    check('Quit to title: no panel, no hold', tt && !ti.hold && !ti.holders.length && !ti.panel, ti);
    await ev(() => { window.__game.ui.titleOpen = false; window.__game.phones.ui.open(); window.__game.ui.titleOpen = true; window.__game.ui.showTitle(); }); await wait(300); const t2b = await st();
    check('the title closes the phone and clears every owner', !t2b.phone && !t2b.hold && !t2b.holders.length, t2b);
  } catch (e) { check(`sweep ran to the end: ${e.message}`, false, e.stack); }
  check('no stuck-hold or stray-write warnings', !warns.filter((w) => !/nobody/.test(w)).length, warns);
  check('no page errors', !errors.length, errors.slice(0, 6));
  await browser.close(); child.kill();
  const bad = results.filter((r) => !r.ok); console.log(`\n${results.length - bad.length}/${results.length} passed`); if (bad.length) { console.log(bad.map((b) => `  FAIL ${b.name}`).join('\n')); process.exitCode = 1; }
})();
