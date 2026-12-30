// Playtest harness. Loads dist/index.html in headless Chromium (SwiftShader WebGL),
// runs a script of steps, saves screenshots to shots/, prints console errors.
//
// Usage:
//   DIST=dist-world node test/shot.cjs <name> [query] [steps-json]   (DIST defaults to dist)
// Examples:
//   node test/shot.cjs overview "notitle=1&time=08:00&q=low&cam=0,120,220,0,0,0"
//   node test/shot.cjs walk "notitle=1&time=17:30" '[["wait",3000],["shot","a"],["key","q"],["wait",500],["hold","w",2000],["shot","b"]]'
//
// Step types:
//   ["wait", ms]                 wait real time
//   ["shot", label]              screenshot -> shots/<name>_<label>.png
//   ["key", key]                 press+release a key (Playwright key names: "q", "Space", "e")
//   ["hold", key, ms]            hold a key down for ms
//   ["click", x, y]              click at viewport coords
//   ["eval", "js expression"]    run JS in page, prints result (window.__game is the ctx)
//   ["type", "text"]             type text into focused element
//
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const name = process.argv[2] || 'shot';
const query = process.argv[3] || 'notitle=1&q=low';
const steps = JSON.parse(process.argv[4] || '[["wait",4000],["shot","main"]]');
const W = +(process.env.W || 960), H = +(process.env.H || 600);
const root = path.join(__dirname, '..');

(async () => {
  const { child, port } = await require('./offline.cjs').ready({
    cwd: root, env: { PORT: process.env.SHOT_PORT || '0', DIST: process.env.DIST || 'dist' }
  });
  let browser;
  try {
    browser = await chromium.launch({
      channel: process.env.STILLPOINT_BROWSER || undefined,
      args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'],
    });
    const ctxB = await browser.newContext({ viewport: { width: W, height: H } });
    const page = await ctxB.newPage();
    const errors = [];
    page.on('console', (m) => {
      const t = m.text();
      if (m.type() === 'error' || m.type() === 'warning') errors.push(`[${m.type()}] ${t}`);
      else if (process.env.LOG) console.log(`[page] ${t}`);
    });
    page.on('pageerror', (e) => errors.push(`[pageerror] ${e.message}\n${(e.stack || '').split('\n').slice(0, 4).join('\n')}`));
    const t0 = Date.now();
    await page.goto(`http://127.0.0.1:${port}/index.html?${query}`, { waitUntil: 'load', timeout: 120000 });
    try { await page.waitForFunction(() => window.__game && window.__game.ready, null, { timeout: 120000 }); }
    catch { errors.push('[harness] game never set __game.ready'); }
    console.log(`ready after ${((Date.now() - t0) / 1000).toFixed(1)}s`);
    fs.mkdirSync(path.join(root, 'shots'), { recursive: true });
    for (const s of steps) {
      const [t, a, b] = s;
      try {
        if (t === 'wait') await page.waitForTimeout(a);
        else if (t === 'shot') { const f = path.join(root, 'shots', `${name}_${a}.png`); await page.screenshot({ path: f }); console.log('shot', f); }
        else if (t === 'key') await page.keyboard.press(a);
        else if (t === 'hold') { await page.keyboard.down(a); await page.waitForTimeout(b); await page.keyboard.up(a); }
        else if (t === 'click') await page.mouse.click(a, b);
        else if (t === 'type') await page.keyboard.type(a, { delay: 20 });
        else if (t === 'eval') { const r = await page.evaluate(a); console.log('eval>', typeof r === 'string' ? r : JSON.stringify(r)); }
      } catch (e) { errors.push(`[step ${t}] ${e.message}`); }
    }
    const fps = await page.evaluate(() => window.__game?.stats?.fps ?? null).catch(() => null);
    console.log('fps (swiftshader, not representative):', fps);
    if (errors.length) { console.log(`--- ${errors.length} console errors/warnings ---`); console.log([...new Set(errors)].slice(0, 40).join('\n')); }
    else console.log('no console errors');
  } finally { child.kill(); await browser?.close(); }
})();
