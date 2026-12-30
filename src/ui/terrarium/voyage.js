import {clamp,ease,flight,LOW,MAX,nudge} from './voyage-path.js';
import {handover,approach,crossing,transfer} from './handover.js';
import {flightControls} from './voyage-controls.js';

const identity=()=>({yaw:0,tilt:0,x:0,z:0});
const step=.56;
const minimum=-3;
const streetLevel=view=>-Math.log2(view.zoom);

// Keep the starting street zoom across successive outward steps. Measure
// the gap from arrival, since a slow frame can outlast the gesture itself.
export function originAt(stop,level,next,now){
 return next>level&&stop?.level===level&&stop.base<level&&now-stop.at<=2200
   ?stop.base:level;
}

// Two fixed street targets cover the first outward click and the wider
// handover. Both overscan the visible crop. Avoid rebuilding the MRT and
// the ground and shadow caches on every intermediate camera sample.
export function streetBand(view,level){
 const span=clamp(Math.log2(Math.min(1770/view.W,1260/view.H)),.13,1.4);
 const first=clamp(Math.log2(1236/view.W),step+.001,.67);
 const outer=span>.72&&level<=first?first:span;
 return {span,native:level>0?2**-outer:clamp(Math.floor(2**-level+1e-6),1,8)};
}

// A fast trip past the entire street need not allocate the larger
// overscan target for a single frame. A stop inside that band always
// uses the full street, including when reversing from the miniature.
export function route(view,target,soft){
 const {span,native}=streetBand(view,step);
 const near=-Math.log2(native);
 return crossing(soft&&(target>span||target<=near)?near:span,soft);
}

// Both directions travel along the same rail. No timer or simulation step
// belongs to this camera. Only the user's target changes on an input event.
export function voyage(ctx,ui,reduce,acquire,available){
 const view=ctx.pixel?.view;
 if(!view?.magnify||!ctx.renderer?.domElement?.style)return;
 let active=false,target=streetLevel(view),level=target,base=level,stop,engaged=false;
 let broken=false,pose,dirty=false,refresh=0,moving=false,lastDraw=0,wasQuick=false;
 let drift=identity(),goal=identity(),bridge,model;
 let sampled=0,hand=0,touched=0,submitted=0,sent=0;
 const blocked=()=>!ctx.ready||!ui.gameStarted||ui.modalOpen||ui.inCutscene?.()||
    ctx.observer?.active||ctx.player?.state==='down'||ctx.player?.camera?.title;
 function toggle(on){
   if(active===on)return;
   active=on;
   if(on)ctx.player?.releaseInput?.();
   controls.show(on);
   sent=hand=submitted=0;
   if(!on){
     drift=identity();goal=identity();pose=null;
     bridge?.release();model?.release();model=null;
     refresh=0;lastDraw=0;wasQuick=false;
   }
 }
 function volume(){
   const E=ctx.audio?.engine;
   if(!E?.perspective)return;
   const distance=ease(.01,5,level);
   const gain=1-.89*distance;
   if(gain!==E.lastPerspective){
     E.lastPerspective=gain;
     E.airDistance.gain.setTargetAtTime(1-.66*distance,E.ac.currentTime,.085);
     E.perspective.gain.setTargetAtTime(gain,E.ac.currentTime,.085);
   }
 }
 function cancel(){
   stop=null;
   if(!active&&!engaged)return;
   toggle(false);
   const zoom=clamp(Math.round(2**-base),1,8);
   if(view.zoom!==zoom)view.setZoom(zoom);
   view.magnify(1);target=level=streetLevel(view);
   volume();engaged=false;dirty=true;
 }
 function seek(n){
   if(blocked()||broken||!available()||!Number.isFinite(n))return false;
   if(!active&&!engaged){
     level=streetLevel(view);
     base=originAt(stop,level,n,performance.now());
     stop=null;
   }
   controls.wake();
   if(level>=LOW+1.3&&n<level){
     const turns=Math.round(drift.yaw/(Math.PI*2))*Math.PI*2;
     drift.yaw-=turns;goal.yaw-=turns;
   }
   target=clamp(n,minimum,MAX);touched=performance.now();
   if(!engaged)sampled=touched;
   if(target>0&&level>=0)toggle(true);
   engaged=true;dirty=true;
   return true;
 }
 const aim=()=>active||engaged?target:streetLevel(view);
 function increment(inward){
   const n=aim();
   if(n>0||n===0&&!inward)return seek(Math.max(0,n+(inward?-step:step)));
   return seek(-Math.log2(clamp(Math.round(2**-n)+(inward?1:-1),1,8)));
 }
 const api={
   get active(){return active},
   get level(){return level},
   get target(){return target},
   get moving(){return moving},
   get detached(){return active&&hand>=1},
   get fit(){return pose},
   get refreshing(){return engaged||moving||dirty},
   cancel,seek,
   bookmark(){
     if(!active)return;
     const state={level,target,base,goal:{...goal},drift:{...drift},hand};
     return ()=>{
       if(blocked()||!available()||broken)return;
       level=state.level;target=state.target;base=state.base;
       goal=state.goal;drift=state.drift;
       toggle(true);sent=hand=state.hand;submitted=level;engaged=true;dirty=true;
       sampled=touched=performance.now();
     };
   },
   step(direction){return increment(direction>0)},
   wheel(e){
     if(e.target!==ctx.renderer.domElement&&!e.target?.matches?.('.voyage'))return false;
     const dy=e.deltaY*(e.deltaMode===1?18:e.deltaMode===2?400:1);
     const n=aim();
     if(!dy)return true;
     return seek(n+clamp(dy*(n<0?.008:.0055),-.98,.98));
   },
   pinch(amount){return seek(aim()+clamp(amount,-.67,.67))},
   leave(){api.reset();seek(base)},
   reset(){
     // Take the shortest way home even after multiple revolutions.
     goal=identity();
     drift.yaw=Math.atan2(Math.sin(drift.yaw),Math.cos(drift.yaw));
     dirty=true;
   },
   drag(dx,dy,pan){
     if(!active||!pose||level<=LOW)return;
     nudge(pose,goal,dx,dy,pan,innerWidth,innerHeight);
     if(level<LOW+1.3)goal.yaw=clamp(goal.yaw,-Math.PI,Math.PI);
     dirty=true;touched=performance.now();
   },
   update(dt,soft){
     if(!engaged&&!active){dirty=moving=false;return}
     if(blocked())return cancel();
     // Camera easing tracks wall time independently of the simulation's
     // bounded delta. A busy software rasteriser must not lengthen the trip.
     const now=performance.now();
     dt=clamp(Math.max(dt,(now-sampled)*.001),.001,.17);sampled=now;
     const rate=reduce.matches?1:1-Math.exp(-dt*12);
     const zone=route(view,target,soft),span=zone.start;
     moving=false;
     if(engaged){
       const change=target-level;
       level+=Math.sign(change)*Math.min(Math.abs(change)*rate,reduce.matches?MAX+4:Math.max(.01,dt*9));
       // Once the final overlap has reached the display, a fast trip can
       // resume immediately instead of painting the same crossing again.
       const overlap=target>span?1-sent:sent;
       if(!reduce.matches&&overlap>1/zone.steps+1e-6){
         level=approach(submitted,level,zone);
         if(target<=0)level=Math.max(level,submitted*.65);
       }
       if(Math.abs(target-level)<.006){
         level=target;
         if(target<0){
           const stop=-Math.log2(Math.round(2**-target));
           if(Math.abs(stop-target)>.001)target=stop;
           else engaged=false;
         }else engaged=false;
       }
       moving=engaged;
       if(target>0&&level>0)toggle(true);
       if(active&&(level<0||level===0&&!engaged))toggle(false);
       if(!active&&!engaged)stop={base,level,at:now};
       dirty=true;
     }
     // Both cameras follow this frame's live centre. Fade the rim before
     // the crop reaches its limit and the player only once small enough.
     if(active){
       hand=reduce.matches?+(level>span):transfer(hand,sent,level,target,zone,dt);
       if(hand!==sent){moving=true;dirty=true}
     }
     if(hand<1){
       // During the two software overlap frames the outskirts already
       // belong to the miniature. Keep the lighter street band in use.
       const {native}=streetBand(view,soft&&hand>0?step:level);
       const mag=2**-level;
       if(view.zoom!==native)view.extend(native);
       view.magnify(mag/native);
     }
     if(active){
       for(const key of Object.keys(goal)){
         const gap=goal[key]-drift[key];
         if(Math.abs(gap)>.0001){drift[key]+=gap*rate;moving=true}
         else drift[key]=goal[key];
       }
       pose=flight(Math.max(0,level),view,innerWidth,innerHeight,drift);
       controls.update(level);
     }
     volume();
   },
   render(soft,draw){
     const now=performance.now(),quick=soft&&(moving||now-touched<240);
     if(hand>0&&!dirty&&quick===wasQuick&&now-lastDraw<1000/(soft?(moving?12:8):60))return false;
     try{
       if(hand<=0){
         draw(null);lastDraw=now;submitted=level;sent=hand;dirty=false;
         controls.locate(0,0,0);return true;
       }
       if(!model)model=acquire(soft);
       if(now>=refresh){model.refresh();refresh=now+3000}
       const blend=hand<1;
       // Follow the same frame's camera centre, including a vehicle on
       // the move, after the street rig has handled shake and elevation.
       pose=flight(level,view,innerWidth,innerHeight,drift);
       if(blend){
         bridge??=handover();
         bridge.capture(view,draw,hand);
         ctx.renderer.setRenderTarget(null);
       }
       // Keep the final street detail on a short wheel step. A longer
       // software flight uses its motion target all the way through.
       const through=engaged&&(target>LOW||target<=0);
       model.render({pose,time:reduce.matches?0:now*.001,daylight:ctx.time.daylight,name:ctx.villageName,
         quick:quick&&(level>LOW||through),cacheable:!quick,watching:true,moisture:ctx.glass?.moisture||0,active:true});
       if(blend)bridge.blend(ctx.renderer);
       const p=ctx.player.position,screen=model.project(p.x,2,p.z);
       const obscured=ctx.world.playerIndoors||ctx.player.driving||ctx.player.riding;
       controls.locate(screen.x,screen.y,obscured?hand:pose.pin);
       lastDraw=now;submitted=level;sent=hand;wasQuick=quick;dirty=false;
       return true;
     }catch(e){
       console.warn('Wide view could not be drawn',e);
       broken=true;cancel();
       ui.toast?.('Wide view unavailable. Back at street level.');
       return false;
     }
   }
 };
 const controls=flightControls(ctx,api);
 ctx.renderer.domElement.addEventListener('webglcontextlost',cancel);
 ctx.bus.on('game:loaded',cancel);ctx.bus.on('game:start',cancel);
 return api;
}
