// HUD sweep (offline brains): plan view/history shape, plan chips through agreed → travel → waiting → met, the minimap
// plan marker, "wait until…" (clock reaches the target, plan state afterwards, refusal while time is stopped), the
// time-stop vs menu-hold vs away messages, the resting top clocks, need tooltips and toasts clear of panels.
//   npm run build -- --out=dist-hud
//   DIST=dist-hud SHOT_PORT=5201 node test/hudsweep.cjs
// Screenshots: shots/hud_chips.png, hud_wait.png, hud_passes.png, hud_idle.png, hud_tip.png, hud_stop.png, hud_held.png, hud_away.png, hud_toast.png
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');
const root = path.join(__dirname, '..');

function startServer() {
  const port = +(process.env.SHOT_PORT || 0) || 5300 + Math.floor(Math.random() * 600);
  const env = { PORT: String(port), DIST: process.env.DIST || 'dist-hud' };
  return require('./offline.cjs').ready({ env, cwd: root });
}
const results = []; const check = (name, ok, detail) => { results.push({ name, ok: !!ok }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `\n      ${typeof detail === 'string' ? detail : JSON.stringify(detail)}` : ''}`); };

(async () => {
  const { child, port } = await startServer();
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await (await browser.newContext({ viewport: { width: +(process.env.W || 1280), height: +(process.env.H || 800) } })).newPage();
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`[error] ${m.text()}`); });
  page.on('pageerror', (e) => errors.push(`[pageerror] ${e.message}`));
  fs.mkdirSync(path.join(root, 'shots'), { recursive: true });
  const shot = (n) => page.screenshot({ path: path.join(root, 'shots', `hud_${n}.png`) });
  const ev = (fn, arg) => page.evaluate(fn, arg);
  try {
    await page.goto(`http://127.0.0.1:${port}/index.html?notitle=1&skipprologue=1&q=low&brain=offline&time=11:00`, { waitUntil: 'load', timeout: 180000 });
    await page.waitForFunction(() => window.__game && window.__game.ready, null, { timeout: 180000 });
    await page.waitForTimeout(2500);
    // a free adult with a phone, 150-400 m away; a plan at the café ~100 game minutes from now
    const mk = await ev(() => {
      const g = window.__game, D = g.debug.promises; g.debug.setPaused?.(false); D.clear();
      const pp = g.player.position, h = g.time.hour, busy = (n, hh) => { const b = (n.plan || []).find((x) => hh >= x.s && hh < x.e); return b && ['work', 'school', 'sleep', 'away'].includes(b.kind); };
      const c = g.npcs.list.filter((n) => (n.age ?? 30) >= 20 && (n.age ?? 30) < 70 && g.phones.has(n.id) && n.role !== 'story' && !n.life?.today?.sick && !busy(n, h) && !busy(n, h + 1) && !busy(n, h + 2))
        .map((n) => ({ n, d: Math.hypot(n.position.x - pp.x, n.position.z - pp.z) })).filter((o) => o.d > 150 && o.d < 420).sort((a, b) => (a.n.id < b.n.id ? -1 : 1));
      const n = c[0]?.n; if (!n) return null; n.relationshipWithPlayer = 30; n.metPlayer = 1;
      const at = g.time.worldSeconds + 100 * 60, hh = Math.floor((at % 86400) / 3600), mm = Math.floor((at % 3600) / 60);
      const id = D.make(n.id, 'cafe', `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`);
      return { id, npc: n.id, first: n.first, d: Math.round(c[0].d) };
    });
    check('a plan was made', mk && mk.id, mk);
    if (!mk?.id) throw new Error('no plan');
    await page.waitForTimeout(1500);
    const v = await ev(() => { const P = window.__game.phones.plans; return { view: P.view(), hist: P.history(3), hasSome: typeof P.history.some === 'function', spread: [...P.history].length, chips: [...document.querySelectorAll('.sp-pchip')].map((c) => ({ cls: c.className, t: c.textContent })) }; });
    const r = v.view[0] || {};
    const keys = ['id', 'npcId', 'name', 'first', 'state', 'kind', 'placeId', 'placeName', 'x', 'z', 'code', 'at', 'atClock', 'dayLabel', 'etaMin', 'npcPos', 'via'];
    check('view() shape', keys.every((k) => k in r) && r.state === 'agreed' && /^\d\d:\d\d$/.test(r.atClock) && r.dayLabel === 'today' && r.etaMin === null && r.npcPos && typeof r.npcPos.x === 'number', r);
    check('history is callable and still array-like', Array.isArray(v.hist) && v.hasSome && v.spread >= 0, v.hist);
    check('chip shows agreed: name · place · time', v.chips.length === 1 && /agreed/.test(v.chips[0].cls) && v.chips[0].t.includes(mk.first) && v.chips[0].t.includes(r.atClock), v.chips);
    await shot('chips');

    // the wait dialog, then wait until ten minutes before
    await ev((id) => window.__game.ui.openWait({ plan: id }), mk.id);
    await page.waitForTimeout(600);
    const dlg = await ev(() => ({ on: document.querySelector('.sp-waitdlg').classList.contains('on'), t: document.querySelector('.sp-waitdlg').textContent, hold: window.__game.time.hold }));
    check('wait dialog offers "10 min before" the plan and holds time', dlg.on && /10 min before/.test(dlg.t) && dlg.hold, dlg.t.slice(0, 160));
    await shot('wait');
    await page.keyboard.press('Escape'); await page.waitForTimeout(300);
    const target = r.at - 600;
    const wp = ev((t) => window.__game.ui.waitUntil(t, { reason: 'test' }), target);
    await page.waitForTimeout(700); await shot('passes');
    const wr = await wp;
    const after = await ev(() => { const g = window.__game; return { ws: g.time.worldSeconds, ts: g.time.timeScale, view: g.phones.plans.view(), hold: g.time.hold, lw: g.ui.lastWait() }; });
    const reachedOk = wr.ok && (wr.result === 'reached' ? Math.abs(after.ws - target) < 400 : after.ws > r.at - 100 * 60 + 600);
    check('waitUntil runs the clock to the target (or stops for a reason) and restores the rate', reachedOk && after.ts === 20, { wr, ws: after.ws, target, ts: after.ts });
    const st = after.view[0]?.state;
    check('plan state is right after the wait (agreed or travel, ETA while travelling)', ['agreed', 'travel'].includes(st) && (st !== 'travel' || typeof after.view[0].etaMin === 'number'), after.view[0]);

    // travel: chip + minimap marker
    await ev((id) => { const g = window.__game; if (g.phones.plans.view()[0]?.state !== 'travel') g.debug.promises.force(id, 'depart'); g.ui.setWaypoint(null); }, mk.id);
    await page.waitForTimeout(1300);
    const tr = await ev(() => ({ chips: [...document.querySelectorAll('.sp-pchip')].map((c) => ({ cls: c.className, t: c.textContent })), marks: window.__game.ui.planMarkers().map((m) => ({ ...m })), view: window.__game.phones.plans.view()[0] }));
    check('chip shows travel: on … way · ~N min', tr.chips[0] && /travel/.test(tr.chips[0].cls) && /on (his|her|their) way/.test(tr.chips[0].t) && /~\d+ min|any moment/.test(tr.chips[0].t), tr.chips);
    check('planMarkers() lists the traveller', tr.marks.length === 1 && tr.marks[0].state === 'travel' && tr.marks[0].first === mk.first, tr.marks);
    // minimap: move them 25 m east of you and look for the gold ring there
    const mmk = await ev((npcId) => {
      const g = window.__game, n = g.npcs.get(npcId), pp = g.player.position; n.position.x = pp.x + 25; n.position.z = pp.z;
      const mm = g.ui.minimap; mm.draw(); const cv = mm.canvas, c = cv.getContext('2d'), dpr = cv.width / 176, zoom = [0.5, 0.8, 1.25][mm.zoomIndex];
      const cx = Math.round((88 + 25 * zoom) * dpr), cy = Math.round(88 * dpr), r = Math.round(9 * dpr), d = c.getImageData(cx - r, cy - r, r * 2, r * 2).data; let gold = 0;
      for (let i = 0; i < d.length; i += 4) if (d[i] > 200 && d[i + 1] > 170 && d[i + 1] < 225 && d[i + 2] > 110 && d[i + 2] < 175) gold++;
      // and off the map: put them far away and look at the rim in that direction
      n.position.x = pp.x + 600; mm.draw(); const ex = Math.round((88 + (88 - 15)) * dpr), d2 = c.getImageData(ex - r, cy - r, r * 2, r * 2).data; let gold2 = 0;
      for (let i = 0; i < d2.length; i += 4) if (d2[i] > 200 && d2[i + 1] > 170 && d2[i + 1] < 225 && d2[i + 2] > 110 && d2[i + 2] < 175) gold2++;
      n.position.x = pp.x + 25; return { gold, gold2 };
    }, mk.npc);
    check('minimap draws the plan marker (and clamps it to the rim when far)', mmk.gold > 6 && mmk.gold2 > 4, mmk);

    // waiting, then met
    await ev((id) => window.__game.debug.promises.force(id, 'arrive'), mk.id);
    await page.waitForTimeout(1300);
    const wt = await ev(() => [...document.querySelectorAll('.sp-pchip')].map((c) => ({ cls: c.className, t: c.textContent })));
    const wst = await ev(() => window.__game.phones.plans.view()[0]?.state);
    check('chip follows the plan to waiting (or met if you are close)', wt[0] && (wst === 'waiting' ? /waiting/.test(wt[0].cls) && /(waiting at|inside)/.test(wt[0].t) : /met/.test(wt[0].cls) && /with you/.test(wt[0].t)), { wst, wt });
    await shot('chips2');
    // waitUntil refuses while time is stopped by the player
    const stopRes = await ev(async () => { const g = window.__game; g.time.setPaused(true, 'player'); const r = await g.ui.waitUntil(g.time.worldSeconds + 3600); return { r, kind: g.ui.pauseKind }; });
    await page.waitForTimeout(1200);
    const cap = await ev(() => ({ cap: document.querySelector('.sp-pf-cap').textContent, word: document.querySelector('.sp-pf-word').textContent, chip: document.querySelector('.sp-heldchip').classList.contains('on') }));
    check('waitUntil refuses while time is stopped', stopRes.r.ok === false && /stopped/i.test(stopRes.r.why), stopRes.r);
    check('time-stop (power) says TIME IS STOPPED, no Paused chip', stopRes.kind === 'power' && /TIME IS STOPPED/.test(cap.cap) && /WALK AMONG THE FROZEN/.test(cap.cap) && !cap.chip, cap);
    await ev(() => window.__game.ui.openWait()); await page.waitForTimeout(500);
    const dis = await ev(() => ({ t: document.querySelector('.sp-waitdlg .msg')?.textContent || '', n: document.querySelectorAll('.sp-waitdlg .op[disabled]').length }));
    check('wait dialog is disabled with a message while time is stopped', dis.n >= 3 && /press Q/.test(dis.t), dis);
    await shot('stop');
    await ev(() => { const g = window.__game; g.ui.closeWait(); g.time.setPaused(false, 'player'); });
    // menu hold → neutral Paused chip
    await ev(() => window.__game.ui.openPanel('map')); await page.waitForTimeout(700);
    await ev(() => window.__game.ui.toast('Waypoint set.', { kind: 'good', icon: '◆', secs: 4 })); await page.waitForTimeout(2000); // the chip is throttled on clamped dt
    const held = await ev(() => ({ kind: window.__game.ui.pauseKind, chip: document.querySelector('.sp-heldchip').classList.contains('on'), t: document.querySelector('.sp-heldchip').textContent, low: document.querySelector('.sp-toasts').classList.contains('low'), paused: document.body.classList.contains('sp-paused') }));
    check('menu hold shows the neutral Paused chip (not the time-stop look)', held.kind === 'held' && held.chip && /PAUSED/.test(held.t) && !held.paused, held);
    check('toasts move to bottom centre while a panel is open', held.low, held);
    await shot('held');
    await ev(() => window.__game.ui.closePanel()); await page.waitForTimeout(400);
    // away (focus lost) → "Paused · click to carry on", click resumes
    await ev(() => window.__game.debug.hud.away(true)); await page.waitForTimeout(600);
    const aw = await ev(() => ({ kind: window.__game.ui.pauseKind, hold: window.__game.time.hold, t: document.querySelector('.sp-away').textContent }));
    await shot('away');
    await page.mouse.click(640, 400); await page.waitForTimeout(400);
    const back = await ev(() => ({ kind: window.__game.ui.pauseKind, hold: window.__game.time.hold }));
    check('away pause: "Paused · click to carry on", a click resumes', aw.kind === 'away' && aw.hold && /carry on/.test(aw.t) && back.kind === null && !back.hold, { aw, back });
    // top clocks rest after ~8 s
    await page.waitForTimeout(9500);
    const idle = await ev(() => document.querySelector('.sp-clocks').classList.contains('idle'));
    check('top-centre clocks fade after ~8 s without change', idle);
    await shot('idle');
    // need ring tooltip
    const rb = await ev(() => { const r = document.querySelector('.sp-ring').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
    await page.mouse.move(rb.x, rb.y); await page.waitForTimeout(2000); // slow frames: the fade starts late
    const tip = await ev(() => { const t = document.querySelector('.sp-ring .tip'); return { t: t.textContent, op: getComputedStyle(t).opacity }; });
    check('need ring hover tooltip "Energy NN%"', /^Energy\d+%$/.test(tip.t) && +tip.op > 0.5, tip);
    await ev(() => { window.__game.player.stats.hunger = 12; }); await page.waitForTimeout(400);
    await shot('tip');
    const low = await ev(() => { const r = document.querySelectorAll('.sp-ring')[1]; return { low: r.classList.contains('low'), lab: r.querySelector('.lo').textContent }; });
    check('low need shows a tiny label', low.low && low.lab === 'HUNGRY', low);
    // history after finishing
    const hs = await ev(() => { const g = window.__game; g.debug.promises.clear(); return g.phones.plans.history(5); });
    const h0 = hs[0] || {};
    check('history(n) rows', ['id', 'first', 'name', 'placeName', 'result', 'at', 'atClock', 'dayLabel'].every((k) => k in h0) && h0.result === 'cleared', h0);
    await page.waitForTimeout(800);
    const gone = await ev(() => document.querySelectorAll('.sp-pchip').length);
    check('chips clear when the plan is done', gone === 0, gone);
  } catch (e) { console.error('sweep error', e); check('no exception', false, String(e)); }
  const bad = errors.filter((e) => !/favicon|AudioContext|404/.test(e));
  check('no page errors', bad.length === 0, bad.slice(0, 5));
  const pass = results.filter((r) => r.ok).length; console.log(`\n${pass}/${results.length} passed`);
  await browser.close(); child.kill(); process.exit(pass === results.length ? 0 : 1);
})();
