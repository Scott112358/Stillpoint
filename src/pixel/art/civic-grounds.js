// The churchyard and school are open-air sites. Reveal the ground map
// around the rooms, with the same gates and obstacles the player meets.
export function civicGrounds(spec, data, P, glow, front, top, left=0) {
  const church = spec.id === 'church', ppm = 16;
  const x = v => left + Math.round((v - spec.x + spec.w/2)*ppm);
  const z = v => Math.round((v - spec.z + spec.d/2)*ppm) + top;
  const line = '#453d38', light = '#ddd1b4', shadow = '#796f62';
  if (front) {
    const width = spec.w*ppm, edge = church ? 0 : x(data.footprint[0].maxX);
    // No plaster ceiling or solid front wall over the yard.
    P.rect(edge,0,width-edge,top,0);
    glow.rect(edge,0,width-edge,top,0);
    front.rect(edge,0,width-edge,14,0);
  }
  for (const c of data.structure) {
    if (c.h >= 5 || c.h === .5) continue; // building wall or separate bench sprite
    const a = x(c.minX), b = z(c.minZ), w = x(c.maxX)-a, d = z(c.maxZ)-b;
    const u = a + Math.floor(w/2), v = b + Math.floor(d/2);
    if (church && c.h === 4) {
      P.rect(u-2,v-8,5,10,'#553d2f');
      for (let i=0;i<30;i++) {
        const r = Math.round(3+Math.sin(i*.084)*7);
        P.hline(u-r,v-36+i,2*r,'#193d30');
        P.hline(u-r+1,v-36+i,r+2,'#416938');
        P.hline(u-r+2,v-36+i,r/2+1,'#638645');
      }
    } else if (church && c.h < 1 && Math.min(w,d)<=4 && Math.max(w,d)<=12) {
      continue; // Individually depth-sorted headstones in parish.js.
    } else if (!church && c.h === 2.2) {
      // Painted steel climbing frame.
      for (const dx of [1,w-4]) {
        P.rect(a+dx,b-10,3,d+10,line);
        P.rect(a+dx,b-10,2,d+10,'#d66339');
      }
      for (let j=0;j<d;j+=6) {
        P.rect(a+2,b-10+j,w-5,3,'#8c5026');
        P.hline(a+2,b-10+j,w-5,'#f5bc52');
      }
    } else if (!church && c.h === 1.6) {
      P.rect(a,b,w,d,'#343d41');
      if (w>d) for (let i=1;i<w;i+=6) P.rect(a+i,b-7,2,9,'#343d41');
      else for (let i=1;i<d;i+=6) P.rect(a,b+i,w,2,'#82868a');
    } else {
      P.rect(a,b-4,w,d+4,line);
      P.rect(a+1,b-3,w-2,d+1,shadow);
      P.rect(a+1,b-3,w-2,d-1,church ? '#b9ab95' : '#944e36');
      P.hline(a+1,b-3,w-2,light);
      for (let i=12;i<w;i+=12) P.vline(a+i,b-3,d,shadow);
      for (let i=12;i<d;i+=12) P.hline(a+1,b+i-3,w-1,shadow);
    }
  }
}
