// Time-of-day light, keyed on sun elevation (degrees) with separate morning and evening ramps:
// cool dawn → clean bright midday → amber golden hour (the hero) → violet dusk → deep blue moonlit night.
// Each key: [elev, key light, shadow light, sky (water/sheen tint), fog colour, saturation, contrast].
// Colours are multipliers on the painted albedo (sRGB values, as the art is authored).
const NIGHT = [[0.31, 0.37, 0.6], [0.31, 0.37, 0.6], [0.1, 0.14, 0.28], [0.22, 0.26, 0.4], 0.74, 1.02];
const PM = [
  [-90, ...NIGHT],
  [-13, [0.33, 0.38, 0.62], [0.33, 0.38, 0.62], [0.11, 0.15, 0.3], [0.22, 0.26, 0.4], 0.74, 1.02],
  [-6, [0.4, 0.39, 0.66], [0.38, 0.37, 0.64], [0.28, 0.26, 0.5], [0.36, 0.34, 0.52], 0.84, 1.0],
  [-2, [0.64, 0.5, 0.72], [0.5, 0.42, 0.66], [0.62, 0.42, 0.6], [0.6, 0.5, 0.64], 0.95, 1.0],
  [2, [1.08, 0.76, 0.62], [0.58, 0.48, 0.72], [0.98, 0.58, 0.5], [0.9, 0.7, 0.62], 1.08, 1.03],
  [7, [1.22, 0.98, 0.7], [0.64, 0.6, 0.84], [1.0, 0.72, 0.42], [0.96, 0.82, 0.62], 1.12, 1.05],
  [15, [1.17, 1.02, 0.8], [0.64, 0.64, 0.84], [0.92, 0.82, 0.62], [0.9, 0.86, 0.76], 1.12, 1.04],
  [30, [1.08, 1.04, 0.95], [0.64, 0.67, 0.83], [0.62, 0.78, 0.88], [0.86, 0.88, 0.9], 1.06, 1.03],
  [90, [1.06, 1.05, 1.01], [0.66, 0.7, 0.84], [0.55, 0.75, 0.9], [0.86, 0.9, 0.94], 1.06, 1.03],
];
const AM = [
  [-90, ...NIGHT],
  [-13, ...NIGHT],
  [-6, [0.38, 0.42, 0.64], [0.36, 0.4, 0.62], [0.26, 0.3, 0.5], [0.36, 0.4, 0.54], 0.82, 1.0],
  [-2, [0.6, 0.58, 0.76], [0.48, 0.47, 0.67], [0.64, 0.56, 0.72], [0.62, 0.6, 0.72], 0.9, 1.0],
  [3, [1.0, 0.82, 0.8], [0.58, 0.54, 0.76], [0.98, 0.68, 0.66], [0.88, 0.76, 0.78], 1.04, 1.02],
  [9, [1.1, 0.98, 0.86], [0.62, 0.62, 0.82], [0.95, 0.84, 0.72], [0.9, 0.87, 0.82], 1.07, 1.03],
  [22, [1.07, 1.04, 0.96], [0.64, 0.67, 0.83], [0.7, 0.8, 0.88], [0.86, 0.88, 0.9], 1.06, 1.03],
  [90, [1.06, 1.05, 1.01], [0.66, 0.7, 0.84], [0.55, 0.75, 0.9], [0.86, 0.9, 0.94], 1.06, 1.03],
];

const lerp = (a, b, t) => a + (b - a) * t;
const lerp3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const L = (c) => c[0] * 0.299 + c[1] * 0.587 + c[2] * 0.114;

function sample(tab, e) {
  let i = 0; while (i < tab.length - 2 && tab[i + 1][0] < e) i++;
  const A = tab[i], B = tab[i + 1], t = clamp((e - A[0]) / (B[0] - A[0]));
  return { key: lerp3(A[1], B[1], t), shade: lerp3(A[2], B[2], t), sky: lerp3(A[3], B[3], t), fog: lerp3(A[4], B[4], t), sat: lerp(A[5], B[5], t), con: lerp(A[6], B[6], t) };
}

// → everything the world pass needs for this moment
export function gradeFor(hour, elev, ws) {
  const pm = hour >= 12;
  const g = elev < -13 ? sample(PM, elev) : (() => { // blend across noon/midnight so there is no jump
    const a = sample(AM, elev), b = sample(PM, elev), t = clamp((hour - 10.5) / 3);
    const k = pm || hour > 10.5 ? t : 0;
    return { key: lerp3(a.key, b.key, k), shade: lerp3(a.shade, b.shade, k), sky: lerp3(a.sky, b.sky, k), fog: lerp3(a.fog, b.fog, k), sat: lerp(a.sat, b.sat, k), con: lerp(a.con, b.con, k) };
  })();
  const oc = clamp(ws.overcast || 0), fog = clamp(ws.fog || 0), rain = clamp(ws.rain || 0);
  // overcast: flatter, greyer light, desaturated, no hard shadows
  const grey = (c, k) => { const l = L(c); return lerp3(c, [l * 0.9, l * 0.94, l * 1.02], k); };
  const occ = clamp((oc - 0.15) / 0.75);
  g.key = grey(g.key, occ * 0.85).map((v) => v * (1 - occ * 0.14));
  g.shade = lerp3(g.shade, g.key, occ * 0.85);
  g.sky = grey(g.sky, occ * 0.8);
  g.fog = grey(g.fog, Math.max(occ, fog) * 0.6);
  g.sat *= 1 - occ * 0.3 - rain * 0.08;
  const day = clamp((elev + 0.5) / 5);
  g.shadowK = day * (1 - occ) * 0.9;
  g.cloudK = day * clamp(1 - oc * 1.7) * 0.32;
  g.golden = (pm ? 1 : 0.45) * clamp(1 - Math.abs(elev - 7) / 10) * (1 - occ);
  g.night = clamp((-elev - 1) / 9);
  return g;
}
