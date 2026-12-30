import { corner, end, railPose, railStops } from '../core/rail-line.js';

// Static track and platforms are batched with the existing rail decals. The
// curve follows precisely the same centreline and gauge as the moving tram.
export function branchTrack(pos, col, lin, rect) {
  const tie = lin('#584031'), steel = lin('#91989d'), shine = lin('#cbd2d7');
  const ballast = lin('#857d73'), flag = lin('#a8a49b'), edge = lin('#e6c34a');
  function strip(a,b,lo,hi,y,c) {
    const A = railPose(a), B = railPose(b);
    const at = (p,k) => [p.x-k*Math.cos(p.yaw), y, p.z+k*Math.sin(p.yaw)];
    pos.push(...at(A,lo),...at(A,hi),...at(B,hi),...at(A,lo),...at(B,hi),...at(B,lo));
    for (let j=0;j<6;j++) col.push(...c);
  }
  const tail = end+8;
  for (let i=corner;i<tail;i+=.75) strip(i,i+.76,-1.78,1.78,.04,ballast);
  for (let i=corner;i<tail;i+=.75) strip(i,i+.26,-1.3,1.3,.05,tie);
  for (let i=corner;i<tail;i+=.75) for (const k of [-.72,.72]) {
    strip(i,i+.76,k-.08,k+.08,.07,steel);
    strip(i,i+.76,k-.08,k-.02,.08,shine);
  }
  for (const p of railStops) {
    if (p.id === 'tram_central') continue; // existing raised platform
    const slab = (a,b,u,v,c) => p.east
      ? rect(p.x-v,p.z+a,p.x-u,p.z+b,.035,c)
      : rect(p.x+a,p.z+u,p.x+b,p.z+v,.035,c);
    slab(-6,6,-1.6,1.45,flag);
    slab(-6,6,-1.45,-1.19,edge);
    for (let i=-6;i<6;i++) slab(i,i+.06,-1.18,1.45,ballast);
  }
}
