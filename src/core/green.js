import {point} from './lanes.js';
// Public walks across Mill Pond Park. The pond circuit skirts the bench
// backs and lamp posts. Corners use existing gaps in the iron railings.
const points=xs=>xs.map(([x,z])=>({x,z}));
// Reserve the whole strip for pedestrians, including the bends. A taller
// plant needs room behind its roots too, as seen from the street camera.
export function nearWalk(paths,x,z,radius){
  for(const path of paths)for(let i=1;i<path.length;i++){
    const a=path[i-1],dx=path[i].x-a.x,dz=path[i].z-a.z;
    const t=Math.max(0,Math.min(1,((x-a.x)*dx+(z-a.z)*dz)/(dx*dx+dz*dz||1)));
    if((a.x+t*dx-x)**2+(a.z+t*dz-z)**2<radius*radius)return true;
  }
  return false;
}
export const greenPaths=[
  [[-45,0],[-45,-20],[-45,-34]],
  [[-45,0],[-19,0],[-11,0]],
  [[-45,0],[-46,-4],[-54,-6],[-68,-9],[-79,-14]],
  [[-45,0],[-44,3],[-38,6]],
  [[-38,6],[-38,10],[-37,14],[-37,18]],
  [[-37,18],[-39,22],[-41.5,24],[-41,27]],
  [[-41,27],[-45,34]],
  [[-41,27],[-49,28],[-57,28],[-64,26],[-70,22],[-73,16],[-72,10],
    [-68,5],[-63,2],[-55,1],[-49,2],[-45,0]],
  [[-45,-20],[-32,-19],[-24,-18],[-19,-10],[-19,0]],
  [[-81.5,-36.5],[-77,-32],[-73,-26],[-70,-18],[-68,-9]],
  [[-8.5,36.5],[-13,32],[-19,32],[-30,27],[-41,27]],
].map(points);

// Slip between the newsagent and the café. The path skirts Driftwood,
// opens onto the green and forks west towards Quayside Outfitters.
export function cutThroughs(walks,roads){
  const north=walks.find(r=>r.id==='Rx_1_2');
  const west=walks.find(r=>r.id==='Rz_1_2');
  const south=roads.find(r=>r.id==='Rx_1_3');
  return [
    [point(north,-45),...points([[-44.5,53],[-44,63],[-46,71],[-53,80],
      [-56,87],[-57,93],[-55,96],[-50,99],[-49,105],[-49,116]]),point(south,-49,-8.5)],
    [point(west,90),...points([[-72,91],[-65,90],[-56,87]])],
    [point(north,-8.5),{x:-8.5,z:36.5}],
  ];
}
