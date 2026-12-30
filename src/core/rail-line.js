// Distance along the single working track, measured from West Lane.
// The eastern branch turns through a quarter circle outside the protected groves.
const west = -220, bend = 224, radius = 25.5;
export const railZ = -178, branchX = bend + radius, corner = bend - west;
const joinZ = railZ + radius;
export const straight = corner + radius * Math.PI / 2;
export function railPose(s) {
  if (s <= corner) return { x: west + s, z: railZ, yaw: Math.PI / 2 };
  if (s >= straight) return { x: branchX, z: joinZ + s - straight, yaw: 0 };
  const a = (s - corner) / radius;
  return { x: bend + radius * Math.sin(a), z: joinZ - radius * Math.cos(a), yaw: Math.PI / 2 - a };
}

// Platform centres and walking connections. The same spurs feed navigation, trail art and the map.
function stop(id, name, s, link) {
  const p = railPose(s), east = s >= straight;
  const x = p.x - (east ? 3.5 : 0), z = p.z + (east ? 0 : 3.5);
  return { id: 'tram_' + id, name, x, z, s, east, link, tram: true };
}
export const railStops = [
  stop('west', 'West Lane', 0, [-220,-145]),
  stop('central', 'Merrowby Central', -46-west, [-46,-161]),
  stop('north', 'North Walk', 98.5-west, [98.5,-154]),
  stop('stag', 'Stag Wood', corner, [224,-149]),
  stop('east', 'East Walk', straight-40-joinZ, [236,-40]),
  stop('fallow', 'Fallow Glade', straight+33-joinZ, [239,33]),
  stop('pines', 'Seaward Pines', straight+132-joinZ, [222,126.5]),
];
export const end = railStops.at(-1).s;
export const railPath = [railPose(0), ...Array.from({length: 25}, (_, i) =>
  railPose(corner + (straight-corner)*i/24)), railPose(end)];
export const tramLength = 12, tramWidth = 2.56;

// Freestanding station boards. Post spacing uses the 16 px/m sign artwork.
// At Central the two existing canopy columns support the sign instead.
const postSpan = {tram_west:72,tram_north:76,tram_stag:71,tram_east:71,tram_fallow:83,tram_pines:88};
export const tramSigns = railStops.filter(s=>s.id!=='tram_central').map(s=>({
  stop:s, x:s.x+(s.east?-1.9:-3.5),
  z:s.z+(s.east?(s.id==='tram_fallow'?3.4:-3.5):s.id==='tram_stag'?.23:.7),
  span:postSpan[s.id]/16,
}));
