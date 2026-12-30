// Shared pixel-art palette for the 2.5D view. Every painter draws from these ramps
// so the town reads as one hand. Ramps run dark → light and are hue-shifted:
// shadows lean cool/violet, highlights lean warm/gold. Paint in neutral daylight;
// the runtime grades for golden hour, night and pause.

export const PPM = 16;        // world pixels per metre on the ground plane
export const VSCALE = 0.75;   // vertical (wall/elevation) metres → pixels: h * PPM * VSCALE
export const TILE = 16;       // ground tile size in pixels (1 m)

export const RAMP = {
  ink:      ['#14181f', '#252a36', '#3a3f52'],
  paper:    ['#c9bfae', '#e2d9c8', '#f3ede2', '#fffaf0'],
  grass:    ['#2f5a3c', '#3f7a45', '#5b9a4c', '#7fbf5a', '#a9d86e'],
  lawn:     ['#356b3e', '#4a8a4a', '#68ab55', '#8dcc66'],
  foliage:  ['#1f3d34', '#2e5c40', '#447f45', '#69a64c', '#9ccc63'],
  sand:     ['#b8955f', '#d4b57a', '#e8d29a', '#f5e6b8'],
  shingle:  ['#7a7068', '#9a8f84', '#bdb2a4', '#ddd3c4'],
  water:    ['#16384f', '#1f5268', '#2c7180', '#3f8f94', '#6cb8b0', '#bfe6dc'],
  road:     ['#2b2d35', '#3a3d47', '#4a4e59', '#5c606b'],
  pave:     ['#8d8a86', '#a8a49d', '#c2bdb3', '#d9d4c8'],
  cobble:   ['#6b6259', '#887d70', '#a59886', '#c1b39d'],
  wood:     ['#4a2f22', '#6b4530', '#8c6040', '#b0825a', '#d2a97a'],
  brick:    ['#5a2a24', '#7d3a2e', '#a24e38', '#c2593b', '#d98a62'],
  terracotta:['#6e3326', '#94462f', '#b8613f', '#d47f55', '#e9a77b'],
  slate:    ['#2a3140', '#3b4456', '#4f5a6e', '#6b778b', '#8e9aac'],
  cream:    ['#a8987e', '#cbbb9c', '#e6d8b8', '#f4ead2', '#fff8e6'],
  sage:     ['#4d5e4a', '#6b7f66', '#8fa58a', '#b3c6ac', '#d6e3cf'],
  teal:     ['#1f4a52', '#2f6f7a', '#3f8f94', '#6fb3b0', '#a6d8cf'],
  rust:     ['#5a2418', '#86351f', '#c2593b', '#e07f57', '#f2ab83'],
  gold:     ['#7a5a26', '#a8803a', '#d2a656', '#e9c98f', '#f8e6bc'],
  rose:     ['#6e2f3e', '#9b4558', '#c96b7c', '#e79aa3', '#f6c9c6'],
  navy:     ['#141c2e', '#22304a', '#34486a', '#4d6890', '#7591b8'],
  stone:    ['#4d4a48', '#6e6a65', '#908a82', '#b3ab9f', '#d6cfc2'],
  metal:    ['#262a30', '#3d434b', '#5d656f', '#8a939d', '#c3cbd2'],
  glass:    ['#1c2c3c', '#2d4a5e', '#4e7a8e', '#8fbccb', '#d6eef2'],
  flower:   ['#e85d4a', '#f2b632', '#f06aa0', '#b065c9', '#fff2d6', '#6fa8dc'],
};

// Warm window light at night, sodium lamps, moonlight.
export const LIGHT = { window: '#ffd58a', windowHot: '#fff0c2', sodium: '#ffb85c', moon: '#9fb8ff', neon: '#ff7aa8' };

// Small deterministic PRNG for painters (never use Math.random in a painter).
export function rng(seed) {
  let s = (seed >>> 0) || 1;
  const r = () => { s |= 0; s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  r.int = (a, b) => a + Math.floor(r() * (b - a + 1));
  r.pick = (arr) => arr[Math.floor(r() * arr.length)];
  r.chance = (p) => r() < p;
  return r;
}

export function hashStr(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }

// Painter canvases are CPU-backed (willReadFrequently): painters fill pixel buffers and putImageData once, and the
// atlas then copies them (drawImage) and reads glow masks back (getImageData). With a GPU-backed canvas each of those
// is a GPU round trip (a sync readback per sprite); CPU-backed they are memcpys, with identical pixels.
// (window.__spGpuCanvas = true restores the old GPU-backed canvases, for A/B tests only.)
export const CANVAS_OPTS = { get willReadFrequently() { return !(typeof window !== 'undefined' && window.__spGpuCanvas); } };
// In the paint worker (pixel/paintworker.js) there is no document: painters get an OffscreenCanvas there.
export function makeCanvas(w, h) {
  const W = Math.max(1, Math.ceil(w)), H = Math.max(1, Math.ceil(h));
  const c = typeof document === 'undefined' ? new OffscreenCanvas(W, H) : document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d', { willReadFrequently: CANVAS_OPTS.willReadFrequently });
  g.imageSmoothingEnabled = false;
  return { c, g };
}

// Shade any '#rrggbb' toward a ramp-like dark/light with a hue shift (k in -1..1).
export function shade(hex, k) {
  const n = parseInt(hex.slice(1), 16); let r = n >> 16, g = (n >> 8) & 255, b = n & 255;
  if (k < 0) { const t = -k; r = r * (1 - t) + 40 * t; g = g * (1 - t) + 34 * t; b = b * (1 - t) + 70 * t; }
  else { const t = k; r = r * (1 - t) + 255 * t; g = g * (1 - t) + 236 * t; b = b * (1 - t) + 190 * t; }
  return '#' + ((1 << 24) | (Math.round(r) << 16) | (Math.round(g) << 8) | Math.round(b)).toString(16).slice(1);
}
