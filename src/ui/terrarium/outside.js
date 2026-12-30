import {voyage} from './voyage.js';
import {terrarium} from './view.js';
import {bar,setClock} from './controls.js';
import {orbit} from './orbit.js';
import {villageText} from '../../core/village-name.js';

// A held clock keeps a still frame. A new sky, intervention, lighting
// preset or player location must nevertheless be visible without a drag.
export function heldInputs(ctx){
 const w=ctx.world?.weatherState,p=ctx.player?.position;
 return [ctx.graphics?.level,ctx.time?.worldSeconds,ctx.glass?.moisture,w?.rain,w?.fog,w?.wind,w?.wet,
   w?.overcast,p?.x,p?.z].join('/');
}

// The existing pixel renderer calls this when its whole canvas is under a
// menu. No new WebGL context, independent clock, interval or animation loop.
export function outside(ctx,ui,art,panel,title,mark,reduce,fallback){
 bar(panel);
 const area=document.createElement('div');area.className='jar-drag';
 const hint=document.createElement('span');hint.className='jar-preview';
 hint.textContent='Drag to look around · Pinch or scroll to zoom';
 const tip=panel.querySelector('.glass-tip'),pin=panel.querySelector('.jar-pin');
 const clocks=panel.querySelectorAll('.glass-time,.jar-time');
 const live=panel.querySelectorAll('.jar-live');
 let model,el,hot,dirty=true,painted=0,shown,interactive=false,unavailable=false,since=0;
 let placed=[],liveMode=false,playing=false,quick=false,refreshAt=0,still;
 const name=()=>ui.previewVillageName||(ui.titleOpen&&ui.titleVillageName)||ctx.villageName;
 const time=ctx.time;
 ctx.graphics?.onChange?.(()=>{dirty=true});
 ctx.bus.on('glass:change',()=>{dirty=true});
 let resumed=false;
 const acquire=soft=>model??=terrarium(ctx,soft,resumed);
 ctx.bus.on('game:ready',()=>{
   ctx.voyage=voyage(ctx,ui,reduce,acquire,()=>!unavailable&&ctx.qp('glass','')!=='paint');
 });
 function clock(want){
   if(!setClock(time,want))want=false;
   liveMode=want;
   for(const b of live){
     b.textContent=want?'Hold time':time.paused?'Time frozen':'Watch live';
     b.setAttribute('aria-pressed',String(want));
     b.title=time.paused?'Return to the village and unfreeze time first.':want?'Stop both clocks here.':'Run the village and both clocks.';
     b.disabled=time.paused;
   }
   const note=panel.querySelector('.jar-camera small');
   note.textContent=time.paused?'Return to the village and unfreeze time to watch live.':
     matchMedia('(pointer: coarse), (max-aspect-ratio:93/100)').matches
       ?'Drag to turn · Pinch to zoom · Use two fingers to pan'
       :'Drag to turn · Pinch or scroll to zoom · Shift-drag to pan';
   dirty=true;
 }
 for(const b of live)b.onclick=()=>clock(!liveMode);
 function updateTime(){
   if(!playing)return;
   if(liveMode&&time.paused)clock(false);
   const now=time.clockString();
   if(clocks[1].textContent!==now||dirty){
     clocks[0].textContent=now+'   ·   Day '+time.day+'   ·   '+ctx.glass.temperature+'°C';
     clocks[1].textContent=now;
   }
 }
 function project(p){
   const {x,z}=p.center||p;
   return model.project(x,Math.min(33,(p.h||0)*1.55+4),z);
 }
 function place(){
   if(!model||!playing)return;
   if(hot){
     const {x,y}=project(hot.p);
     tip.style.left=Math.min(innerWidth-115,Math.max(115,x))+'px';
     tip.style.top=Math.max(55,y-9)+'px';
   }
   const {x,y}=project(ctx.player.position);
   pin.style.left=x+'px';pin.style.top=y+'px';
   pin.hidden=x<0||y<0||x>innerWidth||y>innerHeight;
 }
 function hover(point){
   hot=point;tip.hidden=!hot;
   if(hot){tip.textContent=villageText(hot.p.name);place()}
   area.style.cursor=hot?'pointer':'';
 }
 function pick(e){
   if(!playing||!model)return;
   let best,r=e.pointerType==='touch'?20:14;
   for(const point of placed){
     const {x,y}=project(point.p),d=Math.hypot(e.clientX-x,e.clientY-y);
     if(d<r){best=point;r=d}
   }
   return best;
 }
 const driver=orbit(area,{change:a=>{
   const full=playing&&a.centred===1;
   if(panel.classList.contains('jar-full')!==full){
     panel.classList.toggle('jar-full',full);
     panel.querySelector((full?'.jar-dock':'.jar-camera')+' [data-cmd="full"]').focus({preventScroll:true});
   }
   dirty=true;hover(null);
 },pick,mark,hover,reduce});
 for(const b of panel.querySelectorAll('[data-cmd]'))b.onclick=()=>driver.command(b.dataset.cmd);
 function hide(){
   if(!interactive)return;
   if(playing)clock(false);
   playing=false;interactive=false;model?.release();
   ctx.drawTerrarium=null;pin.hidden=true;hover(null);
   panel.classList.remove('jar-full');
 }
 function draw(soft){
   const now=performance.now(),v=driver.update(now-since,!playing,soft);
   const hearth=!playing&&!reduce.matches&&model?.stats.hearth;
   const refresh=v.moving?(soft?12:60):soft?(liveMode?8:hearth?6:2):18;
   const day=playing?time.daylight:1;
   const inputs=playing&&!liveMode?heldInputs(ctx):null;
   if(inputs!==still)dirty=true;
   if(quick&&!v.moving)dirty=true;
   quick=v.moving;
   if(!dirty&&shown===name()&&(!v.moving&&(playing||reduce.matches||soft&&!hearth)&&!liveMode||now-painted<1000/refresh))return false;
   ctx.renderer.info.reset();
   try{
     if(ctx.renderer.getContext().isContextLost())throw new Error('WebGL context unavailable');
     acquire(soft);
     if(now>=refreshAt){model.refresh();refreshAt=now+3000}
     if(!placed.length)placed=[...ctx.layout.PLACES,...ctx.layout.EXTRA_PLACES,...ctx.layout.OUTDOOR_PLACES]
       .filter(p=>p.center&&p.name&&!p.internal).map(p=>({p}));
     shown=name();
     model.render({pose:v.pose,time:reduce.matches?0:(now-since)*.001,daylight:day,name:shown,quick,watching:liveMode||!!(soft&&hearth&&!quick),
       moisture:playing?ctx.glass?.moisture||0:0,active:playing});
     ctx.stats.triangles=ctx.renderer.info.render.triangles;
     painted=now;dirty=false;still=inputs;place();
     return true;
   }catch(e){
     console.warn('Outside view unavailable, using painted village',e);
     unavailable=true;hide();el.classList.remove('glass3d');fallback(el);
     return false;
   }
 }
 function show(parent){
   if(unavailable||!ctx.renderer?.getContext?.()||ctx.renderer.getContext().isContextLost()||ctx.qp('glass','')==='paint')return false;
   el=parent;playing=parent===panel;dirty=true;refreshAt=0;
   if(!interactive||art.parentElement!==parent){driver.reset();since=performance.now()}
   interactive=true;
   if(playing&&!liveMode)clock(false);
   parent.classList.add('glass3d');
   art.replaceChildren(area,hint);el.prepend(art);ctx.drawTerrarium=draw;
   return true;
 }
 ctx.bus.on('game:start',event=>{
   hide();
   // Quit → Continue reloads the page without drawing a title first.
   resumed=!!event?.continued&&ctx.qp('notitle','0')!=='1';
 });
 ctx.renderer?.domElement?.addEventListener?.('webglcontextlost',()=>{
   if(!interactive)return;
   unavailable=true;hide();el.classList.remove('glass3d');fallback(el);
 });
 return {show,hide,hover,key:driver.key,get active(){return interactive},
   tick(){if(interactive){if(!ui.titleOpen&&!ui.hasModal('bottle'))hide();else updateTime()}}};
}
