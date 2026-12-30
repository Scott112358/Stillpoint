// Repeatable perf benchmark. Loads a build in Chrome with the REAL GPU (headless new mode, ANGLE D3D11) by default,
// runs fixed scenarios and prints the frame-time distribution and the per-system CPU breakdown (core/perf.js).
//
// Usage:
//   node test/perf.cjs [scenarios]          e.g. node test/perf.cjs highstreet,xray   (default: all pixel scenarios)
// Env:
//   DIST=dist-perf     build folder (default dist)          PERF_PORT=5199   server port (never 5177, the user's)
//   SECS=20            measured seconds per scenario        WARM=6           seconds before measuring
//   W=1280 H=900       viewport (also try W=1920 H=960)     Q=med            quality (default: the game's own pick)
//   GPU=0              SwiftShader instead of the GPU (CPU numbers only)
//   PROFILE=1          also record a CDP CPU profile and print the top self-time functions (use a --dev build)
//   TRACE=1            Chrome timeline: main-thread ms/s by event (style, layout, paint, GC, rAF)
//   SHOT=1             screenshot at the end of each scenario -> shots/perf_<scenario>.png
//   OUT=file.json      write every report as JSON
//   DRIVE_DELAY=40     drive: stand still this many seconds first (background paints done, as after real play)
//   QX=a=1&b=2        extra query params (A/B switches such as paintworkers=2, groundcache=0)
//   PERFMODE=gpu       per-stage GPU timing (gpu.* rows) instead of whole-frame GPU time
// Scenarios: highstreet, crossroads, promenade (night + rain), drive (fast traversal across town and the airport),
//   airport, pause (time-stop on/off every 3 s), xray.
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const port = +(process.env.PERF_PORT || 5199);
if (port === 5177) { console.error('port 5177 is the user\'s server; pick another'); process.exit(1); }
const SECS = +(process.env.SECS || 20), WARM = +(process.env.WARM || 6);
const W = +(process.env.W || 1280), H = +(process.env.H || 900);
const GPU = process.env.GPU !== '0';
const base = `notitle=1&skipprologue=1&brain=offline&perf=${process.env.PERFMODE || 2}${process.env.QX ? `&${process.env.QX}` : ""}${process.env.Q ? `&q=${process.env.Q}` : ''}`;

// Each scenario: query, setup (page-side, once after ready), tick (page-side, every frame while measured; t = s since start)
const HS = { x: -45, z: 126.5 }; // High Street north pavement
const S = {
  highstreet: { q: 'time=12:00', setup: `__game.debug.teleport(${HS.x}, ${HS.z})`, walk: true },
  crossroads: { q: 'time=17:30', setup: `(() => { const G = __game, L = G.layout; let best = null, bn = -1;
      for (const I of L.INTERSECTIONS) { const n = G.life.traffic.vehicles.filter((v) => Math.hypot(v.x - I.x, v.z - I.z) < 45).length + G.npcs.list.filter((p) => Math.hypot(p.position.x - I.x, p.position.z - I.z) < 45).length; if (n > bn) { bn = n; best = I; } }
      G.debug.teleport(best.x + 8.5, best.z + 8.5); return best.id + ' (' + bn + ' nearby)'; })()`, walk: true },
  promenade: { q: 'time=22:00&weather=rain', setup: `__game.debug.teleport(0, 205)`, walk: true },
  drive: { q: 'time=12:00', setup: `__game.debug.teleport(-260, 126.5)`,
    // 25 m/s (56 mph) loop: High Street east, north to the station road, east to the airport apron, back south and west along the seafront
    tick: `(() => { const R = [[-260,126.5],[260,126.5],[260,-218],[620,-218],[620,40],[400,40],[400,200],[-260,200],[-260,126.5]];
      const t = Math.max(0, window.__perfT - ${+(process.env.DRIVE_DELAY || 0)}); let d = t * 25, i = 0; const seg = (a, b) => Math.hypot(b[0]-a[0], b[1]-a[1]); let tot = 0; for (let k = 0; k < R.length - 1; k++) tot += seg(R[k], R[k+1]); d %= tot;
      while (d > seg(R[i], R[i+1])) { d -= seg(R[i], R[i+1]); i++; } const a = R[i], b = R[i+1], f = d / seg(a, b);
      const P = __game.player; P.teleport(a[0] + (b[0]-a[0]) * f, a[1] + (b[1]-a[1]) * f); })()` },
  airport: { q: 'time=10:00', setup: `(() => { __game.debug.teleport(560, -40); try { __game.debug.life.plane(0, 'taxi'); __game.debug.life.plane(1, 'landing'); } catch (e) {} })()`, walk: true },
  pause: { q: 'time=12:00', setup: `__game.debug.teleport(${HS.x}, ${HS.z})`, tick: `(() => { const on = Math.floor(window.__perfT / 3) % 2 === 1; if (__game.time.paused !== on) __game.debug.setPaused(on); })()` },
  xray: { q: 'time=12:00', setup: `(() => { __game.debug.teleport(${HS.x}, ${HS.z}); return __game.debug.pixel.xray(true); })()`, walk: true },
};

function startServer() {
  const env = { PORT: String(port), DIST: process.env.DIST || 'dist' };
  return require('./offline.cjs').ready({ env, cwd: root }).then(result => result.child);
}

async function profileTop(cdp, ms) {
  await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 200 }); await cdp.send('Profiler.start');
  await new Promise((r) => setTimeout(r, ms));
  const { profile } = await cdp.send('Profiler.stop');
  const self = new Map(), dt = profile.timeDeltas, byId = new Map(profile.nodes.map((n) => [n.id, n]));
  const tot = new Map(); for (let i = 0; i < profile.samples.length; i++) tot.set(profile.samples[i], (tot.get(profile.samples[i]) || 0) + (dt[i] || 0));
  
  // per source file too (a --dev build marks each module with a `// src/...` line)
  const marks = [];
  try { fs.readFileSync(path.join(root, process.env.DIST || 'dist', 'index.html'), 'utf8').split('\n').forEach((l, i) => { const m = /^\s*\/\/ ((?:src|node_modules)\/\S+)$/.exec(l); if (m) marks.push([i + 1, m[1]]); }); } catch {}
  const fileOf = (line) => { let lo = 0, hi = marks.length - 1, f = '?'; while (lo <= hi) { const mid = (lo + hi) >> 1; if (marks[mid][0] <= line) { f = marks[mid][1]; lo = mid + 1; } else hi = mid - 1; } return f; };
  const byFile = new Map(); for (const [id, us] of tot) { const cf = byId.get(id).callFrame; const f = cf.url ? fileOf(cf.lineNumber + 1) : (cf.functionName || '(native)'); byFile.set(f, (byFile.get(f) || 0) + us); }
  const secs = ms / 1000;
  // LINES=<file substring>: hottest source lines (positionTicks) of functions in matching files
  const lineHits = new Map(); if (process.env.LINES) for (const n of profile.nodes) { if (!n.positionTicks || !n.callFrame.url) continue; const fl = fileOf(n.callFrame.lineNumber + 1); if (!fl.includes(process.env.LINES)) continue; for (const p of n.positionTicks) { const k = fl + ':' + p.line; lineHits.set(k, (lineHits.get(k) || 0) + p.ticks); } }
  let all = 0; for (const [id, us] of tot) { const cf = byId.get(id).callFrame; const k = `${cf.functionName || '(anon)'} ${cf.url ? fileOf(cf.lineNumber + 1).replace('src/', '') + ':' + (cf.lineNumber + 1) : ''}`; self.set(k, (self.get(k) || 0) + us); all += us; }
  return [...[...self].sort((a, b) => b[1] - a[1]).slice(0, +(process.env.TOP || 40)).map(([k, us]) => `${(us / 1000).toFixed(0).padStart(6)} ms ${(100 * us / all).toFixed(1).padStart(5)}%  ${k}`),
    ...(lineHits.size ? ['-- hottest lines (samples) --', ...[...lineHits].sort((x, y) => y[1] - x[1]).slice(0, 30).map(([k, v]) => String(v).padStart(6) + '  ' + k)] : []),
    '-- self time by file (ms per second of run) --', ...[...byFile].sort((a, b) => b[1] - a[1]).slice(0, 40).map(([k, us]) => `${(us / 1000 / secs).toFixed(1).padStart(7)} ms/s  ${k}`)];
}

// Chrome timeline for ms: main-thread time by event (style, layout, paint, GC, rAF...) per second of run
async function traceTop(cdp, ms) {
  const ev = []; cdp.on('Tracing.dataCollected', (d) => { for (const e of d.value) ev.push(e); });
  const done = new Promise((r) => cdp.once('Tracing.tracingComplete', r));
  await cdp.send('Tracing.start', { categories: 'devtools.timeline,v8,disabled-by-default-devtools.timeline', transferMode: 'ReportEvents' });
  await new Promise((r) => setTimeout(r, ms)); await cdp.send('Tracing.end'); await done;
  const main = ev.find((e) => e.name === 'thread_name' && e.args?.name === 'CrRendererMain');
  const tot = new Map(), mx = new Map();
  for (const e of ev) { if (e.ph !== 'X' || !e.dur || (main && (e.pid !== main.pid || e.tid !== main.tid))) continue;
    if (!/^(UpdateLayoutTree|Layout|Paint|PrePaint|Layerize|UpdateLayer|CompositeLayers|MinorGC|MajorGC|V8.GC_.*|FunctionCall|FireAnimationFrame|TimerFire|EventDispatch|HitTest|ParseHTML|RunMicrotasks|v8.run|ScheduleStyleRecalculation|RecalculateStyles|Commit|IntersectionObserverController::computeIntersections)$/.test(e.name)) continue;
    tot.set(e.name, (tot.get(e.name) || 0) + e.dur / 1000); mx.set(e.name, Math.max(mx.get(e.name) || 0, e.dur / 1000)); }
  return [...tot].sort((a, b) => b[1] - a[1]).slice(0, 16).map(([k, v]) => `${(v / (ms / 1000)).toFixed(1).padStart(7)} ms/s  max ${mx.get(k).toFixed(1).padStart(6)}  ${k}`);
}

(async () => {
  const names = (process.argv[2] || 'highstreet,crossroads,promenade,drive,airport,pause,xray').split(',');
  const server = await startServer();
  const args = GPU ? ['--enable-gpu', ...(process.platform === 'win32' ? ['--use-angle=d3d11'] : []), '--ignore-gpu-blocklist', '--enable-precise-memory-info', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--autoplay-policy=no-user-gesture-required']
    : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-precise-memory-info'];
  const browser = await chromium.launch(GPU ? { channel: 'chrome', headless: true, args } : { args });
  const all = {};
  try {
    for (const name of names) {
      const sc = S[name]; if (!sc) { console.log('unknown scenario', name); continue; }
      const page = await (await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1 })).newPage();
      const errors = [];
      page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errors.push(`[${m.type()}] ${m.text().slice(0, 300)}`); });
      page.on('pageerror', (e) => errors.push(`[pageerror] ${e.message}`));
      // never touch the user's saves/: a new game POSTs /api/minds/reset (renames saves/minds), autosaves, library writes
      await page.route(/\/api\/(save|load|minds|library)/, (r) => r.request().method() === 'POST' ? r.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' })
        : r.fulfill({ status: 404, contentType: 'application/json', body: '{"error":"perf run"}' }));
      const t0 = Date.now();
      await page.goto(`http://127.0.0.1:${port}/index.html?${base}&${sc.q}`, { waitUntil: 'load', timeout: 180000 });
      await page.waitForFunction(() => window.__game && window.__game.ready, null, { timeout: 180000 });
      const loadS = (Date.now() - t0) / 1000;
      const gpuName = await page.evaluate(() => { const gl = __game.renderer.getContext(); const e = gl.getExtension('WEBGL_debug_renderer_info'); return gl.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : gl.RENDERER); });
      const setup = await page.evaluate(sc.setup).catch((e) => 'setup error ' + e.message);
      if (sc.tick) await page.evaluate(`(() => { const t0 = performance.now(); window.__perfT = 0; const f = () => { window.__perfT = (performance.now() - t0) / 1000; try { ${sc.tick}; } catch (e) {} requestAnimationFrame(f); }; requestAnimationFrame(f); })()`);
      // warm-up, then measure
      const walk = async (ms) => { const keys = ['d', 'a']; let k = 0; const end = Date.now() + ms; while (Date.now() < end) { const d = Math.min(3000, end - Date.now()); await page.keyboard.down(keys[k]); await page.waitForTimeout(d); await page.keyboard.up(keys[k]); k ^= 1; } };
      if (sc.walk) await walk(WARM * 1000); else await page.waitForTimeout(WARM * 1000);
      await page.evaluate(() => __game.debug.perf.reset());
      let prof = null;
      if (process.env.TRACE === '1') { const cdp = await page.context().newCDPSession(page); const p = traceTop(cdp, SECS * 1000); if (sc.walk) await walk(SECS * 1000); prof = ['timeline (main thread):', ...(await p)]; }
      else if (process.env.PROFILE === '1') { const cdp = await page.context().newCDPSession(page); const p = profileTop(cdp, SECS * 1000); if (sc.walk) await walk(SECS * 1000); prof = await p; }
      else if (sc.walk) await walk(SECS * 1000); else await page.waitForTimeout(SECS * 1000);
      const rep = await page.evaluate(() => { const r = __game.debug.perf.report(); r.pixel = __game.pixel ? __game.debug.pixel.stats() : null; r.heapMB = performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : null; r.zoom = __game.pixel?.zoom; r.quality = __game.quality; return r; });
      if (process.env.SHOT === '1') { fs.mkdirSync(path.join(root, 'shots'), { recursive: true }); await page.screenshot({ path: path.join(root, 'shots', `perf_${name}.png`) }); }
      rep.loadS = loadS; rep.gpuName = gpuName; rep.setup = setup; rep.errors = [...new Set(errors)].slice(0, 10);
      all[name] = rep;
      const f = rep.frame, wk = rep.work;
      console.log(`\n=== ${name} (${W}x${H}, q=${rep.quality}, zoom ${rep.zoom}, ${GPU ? 'GPU' : 'SwiftShader'}: ${gpuName.slice(0, 60)}) load ${loadS.toFixed(1)}s setup: ${JSON.stringify(setup)}`);
      console.log(`fps ${rep.drawFps ?? rep.fps}  ticks/s ${rep.fps}  frame ms p50 ${f.p50} p95 ${f.p95} p99 ${f.p99} max ${f.max}  | >25ms ${rep.over25} >33ms ${rep.over33} >50ms ${rep.over50} of ${rep.frames}`);
      console.log(`cpu work avg ${wk.avg} p95 ${wk.p95} max ${wk.max}  render avg ${rep.render.avg} p95 ${rep.render.p95}  gpu ${rep.gpu ? `avg ${rep.gpu.avg} p95 ${rep.gpu.p95}` : 'n/a'}  longTasks ${JSON.stringify(rep.longTasks)} heap ${rep.heapMB} MB`);
      const sys = Object.entries(rep.systems).sort((a, b) => b[1].avg - a[1].avg);
      console.log(sys.map(([k, v]) => `  ${k.padEnd(16)} avg ${v.avg.toFixed(2).padStart(6)}  p95 ${v.p95.toFixed(2).padStart(6)}  max ${v.max.toFixed(1).padStart(6)}`).join('\n'));
      console.log('  counters', Object.entries(rep.counters).map(([k, v]) => `${k} avg ${v.avg} max ${v.max} tot ${v.total}`).join(' | '));
      if (rep.bursts) console.log('  bursts (>4 ms in a frame: n, total ms, max):', Object.entries(rep.bursts).map(([k, b]) => `${k} ${b.n}/${b.ms}/${b.max}`).join(' | '));
      if (rep.spikes.length) console.log('  spikes', rep.spikes.slice(-6).map((s) => JSON.stringify(s)).join('\n         '));
      if (prof) console.log('  profile (self time):\n  ' + prof.join('\n  '));
      if (rep.errors.length) console.log('  console:', rep.errors.join('\n           '));
      await page.context().close();
    }
  } finally {
    await browser.close(); server.kill();
    if (process.env.OUT) fs.writeFileSync(process.env.OUT, JSON.stringify(all, null, 1));
  }
})();
