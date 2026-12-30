// The camera looks north. Positive yaw turns from south towards east.
export const headings = ['down','downRight','right','upRight','up','upLeft','left','downLeft'];
const octant = Math.PI / 4;
export function facing8(yaw, previous) {
  const last = headings.indexOf(previous);
  // Keep the old facing for a few degrees at a boundary on winding paths.
  if(last >= 0 && Math.cos(yaw-last*octant) > Math.cos(octant*.58)) return previous;
  return headings[Math.round(yaw/octant)&7];
}

export const strideLength = (height,run) => Math.min(1.95,Math.max(.95,height||1.72))*(run?1.53:1.09);

// One cycle spans two footfalls. Advance using distance after collision.
// Straight stance, then a lifted return from behind the body to the front.
export function foot(phase,far) {
  const t=((phase+(far?0:.5))%1+1)%1;
  if(t<=.5)return {forward:1-4*t,lift:0};
  const swing=(t-.5)*2;
  return {forward:-Math.cos(swing*Math.PI),lift:Math.sin(swing*Math.PI)};
}

export function trackStride(row,x,z,mode,height) {
  const dist=Math.hypot(x-row.lastX,z-row.lastZ);
  row.lastX=x;row.lastZ=z;
  const walk=mode==='walk'||mode==='run'||mode==='carry';
  if(walk&&dist>0&&dist<2.5)row.gait=((row.gait||0)+dist/strideLength(height,mode==='run'))%1;
  return row.gait||0;
}
