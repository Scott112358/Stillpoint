// Mesher: accumulates triangles (pos / nor / col / uv + per-vertex extras) into flat arrays. The world keeps
// two: W.gm (ground, with a surface id per vertex) and W.dm (markings and decals); the pixel view bakes
// both into its ground tilemap (pixel/groundmap.js, pixel/ground.js). Frame maps building-local coords.
import * as THREE from 'three';

const _v = new THREE.Vector3(), _n = new THREE.Vector3(), _m3 = new THREE.Matrix3();
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3();

export class Mesher {
  // extras: { name: itemSize } for custom per-vertex attributes (e.g. uvb:2, fac:4, surf:1)
  constructor(extras = {}) {
    this.pos = []; this.nor = []; this.col = []; this.uv = [];
    this.extras = extras; this.ex = {};
    for (const k in extras) this.ex[k] = [];
    this.color = [1, 1, 1];
    this.ext = {}; // current constant extra values
    for (const k in extras) this.ext[k] = new Array(extras[k]).fill(0);
  }
  get count() { return this.pos.length / 3; }
  setColor(c) {
    if (c == null) this.color = [1, 1, 1];
    else if (c instanceof THREE.Color) this.color = [c.r, c.g, c.b];
    else if (typeof c === 'number' || typeof c === 'string') { const k = new THREE.Color(c); this.color = [k.r, k.g, k.b]; }
    else this.color = c;
    return this;
  }
  setExtra(name, val) { this.ext[name] = Array.isArray(val) ? val : [val]; return this; }
  _vert(x, y, z, nx, ny, nz, u, v, exOverride) {
    this.pos.push(x, y, z); this.nor.push(nx, ny, nz);
    this.col.push(this.color[0], this.color[1], this.color[2]);
    this.uv.push(u, v);
    for (const k in this.extras) {
      const val = (exOverride && exOverride[k]) || this.ext[k];
      for (let i = 0; i < this.extras[k]; i++) this.ex[k].push(val[i] ?? 0);
    }
  }
  // Triangle with explicit uv per vertex. Normal from winding (CCW = front).
  tri(p0, p1, p2, uv0 = [0, 0], uv1 = [0, 0], uv2 = [0, 0], ex) {
    _a.set(p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]);
    _b.set(p2[0] - p0[0], p2[1] - p0[1], p2[2] - p0[2]);
    _n.crossVectors(_a, _b).normalize();
    this._vert(p0[0], p0[1], p0[2], _n.x, _n.y, _n.z, uv0[0], uv0[1], ex?.[0]);
    this._vert(p1[0], p1[1], p1[2], _n.x, _n.y, _n.z, uv1[0], uv1[1], ex?.[1]);
    this._vert(p2[0], p2[1], p2[2], _n.x, _n.y, _n.z, uv2[0], uv2[1], ex?.[2]);
  }
  // Quad p0..p3 in CCW order seen from the front. uvs optional [[u,v]x4]. exs: per-vertex extra overrides
  quad(p0, p1, p2, p3, uvs, exs) {
    const u = uvs || [[0, 0], [1, 0], [1, 1], [0, 1]];
    this.tri(p0, p1, p2, u[0], u[1], u[2], exs && [exs[0], exs[1], exs[2]]);
    this.tri(p0, p2, p3, u[0], u[2], u[3], exs && [exs[0], exs[2], exs[3]]);
  }
  // Quad that makes sure it faces `want` (a normal); flips winding if needed.
  quadFacing(p0, p1, p2, p3, want, uvs, exs) {
    _a.set(p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]);
    _b.set(p2[0] - p0[0], p2[1] - p0[1], p2[2] - p0[2]);
    _n.crossVectors(_a, _b);
    if (_n.x * want[0] + _n.y * want[1] + _n.z * want[2] < 0) {
      const u = uvs || [[0, 0], [1, 0], [1, 1], [0, 1]];
      this.quad(p3, p2, p1, p0, [u[3], u[2], u[1], u[0]], exs && [exs[3], exs[2], exs[1], exs[0]]);
    } else this.quad(p0, p1, p2, p3, uvs, exs);
  }
  // Horizontal rect (top-facing) at height y.
  rectXZ(x0, z0, x1, z1, y, uvScale = 1) {
    const s = uvScale;
    this.quad([x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0], [[x0 * s, z1 * s], [x1 * s, z1 * s], [x1 * s, z0 * s], [x0 * s, z0 * s]]);
  }
  // Axis-aligned box (min/max). faces: string subset of 'tbnsew' (top,bottom,north(-z),south(+z),east,west)
  aabb(x0, y0, z0, x1, y1, z1, faces = 'tnsew') {
    if (faces.includes('t')) this.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [[x0, z1], [x1, z1], [x1, z0], [x0, z0]]);
    if (faces.includes('b')) this.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]);
    if (faces.includes('s')) this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]);
    if (faces.includes('n')) this.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [[-x1, y0], [-x0, y0], [-x0, y1], [-x1, y1]]);
    if (faces.includes('e')) this.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [[-z1, y0], [-z0, y0], [-z0, y1], [-z1, y1]]);
    if (faces.includes('w')) this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [[z0, y0], [z1, y0], [z1, y1], [z0, y1]]);
  }
  // Append a THREE geometry transformed by matrix (Matrix4). Uses current color/extras.
  geo(g, matrix, uvScale = 1) {
    const P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv;
    _m3.getNormalMatrix(matrix);
    const idx = g.index ? g.index.array : null;
    const n = idx ? idx.length : P.count;
    for (let i = 0; i < n; i++) {
      const k = idx ? idx[i] : i;
      _v.fromBufferAttribute(P, k).applyMatrix4(matrix);
      if (N) _n.fromBufferAttribute(N, k).applyMatrix3(_m3).normalize(); else _n.set(0, 1, 0);
      const u = U ? U.getX(k) * uvScale : 0, v = U ? U.getY(k) * uvScale : 0;
      this._vert(_v.x, _v.y, _v.z, _n.x, _n.y, _n.z, u, v);
    }
  }
}

// Local frame helper: building-local coords (front = +Z local) → world.
// rot follows layout.lot(): rotation.y so the front faces the street.
export class Frame {
  constructor(x, z, rot = 0, y = 0) { this.x = x; this.z = z; this.y = y; this.c = Math.cos(rot); this.s = Math.sin(rot); this.rot = rot; }
  p(lx, ly, lz) { return [this.x + lx * this.c + lz * this.s, this.y + ly, this.z - lx * this.s + lz * this.c]; }
  d(lx, lz) { return [lx * this.c + lz * this.s, 0, -lx * this.s + lz * this.c]; }
  toLocal(wx, wz) { const dx = wx - this.x, dz = wz - this.z; return [dx * this.c - dz * this.s, dx * this.s + dz * this.c]; }
  // World-space AABB of a local rect (for colliders)
  aabb(lx0, lz0, lx1, lz1) {
    const ps = [this.p(lx0, 0, lz0), this.p(lx1, 0, lz0), this.p(lx1, 0, lz1), this.p(lx0, 0, lz1)];
    return { minX: Math.min(...ps.map((p) => p[0])), maxX: Math.max(...ps.map((p) => p[0])), minZ: Math.min(...ps.map((p) => p[2])), maxZ: Math.max(...ps.map((p) => p[2])) };
  }
  matrix(lx = 0, ly = 0, lz = 0, extraRot = 0, sx = 1, sy = 1, sz = 1) {
    const p = this.p(lx, ly, lz);
    return new THREE.Matrix4().compose(new THREE.Vector3(p[0], p[1], p[2]), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, this.rot + extraRot, 0)), new THREE.Vector3(sx, sy, sz));
  }
  // Axis-aligned (in local frame) box into mesher m, via 8 corners.
  box(m, lx0, ly0, lz0, lx1, ly1, lz1, faces = 'tbnsew') {
    const P = (x, y, z) => this.p(x, y, z);
    const F = (a, b, c, d, want) => m.quadFacing(a, b, c, d, want);
    if (faces.includes('t')) F(P(lx0, ly1, lz1), P(lx1, ly1, lz1), P(lx1, ly1, lz0), P(lx0, ly1, lz0), [0, 1, 0]);
    if (faces.includes('b')) F(P(lx0, ly0, lz0), P(lx1, ly0, lz0), P(lx1, ly0, lz1), P(lx0, ly0, lz1), [0, -1, 0]);
    if (faces.includes('s')) F(P(lx0, ly0, lz1), P(lx1, ly0, lz1), P(lx1, ly1, lz1), P(lx0, ly1, lz1), this.d(0, 1));
    if (faces.includes('n')) F(P(lx1, ly0, lz0), P(lx0, ly0, lz0), P(lx0, ly1, lz0), P(lx1, ly1, lz0), this.d(0, -1));
    if (faces.includes('e')) F(P(lx1, ly0, lz1), P(lx1, ly0, lz0), P(lx1, ly1, lz0), P(lx1, ly1, lz1), this.d(1, 0));
    if (faces.includes('w')) F(P(lx0, ly0, lz0), P(lx0, ly0, lz1), P(lx0, ly1, lz1), P(lx0, ly1, lz0), this.d(-1, 0));
  }
}

// Subtract axis-aligned rects (holes) from a base rect → non-overlapping rects.
// Rect = {x0,z0,x1,z1}. Grid decomposition, then merge runs along X.
export function subtractRects(base, holes) {
  const xs = new Set([base.x0, base.x1]), zs = new Set([base.z0, base.z1]);
  const hs = holes.filter((h) => h.x1 > base.x0 && h.x0 < base.x1 && h.z1 > base.z0 && h.z0 < base.z1);
  for (const h of hs) { xs.add(Math.max(base.x0, Math.min(base.x1, h.x0))); xs.add(Math.max(base.x0, Math.min(base.x1, h.x1))); zs.add(Math.max(base.z0, Math.min(base.z1, h.z0))); zs.add(Math.max(base.z0, Math.min(base.z1, h.z1))); }
  const X = [...xs].sort((a, b) => a - b), Z = [...zs].sort((a, b) => a - b);
  const out = [];
  for (let j = 0; j < Z.length - 1; j++) {
    const z0 = Z[j], z1 = Z[j + 1]; if (z1 - z0 < 1e-4) continue;
    const zm = (z0 + z1) / 2; let run = null;
    for (let i = 0; i < X.length - 1; i++) {
      const x0 = X[i], x1 = X[i + 1]; if (x1 - x0 < 1e-4) continue;
      const xm = (x0 + x1) / 2;
      const inside = hs.some((h) => xm > h.x0 && xm < h.x1 && zm > h.z0 && zm < h.z1);
      if (!inside) { if (run && Math.abs(run.x1 - x0) < 1e-6) run.x1 = x1; else { run = { x0, z0, x1, z1 }; out.push(run); } }
      else run = null;
    }
  }
  return out;
}

// Deterministic hash → 0..1 for decorative variety keyed by numbers.
export function hash2(a, b = 0) {
  let h = Math.imul((a * 73856093) ^ (b * 19349663), 0x9e3779b1) >>> 0;
  h ^= h >>> 15; h = Math.imul(h, 0x85ebca6b) >>> 0; h ^= h >>> 13;
  return (h >>> 0) / 4294967296;
}
