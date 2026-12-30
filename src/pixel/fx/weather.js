// Weather, as GLSL for the world pass: pixel rain streaks slanted by the wind (two depths), which shrink
// into hanging, glinting beads when time stops; splash ripples on the ground and the sea; the wet-street
// sheen with smeared lamp reflections; dithered fog banks (thicker over the sea). All on uSimTime.
export const WEATHER = /* glsl */`
// one layer of rain: returns streak brightness at world pixel p (0 = none, 2 = bead highlight)
float rainLayer(vec2 p, float t, vec2 cs, float spd, float len, float dens, float slope, float seed) {
  vec2 q = vec2(p.x - p.y * slope, p.y - t * spd);
  vec2 cell = floor(q / cs); vec2 f = q - cell * cs; float h = h12(cell + seed);
  if (h > dens) return 0.0;
  float L = floor(mix(len, 2.0, uPause));
  float ox = floor(fract(h * 13.71) * cs.x), oy = floor(fract(h * 71.33) * (cs.y - len));
  if (floor(f.x) != ox) return 0.0;
  float dy = floor(f.y) - (oy + len - L); // keep the head (bottom) where it is as the streak shrinks
  if (dy < 0.0 || dy >= L) return 0.0;
  if (uPause > 0.5) return dy < 0.5 ? 2.0 : 1.2;   // bead: bright top pixel, body below
  return 0.45 + 0.55 * (dy + 1.0) / L;
}
float rainAt(vec2 wpx, float rain) {
  float t = uSimTime, slope = 0.12 + uWeather.w * 0.5;
  float r = rainLayer(wpx, t, vec2(8.0, 44.0), 330.0, 13.0, 0.55 * rain, slope, 0.0);
#if FX_Q > 0
  r = max(r, rainLayer(wpx, t, vec2(7.0, 38.0), 230.0, 8.0, 0.4 * rain, slope * 0.85, 17.0) * 0.75);
#endif
  return r;
}
// rain on the ground: each cell's drop lands with a little crown splash (a bright pixel and two flung droplets),
// then spreads as a pixel-thin ring. Returns (ring strength, splash strength).
vec2 ripple(vec2 wpx, float rain) {
#if FX_Q > 0
  // Stagger the rows, scatter the centres, and vary the lifespan and
  // radius. The drop stays in the same world location through its splash.
  vec2 cs=vec2(19.,14.);
  wpx.x+=floor(fract(floor(wpx.y/cs.y)*.618)*cs.x);
  vec2 cell=floor(wpx/cs);
  float h=h12(cell+41.);
  if(h>rain*.64)return vec2(0.);
  vec2 c=cell*cs+vec2(5.,3.)+floor(fract(vec2(17.3,53.9)*h)*vec2(9.,8.));
  float ph=fract(uSimTime*(1.24+fract(h*9.17)*.93)+h*18.);
  vec2 d=floor(wpx)-c;
  float splash=ph<.16&&((d.x==0.&&d.y==0.)||(abs(d.x)==1.&&d.y==-1.-floor(ph*12.))) ? 1.:0.;
  float e=length((d+.5)*vec2(1.,1.68));
  float radius=.48+ph*(3.8+fract(h*27.64)*2.3);
  float ring=ph>.1&&abs(e-radius)<.55 ? (1.-ph):0.;
  return vec2(ring,splash);
#else
  float t = uSimTime; vec2 cs = vec2(13.0, 11.0); vec2 cell = floor(wpx / cs); float h = h12(cell + 41.0);
  if (h > rain * 0.9) return vec2(0.0);
  vec2 c = cell * cs + 3.0 + floor(vec2(fract(h * 17.3), fract(h * 53.9)) * (cs - 6.0));
  float ph = fract(t * (1.1 + h * 0.6) + h * 7.0);
  vec2 d = floor(wpx) - c;
  float splash = ph < 0.16 ? ((d.x == 0.0 && d.y == 0.0) || (abs(d.x) == 1.0 && d.y == -1.0 - floor(ph * 12.0)) ? 1.0 : 0.0) : 0.0;
  float R = 0.5 + ph * 5.5; float e = length((wpx + 0.5 - c) * vec2(1.0, 1.75));
  return vec2(ph > 0.1 && abs(e - R) < 0.62 ? (1.0 - ph) : 0.0, splash);
#endif
}
`;
