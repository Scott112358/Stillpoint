import { listenerAt } from './acoustics.js';
import { villageMixer } from './village-mixer.js';
import { createLandscape } from './landscape.js';
import { createIndoors } from './indoors.js';
import { createMotion } from './motion.js';
import { createDetails } from './details.js';
import { cottageSounds } from './cottage.js';

export function createAmbience(E,ctx){
  const sources=[createLandscape(ctx),createIndoors(ctx),createMotion(ctx),createDetails(ctx)];
  const mixer=villageMixer(E,ctx);
  let elapsed=0,scene='game',running=false,pose=null,inside=false;
  const reset=()=>{
    running=false;
    elapsed=0;
    mixer.stop();
    for(const source of sources)source.reset?.();
  };
  ctx.bus.on('game:loaded',reset);
  ctx.bus.on('game:start',reset);
  ctx.bus.on('time:livedJump',reset);
  globalThis.document?.addEventListener('visibilitychange',reset);
  function update(dt,paused){
    const title=scene==='title',bottle=ctx.ui?.hasModal?.('bottle');
    const scale=title||bottle?1:ctx.voyage?.active?Math.max(0,Math.min(1,(ctx.voyage.level-4.85)/1.95)):0;
    const cottage=!!pose&&scale>0;
    if(!E.ready||E.ac.state!=='running'||(title&&!cottage)||(!title&&paused)||
       (ctx.time.hold&&!title&&!(bottle&&cottage))||
       globalThis.document?.hidden||!ctx.settings.get('volAmbience')||!ctx.settings.get('volMaster')){
      if(running)reset();
      return;
    }
    if(inside!==cottage){reset();inside=cottage}
    elapsed+=dt;
    if(running&&elapsed<.12)return;
    if(!running)for(const source of sources)source.reset?.();
    running=true;
    const p=cottage?{room:'cottage',x:0,z:0}:listenerAt(ctx);
    if(!p){reset();return;}
    E.setIndoor(!!p.room);
    if(cottage){
      const sounds=cottageSounds(pose,title?1:ctx.time.daylight,title?0:ctx.world?.weatherState?.rain||0,scale);
      mixer.scan(p,[sounds],elapsed);
    }else mixer.scan(p,sources,elapsed);
    elapsed=0;
  }
  return {update,stop:reset,inspect:mixer.inspect,cottage(p){pose=p},setScene(s){scene=s;reset();}};
}
