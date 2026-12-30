// Four oblique benches on the compass rose. Project the slats in their
// own frame, so the sitter's local offset matches the painted seat.
import { Img,sprite } from './tiles-img.js';

export function paintRadialBench(rot){
  const ax=19,ay=30,P=new Img(39,48),c=Math.cos(rot),s=Math.sin(rot);
  // Reconstruct a local point on each horizontal slice, back to front.
  // The depth of a board is measured in plan pixels (16/m) and its
  // height in projected pixels (12/m).
  for(let h=0;h<=14;h++)for(let y=-15;y<=15;y++)for(let x=-15;x<=15;x++){
    const u=x*c-y*s,v=x*s+y*c;
    if(Math.abs(u)>14.5 || v< -5.6 || v>4.2)continue;
    const post=Math.abs(Math.abs(u)-11.7)<1.15;
    const back=v< -3.8;
    let ink;
    if(post&&(back||h<6&&v>1.2||h===8))ink=u<0?'#37493d':'#222e29';
    if(h===5||h===6){
      const seam=(v+5.6)%2.45<.76;
      ink=h===5?'#58311e':seam?'#754025':u<0?'#cb8a4e':'#ba7541';
    }
    if(back&&h>6){
      const row=(h-7)%4;
      if(post)ink=row===2?'#d1ab62':'#2a3838';
      else if(row!==0)ink=['','#76402a','#a36137','#e5a25c'][row];
    }
    if(ink)P.set(ax+x,ay+y-h,ink);
  }
  return sprite(P.outline(-.53),ax,ay);
}
