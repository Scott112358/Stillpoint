// Rendering-free counterpart of the normal player camera, no X-ray. Supply
// the visibility inputs consumed by rooms.obscuredAt / rooms.visible. NPC
// prompts still check the real footprint, floor, distance and accessibility.
function cutaway(ctx,recs,dt,hospitalArea){
 const p=ctx.player?.position,id=ctx.world.playerIndoors;
 if(!p)return;
 for(const r of recs){
   const b=r.b;
   if(b.noCut||b.noInterior)continue;
   const own=(id&&(b.placeId===id||b.residences?.includes(id)))||
     (p.x>b.minX&&p.x<b.maxX&&p.z>b.minZ&&p.z<b.maxZ);
   const open=own||hospitalArea(id)&&hospitalArea(b.placeId);
   r.mode=open?'open':'full';
   if(!open){r.int=null;continue}
   const floor=own&&p.y>2.4?1:0;
   if(!r.int||r.int.floor!==floor)r.int={floor,a:0};
   r.int.a=1-(1-r.int.a)*Math.exp(-14*Math.max(dt,.016));
 }
}
module.exports={cutaway};
