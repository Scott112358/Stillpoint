import { villageText } from '../core/village-name.js';
// Compare doors and nearby landmarks on foot. A distant woodland gate on the
// other side of a road should not override a bus shelter or a named public space.
export function nearbyLabel(places, landmarks, x, z) {
  let best=38*38, name='';
  for (const p of places) {
    const d=(p.x-x)**2+(p.z-z)**2;
    if (p.kind==='bus'||p.kind==='tram') {
      if (d<7*7) return p.name;
      continue;
    }
    if (p.cat==='woods' && d>18*18) continue;
    const door=p.door ? (p.door.x-x)**2+(p.door.z-z)**2 : d;
    const score=Math.min(d,door);
    if (score<best) { best=score; name=p.name; }
  }
  for (const p of landmarks) {
    const d=(p.center.x-x)**2+(p.center.z-z)**2;
    if (d<best || (!name && p.type==='marina' && d<44*44)) {best=d;name=villageText(p.name);}
  }
  return name ? 'Near '+name : '';
}
