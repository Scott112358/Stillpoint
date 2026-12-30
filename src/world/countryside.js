import { country, spine, rows, walls, structures, hives, parked, fields, bales } from '../core/countryside.js';
import { buildWestRoom } from '../core/west-rooms.js';
import { buildFarmShop } from '../core/farm-shop.js';
import { SURF } from './materials.js';
import { GROUND_COL } from './ground.js';

export function buildCountry(W) {
  const land = W.surfaces.land ||= [];
  function surface(x0,z0,x1,z1,surf=SURF.GRAVEL,color=GROUND_COL.gravel,y=0.035) {
    land.push({ x0,z0,x1,z1,surf,color,y });
  }
  const block = (x,z,w,d,h) => W.colliders.push({minX:x-w/2,maxX:x+w/2,minZ:z-d,maxZ:z,h,country:true});
  // Fenced lots on two east-side lanes. The fence becomes the outside wall
  // on completion, so a loaded game never traps a walker inside a new solid.
  W.housingSites=W.L?.HOUSING_SITES||[];
  for (const {address:p,kind} of W.housingSites) {
    if (kind !== 'cottage') continue;
    block(p.x,p.z+p.d/2,p.w,p.d,p.h);
    surface(p.x-p.w/2-1,p.z-p.d/2-1,p.x+p.w/2+1,p.entrance.z+1.5,SURF.LAWN,GROUND_COL.lawn,.01);
  }
  surface(spine-2,-143,spine+2,128);
  surface(-248,-73,-232,-65,SURF.SETTS,GROUND_COL.gravel);
  for (const z of rows) {
    const xs = Object.values(country).filter(p => p.z === z).map(p => p.x);
    surface(Math.min(spine,...xs)-1.5,z-1.5,Math.max(spine,...xs)+1.5,z+1.5);
  }
  for (const { x0,x1,z0,z1,crop } of fields) {
    if (crop) surface(x0+1,z0+1,x1-1,z1-1);
    else surface(x0,z0,x1,z1,SURF.LAWN,GROUND_COL.lawn,0.01);
  }
  for (const [a,b,c,d] of walls) block((a+c)/2,d+0.24,c-a+0.48,d-b+0.48,1);
  for (const [id,[w,d]] of Object.entries(structures)) {
    const { x,z } = country[id];
    if(id==='farmshop') buildFarmShop(W);
    else if(id==='coop')block(x,z-1.7,w,d,2);
    else if(id.startsWith('plot')){
      // Replace the works fence with the open building's walls on handover.
      W.colliders.push({minX:x-w/2,maxX:x+w/2,minZ:z-1.7-d,maxZ:z-1.7,h:2,country:true,
        get walkable(){return W.ctx?.town?.rural?.s?.plots?.[id]?.stage==='open';}});
    }else buildWestRoom(W,id);
    if (id !== 'coop') surface(x-w/2-1,z-d-2,x+w/2+1,z+1.5,
      id === 'farmshop' || id === 'mill' ? SURF.SETTS : SURF.GRAVEL,GROUND_COL.gravel);
  }
  for (const [x,z] of hives) block(x,z,1.5,1.3,1.3);
  for (const [x,z] of parked) block(x,z,4,1.6,2.6);
  for (const [x,z] of bales) block(x,z,1.8,1.1,1.2);
  buildWestRoom(W,'barn');
  surface(-214,24,-198,35);
  const tree = (x,z,i) => W.trees.push({ x,z,y:0,s:0.85+i%4*0.1, kind:i%4 });
  // Curving treeline behind the western walls. Keep the entrances clear of trunks.
  for (let i=0; i<45; i++) tree(-250+Math.sin(i*3),-148+i*6.5,i);
  for (let i=0; i<23; i++) {
    const z=-149+Math.floor(i/5)*7+i%3;
    tree(-245+i%5*4.8,z>-130 ? z+9 : z,i);
  }
  for (const x of [-245,-226,-216,-199]) {
    for (const z of [-109,-87,-59,53,77]) tree(x,z,Math.abs(x+z));
  }
  // West Lane south of the farm is now managed through the woodland register.
  for (const x of [-215,-208,-201]) tree(x,44,1);
}
