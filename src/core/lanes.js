import { walkIds, walkOffset } from './walk-curves.js';
import { placeJunctions, pavementCorner, carriageway, crossing, linkSweeps, sweep } from './lane-plan.js';

export function makeLanes(X, Z, junctions) {
  const ROADS = [], FOOTPATHS = [];
  placeJunctions(X,Z,junctions);
  for (const a of junctions) { a.arms = {}; a.signal = false; }
  function join(a, b, axis) {
    const h = axis === 'x', id = 'R' + axis + '_' + a.k + '_' + a.l;
    const r = { id, a: a.id, b: b.id, axis, ...(h ? { x0: a.x, x1: b.x, z: a.z } : { z0: a.z, z1: b.z, x: a.x }),
      start: a[axis], end: b[axis], fixed: h ? Z[a.l] : X[a.k], walk: walkIds.has(id) };
    // One shared metre-sampled curve for paint, wheels, walking and the map.
    r.line = Array.from({length: r.end - r.start + 1}, (_, i) =>
      r.walk ? r.fixed + walkOffset(r,i,a,b) : carriageway(r,i,a,b));
    if (r.walk) FOOTPATHS.push(r);
    else {
      ROADS.push(r);
      a.arms[h ? 'east' : 'south'] = b.arms[h ? 'west' : 'north'] = true;
    }
  }
  for (const a of junctions) {
    const i = a.l * X.length + a.k;
    if (a.k + 1 < X.length) join(a, junctions[i + 1], 'x');
    if (a.l + 1 < Z.length) join(a, junctions[i + X.length], 'z');
  }
  for (const a of junctions) {
    a.degree = Object.keys(a.arms).length;
    a.signal = a.degree === 4;
  }
  // At an elbow, both arms share one outside curve tangent to the straight
  // approaches. The sign points across this road towards the other arm.
  const bend = (id, axis) => {
    const j = junctions.find(a => a.id === id);
    if (j.degree !== 2) return 0;
    const { north, south, east, west } = j.arms;
    return axis === 'x' ? (north ? -1 : south ? 1 : 0) : (west ? -1 : east ? 1 : 0);
  };
  for (const r of ROADS) {
    r.radiusA = junctions.find(a=>a.id===r.a).radius;
    r.radiusB = junctions.find(a=>a.id===r.b).radius;
    r.bendA = bend(r.a, r.axis);
    r.bendB = bend(r.b, r.axis);
  }
  return { ROADS, FOOTPATHS };
}

export function centre(r, along) {
  const t = Math.max(0, Math.min(r.end - r.start, along - r.start));
  const i = Math.min(Math.floor(t), r.line.length - 2);
  return r.line[i] + (r.line[i + 1] - r.line[i]) * (t - i);
}
export function point(r, along, side = 0) {
  const c = centre(r, along) + side;
  return r.axis === 'x' ? { x: along, z: c } : { x: c, z: along };
}

// Signed metres inside the kerb, positive on the carriageway. A junction is
// the union of the arms, so the largest inset wins, regardless of draw order.
export function roadInset(r, along, across, half) {
  const a = along - r.start, b = r.end - along;
  const d = Math.min(a, b), bend = a < b ? r.bendA : r.bendB;
  const radius=a<b?r.radiusA:r.radiusB;
  if(radius && d<radius){
    const acrossArm=bend*(across-centre(r,along));
    if(acrossArm>radius)return -Infinity;
    return half-Math.abs(radius-Math.hypot(radius-d,radius-acrossArm));
  }
  let inset = Math.min(half + d, half - Math.abs(across - centre(r, along)));
  if (bend && d < half) {
    const cross = half - bend * (across - centre(r, along));
    inset = Math.min(inset, 2 * half - Math.hypot(half - d, Math.max(0, cross)));
  }
  return inset;
}

// Link a walking lane to both pavement corners at each end. Where paths meet
// on the common, share a single centre node instead of an empty traffic island.
export function walkNetwork(routes, nodes, add, link, sw) {
  const deferred=[];
  for (const r of routes) {
    const road = !r.walk, h = r.axis === 'x';
    const node = (s, side, tag) => { const p = point(r, s, side); return add(p.x, p.z, tag); };
    for (const side of road ? [-sw, sw] : [0]) {
      const ends = [r.start + crossing(r,true,sw), r.end - crossing(r,false,sw)];
      let prev;
      for (let j = 0; j <= 12; j++) {
        // Arc tangents are added after the original destination IDs.
        if(j===0&&r.radiusA)continue;
        if(j===12&&r.radiusB){
          const end=prev;
          deferred.push(()=>link(end,node(ends[1],side,'corner')));
          continue;
        }
        const cur = node(ends[0] + (ends[1] - ends[0]) * j / 12, side, road ? null : 'footpath');
        if(j===1&&r.radiusA)deferred.push(()=>link(node(ends[0],side,'corner'),cur));
        if (prev != null) link(prev, cur);
        prev = cur;
        if (!road && (j === 0 || j === 12)) {
          const s = j ? r.end : r.start;
          const I = nodes.find(i => i.id === (j ? r.b : r.a));
          const along = j ? ends[1] : ends[0];
          if (!I.degree) {
            const hub=node(s,0,'footpath'),turn=node((s+along)/2,0,'corner');
            link(cur,turn);link(turn,hub);
            continue;
          }
          for (const dir of [-1, 1]) {
            if(I.radius){
              const p=pavementCorner(-180+I.k*90+(h?(j?-sw:sw):dir*sw),
                -135+I.l*90+(h?dir*sw:(j?-sw:sw)));
              link(cur,add(p.x,p.z));
            } else {
              const f = centre(r,s) + dir * sw;
              link(cur, h ? add(along, f) : add(f, along));
            }
          }
        }
      }
    }
  }
  return ()=>{
    linkSweeps(nodes,add,link,sw);
    for(const connect of deferred)connect();
  };
}

// Shared plan for the paper map, radar, tabletop and tiny village sprite.
export function traceLane(L,r,step=2,pad=0) {
  const pts=[];
  const arc=(id,first)=>{
    const j=L.INTERSECTIONS.find(a=>a.id===id);
    const n=Math.ceil(j.radius*Math.PI/(4*step));
    for(let i=0;i<=n;i++){
      const t=first?1-i/n:i/n;
      pts.push(sweep(j,r.axis==='x'?t/2:1-t/2));
    }
  };
  if(r.radiusA)arc(r.a,true);
  const start=r.start+(r.radiusA||pad), end=r.end-(r.radiusB||pad);
  for(let s=start;s<end;s+=step)pts.push(point(r,s));
  pts.push(point(r,end));
  if(r.radiusB)arc(r.b,false);
  return pts;
}
