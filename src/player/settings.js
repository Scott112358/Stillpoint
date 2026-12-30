// Shared player/UI settings. Created by the player module (init runs first), stored at ctx.settings.
const KEY = 'stillpoint.settings';
const RETIRED = ['invertY', 'fov', 'sensitivity', 'headingUp', 'speak'];
const DEFAULTS = {
  subtitles: true, hints: true, awayHours: 0,
  minimap: true, minimapZoom: 1,
  volMaster: 0.8, volMusic: 0.55, volSfx: 0.8, volAmbience: 0.8,
  volNature: 1, volRoad: 1, volVillage: 1,
  // settings & onboarding round: tips (ui/tips.js), checklist (ui/tryit.js), text size, colour-blind pins, key rebinding (ui/keybinds.js)
  autoPause: true, tips: true, tipsSeen: {}, tried: {}, textSize: 'normal', colourblind: false, keys: {},
};

export function createSettings() {
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(KEY) || '{}'); } catch {}
  const values = { ...DEFAULTS, ...saved };
  for (const k of ['tipsSeen', 'tried', 'keys']) values[k] = values[k] && typeof values[k] === 'object' ? { ...values[k] } : {}; // never share the DEFAULTS objects
  for (const k of RETIRED) delete values[k]; // old saves may still carry the 3D view's settings
  const listeners = new Set();
  const persist = () => { try { localStorage.setItem(KEY, JSON.stringify(values)); } catch {} };
  return {
    values, defaults: DEFAULTS,
    get: (k) => values[k],
    set(k, v) { values[k] = v; persist(); for (const f of listeners) { try { f(k, v, values); } catch {} } },
    onChange(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    reset() { Object.assign(values, DEFAULTS, { tipsSeen: {}, tried: {}, keys: {} }); persist(); for (const f of listeners) { try { f(null, null, values); } catch {} } },
  };
}
