import { treeCover } from './woodland.js';

const seedOf=(ctx,p)=>(Math.imul(+p.id.slice(5),1879)^(ctx.town?.society?.state?.variant||0))>>>0;
export const speciesAt=(ctx,p)=>['robin','blue tit','wren'][seedOf(ctx,p)%3];
const light=ctx=>ctx.time.hour>=6&&ctx.time.hour<19&&!(ctx.time.daylight<.15)&&ctx.world?.weather!=='storm';

// The play area belongs to the school routine but lies outside the rooms.
export function playgroundBird(ctx){
  if(!light(ctx))return;
  const spots=ctx.world?.interiors?.school?.spots;
  if(!spots?.length)return;
  const group=(ctx.time.day+3)%20;
  const p=spots.find(s=>s.tag==='playground'&&s.group===group)?.play;
  if(!p)return;
  const t=ctx.time.worldSeconds/70,x=Math.cos(t);
  return {species:'robin',position:{x:p.x+x,z:p.z+.5*Math.sin(t),y:.09},
    mode:'foraging',flip:Math.sin(t)>0};
}

// The observer and the pixel view sample the same bird. Its home, plumage
// and pattern of hops survive a reload, independent of camera and frame rate.
export function songbird(ctx,p){
  const land=ctx.town?.land?.get?.(p.id),t=ctx.time;
  if(!land||!light(ctx)||treeCover(p,land,t.day)<.35)return;
  const seed=seedOf(ctx,p),species=speciesAt(ctx,p);
  const phase=t.worldSeconds/92+seed%19;
  const step=Math.floor(phase),s=Math.min(1,(phase-step)*6);
  const point=i=>i%4===0?-2:Math.sin(i*17.61+seed%13)*1.35;
  const x=point(step)*(1-s)+point(step+1)*s;
  const perched=step%4===0;
  const y=i=>i%4===0?.87:.09;
  const lift=y(step)*(1-s)+y(step+1)*s+Math.sin(Math.PI*s)*.35;
  const z=i=>i%4===0?1.3:.55;
  return {species,position:{x:p.gate.x+x,z:p.gate.z-z(step)*(1-s)-z(step+1)*s,y:lift},
    mode:s<1?'hopping':perched?'perched':'foraging',flip:point(step)>point(step+1)};
}
