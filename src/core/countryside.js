// The western bridleway. All destinations are outdoor counters, thresholds or gates.
import { pavementCorner } from './lane-plan.js';
const site = (x, z, name) => ({ x, z, name });
export const country = {
  woodland: site(-235, -126.5, 'Elder Copse'),
  apiary: site(-208, -126.5, 'Clover Hives'),
  workshop: site(-235, -97, 'Copse Joinery'),
  salvage: site(-208, -97, 'Reclamation Yard'),
  depot: site(-235, -72, 'West Lane Stores'),
  garage: site(-208, -72, 'West Lane Motors'),
  mill: site(-233, -36.5, 'Merrowby Windmill'),
  farmshop: site(-207, -36.5, 'West Lane Farm Shop'),
  farm: site(-226, -20, 'Mill Fields'),
  pasture: site(-226, 7, 'Clover Meadow'),
  allotments: site(-214, 7, 'West Lane Allotments'),
  coop: site(-234, 36.5, 'Orchard Hens'),
  plot1: site(-235, 65, 'West Lane Plot 1'),
  plot2: site(-207, 65, 'West Lane Plot 2'),
  plot3: site(-235, 92, 'West Lane Plot 3'),
  plot4: site(-207, 92, 'West Lane Plot 4'),
  barn: site(-213, 33, 'Tractor barn'),
};

export const spine = -220;
export const entries = [-126.5, -36.5, 36.5, 126.5];
export const rows = [...new Set([...entries, ...Object.values(country).map(p => p.z)])].sort((a,b) => a-b);
// The same run from the fields through the yards to the kerb is used by
// navigation, the street, the map and the cottage view.
export const farmPaths=rows.map(z=>{
  const xs=Object.values(country).filter(p=>p.z===z).map(p=>p.x);
  const path=[{x:Math.min(spine,...xs),z},{x:Math.max(spine,...xs),z}];
  if(entries.includes(z))path.push(pavementCorner(-188.5,z));
  return path;
});
export function linkCountry(nav, places) {
  const join = (a,b) => nav.link(a, b, { offPavement: true });
  let last;
  for (const z of rows) {
    const hub = nav.add(spine, z, 'bridleway');
    if (last !== undefined) join(last, hub);
    last = hub;
    for (const west of [true, false]) {
      let prev = hub;
      for (const p of places) {
        if (p.center.z !== z || (p.center.x < spine) !== west) continue;
        p.navNode = nav.add(p.center.x, z, 'place:' + p.id);
        join(prev, p.navNode);
        prev = p.navNode;
      }
      if (!west && entries.includes(z)) {
        const end=farmPaths[rows.indexOf(z)].at(-1);
        join(prev,nav.add(end.x,end.z,'corner'));
      }
    }
  }
}

// Dry-stone enclosures with wide openings facing the bridleway.
export const fields = [
  { x0:-248, x1:-224, z0:-32, z1:-9, gate:-20, crop:'wheat' },
  { x0:-216, x1:-197, z0:-32, z1:-9, gate:-20, crop:'potatoes' },
  { x0:-248, x1:-224, z0:-6, z1:21, gate:7 },
  { x0:-216, x1:-197, z0:-6, z1:21, gate:7, crop:'veg' },
  { x0:-248, x1:-224, z0:24, z1:45, gate:36.5 },
];
export const walls = [];
for (const {x0,x1,z0,z1,gate} of fields) {
  const [end, opening] = x1 < spine ? [x0,x1] : [x1,x0];
  walls.push([x0,z0,x1,z0], [x0,z1,x1,z1], [end,z0,end,z1],
    [opening,z0,opening,gate-2], [opening,gate+2,opening,z1]);
}
export const structures = {
  mill: [8, 6], farmshop: [12, 8], depot: [12, 6], garage: [12, 6],
  workshop: [12, 6], salvage: [12, 6], coop:[5, 3],
  plot1:[12, 6], plot2:[12, 6], plot3:[12, 6], plot4:[12, 6],
};
export const hives = [[-213,-130],[-208,-130],[-203,-130],[-210,-134],[-205,-134]];
export const parked = [[-242,-38.8],[-200,-73.3]];
export const barn = { x:-206, z:30 };
export const bales = [[-243,-41],[-241,-41.2],[-242,-42.8],[-200,32],[-202,32.1],
  [-245,32],[-243,31.8],[-230,-68],[-232,-68]];
