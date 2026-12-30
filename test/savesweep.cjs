// Save sweep: slots, per-slot snapshots of memories and books, Continue, failed saves, old saves.
//   npm run build -- --out=dist-fix2 && DIST=dist-fix2 SHOT_PORT=5262 node test/savesweep.cjs
// Runs its own servers against fresh temporary folders. An optional synthetic STILLPOINT_LEGACY_FIXTURE is read and
// compared before and after. Shots go to shots/save_*.png.
const { chromium } = require('playwright');
const crypto = require('crypto'), fs = require('fs'), os = require('os'), path = require('path');
const root = path.join(__dirname, '..');
const PORT = +(process.env.SHOT_PORT || 5262), DIST = process.env.DIST || 'dist-fix2';
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'sp-savesweep-'));
const fixture = process.env.STILLPOINT_LEGACY_FIXTURE
  ? fs.realpathSync(process.env.STILLPOINT_LEGACY_FIXTURE) : path.join(tmp, 'unused-fixture');
const rel = path.relative(path.join(root, 'saves'), fixture);
if (!path.isAbsolute(rel) && rel.split(path.sep)[0] !== '..') {
  throw Error('Use a synthetic fixture outside saves/');
}
fs.mkdirSync(tmp, { recursive: true });
let pass = 0, fail = 0;
const ok = (c, m, extra) => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (extra !== undefined ? '  -> ' + JSON.stringify(extra).slice(0, 400) : '')); } };

function listing(dir, base = dir, out = []) { // names, sizes and contents of everything under dir
  for (const e of fs.existsSync(dir) ? fs.readdirSync(dir, { withFileTypes: true }) : []) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) listing(p, base, out); else out.push(`${path.relative(base, p)} ${crypto.createHash('md5').update(fs.readFileSync(p)).digest('hex')}`);
  }
  return out;
}
const fixtureBefore = listing(fixture).sort().join('\n');

function startServer(dir, port) {
  const env = { PORT: String(port), DIST, SAVES_DIR: dir };
  return require('./offline.cjs').ready({ saveDir: env.SAVES_DIR, env, cwd: root }).then(result => result.child);
}
const Q = 'q=low&skipprologue=1&time=10:00&npcs=40&brain=offline&mindsio=1';
const NEWGAME = (port) => `http://127.0.0.1:${port}/index.html?notitle=1&autosave=1&${Q}`;
const TITLE = (port) => `http://127.0.0.1:${port}/index.html?${Q}`;
const inTmp = (...p) => path.join(tmp, ...p);
const snapFiles = (base, dir = tmp) => { try { return fs.readdirSync(path.join(dir, 'snapshots')).filter((f) => f.startsWith(base + '-')); } catch { return []; } };
const archives = (dir = tmp) => fs.readdirSync(dir).filter((f) => /^minds-\d+$/.test(f)).length;

(async () => {
  fs.mkdirSync(path.join(root, 'shots'), { recursive: true });
  let server = await startServer(tmp, PORT);
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
  const bctx = await browser.newContext({ viewport: { width: 960, height: 600 } });
  const page = await bctx.newPage(); const errors = [];
  page.on('pageerror', (e) => errors.push('[pageerror] ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/ERR_FAILED|Failed to load resource/.test(m.text())) errors.push('[console] ' + m.text()); });
  const ev = (fn, arg) => page.evaluate(fn, arg);
  const running = () => page.waitForFunction(() => window.__game && window.__game.ready && window.__game.ui?.gameStarted && !window.__game.ui.titleOpen, null, { timeout: 180000 });
  const bootNew = async () => { await page.goto(NEWGAME(PORT), { waitUntil: 'load', timeout: 180000 }); await running(); await page.waitForFunction(() => __game.library?.notices().some((n) => n.kind === 'info'), null, { timeout: 120000 }); await page.waitForTimeout(800); };
  // helpers that live in the page
  const install = () => ev(() => {
    const g = window.__game, M = g.debug.minds.M; window.__M = M;
    window.__who = M.sys.list.filter((n) => n.age >= 20 && n.age < 65 && n.role !== 'story').slice(0, 6).map((n) => n.id);
    window.__mem = (id, text) => g.minds.add(id, { kind: 'talk', text, priority: 'high', valence: 0.1 });
    window.__has = (id, text) => g.minds.file(id).memories.some((m) => m.text.includes(text));
    window.__flush = async () => { await M.flushNow(); await M.settled(); };
    return window.__who;
  });

  console.log('snapshots: a slot brings its own memories, rumours and books back');
  await bootNew();
  const who = await install(); const [a, b, c] = who;
  await ev(async ([a, b]) => {
    __mem(a, 'MEM-BEFORE the save'); __game.player.stats.money = 111; __game.debug.library.forceAware(b);
    await __game.debug.library.publishStub(a, 'Early Book'); await __flush();
  }, [a, b]);
  ok(!!(await ev(() => __game.ui.save('1'))), 'save to slot 1');
  const m1 = JSON.parse(fs.readFileSync(inTmp('manual1.json'), 'utf8'));
  ok(m1.snap?.id && m1.snap.minds && m1.snap.library, 'the save names its snapshot', m1.snap);
  ok(m1.minds.files == null, 'the save itself stays small (no memory files in it)');
  const snap1 = snapFiles('manual1'); ok(snap1.length === 1 && snap1[0] === `manual1-${m1.snap.id}.json`, 'one snapshot file, named after the save', snap1);
  const bundle = JSON.parse(fs.readFileSync(inTmp('snapshots', snap1[0]), 'utf8'));
  ok(bundle.minds[`${a}.json`]?.includes('MEM-BEFORE'), 'the snapshot holds the memory');
  ok(Object.values(bundle.library).some((t) => t.includes('Early Book')), 'the snapshot holds the book');
  const notices0 = await ev(() => __game.library.notices().length);
  await ev(async ([a, b, c]) => {
    __mem(a, 'MEM-AFTER the save'); __game.player.stats.money = 5;
    __game.minds.rumours.start({ key: 'pier', starter: b }); __game.minds.fixations.start(c, 'bins');
    await __game.debug.library.publishStub(a, 'Later Book'); await __flush();
  }, [a, b, c]);
  ok((await ev(() => __game.minds.rumours.list().length)) === 1 && (await ev((c) => !!__game.minds.fixations.of(c), c)), 'later: a rumour and a fixation start');
  ok(fs.readFileSync(inTmp('minds', `${a}.json`), 'utf8').includes('MEM-AFTER'), 'later: the memory reached the live folder');
  ok(await ev(() => __game.ui.loadGame('1')), 'load slot 1');
  const after = await ev(([a, b, c]) => ({
    before: __has(a, 'MEM-BEFORE'), later: __has(a, 'MEM-AFTER'), money: __game.player.stats.money, rumours: __game.minds.rumours.list().length, fix: !!__game.minds.fixations.of(c),
    rumourMems: __game.minds.file(b).memories.filter((m) => m.kind === 'rumour').length, fixFact: __game.minds.fact(c, 'fixation'), fixMems: __game.minds.file(c).memories.filter((m) => m.kind === 'fixation').length,
    books: __game.library.books().map((x) => x.title), notices: __game.library.notices().length,
  }), [a, b, c]);
  ok(after.before && !after.later, 'memories rewind: the earlier one is back, the later one gone', after);
  ok(after.money === 111, 'money rewinds too', after.money);
  ok(after.rumours === 0 && after.rumourMems === 0, 'the rumour and its memory are both gone', after);
  ok(!after.fix && after.fixMems === 0 && !after.fixFact, 'the fixation, its memory and its fact are all gone', after);
  ok(after.books.includes('Early Book') && !after.books.includes('Later Book'), 'the shelf rewinds', after.books.length);
  ok(after.notices === notices0, 'library notices rewind', after.notices);
  ok(!fs.readFileSync(inTmp('minds', `${a}.json`), 'utf8').includes('MEM-AFTER'), 'the live folder matches');
  ok(!fs.readdirSync(inTmp('library')).some((f) => { try { return fs.readFileSync(inTmp('library', f), 'utf8').includes('Later Book'); } catch { return false; } }), 'the later book left the live shelf');
  ok(JSON.parse(fs.readFileSync(inTmp('snapshots', 'before-load.json'), 'utf8')).minds[`${a}.json`]?.includes('MEM-AFTER'), 'what the load replaced is kept once (before-load.json)');
  await page.waitForTimeout(1500); await ev(() => __flush());
  ok(!fs.readFileSync(inTmp('minds', `${a}.json`), 'utf8').includes('MEM-AFTER'), 'nothing from before the load lands on the restored files afterwards');
  const r2 = await ev((b) => { const r = __game.minds.rumours.start({ key: 'pier', starter: b }); const ms = __game.minds.file(b).memories.filter((m) => m.key === `rumour:${r.id}`); return { id: r.id, n: ms.length, merged: ms[0]?.n || 1 }; }, b);
  ok(r2.n === 1 && r2.merged === 1, 'a new rumour starts clean, no merge into an old memory', r2);

  console.log('New Game, then an old slot');
  const arch0 = archives();
  await bootNew(); await install();
  ok(archives() === arch0 + 1, 'New Game archived the live minds folder');
  await ev((a) => __mem(a, 'MEM-NEWGAME'), a);
  const ng = await ev(([a, b]) => ({ before: __has(a, 'MEM-BEFORE'), aware: __game.library.isAware(b), books: __game.library.books().map((x) => x.title) }), [a, b]);
  ok(!ng.before && !ng.aware && !ng.books.includes('Early Book'), 'the new game starts without the old memories and books', ng);
  ok(await ev(() => __game.ui.loadGame('1')), 'load the old slot');
  const old = await ev(([a, b]) => ({ before: __has(a, 'MEM-BEFORE'), ng: __has(a, 'MEM-NEWGAME'), aware: __game.library.isAware(b), books: __game.library.books().map((x) => x.title), money: __game.player.stats.money }), [a, b]);
  ok(old.before && !old.ng, "the slot's memories are back, the new game's are gone", old);
  ok(old.aware && old.books.includes('Early Book'), 'the library state and its books are back together', old);
  ok(fs.readFileSync(inTmp('minds', `${a}.json`), 'utf8').includes('MEM-BEFORE'), 'and on disk');

  console.log('time.load: no real pause, no consequences');
  const pc = await ev(async () => {
    const g = __game, S = g.story._story, t = g.time; t.setPaused(true, 'player');
    S.mystery.armed = true; S.flags.playerPauses = 3; delete S.flags.chalkFeet; // armed: the next real stop would write the chalk mark
    const n = t.pauseCount; await g.ui.save('2'); t.setPaused(false, 'player');
    const says = []; const say = S.narrator.say; S.narrator.say = function (l, o) { says.push(l); return say.call(this, l, o); }; window.__says = says; window.__sayOff = () => { S.narrator.say = say; };
    await g.ui.loadGame('2'); // running, and the save was made stopped
    return { n, count: t.pauseCount, paused: t.paused, chalk: !!S.flags.chalkFeet, says: says.slice() };
  });
  ok(pc.count === pc.n, 'loading a stopped save does not count as a stop', pc);
  ok(pc.paused === true, 'a stopped save loads stopped', pc.paused);
  ok(!pc.chalk && !pc.says.some((l) => /written on the pavement/.test(JSON.stringify(l))), 'no chalk mark from a load', pc.says);
  const lr = await ev(async () => {
    const g = __game, t = g.time, S = g.story._story, m0 = g.debug.minds.M.stats.added;
    t.extraLived = 0; t.setPaused(true, 'player'); t.extraLived = 3 * 86400; await g.ui.save('2'); t.setPaused(false, 'player');
    t.setPaused(true, 'player'); t.extraLived = 0; S.director.pauseStartLived = 0; __says.length = 0; // stopped with little lived; the loaded clock has lived days more
    const sv = JSON.parse(JSON.stringify(g.time.serialize())); sv.paused = false; sv.extraLived = 3 * 86400; t.load(sv);
    const r = { says: __says.slice(), paused: t.paused, count: t.pauseCount }; __sayOff(); return r;
  });
  ok(lr.paused === false && !lr.says.length, 'no "long return" narration from a load', lr);
  const q = await ev(() => { const t = __game.time, n = t.pauseCount; t.setPaused(true, 'story'); const a = t.pauseCount; t.setPaused(false, 'story'); t.setPaused(true, 'player'); const b = t.pauseCount; t.setPaused(false, 'player'); return { story: a - n, player: b - n }; });
  ok(q.story === 0 && q.player === 1, "the story's re-pause (a failed Q in the prologue) isn't counted; the player's is", q);
  await ev(() => { __game.ui.closePanel?.(); });

  console.log('Esc > Save & load > Load resumes; a running activity stops');
  await ev(() => { __game.time.setPaused(false, 'player'); __game.player.stats.money = 444; const A = __game.debug.activities.A; A.state.staleKey = 1; });
  await ev(() => __game.ui.save('3'));
  const act0 = await ev(() => { const A = __game.debug.activities.A; A.state.laterKey = 1; delete A.state.staleKey; A.state.laterKey = 2; A.run.start({ id: 'sweep_test', dur: 500, exit: null }); return __game.activities.current; });
  ok(act0 === 'sweep_test', 'an activity is running');
  await ev(() => __game.ui.openPanel('menu')); await page.waitForTimeout(300);
  await ev(() => [...document.querySelectorAll('.sp-menu .sp-btn')].find((b) => /Save & load/.test(b.innerText)).click()); await page.waitForTimeout(800);
  ok(await ev(() => __game.ui.openPanelName === 'saves'), 'the Save & load page is open');
  await page.screenshot({ path: path.join(root, 'shots', 'save_panel.png') });
  await page.click('[data-do=load][data-s="3"]', { clickCount: 2, delay: 20 });
  await page.waitForFunction(() => !__game.ui.openPanelName, null, { timeout: 60000 }); await page.waitForTimeout(400);
  const res = await ev(() => ({ panel: __game.ui.openPanelName, modal: __game.ui.modalOpen, hold: __game.time.hold, money: __game.player.stats.money, current: __game.activities.current, anchored: __game.player.anchored, state: { ...__game.debug.activities.A.state } }));
  ok(!res.panel && !res.modal && !res.hold, 'after the load the game resumes: no menu, nothing holding time', res);
  ok(res.money === 444, 'and the save did load', res.money);
  ok(res.current === null && !res.anchored, 'the running activity stopped', res.current);
  ok(res.state.staleKey === 1 && !('laterKey' in res.state) && Array.isArray(res.state.darts ?? []), 'activity state is replaced, not merged', Object.keys(res.state));

  console.log('a failed server save and a newer local one');
  await ev(async (a) => { __game.player.stats.money = 111; await __game.ui.save('2'); }, a);
  await page.route('**/api/save?slot=2', (r) => r.abort());
  const where = await ev(async (a) => { __game.player.stats.money = 222; __mem(a, 'MEM-LOCAL'); return __game.ui.save('2'); }, a);
  await page.unroute('**/api/save?slot=2');
  ok(where === 'this browser', 'the server refuses, the save lands in this browser', where);
  const l2 = await ev(async (a) => { __game.player.stats.money = 1; __mem(a, 'MEM-TOO-LATE'); const row = (await __game.ui.listSlots()).find((s) => s.slot === '2'); const k = await __game.ui.loadGame('2'); return { k, row, money: __game.player.stats.money, local: __has(a, 'MEM-LOCAL'), late: __has(a, 'MEM-TOO-LATE') }; }, a);
  ok(l2.k && l2.money === 222, 'the newer local save wins over the older server file', l2);
  ok(l2.local && !l2.late, 'and it brought its memories', l2);
  const l3 = await ev(async () => { __game.player.stats.money = 333; await __game.ui.save('2'); const left = localStorage.getItem('stillpoint.save.2'); __game.player.stats.money = 1; await __game.ui.loadGame('2'); return { left, money: __game.player.stats.money }; });
  ok(l3.left === null && l3.money === 333, 'a good server save clears the local copy and wins', l3);
  const l4 = await ev(async () => { localStorage.setItem('stillpoint.save.2', JSON.stringify({ v: 1, savedAt: '2001-01-01T00:00:00.000Z', player: { stats: { money: 9 } } })); __game.player.stats.money = 1; await __game.ui.loadGame('2'); const r = { money: __game.player.stats.money, row: (await __game.ui.listSlots()).find((s) => s.slot === '2').savedAt }; localStorage.removeItem('stillpoint.save.2'); return r; });
  ok(l4.money === 333 && !/^2001/.test(l4.row), 'an older local copy does not shadow the server', l4);

  console.log('a save that cannot serialize; Quit to title');
  const bad = await ev(async () => { const u = __game.ui, keep = u.serializeUi; u.serializeUi = () => { const x = {}; x.x = x; return x; }; const r = await u.save('2'); await new Promise((f) => setTimeout(f, 900)); const txt = document.querySelector('.sp-saving')?.innerText; const held = __game.debug.minds.M.ioHeld; window.__keepUi = keep; return { r, txt, held }; });
  ok(bad.r === false && /Could not save/.test(bad.txt) && bad.held === 0, 'it reports failure, nothing stuck', bad);
  await ev(() => __game.ui.openPanel('menu')); await page.waitForTimeout(300);
  await ev(() => [...document.querySelectorAll('.sp-menu .sp-btn')].find((b) => /Quit to title/.test(b.innerText)).click());
  await page.waitForFunction(() => __game.ui.titleOpen, null, { timeout: 60000 });
  ok(true, 'Quit to title still works when the save fails');
  await ev(() => { __game.ui.serializeUi = window.__keepUi; __game.ui.closePanel?.(); });

  console.log('delete');
  const m3 = JSON.parse(fs.readFileSync(inTmp('manual3.json'), 'utf8')), d0 = fs.existsSync(inTmp('deleted')) ? fs.readdirSync(inTmp('deleted')).length : 0;
  await page.route('**/api/save-delete*', (r) => r.abort());
  ok((await ev(() => __game.ui.deleteSlot('3'))) === false && fs.existsSync(inTmp('manual3.json')), 'a server failure reports failure and keeps the slot');
  await page.unroute('**/api/save-delete*');
  ok((await ev(() => __game.ui.deleteSlot('3'))) === true, 'delete succeeds');
  const del = fs.readdirSync(inTmp('deleted'));
  ok(!fs.existsSync(inTmp('manual3.json')) && del.some((f) => /^manual3-\d+\.json$/.test(f)), 'the slot file moves to saves/deleted/', del);
  ok(!snapFiles('manual3').length && del.some((f) => /^manual3-\d+\.snapshot\.json$/.test(f)) && del.length === d0 + 2, 'its snapshot moves with it', del);
  void m3;

  console.log('autosave backups keep their memories and books');
  await bootNew(); await install();
  const bdir = inTmp('backup'), bfiles = () => (fs.existsSync(bdir) ? fs.readdirSync(bdir) : []), rolling = () => bfiles().filter((f) => /^auto-\d+\.json$/.test(f)).sort();
  // the server takes at most one backup per 30 minutes: make the ones there look old
  const ageBackups = () => { const old = Date.now() - 3600e3; for (const f of bfiles()) { const m = f.match(/^auto-(\d+)((?:\.snapshot)?\.json)$/); if (m && +m[1] > old) fs.renameSync(path.join(bdir, f), path.join(bdir, `auto-${+m[1] - 7200e3}${m[2]}`)); } };
  await ev(async (a) => { __mem(a, 'MEM-BACKUP-ONE'); await __flush(); await __game.ui.save('auto'); }, a);
  const autoOne = JSON.parse(fs.readFileSync(inTmp('slot1.json'), 'utf8')); ageBackups();
  await ev(async (a) => { __mem(a, 'MEM-BACKUP-TWO'); await __flush(); await __game.ui.save('auto'); }, a);
  const bkName = rolling().pop(), bkBundle = inTmp('backup', bkName.replace('.json', '.snapshot.json'));
  ok(JSON.parse(fs.readFileSync(inTmp('backup', bkName), 'utf8')).snap?.id === autoOne.snap.id, 'the backup is the autosave it replaced', bkName);
  ok(fs.existsSync(bkBundle), 'the backup has its snapshot beside it', bfiles());
  const bkText = fs.existsSync(bkBundle) ? JSON.parse(fs.readFileSync(bkBundle, 'utf8')) : { minds: {} };
  ok(bkText.minds[`${a}.json`]?.includes('MEM-BACKUP-ONE') && !bkText.minds[`${a}.json`]?.includes('MEM-BACKUP-TWO'), 'it holds the memories as they were at that save');
  ok(Object.keys(bkText.library || {}).length > 0, 'and the books');
  ok(snapFiles('slot1').length === 1 && !snapFiles('slot1').includes(`slot1-${autoOne.snap.id}.json`), 'the live snapshots still hold only the current one', snapFiles('slot1'));
  // putting one back by hand, as NOTES-ui.md says
  fs.copyFileSync(inTmp('backup', bkName), inTmp('slot1.json')); fs.copyFileSync(bkBundle, inTmp('snapshots', `slot1-${autoOne.snap.id}.json`));
  const bkBack = await ev(async (a) => ({ k: await __game.ui.loadGame('auto'), one: __has(a, 'MEM-BACKUP-ONE'), two: __has(a, 'MEM-BACKUP-TWO') }), a);
  ok(bkBack.k && bkBack.one && !bkBack.two, 'a backup put back by hand restores its own memories', bkBack);
  // rotation: pairs go together, and a bundle left by a crash goes too
  ageBackups();
  for (let i = 0; i < 7; i++) for (const ext of ['.json', '.snapshot.json']) fs.writeFileSync(inTmp('backup', `auto-${1700000000000 + i}${ext}`), '{}');
  fs.writeFileSync(inTmp('backup', 'auto-1700000000100.snapshot.json'), '{}');
  ok(!!(await ev(() => __game.ui.save('auto'))), 'a save with old backups waiting');
  const kept = rolling(), bundles = bfiles().filter((f) => /^auto-\d+\.snapshot\.json$/.test(f));
  ok(kept.length === 6, 'the newest 6 backups are kept', kept);
  ok(bundles.every((f) => kept.includes(f.replace('.snapshot', ''))), 'no bundle outlives its save', bundles);
  ok(kept.filter((f) => bundles.includes(f.replace('.json', '.snapshot.json'))).length === kept.length, 'every kept backup with a snapshot still has it', { kept, bundles });
  // New Game's copy too
  const liveSnap = JSON.parse(fs.readFileSync(inTmp('slot1.json'), 'utf8')).snap.id;
  await ev(() => fetch('/api/save-archive', { method: 'POST' }));
  const ngBundle = bfiles().filter((f) => /^auto-newgame-\d+\.snapshot\.json$/.test(f)).pop();
  ok(!!ngBundle && fs.readFileSync(path.join(bdir, ngBundle), 'utf8') === fs.readFileSync(inTmp('snapshots', `slot1-${liveSnap}.json`), 'utf8'), "New Game's copy of the autosave has its snapshot", bfiles().filter((f) => f.includes('newgame')));

  console.log('a book being written when a load happens');
  await bootNew(); await install();
  await ev(() => {
    const L = window.__L = __game.debug.library.L;
    const page = (w) => Array.from({ length: 60 }, () => w).join(' ');
    window.__answer = (title) => `TITLE: ${title}\nBLURB: A test.\n===\n${page('lorem')}\n===\n${page('ipsum')}`;
    window.__gate = (title) => { const g = {}; g.p = new Promise((r) => { g.open = () => r(__answer(title)); }); return g; };
    L.press.decide = async () => ({ write: true, cat: 'fiction' }); L.press.forceTarget = 2;
    window.__write = (id, g) => { L.press.ask = () => g.p; return L.press.session(__game.npcs.get(id), true); };
  });
  const onDisk = (t) => fs.readdirSync(inTmp('library')).some((f) => f.endsWith('.json') && fs.readFileSync(inTmp('library', f), 'utf8').includes(t));
  const ctl = await ev(async (a) => { const g = __gate('Control Book'); g.open(); return __write(a, g); }, a);
  ok(ctl === 'published Control Book', 'with no load, a session publishes (the test can tell the difference)', ctl);
  ok(onDisk('Control Book'), 'and the book reaches the shelf on disk');
  ok(!!(await ev(() => __game.ui.save('3'))), 'save to slot 3');
  const lb0 = await ev(() => ({ n: __game.library.count(), notices: __game.library.notices().length }));

  const st1 = await ev(async ([a, b]) => {
    const g = __gate('Stale Book'), s = __write(a, g), k = await __game.ui.loadGame('3'); g.open(); const result = await s;
    return { k, result, titles: __game.library.books().map((x) => x.title), n: __game.library.count(), notices: __game.library.notices().length, drafts: __game.library.drafts().length, mem: __has(a, 'Stale Book'), busy: __L.press.busy, loading: __L.loading };
  }, [a, b]);
  ok(st1.k && st1.result === 'overtaken by a load', 'the answer that comes back after the load is dropped', st1.result);
  ok(!st1.titles.includes('Stale Book') && st1.n === lb0.n, 'the book is not on the loaded shelf', { n: st1.n, was: lb0.n });
  ok(!onDisk('Stale Book'), 'nor on disk');
  ok(st1.notices === lb0.notices && !st1.mem, 'no notice and no memory of publishing it', st1);
  ok(!st1.busy && !st1.loading, 'the press is free again afterwards', st1);

  const st2 = await ev(async (a) => {
    __L.press.forceTarget = 6; const g = __gate('Half Book'), s = __write(a, g), k = await __game.ui.loadGame('3'); g.open(); const result = await s; __L.press.forceTarget = 2;
    return { k, result, drafts: __game.library.drafts().length, mem: __has(a, 'Half Book') };
  }, a);
  ok(st2.result === 'overtaken by a load' && st2.drafts === 0 && !st2.mem, 'a half-written book does not start a draft in the loaded state', st2);

  const st3 = await ev(async ([a, b]) => {
    const g1 = __gate('Old Session'), s1 = __write(a, g1); await __game.ui.loadGame('3');
    const g2 = __gate('After The Load'), s2 = __write(b, g2), busyDuring = __L.press.busy;
    g1.open(); await s1; const busyAfterOld = __L.press.busy; g2.open(); const result = await s2;
    return { busyDuring, busyAfterOld, result, titles: __game.library.books().map((x) => x.title) };
  }, [a, b]);
  ok(st3.busyDuring && st3.busyAfterOld, 'the old session finishing does not free the press under a new one', st3);
  ok(st3.result === 'published After The Load' && st3.titles.includes('After The Load') && !st3.titles.includes('Old Session'), 'and a session started after the load publishes as normal', st3.result);
  ok(onDisk('After The Load'), 'that one reaches the disk');
  await ev(() => __game.ui.loadGame('3'));

  // a book already on its way to the server when the load starts: the load waits for it, then the restore clears it
  await page.route('**/api/library/save/*', async (r) => { await new Promise((w) => setTimeout(w, 900)); await r.continue().catch(() => {}); });
  const fly = await ev(async (a) => {
    const n0 = __L.store.inflight.size, p = __game.debug.library.publishStub(a, 'Flying Book'), during = __L.store.inflight.size, k = await __game.ui.loadGame('3'), idleAfter = __L.store.inflight.size, res = await p;
    return { n0, during, k, idleAfter, res: { ok: res.ok, stale: !!res.stale }, titles: __game.library.books().map((x) => x.title), notices: __game.library.notices().length };
  }, a);
  await page.unroute('**/api/library/save/*');
  ok(fly.during === fly.n0 + 1 && fly.idleAfter === 0, 'the load waited for the write already on its way', fly);
  ok(fly.res.stale && !fly.titles.includes('Flying Book') && fly.notices === lb0.notices, 'that book is not on the loaded shelf either', fly.res);
  await page.waitForTimeout(1500);
  ok(!onDisk('Flying Book'), 'and it does not land on disk afterwards');

  // the staff are deciding which book to archive when the load comes
  const cur = await ev(async () => {
    const L = __L, br = __game.brain, orig = br.decide; let open; const gate = new Promise((r) => { open = r; });
    br.decide = () => gate.then(() => null);
    L.state.pending.push({ id: 'bstaffbook', title: 'Staff Stale Book', author: 'Nobody', category: 'fiction', pages: ['x '.repeat(50)] });
    L.curate.active = { start: 0, until: 0, staff: [], said: 0, beats: [] };
    const n = L.store.count, r = L.curate.resolve(), k = await __game.ui.loadGame('3'); open(); await r; br.decide = orig;
    return { k, was: n, n: L.store.count, titles: L.store.list().map((b) => b.title), pending: L.state.pending.length, active: !!L.curate.active, archived: L.store.archived.length, notices: __game.library.notices().length };
  });
  ok(cur.k && cur.n === cur.was && !cur.titles.includes('Staff Stale Book') && cur.pending === 0 && cur.archived === 0, 'a staff decision overtaken by a load archives and shelves nothing', cur);
  ok(cur.notices === lb0.notices, 'and posts no notice', cur.notices);
  await page.waitForTimeout(500);
  ok(!onDisk('Staff Stale Book'), 'nor reaches the disk');

  // a load that finds nothing to load leaves the book alone
  const noLoad = await ev(async (a) => {
    await __game.ui.deleteSlot('2'); const g = __gate('Survives A Failed Load'), s = __write(a, g), k = await __game.ui.loadGame('2'); g.open();
    return { k, result: await s };
  }, a);
  ok(!noLoad.k && noLoad.result === 'published Survives A Failed Load', 'a load of an empty slot does not cost the writer their book', noLoad);

  console.log('a load while a New Game is still stocking the shelves');
  await ev(() => __game.ui.loadGame('3'));
  const seedSlot = await ev(() => ({ n: __game.library.count(), notices: __game.library.notices().length,
    local: __game.library.books().filter(b=>!b.permanent).map(b=>b.id+'.json').sort(),
    permanent: __game.library.books().filter(b=>b.permanent).map(b=>b.id).sort() }));
  await page.route('**/api/library/save/*', async (r) => { await new Promise((w) => setTimeout(w, 1200)); await r.continue().catch(() => {}); }); // slow enough to outlast the load's own waits
  await page.goto(NEWGAME(PORT), { waitUntil: 'load', timeout: 180000 }); await running();
  await page.waitForFunction(() => __game.library?.stats().local > 0, null, { timeout: 120000 });
  const seedLoad = await ev(() => ({ stocking: !__game.library.notices().some((n) => n.kind === 'info') }));
  ok(seedLoad.stocking, 'the shelves are still being stocked when the load starts', seedLoad);
  ok(await ev(() => __game.ui.loadGame('3')), 'the load goes through');
  await page.unroute('**/api/library/save/*'); await page.waitForTimeout(5000);
  const seedAfter = await ev(() => ({ n: __game.library.count(), notices: __game.library.notices().length }));
  ok(seedAfter.n === seedSlot.n && seedAfter.notices === seedSlot.notices, 'the New Game neither adds to the loaded shelf nor posts its notice there', { seedAfter, seedSlot });
  const files = fs.readdirSync(inTmp('library')).filter(f=>f.endsWith('.json')).sort();
  const permanent = await ev(()=>__game.library.books().filter(b=>b.permanent).map(b=>b.id).sort());
  ok(files.length + permanent.length === seedSlot.n && JSON.stringify(files) === JSON.stringify(seedSlot.local) &&
    JSON.stringify(permanent) === JSON.stringify(seedSlot.permanent), 'the local shelf on disk and the permanent catalogue both match the slot', files.length);

  console.log('Quit to title > Continue');
  await bootNew(); await install();
  await ev((a) => { __mem(a, 'MEM-QUIT'); __game.player.stats.money = 555; }, a);
  await ev(() => __game.ui.openPanel('menu')); await page.waitForTimeout(300);
  await ev(() => [...document.querySelectorAll('.sp-menu .sp-btn')].find((b) => /Quit to title/.test(b.innerText)).click());
  await page.waitForFunction(() => __game.ui.titleOpen, null, { timeout: 60000 });
  const auto = JSON.parse(fs.readFileSync(inTmp('slot1.json'), 'utf8'));
  ok(auto.snap?.id && snapFiles('slot1').length === 1, 'the autosave on quit has its own snapshot', snapFiles('slot1'));
  await page.waitForFunction(() => !document.querySelector('.sp-title [data-a=cont]').disabled, null, { timeout: 30000 }); await page.waitForTimeout(700);
  const arch1 = archives(), bk1 = fs.existsSync(inTmp('backup')) ? fs.readdirSync(inTmp('backup')).filter((f) => f.includes('newgame')).length : 0;
  await Promise.all([page.waitForNavigation({ waitUntil: 'load', timeout: 180000 }), page.click('.sp-title [data-a=cont]')]);
  await running(); await install();
  const cont = await ev((a) => ({ money: __game.player.stats.money, mem: __has(a, 'MEM-QUIT'), creator: !!__game.ui.creatorOpen, t: __game.time.worldSeconds }), a);
  ok(cont.money === 555 && cont.mem && !cont.creator, 'Continue loads the save: no creator, money and memories back', cont);
  ok(archives() === arch1, 'Continue did not archive the memories');
  ok((fs.existsSync(inTmp('backup')) ? fs.readdirSync(inTmp('backup')).filter((f) => f.includes('newgame')).length : 0) === bk1, 'Continue did not archive the autosave as a New Game would');
  ok(cont.t >= auto.time.worldSeconds - 1 && cont.t < auto.time.worldSeconds + 7200, 'the clock is the save\'s', { t: cont.t, saved: auto.time.worldSeconds });
  await page.screenshot({ path: path.join(root, 'shots', 'save_continue.png') });

  console.log('a Continue that cannot load goes back to the title');
  await page.route('**/api/load*', (r) => r.abort());
  const arch2 = archives();
  await Promise.all([page.waitForNavigation({ waitUntil: 'load', timeout: 180000 }), ev(() => { __game.ui.bootInto('continue'); })]);
  await page.waitForFunction(() => window.__game?.ready && window.__game.ui.titleOpen, null, { timeout: 180000 });
  await page.waitForTimeout(800);
  ok(!(await ev(() => __game.ui.gameStarted)) && archives() === arch2 && !(await ev(() => !!__game.ui.creatorOpen)), 'title again: no New Game, nothing archived');
  await page.unroute('**/api/load*');

  console.log('the title: a double click on Continue loads once');
  await page.goto(TITLE(PORT), { waitUntil: 'load', timeout: 180000 });
  await page.waitForFunction(() => window.__game?.ready && window.__game.ui.titleOpen && !document.querySelector('.sp-title [data-a=cont]').disabled, null, { timeout: 180000 });
  await ev(() => { window.__loads = 0; window.__starts = 0; __game.bus.on('game:loaded', () => window.__loads++); __game.bus.on('game:start', () => window.__starts++); });
  await page.waitForTimeout(700);
  await page.click('.sp-title [data-a=cont]', { clickCount: 2, delay: 30 });
  await running(); await page.waitForTimeout(1200); await install();
  const dbl = await ev((a) => ({ loads: window.__loads, starts: window.__starts, money: __game.player.stats.money, mem: __has(a, 'MEM-QUIT') }), a);
  ok(dbl.loads === 1 && dbl.starts === 1 && dbl.money === 555 && dbl.mem, 'one load, one start', dbl);

  console.log('an old-format save with no snapshot');
  await ev(async (a) => { __mem(a, 'MEM-DISK'); __game.player.stats.money = 666; await __game.ui.save('1'); }, a);
  const legacy = JSON.parse(fs.readFileSync(inTmp('manual1.json'), 'utf8')); delete legacy.snap; delete legacy.meta; delete legacy.savedAt; legacy.minds.rumours = { idN: 1, items: [] };
  fs.writeFileSync(inTmp('manual1.json'), JSON.stringify(legacy));
  for (const f of snapFiles('manual1')) fs.unlinkSync(inTmp('snapshots', f));
  await ev(async (a) => {
    const M = __M; __mem(a, 'MEM-ON-DISK-NOW'); M.add(a, { kind: 'rumour', key: 'rumour:r1', sid: M.newSid(), text: 'ORPHAN rumour from later', priority: 'high' });
    __game.player.stats.money = 1; await __flush();
  }, a);
  const lg = await ev(async (a) => { const k = await __game.ui.loadGame('1'); const r = __game.minds.rumours.start({ key: 'pier', starter: a }); return { k, money: __game.player.stats.money, disk: __has(a, 'MEM-ON-DISK-NOW'), orphan: __has(a, 'ORPHAN'), rid: r?.id, mine: __game.minds.file(a).memories.filter((m) => m.key === 'rumour:r1').map((m) => m.text.slice(0, 20)) }; }, a);
  ok(lg.k && lg.money === 666, 'it loads', lg);
  ok(lg.disk, 'it uses what is on disk, as it always did', lg);
  ok(!lg.orphan, 'a rumour memory the save never knew about is dropped', lg);
  ok(lg.rid === 'r1' && lg.mine.length === 1 && !/ORPHAN/.test(lg.mine[0]), 'and a later rumour with that id does not merge into it', lg);

  console.log("a copy of the synthetic legacy fixture");
  const fixtureSlot = path.join(fixture, 'slot1.json');
  if (fs.existsSync(fixtureSlot)) {
    const tmp2 = fs.mkdtempSync(path.join(os.tmpdir(), 'sp-savesweep2-'));
    fs.copyFileSync(fixtureSlot, path.join(tmp2, 'slot1.json'));
    for (const d of ['minds', 'library']) if (fs.existsSync(path.join(fixture, d))) fs.cpSync(path.join(fixture, d), path.join(tmp2, d), { recursive: true });
    const realD = JSON.parse(fs.readFileSync(fixtureSlot, 'utf8')), realHadSnap = !!realD.snap;
    const s2 = await startServer(tmp2, PORT + 1);
    const memsOnDisk = (ids) => fs.readdirSync(path.join(tmp2, 'minds')).filter((f) => f.endsWith('.json') && (!ids || ids.includes(f.slice(0, -5)))).reduce((n, f) => n + JSON.parse(fs.readFileSync(path.join(tmp2, 'minds', f), 'utf8')).memories.length, 0);
    const disk0 = memsOnDisk();
    await page.goto(TITLE(PORT + 1), { waitUntil: 'load', timeout: 180000 });
    await page.waitForFunction(() => window.__game?.ready && window.__game.ui.titleOpen && !document.querySelector('.sp-title [data-a=cont]').disabled, null, { timeout: 180000 });
    await page.waitForTimeout(12000); // long enough for the first flush at these frame rates (it used to write blank files over the real ones)
    ok(memsOnDisk() === disk0 && (await ev(() => __game.debug.minds.M.persist.stats.flushes)) === 0, 'sitting at the title writes nothing over the memory files', { disk0, now: memsOnDisk() });
    await page.reload({ waitUntil: 'load', timeout: 180000 }); // leaving the page flushes too
    await page.waitForFunction(() => window.__game?.ready && window.__game.ui.titleOpen && !document.querySelector('.sp-title [data-a=cont]').disabled, null, { timeout: 180000 });
    ok(memsOnDisk() === disk0, 'nor does leaving the title', memsOnDisk());
    await page.waitForTimeout(700); await page.click('.sp-title [data-a=cont]');
    await running(); await page.waitForTimeout(1500);
    const rr = await ev(() => ({ t: __game.time.worldSeconds, day: __game.time.day, ids: [...__game.debug.minds.M.files.keys()], mems: [...__game.debug.minds.M.files.values()].reduce((n, f) => n + f.mems.length, 0), books: __game.library.count() }));
    const fromFiles = fs.readdirSync(path.join(fixture, 'minds')).filter((f) => f.endsWith('.json') && rr.ids.includes(f.slice(0, -5))).reduce((n, f) => n + JSON.parse(fs.readFileSync(path.join(fixture, 'minds', f), 'utf8')).memories.length, 0);
    ok(rr.t >= realD.time.worldSeconds && rr.t < realD.time.worldSeconds + 7200, 'it loads at its own time', { t: rr.t, saved: realD.time.worldSeconds, realHadSnap });
    ok(rr.mems >= fromFiles && fromFiles > 0 && rr.books > 0, 'with all its memories and books from the folders', { mems: rr.mems, fromFiles, books: rr.books });
    ok(listing(path.join(tmp2, 'minds')).length > 0, 'its minds folder is still there');
    ok(!!(await ev(() => __game.ui.save('auto'))) && snapFiles('slot1', tmp2).length === 1, 'and saving it again makes the first snapshot', snapFiles('slot1', tmp2));
    if (!realHadSnap) ok(!fs.readdirSync(path.join(tmp2, 'backup')).some((f) => f.endsWith('.snapshot.json')), 'its backup has no snapshot to copy, and that is fine');
    s2.kill(); await new Promise((r) => setTimeout(r, 300)); fs.rmSync(tmp2, { recursive: true, force: true });
  } else console.log('  (no legacy fixture supplied, skipped)');

  console.log('the source fixture');
  ok(listing(fixture).sort().join('\n') === fixtureBefore, 'fixture is untouched');

  console.log(errors.length ? `\npage errors:\n${[...new Set(errors)].slice(0, 10).join('\n')}` : '\nno page errors');
  console.log(`\n${pass} passed, ${fail} failed`);
  await browser.close(); server.kill();
  fs.rmSync(tmp, { recursive: true, force: true });
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); try { fs.rmSync(tmp, { recursive: true, force: true }); } catch {} process.exit(2); });
