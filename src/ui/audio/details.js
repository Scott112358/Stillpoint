import { umbrellaOpen } from '../../npc/umbrella.js';

// Short-lived events arrive on the simulation bus between audio scans.
// Keep one flutter per flock. A scattering of fifteen birds isn't fifteen tracks.
export function createDetails(ctx){
  const scattered=[];
  let cooldown=0;
  ctx.bus.on('life:scatter',e=>{if(scattered.length<12)scattered.push(e);});
  function scan(p,emit,dt){
    const d=q=>Math.hypot(q.x-p.x,q.z-p.z);
    cooldown-=dt;
    if(scattered.length&&cooldown<=0){
      const closest=scattered.reduce((a,b)=>d(a)<d(b)?a:b);
      if(d(closest)<18){
        emit('scatter','wings',closest.x,closest.z,{once:true,level:.44,radius:18});
        cooldown=1.6;
      }
    }
    scattered.length=0;
    const rain=ctx.world?.weatherState?.rain||0;
    if(rain>.015){
      if(p.room)emit('sky:glass','window',p.x,p.z,{wide:true,level:.30*rain,room:p.room,radius:40});
      for(const n of ctx.npcs?.list||[]){
        if(n.position&&d(n.position)<5&&umbrellaOpen(n,ctx.world.weather))
          emit('canopy:'+n.id,'umbrella',n.position.x,n.position.z,{radius:5,level:.35*rain});
      }
    }
    for(const f of ctx.life?.dispatch?.fx?.fires||[]){
      if(!f.out&&f.intensity>0&&d(f)<34)
        emit('burn:'+f.id,'fire',f.x,f.z,{level:.59*f.intensity,room:f.placeId,radius:34});
    }
    let boat;
    for(const b of ctx.life?.boats?.list||[]){
      if(b.model==='sailboat'&&d(b)<34&&(!boat||d(b)<d(boat)))boat=b;
    }
    if(boat)emit('rigging','harbour',boat.x,boat.z,{level:.39,radius:34});
  }
  scan.reset=()=>{scattered.length=0;cooldown=0;};
  return scan;
}
