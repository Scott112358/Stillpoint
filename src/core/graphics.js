// Only visual effects follow this setting. Keep world layout, clock, frame
// pacing and the texture budget selected at startup independent of feedback.
export const tiers = ['low', 'med', 'high', 'ultra'];
export function modeOf(value) {
  if (value === 'medium') return 'med';
  return value === 'auto' || tiers.includes(value) ? value : null;
}
export function capabilities(gl, device) {
  let name = '';
  try {
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    name = String(gl.getParameter(ext?.UNMASKED_RENDERER_WEBGL || gl.RENDERER) || '');
  } catch { /* Unknown devices start conservatively too. */ }
  const software = /swiftshader|llvmpipe|software|warp|basic render|lavapipe/i.test(name);
  const integrated = !name || /intel|uhd|iris|mali|adreno|powervr|apple|vega \d+ graphics|radeon\(tm\) graphics|webgl/i.test(name);
  const small = device?.deviceMemory > 0 && device.deviceMemory <= 4;
  return {
    software,
    initial: software ? 0 : integrated || small ? 1 : 2,
    ceiling: software ? 1 : small ? 1 : integrated ? 2 : 3
  };
}

export function makeGraphics(gl, device, storage, requested) {
  const { software, initial, ceiling } = capabilities(gl, device);
  let stored;
  try { stored = storage?.getItem('stillpoint.quality'); } catch {}
  let mode = modeOf(requested) || modeOf(stored) || 'auto';
  let level = mode === 'auto' ? initial : tiers.indexOf(mode);
  const listeners = new Set();
  let last = 0, start = 0, count = 0, slow = 0, busy = 0, stalls = 0;
  let hot = 0, clear = 0, grace = 0, rest = 0, promoted = -Infinity, retry = 0;
  let cap, scene;

  function resetWindow(now) {
    start = now;
    count = slow = busy = 0;
  }
  function interrupt(now) {
    resetWindow(0);
    hot = clear = last = stalls = 0;
    grace = now + 2200;
  }
  function change(next, now) {
    interrupt(now);
    rest = now + 12000;
    if (next === level) return;
    if (next < level && now - promoted < 45000) retry = now + 90000;
    promoted = next > level && mode === 'auto' ? now : -Infinity;
    level = next;
    for (const notify of listeners) {
      try { notify(level); } catch (e) { console.warn('Graphics update failed', e); }
    }
  }

  // Sample actual submitted frames, not callbacks skipped by the frame
  // limiter. A few long uploads or a single bad window cannot force a cut.
  function sample(now, work, limit, view) {
    if (mode !== 'auto') return;
    if (limit !== cap || scene !== view) {
      cap = limit;
      scene = view;
      interrupt(now);
    }
    if (now < grace) return;
    if (!start) { resetWindow(now); last = now; return; }
    const delta = now - last;
    if (delta <= 0) return;
    last = now;
    // Ignore individual load stalls. If the foreground keeps submitting
    // at under 2 fps, a real run of slow frames must still reduce detail.
    stalls = delta > 500 ? stalls + 1 : 0;
    if (stalls === 1 || stalls === 2) {
      resetWindow(now);
      hot = clear = 0;
      return;
    }
    const capped = limit === 30;
    if (delta > (capped ? 46 : 35)) slow++;
    if (work > (capped ? 17 : 12)) busy++;
    count++;
    if (now - start < 2000) return;
    const mean = (now - start) / count;
    const underPressure = mean > (capped ? 42 : 33) || slow > count * .32;
    const room = mean < (capped ? 35.5 : 19.8) && slow < count * .05 && busy < count * .2;
    hot = underPressure ? hot + 1 : 0;
    clear = room ? clear + 1 : 0;
    resetWindow(now);
    if (now < rest) return;
    if (hot >= 3 && level > 0) change(level - 1, now);
    else if (clear >= 7 && level < ceiling && now >= retry) change(level + 1, now);
  }

  return {
    get mode() { return mode; },
    get level() { return level; },
    get quality() { return tiers[level]; },
    software,
    onChange(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    setMode(value) {
      const chosen = modeOf(value);
      if (!chosen) return false;
      if (mode !== chosen) {
        mode = chosen;
        retry = 0;
        change(mode === 'auto' ? initial : tiers.indexOf(mode), performance.now());
      }
      try {
        if (!storage) return false;
        storage.setItem('stillpoint.quality', mode);
        return true;
      } catch { return false; }
    },
    sample, interrupt
  };
}

// An obscured or paused world, a camera journey and intentionally throttled
// views are not representative samples for the automatic setting.
export function graphicsPass(ctx, now, before, work) {
  const { graphics, ui, time, voyage, presentation } = ctx;
  if (graphics.mode !== 'auto') return;
  if (!ctx.ready || !ui?.gameStarted || ui.titleOpen || ui.creatorOpen || ui.modalOpen ||
      ui.inCutscene?.() || ctx.observer?.active || time.paused || time.hold ||
      document.hidden || !document.hasFocus() || voyage?.moving || (graphics.software && voyage?.active) ||
      ctx.player?.camera?.title || ctx.renderer.getContext?.()?.isContextLost?.()) {
    graphics.interrupt(now);
    return;
  }
  if (before !== ctx.stats.renders) {
    graphics.sample(now, work, presentation.limit, voyage?.active ? 'outside' : 'street');
  }
}
