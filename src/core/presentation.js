// Pace the village canvas independently of input, simulation and DOM animation.
// A clock hold is a menu. The player's stillness power is live gameplay.
// Coarse browser hints can constrain expendable caches without changing world generation.
// An absent hint is unknown, so keep the player's chosen cache tier.
export function compactGraphics(quality, device) {
  const ram = device?.deviceMemory;
  return quality === 'low' || (ram > 0 && ram <= 4);
}

export function frameLimit(value) {
  return value === '30' || value === 30 ? 30 : value === '60' || value === 60 ? 60 : 0;
}

// On a software rasteriser the previous draw can take many animation ticks.
// Poll one WebGL2 fence without reading back a pixel or waiting on the CPU.
export function softwareFrames(gl) {
  let pending = null;
  return {
    busy() {
      if (!pending) return false;
      if (gl.isContextLost()) { pending = null; return true; }
      const status = gl.clientWaitSync(pending, 0, 0);
      if (status === gl.TIMEOUT_EXPIRED) return true;
      gl.deleteSync(pending);
      pending = null;
      return false;
    },
    submitted() {
      pending = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
    },
  };
}

export function makePresentation(storage) {
  let limit = 0, previous = -1, next = 0;
  try { limit = frameLimit(storage?.getItem('stillpoint.frameLimit')); } catch {}
  return {
    get limit() { return limit; },
    setLimit(value) {
      limit = frameLimit(value);
      try { storage?.setItem('stillpoint.frameLimit', String(limit)); } catch {}
    },
    due(now, held, force = false) {
      const hz = held ? 8 : limit;
      if (!hz) { previous = 0; return true; }
      const interval = 1000 / hz;
      // Use rAF timestamps. Preserve phase through jitter, never queue catch-up draws.
      if (force || previous !== hz || now >= next + interval) next = now;
      else if (now + 0.5 < next) return false;
      previous = hz;
      next += interval;
      return true;
    },
  };
}
