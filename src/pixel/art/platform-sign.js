import { text, textW } from './buildings-kit.js';
import { signLetters } from './sign-letters.js';
import { paint } from './west-lane.js';

// The post centres and platform surface are the anchors. Central reuses
// the two structural columns exposed by the gap in its southern canopy.
export function platformSign(p,stop,left,right,top,ground){
  const x=left-6,w=right-left+13,mid=(left+right)/2;
  const label='TRAM  '+stop.name.toUpperCase();
  const outline='#162e2c',iron='#2e5448',light='#648671',gold='#e9c575';
  for(const post of [left,right]){
    p.rect(post-1,top+2,3,ground-top-1,outline);
    p.vline(post-1,top+2,ground-top-1,light);
    p.vline(post,top+2,ground-top-1,iron);
    p.rect(post-2,ground-3,5,4,outline);
    p.hline(post-2,ground-3,5,light);
    p.hline(post-3,ground,7,outline);
  }
  p.rect(x,top,w,16,outline);
  p.rect(x+1,top+1,w-2,14,'#245047');
  p.hline(x+2,top+2,w-4,gold);
  p.hline(x+2,top+13,w-4,gold);
  for(const post of [left,right]){
    p.rect(post-1,top+7,3,3,outline);
    p.rect(post-1,top+7,2,2,gold);
  }
  const sign=signLetters(label,w-20,10);
  if(sign)sign(p,mid,top+3,'#fff0c3');
  else text(p,Math.round(mid-textW(label)/2),top+5,label,'#fff0c3');
}

export function tramBoard(stop,metres){
  const span=metres*16;
  return paint(span+15,34,p=>platformSign(p,stop,7,7+span,1,33),7+span/2);
}
