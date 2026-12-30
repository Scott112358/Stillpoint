// Flat 3's floor plan: dimensions, room colours, stair profile. No imports (avoids module cycles).
// Local layout (metres, building frame: +Z = street, y from pavement level)
export const HS = {
  T: 0.25, X0: -3.5, X1: 3.5, ZF: 7, ZB: -5, G1: 2.8, C0: 2.6, C1: 5.25, EAVE: 5.4, RISE: 2.4,
  DOOR_BED: [-1.7, -0.6], DOOR_BATH: [2.0, 3.1], DOOR_LIVING: [5.55, 6.45], ARCH: [-2, .3],
  HX: 1.9, SZ0: 3.2, SZ1: -0.4, LZ: 1.5, BZ: -1.95, LX: 0.6, DX0: 2.15, DX1: 3.05, NX0: -8, NX1: 8,
};
const { G1, HX, SZ0, SZ1, LZ, BZ, LX } = HS;
export const COLS = {
  living: '#e7d3ad', hall: '#eadfc8', kitchen: '#efe4c4', bath: '#cfe6df', bed: '#d9c3c9', landing: '#e6dccb', ceil: '#f4eee2',
  brick: '#7b3f2e', frame: '#f4f1ea', stone: '#d8d0c0', door: '#1f3a5f', carpet: '#b9a48a', lino: '#7f9fa6',
};
export function homeRoom(x,z,up) {
  if (!up) {
    if (x>HX && z>SZ1) return 'hall';
    return z>LZ?'living':'kitchen';
  }
  if (z<BZ) return 'bath';
  if (x>LX && z<SZ1) return 'landing';
  if (x>HX && z<SZ0) return 'hall';
  return 'bed';
}
export function roomColor(x,z,y) { return COLS[homeRoom(x,z,y>=G1-.05)]; }
export function stairH(z) { const t = (SZ0 - z) / (SZ0 - SZ1); return G1 * Math.max(0, Math.min(1, t + 0.04)); }

// Shared wall rectangles and openings in house metres. The painter and the
// collision builder must agree even when the wall is only a couple of pixels.
export function homePartitions(up) {
  const { X0, X1, T, ZF, DOOR_BED, DOOR_BATH, DOOR_LIVING, ARCH } = HS;
  const alongX = (x0,x1,z,[a,b]) => ({
    rect:[x0,z-.06,x1,z+.06], gap:[a,z-.06,b,z+.06], horizontal:true
  });
  const alongZ = (z0,z1,x,[a,b]) => ({
    rect:[x-.06,z0,x+.06,z1], gap:[x-.06,a,x+.06,b]
  });
  return up ? [
    alongZ(BZ,SZ1,LX,DOOR_BED),
    {rect:[LX-.06,SZ1-.06,HX-.06,SZ1+.06]},
    alongX(X0+T,X1-T,BZ,DOOR_BATH),
    {rect:[HX-.06,SZ1+.05,HX+.06,SZ0+.06]},
    {rect:[HX,SZ0-.06,X1-T,SZ0+.06]},
  ] : [
    alongZ(SZ1,ZF-T,HX,DOOR_LIVING),
    alongX(X0+T,HX-.06,LZ,ARCH),
  ];
}

