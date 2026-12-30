// Road-vehicle dimensions in metres: body length and width, wheel radius, front/rear axle z and half track.
// The traffic sim reads them for footprints, wheelbase and spacing. The pixel view paints the vehicles itself
// (src/pixel/art/vehicles*.js), so nothing here is geometry.
const estate = { len: 4.4, wid: 1.72, R: 0.32, zf: 1.35, zr: -1.35, track: 0.82 };
export const SPEC = {
  hatch: { len: 3.8, wid: 1.68, R: 0.31, zf: 1.2, zr: -1.15, track: 0.8 },
  estate,
  van: { len: 4.5, wid: 1.82, R: 0.35, zf: 1.45, zr: -1.0, track: 0.86 },
  taxi: { len: 4.5, wid: 1.78, R: 0.33, zf: 1.35, zr: -1.3, track: 0.82 },
  police: { ...estate },
  ambulance: { len: 4.7, wid: 1.92, R: 0.36, zf: 1.5, zr: -1.2, track: 0.9 },
  bus: { len: 10.6, wid: 2.5, R: 0.5, zf: 3.5, zr: -3.1, track: 1.06 },
  fire: { len: 7.6, wid: 2.34, R: 0.5, zf: 2.6, zr: -2.1, track: 1.0 },
};
