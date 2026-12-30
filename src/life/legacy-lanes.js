// Read-only dimensions for saves made before lanes followed the terrain.
// Nothing here participates in rendering or live simulation. A legacy bay
// was saved as a numeric position in a filtered list, not as coordinates.
const walks = {
  Rz_1_0:[4,-5], Rz_2_0:[-6,3], Rz_1_1:[-4,6], Rz_2_1:[6,-6],
  Rx_0_2:[-6,4], Rx_1_2:[5,-6], Rx_2_2:[-4,6],
  Rz_1_2:[6,-6], Rz_2_2:[-5,4], Rz_3_2:[6,-4],
};
// Centre displacement at the old apex, followed by the lane's length
// between junctions. Lengths are from the saved metre-distance tracks.
const bends = {
  Rx_0_0:[-8,80.2648696899414],
  Rz_0_0:[-9,80.84907531738281],
  Rx_1_0:[-13,83.7702407836914],
  Rx_2_0:[-4,78.57644653320312],
  Rx_3_0:[-10,81.49401092529297],
  Rz_3_0:[-2,78.144775390625],
  Rz_4_0:[7,79.7435531616211],
  Rx_0_1:[2,78.144775390625],
  Rz_0_1:[-4,79.09226989746094],
  Rx_1_1:[0,78],
  Rx_2_1:[0,78],
  Rx_3_1:[0,78],
  Rz_3_1:[2,78.144775390625],
  Rz_4_1:[3,78.6203842163086],
  Rz_0_2:[-3,78.6203842163086],
  Rx_3_2:[-2,78.144775390625],
  Rz_4_2:[4,79.09226989746094],
  Rx_0_3:[0,78],
  Rx_1_3:[0,78],
  Rx_2_3:[2,78.14478302001953],
  Rx_3_3:[-2,78.14478302001953],
};
export const oldLength=id=>bends[id?.slice(0,-1)]?.[1];

export function originalCentre(r,s) {
  const ease=t=>t*t*(3-2*t), w=walks[r.id];
  if(w) {
    if(s<=27)return r.fixed+w[0]*ease(s/27);
    if(s<=66)return r.fixed+w[0]+(w[1]-w[0])*ease((s-27)/39);
    return r.fixed+w[1]*ease((90-s)/24);
  }
  const d=Math.min(s,90-s),ramp=/^Rz_[04]_[12]$/.test(r.id)?17:33;
  return r.fixed+(bends[r.id]?.[0]||0)*ease(Math.max(0,Math.min(1,(d-12)/ramp)));
}

// Directed lane and distance in metres. Normal bays precede short taxi bays.
const groups=[
  ['Rx_0_0-',39.04],
  ['Rx_2_0-',39.2],
  ['Rz_3_0+',26.4,32.8,39.2,45.6,52],
  ['Rz_3_0-',20],
  ['Rz_4_0-',39.2],
  ['Rx_0_1+',26.4,32.8,39.2,45.6,52],
  ['Rx_0_1-',20],
  ['Rz_0_1-',26.4,52],
  ['Rx_1_1+',20,26.4,32.8,52],
  ['Rx_1_1-',20,52],
  ['Rx_2_1+',20,26.4,52],
  ['Rx_2_1-',20],
  ['Rx_3_1+',20,26.4,45.6,52],
  ['Rx_3_1-',20,26.4],
  ['Rz_3_1+',20],
  ['Rz_3_1-',26.4,32.8,39.2,45.6,52],
  ['Rz_4_1+',26.4,52],
  ['Rz_0_2+',26.4],
  ['Rz_0_2-',45.6,52],
  ['Rx_3_2+',20],
  ['Rx_3_2-',26.4,32.8,39.2,45.6,52],
  ['Rz_4_2+',26.4,52],
  ['Rx_0_3+',20,26.4,32.8,39.2,45.6,52],
  ['Rx_0_3-',20,26.4,32.8,39.2,45.6,52],
  ['Rx_1_3+',20,26.4],
  ['Rx_1_3-',20,45.6,52],
  ['Rx_2_3+',26.4,32.8,39.2,45.6,52],
  ['Rx_2_3-',20],
  ['Rx_3_3+',20],
  ['Rx_3_3-',26.4,32.8,39.2,45.6,52],
  ['Rx_0_0+',38,44],
  ['Rz_0_0+',32,40,48],
  ['Rz_0_0-',44],
  ['Rx_1_0-',38,46],
  ['Rx_2_0+',18,26,34,42,50,58],
  ['Rx_3_0-',34,42],
  ['Rz_4_0+',18,32,40],
  ['Rz_0_1+',20,56],
  ['Rz_4_1-',18,56],
  ['Rz_4_2-',20,56],
];
export function oldBay(index) {
  if(!Number.isInteger(index)||index<0)return;
  for(const row of groups) {
    if(index<row.length-1)return {lane:row[0],s:row[index+1]};
    index-=row.length-1;
  }
}

export const oldStart=r=>r.axis==='x'?-180+90*Number(r.id[3]):-135+90*Number(r.id[5]);

// Geometry was stored at metre intervals, including along curved lanes.
export function oldPoint(r,s,side=0) {
  const i=Math.floor(s), t=s-i;
  const b=originalCentre(r,i)*(1-t)+originalCentre(r,Math.ceil(s))*t+side;
  const a=oldStart(r)+s;
  return r.axis==='x'?{x:a,z:b}:{x:b,z:a};
}

export const key=p=>p.x.toFixed(2)+','+p.z.toFixed(2);
export function formerNodes(L) {
  const points=new Map();
  function add(p) {
    if(!points.has(key(p)))points.set(key(p),L.NAV.nodes[points.size]);
  }
  // The first 80 corners and the consecutive pavement samples keep their
  // numeric IDs. The edges between them can change and are never indexed here.
  for(const z of L.ZS)for(const x of L.XS)
    for(const dz of [-8.5,8.5])for(const dx of [-8.5,8.5])add({x:x+dx,z:z+dz});
  for(const r of [...L.ROADS,...L.FOOTPATHS]) {
    for(const d of r.walk?[0]:[-8.5,8.5])for(let j=0;j<=12;j++){
      add(oldPoint(r,8.5+73*j/12,d));
      if(r.walk&&(!j||j===12)){
        const I=L.INTERSECTIONS.find(i=>i.id===(j?r.b:r.a));
        if(!I.degree)add(oldPoint(r,j?90:0));
      }
    }
  }
  // Woodland waypoints that moved out of the reshaped road verge.
  const trails=[
    [835,-213,-154],
    [836,-188.5,-152],
    [837,-160,-155],
    [839,-107,-153],
    [840,-85,-150],
    [845,-3,-152],
    [846,23,-151],
    [848,73,-151],
    [850,124,-157],
    [892,211,148]
  ];
  for(const [id,x,z] of trails)points.set(key({x,z}),L.NAV.nodes[id]);
  return points;
}
