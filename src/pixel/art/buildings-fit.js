// buildings-fit.js — the footprint-fit projection every building sprite uses (pure, no canvas).
//
// The ground is drawn top-down at PPM px per metre, but a building drawn in the plain oblique projection
// (roof = footprint lifted by eaves·K) sticks out north of its footprint by eaves·VSCALE metres, over the
// pavement or road behind it. Instead each building gets its own small affine projection:
//   sprite y of a point zm metres south of the footprint's north edge at height m metres =
//       yG − (D − zm)·PPM·sz − vy(m)
// with the façade (vy(eaves) px, from the ground line at the south edge up) and the roof plan
// (D·PPM·sz px, foreshortened) together exactly filling the footprint's D·PPM px:
//   F = vy(eaves) ≤ min(FIT.cap, FIT.frac·D·PPM)     façade, real scale when it fits, else compressed
//   roof = D·PPM − F − north                          north: px the roof itself rises at its north edge
//                                                     (gable end of a N–S ridge, barrel vault)
// Heights below the ground-floor line g stay at real scale (doors, shopfronts, people-sized); storeys above
// it share what is left (su ≤ 1). Anything above the eaves (ridges, towers) continues at su.
//
// fitFrame(Dpx, eavesM, gM) -> { F, vy(m) -> px, su, s, fit: bool }
// fitHeight(h, d) -> metres          visual height of a plain box of height h on a footprint d deep (shadows)
import { K } from './buildings-kit.js';

export const FIT = { frac: 0.62, cap: 336, minPitch: 13 };

export function fitFrame(Dpx, E, g = 0) {
  const eK = E * K; const cap = Math.min(FIT.cap, Math.round(Dpx * FIT.frac));
  if (eK <= cap) return { F: Math.round(eK), vy: (m) => m * K, su: 1, s: 1, fit: false };
  const F = cap, gK = g * K;
  if (g > 0 && F >= gK + 10 && E > g) {
    const su = (F - gK) / (eK - gK);
    return { F, su, s: F / eK, fit: true, vy: (m) => (m <= g ? m * K : gK + (m - g) * K * su) };
  }
  const s = F / eK; return { F, su: s, s, fit: true, vy: (m) => m * K * s };
}

export function fitHeight(h, d) {
  const cap = Math.min(FIT.cap, Math.round(d * 16 * FIT.frac)); return Math.min(h, cap / K);
}
