import { fitPublic } from './fit-public.js';
import { SURF } from './materials.js';
import { GROUND_COL } from './ground.js';

// Four service buildings on the original plot. Keep a clear line down
// the middle from the booking hall's north doors to the tram platform.
export function stationYard(W, block, plot) {
  const w = (plot.x1 - plot.x0 - 4) / 4, d = 16, z = plot.z0 + d / 2;
  const rooms = [
    ['parcels', 'Parcel Office'], ['mess', 'Railway Rest Room'],
    ['signals', 'Signal Box'], ['stores', 'Left Luggage']
  ];
  W.stationRooms = rooms.map(([id, name], i) => {
    const x = plot.x0 + w * (i + .5) + (i >= 2 ? 4 : 0);
    const p = { id, name, type: 'civic', side: 'S', facing: 0, x, z, w, d, h: 8.6, block,
      entrance: { x, z: z + d / 2 + .8 } };
    fitPublic(W, p);
    W.interiors[id].railway = true;
    return p;
  });
  const centre = W.L.place('station'), end = centre.z - centre.d/2;
  const path = plot.z0 + d, x = centre.x, y = W.L.KERB_H;
  // Keep parking out of the doorways. The pavement across all four
  // thresholds joins the route north through the centre of the yard.
  for (const [x0, x1] of [[plot.x0,x-3], [x+3,plot.x1]]) {
    W.surfaces[block.join(',')].push({ x0, x1, z0:path, z1:path+3, y, surf:SURF.PAVING, color:GROUND_COL.paving });
  }
  const bar = (u,v,a,b) => W.dm.rectXZ(x+u,v,x+u+a,v+b,y+.012);
  W.dm.setColor('#e7b45d');
  for (const u of [-2.95,2.75]) bar(u,path+3,.2,end-path-3);
  for (const v of [end-4,path+6,path-4,path-12]) {
    W.dm.setColor('#355773');
    bar(-1,v-1,2,2);
    W.dm.setColor('#fff0b7');
    bar(-.16,v-.38,.32,1.13);
    for (let i=0;i<5;i++) bar(-.125-i*.125,v-.75+i*.125,.25+i*.25,.135);
  }
}
