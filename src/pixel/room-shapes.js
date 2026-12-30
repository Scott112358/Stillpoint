// School pots and similar forecourt pieces have a place ID for interaction,
// but must remain on the street whether the roof is present or absent.
export function outsideRooms(site,f) {
  return site?.footprint?.every(a=>f.x<a.minX || f.x>a.maxX || f.z<a.minZ || f.z>a.maxZ)??false;
}

// The roof sprite can also contain a playground, garden or a neighbouring
// terrace. Use the playable floor when a site has more than one footprint.
export function exposedRooms(world,b,floor,back) {
  const site=world?.interiors?.[b.placeId];
  if(site?.footprint)return site.footprint.map(rect=>({
    ...rect,minZ:rect.minZ-(rect.minZ===b.minZ?back:0),
  }));
  const u=floor===2 && b.flats?.[0];
  if(u?.attic||u?.loft)return [{
    minX:b.minX+u.x0,minZ:b.minZ+u.z0-back,maxX:b.minX+u.x1,maxZ:b.minZ+u.z1,
  }];
  if(b.placeId==='home'&&site?.bounds)return [site.bounds];
  return [{minX:b.minX,minZ:b.minZ-back,maxX:b.maxX,maxZ:b.maxZ}];
}

// Walking round the back of a church tower can obscure a person in the
// churchyard. Fade the obstruction without exposing the private room.
export function behindRoof(P,site,b) {
  return site?.footprint?.some(a=>P.x>a.minX-.4&&P.x<a.maxX+.4&&P.z<a.minZ&&P.z>a.minZ-(b.vh??b.h)*.75-.4);
}

export function boxCasters(world,buildings) {
  const boxes=[];
  for(const b of buildings){
    if(!(b.h>.5&&b.w>.3&&b.d>.3))continue;
    const site=world?.interiors?.[b.placeId];
    if(site?.footprint)for(const rect of site.footprint){
      let height=0;
      for(const wall of site.structure||[]){
        const x=(wall.minX+wall.maxX)/2,z=(wall.minZ+wall.maxZ)/2;
        if(x>=rect.minX&&x<=rect.maxX&&z>=rect.minZ&&z<=rect.maxZ)height=Math.max(height,wall.h);
      }
      boxes.push({...rect,h:height||b.vh||b.h});
    }
    else boxes.push(b);
  }
  return boxes;
}
