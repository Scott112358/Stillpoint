// Perf instrumentation. Off by default and near-free when off (one boolean test per timed section).
// On with ?perf=1 (overlay), ?perf=2 (record, no overlay: the benchmark), or F9 at any time.
// Records, per frame: the rAF interval, the CPU work of the frame, each system's update ms, the pixel view's
// sub-steps (px.*), render ms, GPU ms (EXT_disjoint_timer_query_webgl2 when the browser has it), draw calls,
// sprites, atlas uploads and lazy paints. Frames over SPIKE_MS keep their top sections (hitch hunting).
// API: ctx.perf = { on, lap(name, t0) → now, add(name, ms), count(name, n), begin/endFrame, report(), reset() }
//      __game.debug.perf = { report(), reset(), on(), off(), overlay(bool), spikes() }. See ARCHITECTURE.md "Performance".
const N = 4096;          // frames kept (~68 s at 60 fps)
const SPIKE_MS = 25;     // a frame interval above this is a hitch (60 fps = 16.7, 30 fps = 33.3)

export function makePerf(ctx) {
  const mode = ctx.qp('perf', '0');
  const P = {
    on: mode !== '0', i: 0, n: 0, frameStart: 0,
    frame: new Float32Array(N), work: new Float32Array(N), gpu: new Float32Array(N), render: new Float32Array(N),
    sec: new Map(),      // name → { buf: Float32Array(N), cur }
    cnt: new Map(),      // name → { buf: Float32Array(N), cur }
    spikes: [], longTasks: { n: 0, ms: 0, max: 0 }, bursts: new Map(), // bursts: sections that took > 4 ms in a frame (periodic heavy work)
    _lastGpu: 0,
  };
  const slot = (M, name) => { let s = M.get(name); if (!s) { s = { buf: new Float32Array(N), cur: 0 }; M.set(name, s); } return s; };
  // time a section: `let t = P.on ? performance.now() : 0; work(); if (P.on) t = P.lap('name', t);`
  P.lap = (name, t0) => { const t = performance.now(); slot(P.sec, name).cur += t - t0; return t; };
  P.add = (name, ms) => { if (P.on) slot(P.sec, name).cur += ms; };
  P.count = (name, v = 1) => { if (P.on) slot(P.cnt, name).cur += v; };
  P.set = (name, v) => { if (P.on) slot(P.cnt, name).cur = v; };

  // GPU timer (Chrome exposes it on most desktop GPUs; null elsewhere)
  let gl = null, tq = null; const pending = [];
  try { gl = ctx.renderer.getContext(); tq = gl.getExtension('EXT_disjoint_timer_query_webgl2'); } catch {}
  let qActive = null;
  // ?perf=gpu: per-stage GPU timing instead of the whole frame (P.gstage(name) closes the previous stage; null ends)
  P.gpuStages = mode === 'gpu' && !!tq; let sq = null, sName = '';
  P.gstage = (name) => {
    if (!P.gpuStages || !P.on) return;
    if (sq) { gl.endQuery(tq.TIME_ELAPSED_EXT); pending.push(sq); sq.stage = sName; sq = null; }
    if (name && pending.length < 64) { sq = gl.createQuery(); sName = name; gl.beginQuery(tq.TIME_ELAPSED_EXT, sq); }
  };
  P.gpuBegin = () => { if (!tq || P.gpuStages || qActive || pending.length > 6) return; qActive = gl.createQuery(); gl.beginQuery(tq.TIME_ELAPSED_EXT, qActive); };
  P.gpuEnd = () => { if (!qActive) return; gl.endQuery(tq.TIME_ELAPSED_EXT); pending.push(qActive); qActive = null; };
  const pollGpu = () => {
    if (!tq) return;
    const disjoint = gl.getParameter(tq.GPU_DISJOINT_EXT);
    while (pending.length) {
      const q = pending[0];
      if (!gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE)) break;
      if (!disjoint) { const ms = gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6; if (q.stage) { P.add('gpu.' + q.stage, ms); P._stageSum = (P._stageSum || 0) + ms; } else P._lastGpu = ms; }
      gl.deleteQuery(q); pending.shift();
    }
  };

  P.beginFrame = (now, rawMs) => { P.frameStart = performance.now(); P._interval = rawMs; P._now = now; };
  P.endFrame = (renderMs) => {
    const i = P.i, end = performance.now();
    pollGpu();
    if (P.gpuStages) { P._lastGpu = P._stageSum || 0; P._stageSum = 0; }
    P.frame[i] = P._interval; P.work[i] = end - P.frameStart; P.render[i] = renderMs; P.gpu[i] = P._lastGpu;
    // A long interval is mostly the PREVIOUS frame's work (or GC / GPU stalls between frames), so a spike
    // reports the previous frame's heaviest sections next to this one's.
    if (P._interval > SPIKE_MS && P.n > 30) {
      P.spikes.push({ frame: ctx.stats.frame, interval: +P._interval.toFixed(1), prevWork: P._prevWork, prevTop: P._prevTop, work: +(end - P.frameStart).toFixed(1) });
      if (P.spikes.length > 300) P.spikes.shift();
    }
    const work = end - P.frameStart, heavy = work > 12 ? [] : null;
    for (const [k, s] of P.sec) { s.buf[i] = s.cur; if (heavy && s.cur > 1) heavy.push([k, +s.cur.toFixed(1)]); if (s.cur > 4) { const h = P.bursts.get(k) || { n: 0, ms: 0, max: 0 }; h.n++; h.ms += s.cur; h.max = Math.max(h.max, s.cur); P.bursts.set(k, h); } s.cur = 0; }
    for (const [k, s] of P.cnt) { s.buf[i] = s.cur; if (heavy && s.cur && /paint|upload/.test(k)) heavy.push(['#' + k, +s.cur.toFixed(1)]); s.cur = 0; }
    if (heavy) heavy.sort((a, b) => b[1] - a[1]);
    P._prevTop = heavy ? heavy.slice(0, 8) : null; P._prevWork = +work.toFixed(1);
    P.i = (i + 1) % N; if (P.n < N) P.n++;
  };

  try {
    new PerformanceObserver((l) => { if (!P.on) return; for (const e of l.getEntries()) { P.longTasks.n++; P.longTasks.ms += e.duration; P.longTasks.max = Math.max(P.longTasks.max, e.duration); } }).observe({ type: 'longtask', buffered: false });
  } catch {}

  // ── reporting ────────────────────────────────────────────────────────────────────────────────────
  const pct = (sorted, p) => sorted.length ? sorted[Math.min(sorted.length - 1, Math.floor(p * (sorted.length - 1) + 0.5))] : 0;
  const last = (buf, k) => { const out = new Float32Array(k); for (let j = 0; j < k; j++) out[j] = buf[(P.i - k + j + N) % N]; return out; };
  const dist = (buf, k) => { const a = last(buf, k).sort(); let s = 0; for (const v of a) s += v; const r1 = (v) => +v.toFixed(2);
    return { avg: r1(k ? s / k : 0), p50: r1(pct(a, 0.5)), p95: r1(pct(a, 0.95)), p99: r1(pct(a, 0.99)), max: r1(a[k - 1] || 0) }; };
  P.report = (frames = P.n) => {
    const k = Math.min(frames, P.n); if (!k) return { frames: 0 };
    const fr = dist(P.frame, k);
    const systems = {}; for (const [name, s] of P.sec) { const d = dist(s.buf, k); if (d.max > 0.05) systems[name] = { avg: d.avg, p95: d.p95, max: d.max }; }
    const counters = {}; for (const [name, s] of P.cnt) { const d = dist(s.buf, k); let tot = 0; for (const v of last(s.buf, k)) tot += v; counters[name] = { avg: d.avg, max: d.max, total: +tot.toFixed(1) }; }
    const draws = counters.presented?.total ?? k;
    const drawFps = +(1000 * draws / k / (fr.avg || 1)).toFixed(1);
    const over = (ms) => { let c = 0; for (const v of last(P.frame, k)) if (v > ms) c++; return c; };
    return {
      frames: k, draws, drawFps, fps: +(1000 / (fr.avg || 1)).toFixed(1), frame: fr, work: dist(P.work, k), render: dist(P.render, k), gpu: tq ? dist(P.gpu, k) : null,
      over25: over(25), over33: over(33.4), over50: over(50), longTasks: { ...P.longTasks, ms: Math.round(P.longTasks.ms) },
      bursts: Object.fromEntries([...P.bursts].sort((a, b) => b[1].ms - a[1].ms).slice(0, 14).map(([k, h]) => [k, { n: h.n, ms: Math.round(h.ms), max: +h.max.toFixed(1) }])),
      systems, counters, spikes: [...P.spikes].sort((a, b) => b.interval - a.interval).slice(0, 12), // the worst hitches
    };
  };
  P.reset = () => { P.i = 0; P.n = 0; P.spikes.length = 0; P.bursts.clear(); P.longTasks = { n: 0, ms: 0, max: 0 }; for (const M of [P.sec, P.cnt]) for (const s of M.values()) { s.buf.fill(0); s.cur = 0; } };

  // ── overlay (DOM written 4× a second, never per frame) ───────────────────────────────────────────
  let el = null, nextDraw = 0;
  P.overlay = (show) => {
    if (show && !el) { el = document.createElement('pre'); el.id = 'sp-perf'; el.style.cssText = 'position:fixed;left:8px;bottom:8px;z-index:9999;margin:0;padding:6px 8px;background:#0d1014d9;color:#e9f0e2;font:11px/1.35 "JetBrains Mono",monospace;pointer-events:none;white-space:pre;border-radius:4px'; document.body.appendChild(el); }
    if (el) el.style.display = show ? '' : 'none';
    P.showOverlay = !!show;
  };
  P.draw = (now) => {
    if (!P.showOverlay || now < nextDraw) return; nextDraw = now + 250;
    const r = P.report(Math.min(P.n, 120)); if (!r.frames) return;
    const top = Object.entries(r.systems).sort((a, b) => b[1].avg - a[1].avg).slice(0, 10);
    const c = (k) => r.counters[k]?.avg ?? 0, tot = (k) => r.counters[k]?.total ?? 0;
    const pr = (performance.memory ? `  heap ${Math.round(performance.memory.usedJSHeapSize / 1048576)} MB` : '');
    el.textContent = `${r.drawFps} fps  ${r.fps} ticks/s  frame p50 ${r.frame.p50} p95 ${r.frame.p95} p99 ${r.frame.p99} max ${r.frame.max} ms\n`
      + `cpu ${r.work.avg} (p95 ${r.work.p95})  render ${r.render.avg}${r.gpu ? `  gpu ${r.gpu.avg} (p95 ${r.gpu.p95})` : ''} ms  ${ctx.quality}\n`
      + `calls ${Math.round(c('drawCalls'))}  sprites ${Math.round(c('spritesStatic'))}+${Math.round(c('spritesDyn'))}  uploads ${tot('atlasUploads')} (${Math.round(tot('atlasUploadKB'))} KB)  paints ${tot('paints')} (${Math.round(tot('paintMs'))} ms)${pr}\n`
      + top.map(([k, v]) => `${k.padEnd(18)} ${v.avg.toFixed(2).padStart(6)} avg ${v.max.toFixed(1).padStart(6)} max`).join('\n');
  };
  P.overlay(mode === '1');
  addEventListener('keydown', (e) => { if (e.code === 'F9') { e.preventDefault(); const show = !P.showOverlay; if (show) P.on = true; P.overlay(show); } });
  ctx.debug.perf = {
    report: (frames) => P.report(frames), reset: () => P.reset(), spikes: () => P.spikes.slice(),
    on: () => { P.on = true; return true; }, off: () => { P.on = false; P.overlay(false); return false; }, overlay: (v = true) => { P.on = P.on || v; P.overlay(v); return v; },
    gpuTimer: () => !!tq,
  };
  return P;
}
