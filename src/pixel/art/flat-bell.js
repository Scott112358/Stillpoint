import { Pix,text,textW } from './buildings-kit.js';

// A little enamel bell plate on a timber post. Keep the brass push and
// steps visible from the street even when the shop below is cut away.
export function flatBell(title){
  const p=new Pix(28,26),ink='#29242a',brass='#daa560',lit='#fff2bf';
  p.rect(10,9,7,16,ink);p.rect(11,10,4,14,'#795141');p.vline(11,10,13,'#bc8653');
  p.rect(2,2,24,14,ink);p.rect(3,3,22,11,brass);p.rect(4,4,20,9,'#21534e');
  p.hline(4,4,20,'#4e8572');p.hline(3,2,22,'#81563e');p.hline(5,1,18,lit);
  text(p,14-textW(title)/2,6,title,lit);
  p.rect(10,15,7,6,ink);p.rect(11,15,5,5,brass);p.rect(12,16,3,3,'#915138');p.rect(12,16,2,2,lit);
  return {canvas:p.toCanvas(),ax:14,ay:25,w:p.w,h:p.h};
}

function step(){
  const p=new Pix(16,16);
  p.rect(0,0,16,16,'#77675a');
  p.rect(0,0,15,14,'#b3a087');p.hline(1,0,13,'#e6ceb3');
  p.rect(2,7,4,1,'#a8957e');p.rect(11,3,2,1,'#ceba9f');
  return {canvas:p.toCanvas(),ax:8,ay:8,w:16,h:16};
}

// Draw temporary accesses only while the building or converted home
// exists. Rewinding to an earlier save also removes its stepping stones.
export function workAccess(ctx,S,view,hw,hh){
  for(const t of ctx.layout?.FRONTAGES||[]){
    if(!t.site||Math.abs(t.end.x-view.cam.x)>hw||Math.abs(t.end.z-view.cam.z)>hh)continue;
    const stage=ctx.town?.council?.stage?.(t.site);
    if(!stage)continue;
    const points=[t.start,...t.via,t.end],a=S.asset('access-step',step);
    for(let i=1;i<points.length;i++){
      const u=points[i-1],v=points[i],n=Math.ceil(Math.hypot(u.x-v.x,u.z-v.z));
      for(let j=1;j<=n;j++)S.draw(a,0,u.x+(v.x-u.x)*j/n,0,u.z+(v.z-u.z)*j/n,{bias:-3});
    }
    const title=stage===4?t.shared?'LOFT':'B':'WORKS';
    S.draw(S.asset('flat-bell:'+title,()=>flatBell(title)),0,t.end.x,0,t.end.z);
  }
}
