import {Img,sheet} from './tiles-img.js';
import {K} from './buildings-kit.js';

const height=Math.round(2.2*K)+3;
function leaf(i){
  const p=new Img(51,height+2),x=13+4*i;
  for(let j=0;j<24;j+=5){
    p.vline(x+j,2,height-2,'#24323e');p.vline(x+j+1,2,height-2,'#97a7b4');
  }
  for(const y of [2,12,height-3]){
    p.rect(x,y,24,3,'#223444');p.hline(x,y,24,'#acbfca');
  }
  p.rect(x,10,5,7,'#714423');p.rect(x+1,11,3,5,'#ffc45f');
  p.rect(x+1,12,3,2,i>0?'#66ffc7':'#ba4129');
  return p;
}

// The ironwork remains solid to the player even when staff use their key.
export function operatorGate(ctx){
  const gate=ctx.world?.interiors?.signals?.staffGate,s=ctx.pixel?.sprites;
  if(!s||!gate||!ctx.pixel.xray&&ctx.world.playerIndoors!=='signals')return;
  let gap=0;
  for(const n of ctx.npcs.list){
    if(!n.nav?.operator||!n.nav.path?.[n.nav.i]?.aisle||n.hidden||n.carried)continue;
    const d=Math.hypot(n.position.x-gate.x,n.position.z-gate.z);
    gap=Math.max(gap,Math.min(6,Math.round((2.1-d)*5)));
  }
  const asset=s.asset('operator-gate',()=>sheet([0,1,2,3,4,5,6].map(leaf),25,height));
  s.draw(asset,gap,gate.x,0,gate.z+.09,{bias:.01});
}
