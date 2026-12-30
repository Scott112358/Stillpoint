// Shared GLSL snippets for the atmosphere passes. Everything here works in art pixels:
// hashes are evaluated on whole texels, and smooth quantities are quantised with a 4×4 Bayer
// matrix anchored to world pixels (so dither patterns never swim when the camera moves).

export const COMMON = /* glsl */`
float h12(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h12(i), h12(i + vec2(1.0, 0.0)), f.x), mix(h12(i + vec2(0.0, 1.0)), h12(i + vec2(1.0, 1.0)), f.x), f.y); }
// 4×4 ordered (Bayer) threshold in (0, 1), arithmetic (no array lookup: cheap on software renderers)
// Reduce to parity first. Squaring a large world Y loses the quarter
// steps of the Bayer pattern and produces vertical stripes at the coast.
float bay2(vec2 a) { return fract(dot(mod(floor(a),2.),vec2(.5,.75))); }
float bay(vec2 p) { return bay2(p * 0.5) * 0.25 + bay2(p) + 0.03125; }
float lum(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }
// ordered-dither quantise v (0..1+) into n steps
float qd(float v, float n, float b) { return floor(v * n + b) / n; }
// quantise a light colour by its brightest channel, keeping the hue
vec3 qlight(vec3 c, float n, float b) { float m = max(c.r, max(c.g, c.b)); return m > 0.002 ? c * (qd(m, n, b) / m) : vec3(0.0); }
`;

// metres (x, y=elevation, z) → clip space of the low-res target (same projection as the engine)
export const PROJ = /* glsl */`
uniform vec2 uCamPx; uniform vec2 uRes; uniform float uPPM; uniform float uVScale;
vec2 texelOf(vec3 p) { return vec2(p.x * uPPM, p.z * uPPM - p.y * uPPM * uVScale) - uCamPx; }
vec4 clipOf(vec2 t) { return vec4(t.x / uRes.x * 2.0 - 1.0, 1.0 - t.y / uRes.y * 2.0, 0.0, 1.0); }
`;
