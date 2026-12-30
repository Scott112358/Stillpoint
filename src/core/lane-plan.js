// Plot references stay fixed. The carriageway climbs to the woodland
// gates, skirts the orchard end and opens out towards the sea wall.
const shift = {
  I_0_0:[-6,-1], I_1_0:[-9,-7], I_2_0:[7,-8], I_3_0:[8,-6], I_4_0:[8,-5],
  I_0_1:[-1,0], I_4_1:[0,0],
  I_0_2:[-3,0], I_3_2:[-2,3], I_4_2:[2,0],
  I_0_3:[-6,1], I_4_3:[1,6],
};
const radii={I_0_0:17,I_4_0:43,I_0_3:22,I_4_3:15,I_3_2:16};
export function placeJunctions(X,Z,nodes) {
  for(const p of nodes) {
    const d=shift[p.id];
    if(!d)continue;
    p.x=X[p.k]+d[0];
    p.z=Z[p.l]+d[1];
    p.radius=radii[p.id];
  }
}

// Round a diagonal into level approaches for crossings and waiting buses.
const bay={Rz_0_1:0,Rz_4_1:0,Rz_4_2:90,Rz_0_2:95};
export function carriageway(r,s,a,b) {
  const across=r.axis==='x'?'z':'x', u=a[across], v=b[across];
  if(u===v)return u;
  const start=a.radius?a.radius+6:14, end=r.end-r.start-(b.radius?b.radius+6:14);
  let first=start,last=end;
  if(r.id in bay){
    const stop=bay[r.id]-r.start;
    if(r.id==='Rz_0_1'||stop-start > end-stop)last=stop-12;
    else first=stop+12;
  }
  const t=(s-first)/(last-first);
  if(t<=0)return u;
  if(t>=1)return v;
  const ramp=.31;
  const d=t<ramp ? t*t/(2*ramp) : t>1-ramp ? 1-ramp-(1-t)*(1-t)/(2*ramp) : t-ramp/2;
  return u+(v-u)*d/(1-ramp);
}

// Keep the exact street centre through a sweep, including both kerbs and
// the matching corner anchors used by the rural rights of way.
export function sweep(p,step,offset=0) {
  const r=p.radius, t=step*Math.PI/2;
  const sx=p.k===0||p.k===3?1:-1, sz=p.l===0?1:-1;
  return {x:p.x+sx*(r-(r+offset)*Math.sin(t)),z:p.z+sz*(r-(r+offset)*Math.cos(t))};
}

export function signedCrossing(p,axis,first) {
  if(p.radius)return axis==='x';
  return p.degree>2||(first&&!(axis==='z'&&p.arms.east));
}

export function crossing(r,first,ordinary=8.5) {
  const radius=first?r.radiusA:r.radiusB;
  return radius?radius+3:ordinary;
}

// The walkers use both concentric footways. Insert their intermediate
// nodes after the saved destinations, so the original IDs remain stable.
export function linkSweeps(nodes,add,link,sw) {
  for(const p of nodes) {
    if(!p.radius)continue;
    const ends=[[],[]];
    for(const side of [-sw,sw]){
      let last;
      for(let i=0;i<=12;i++){
        const q=sweep(p,i/12,side);
        const id=add(q.x,q.z,'corner');
        if(i)link(last,id);
        if(i===0||i===12){
          const x=q.x+(i===0?Math.sign(q.x-p.x)*3:0);
          const z=q.z+(i===12?Math.sign(q.z-p.z)*3:0);
          const tangent=add(x,z,'corner');
          link(tangent,id);
          ends[i/12].push(tangent);
        }
        last=id;
      }
    }
    for(const [i,[a,b]] of ends.entries())
      link(a,b,{crossing:true,intersection:p.id,crossesAxis:i?'z':'x'});
  }
}

// A few countryside and woodland routes end on old pavement corners.
// Translate only those exact anchors, never a nearby gate or tram stop.
export function pavementCorner(x,z) {
  const k=Math.round((x+180)/90),l=Math.round((z+135)/90);
  const id='I_'+k+'_'+l, d=shift[id], radius=radii[id];
  const dx=x+180-90*k,dz=z+135-90*l;
  if(!d || Math.abs(dx)!==8.5 || Math.abs(dz)!==8.5)return {x,z};
  if(!radius)return {x:x+d[0],z:z+d[1]};
  const horiz=dx*(k===0||k===3?1:-1)>0,vert=dz*(l===0?1:-1)>0;
  return sweep({k,l,radius,x:x-dx+d[0],z:z-dz+d[1]},
    horiz===vert ? .5 : horiz ? .25 : .75,horiz&&vert?-8.5:8.5);
}
