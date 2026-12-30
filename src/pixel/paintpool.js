import { villageName } from '../core/village-name.js';
// Paint pool (perf): paints sprite sheets in a background worker (paintworker.js) ahead of need, so walking,
// driving and streaming never stall the main thread on a painter (a person sheet ~5 ms, a building ~30 ms,
// a 16-heading vehicle sheet ~80 ms, an airliner heading 25-130 ms on the target N95).
// Nothing visual depends on it: callers still paint synchronously when a sprite is needed and not ready yet
// (identical pixels, just the old hitch), so the pool only moves work earlier and off the main thread.
//   request(key, job, args, pri, onReady?)  queue (or re-prioritise) a paint; lower pri = sooner (metres from view)
//   take(key, sync) → consume ready pixels, or cancel redundant work if painting synchronously
//   has(key)        → requested, in flight or ready
//   pump(budgetMs)  once a frame: hand jobs to the idle worker, run onReady callbacks within the budget
//   forget(pred)    drop queued/ready entries whose key matches (evicted chunks)
// null when there is no worker build (__SP_PAINT_WORKER__), no OffscreenCanvas, or ?paintworker=0.
import { makeCanvas } from './art/palette.js';

export function makePaintPool(ctx) {
  /* global __SP_PAINT_WORKER__ */
  const src = typeof __SP_PAINT_WORKER__ !== 'undefined' ? __SP_PAINT_WORKER__ : null;
  if (!src || ctx.qp('paintworker', '1') === '0' || typeof Worker === 'undefined' || typeof OffscreenCanvas === 'undefined') return null;
  // One paint worker for limited memory or <= 4 threads. Keep the explicit override.
  const compact = ctx.compactGraphics || ctx.quality === 'low';
  const NW = Math.max(1, Math.min(4, +ctx.qp('paintworkers', 0) || (!compact && (navigator.hardwareConcurrency || 2) > 4 ? 2 : 1)));
  const workers = [];
  let url;
  try { url = URL.createObjectURL(new Blob([src], { type: 'text/javascript' })); for (let i = 0; i < NW; i++) workers.push({ w: new Worker(url), busy: null }); }
  catch (e) { for (const W of workers) W.w.terminate(); console.warn('[pixel] paint worker unavailable', e.message); return null; }
  finally { if (url) URL.revokeObjectURL(url); }
  const want = new Map();   // key → { key, job, a, pri, cb }
  const ready = new Map();  // key → { out, cb }   (raw: canvases still buffers)
  const cbs = new Set();           // ready entries with a callback, run by pump() within its budget
  let seq = 0, dead = false, log = null;
  // background jobs (pri >= BG: animals, far NPC sheets) run at <= 50% duty: after one, the worker rests as long as
  // it took. Some take 200-700 ms (animal sheets, the town hall) and a saturated worker slows the main thread on 4 cores.
  const BG = 40; let restUntil = 0;
  const inFlight = (key) => workers.some((W) => W.busy?.key === key && !W.busy.cancelled);
  const stat = { posted: 0, done: 0, failed: 0, workerMs: 0, taken: 0, dropped: 0 };
  const MAX_BYTES = (compact ? 12 : ctx.quality === 'med' ? 24 : 48) << 20;
  let bytes = 0;
  // Atlas reads the transferred RGBA buffers directly. Only animated building
  // overlays need real canvases for scenery.strip's drawImage calls.
  function consume(r) {
    remove(r); stat.taken++;
    const out = r.out;
    if (r.job === 'building') for (const an of out.anims || []) {
      an.frames = an.frames.map((f) => {
        if (!f.__cv) return f;
        const { c, g } = makeCanvas(f.w, f.h);
        g.putImageData(new ImageData(new Uint8ClampedArray(f.d), f.w, f.h), 0, 0);
        return c;
      });
    }
    return out;
  }
  function remove(r) { ready.delete(r.key); cbs.delete(r); bytes -= r.bytes; }
  function cancel(key) {
    want.delete(key);
    for (const W of workers) if (W.busy?.key === key) W.busy.cancelled = true;
  }
  const onmessage = (W) => (e) => {
    const { id, out, err, ms } = e.data; const job = W.busy; W.busy = null;
    if (job && job.pri >= BG) restUntil = performance.now() + (ms || 0);
    if (!job || job.id !== id) return;
    if (job.cancelled) { stat.dropped++; pumpPost(); return; }
    if (err) { stat.failed++; pumpPost(); return; } // the caller's synchronous path paints it (and falls back as before)
    stat.done++; stat.workerMs += ms || 0; if (ctx.perf?.on) (log || (log = [])).push([job.key, Math.round(ms || 0), Math.round(performance.now() - job.t0)]); if (log?.length > 40) log.shift(); // last jobs [key, worker ms, total ms] for debug()
    const r = { out, cb: job.cb, job: job.job, key: job.key, pri: job.pri, bytes: e.data.bytes || 0 };
    if (job.cb) cbs.add(r);
    ready.set(job.key, r); bytes += r.bytes;
    while (bytes > MAX_BYTES && ready.size > 1) {
      let far = null;
      for (const q of ready.values()) if (!far || q.pri > far.pri) far = q;
      remove(far); stat.dropped++;
    }
    pumpPost();
  };
  for (const W of workers) { W.w.onmessage = onmessage(W); W.w.onerror = (e) => { console.warn('[pixel] paint worker error', e.message); dead = true; want.clear(); for (const q of workers) { q.w.terminate(); q.busy = null; } }; }
  function pumpPost() {
    for (const W of workers) {
      if (W.busy || dead || !want.size || cbs.size >= 8) continue;
      let best = null; for (const w of want.values()) if (!best || w.pri < best.pri) best = w;
      if (best.pri >= BG && performance.now() < restUntil) continue;
      want.delete(best.key); best.id = ++seq; W.busy = best; stat.posted++; best.t0 = performance.now();
      try { W.w.postMessage({ id: best.id, job: best.job, a: best.a, village: villageName() }); }
      catch { W.busy = null; stat.failed++; }
    }
  }
  return {
    stat,
    get disabled() { return dead; },
    get pending() { return want.size + cbs.size + workers.filter((W) => W.busy).length; },
    workers: NW,
    debug: () => { const by = {}; for (const k of want.keys()) { const p = k.split(':')[0]; by[p] = (by[p] || 0) + 1; } return { want: by, ready: [...ready.keys()].slice(0, 10), busy: workers.map((W) => W.busy?.key), log: log?.slice(-15) }; },
    has: (key) => want.has(key) || ready.has(key) || inFlight(key),
    request(key, job, a, pri = 1e6, cb = null) {
      if (dead) return;
      const w = want.get(key); if (w) { w.pri = pri; return; } // latest distance wins (the view moves)
      const q = ready.get(key); if (q) { q.pri = pri; return; }
      if (inFlight(key)) return;
      want.set(key, { key, job, a, pri, cb });
    },
    isReady: (key) => ready.has(key),
    take(key, sync = false) {
      const r = ready.get(key); if (r) return consume(r);
      if (sync) cancel(key);
      return null;
    },
    forget(pred) {
      for (const k of want.keys()) if (pred(k)) want.delete(k);
      for (const r of ready.values()) if (pred(r.key)) remove(r);
      for (const W of workers) if (W.busy && pred(W.busy.key)) W.busy.cancelled = true;
    },
    get readyMB() { return +(bytes / 1048576).toFixed(1); },
    pump(budgetMs = 3) {
      pumpPost();
      const t0 = performance.now();
      while (cbs.size && performance.now() - t0 < budgetMs) { const r = cbs.values().next().value; try { r.cb(consume(r)); } catch (e) { console.warn('[pixel] paint pool', r.key, e.message); } }
    },
  };
}
