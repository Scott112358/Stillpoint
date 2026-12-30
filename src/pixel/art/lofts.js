import { Pix } from './buildings-kit.js';
import { paintPorch } from './props-door.js';

// Coordinates on the fitted building sprites, in ground metres. Pick the
// uninterrupted pitch, clear of the ridge, sign, chimneys and cross gable.
const roofs = {
  supermarket: { dx:-7, depth:5, stepX:56, stepY:0, slope:0, trim:'#c3c6bc' },
  library: { dx:-6, depth:14, stepX:0, stepY:56, slope:-.17, trim:'#e0d5b7' },
  market: { dx:7, depth:8.375, stepX:0, stepY:47, slope:.16, trim:'#7eac92' },
};

export function loftFocus(b) {
  const a=roofs[b.placeId];
  const z=b.minZ+a.depth;
  return { x:(b.minX+b.maxX)/2+a.dx, z, pinZ:z-(a.stepY+11)/16 };
}

// Centre and clear opening of each finished rooflight, in projected texels.
export function rooflights(b) {
  const a=roofs[b.placeId], market=b.placeId==='market', {x,z}=loftFocus(b);
  return [-1,0,1].map(i=>({
    x:Math.round(x*16)+a.stepX*i, y:Math.round(z*16)+a.stepY*i-2,
    w:market?32:24, h:market?22:26
  }));
}

const ink='#212332', lead='#464d5e', silver='#909aa5', pine='#d6a361';
function casing(p, x, y, w, h, bright, shade) {
  p.rect(x,y,w,h,shade);
  p.hline(x,y,w-1,bright);
  p.vline(x,y, h-1,bright);
}

// Draw each opening square, then follow the slates or the ironwork of the
// barrel roof. Glass, blinds and the separate light mask share that slope.
function windowBay(p,g,i,stage,roof,market) {
  const w=p.w,h=p.h;
  p.rect(1,3,w-1,h-3,ink);
  casing(p,2,0,w-4,h-3,silver,lead);
  casing(p,3,2,w-6,h-6,ink,'#343744');
  p.rect(0,h-5,w-2,3,lead);
  p.hline(1,h-5,w-4,silver);
  if(stage===1){ // lifted tiles with temporary weatherproof covers
    p.frect(4,3,w-8,h-8,(x,y)=>(x+y*2)%11<2?'#45657b':'#304762');
    for(const x of [6,w-9]){
      p.rect(x,2,3,h-6,'#744738');
      p.vline(x,2,h-6,pine);
      for(const y of [4,h-8])p.set(x+1,y,silver);
    }
    return;
  }
  casing(p,4,3,w-8,h-9,'#976439',ink);
  if(stage===2){ // open rafters
    for(let x=8;x<w-6;x+=7){
      p.rect(x,4,3,h-11,'#7b5040');
      p.vline(x,4,h-11,pine);
    }
    for(let y=0;y<h-10;y++)p.hline(5+Math.floor(y*(w-13)/(h-10)),4+y,3,pine);
    return;
  }
  const mid=w/2, sill=h-8, bar=market?12:14;
  const shade=market?'#20493e':'#4b515b';
  casing(p,4,3,w-8,h-10,roof.trim,shade);
  const blind=stage===3?2:[4,1,7][i];
  for(let y=5;y<sill;y++)for(let x=6;x<w-6;x++){
    if(x===mid-1||x===mid||y===bar)continue;
    const sheen=x-(y>>1)-i*3;
    const glass=y<8?'#3b5768':y<bar?'#84b2bf':y<sill-5?'#578499':'#36566d';
    const c=sheen===6||sheen===10||sheen===11?'#b9d9d7':glass;
    const drawn=y<5+blind;
    p.set(x,y,drawn?(y===4+blind?'#7f634a':'#d6ba88'):c);
    if(stage===4) {
      const lit=drawn?'#98532c':y<bar?'#cf7941':y<sill-4?'#ffc475':'#da8548';
      g.set(x,y,i===2&&y>=bar?'#b77344':lit);
    }
  }
  p.vline(mid-1,4,sill-4,roof.trim);
  p.hline(5,bar,w-10,roof.trim);
  p.hline(4,sill,w-8,roof.trim);
  for(const x of [7,w-11])p.rect(x,2,4,2,lead);
  p.hline(mid-2,sill+1,4,pine);
  if(stage===4 && i===1){ // lamp behind the right pane
    const cx=mid+5;
    p.vline(cx,sill-7,7,ink);
    g.vline(cx,sill-7,7,'#59332a');
    for(let j=0;j<4;j++){
      p.hline(cx-2-(j>>1),sill-9+j,5+2*(j>>1),'#cc8e53');
      g.hline(cx-2-(j>>1),sill-9+j,5+2*(j>>1),'#fff0b4');
    }
  }
  if(stage===4 && i===2){
    for(let j=0;j<3;j++){
      const height=[6,8,5][j];
      p.rect(8+3*j,sill-height,2,height,['#814539','#ae9062','#3a504a'][j]);
      g.rect(8+3*j,sill-height,2,height,'#53332c');
    }
  }
  if(stage===4 && i===0){ // a fern on the inside sill
    for(const [x,y,l] of [[0,0,5],[1,-1,3],[2,-2,1],[-1,-3,7],[0,-4,2],[4,-4,3],[3,-5,1]]){
      p.hline(8+x,sill-1+y,l,y<=-3?'#384e3c':'#90523b');
      g.hline(8+x,sill-1+y,l,'#422b28');
    }
  }
}

export function paintLoft(b,stage) {
  const a=roofs[b.placeId], market=b.placeId==='market';
  const w=market?44:36,h=market?36:40;
  const W=w+2*a.stepX,H=h+2*a.stepY+8;
  const width=stage===4 ? 2*W : W;
  const P=new Pix(width,H),G=new Pix(width,H);
  for(let i=0;i<3;i++){
    const p=new Pix(w,h),g=new Pix(w,h);
    windowBay(p,g,i,stage,a,market);
    for(let x=0;x<w;x++){
      const u=i*a.stepX+x,dy=4+i*a.stepY+Math.round((x-w/2)*a.slope);
      for(let y=0;y<h;y++){
        P.set(u,dy+y,p.get(x,y));
        // At night see the room through the glass instead of the reflected sky.
        if(stage===4){
          const light=g.get(x,y);
          P.set(W+u,dy+y,light || p.get(x,y));
          G.set(W+u,dy+y,light);
        }
      }
    }
  }
  // Match the host's depth key even though the art is high on its roof.
  const {z}=loftFocus(b);
  const frames=stage===4 ? [0,W].map(x=>({x,y:0,w:W,h:H})) : null;
  return {canvas:P.toCanvas(),glow:stage===4?G.toCanvas():null,frames,
    w:W,h:H,ax:W/2,ay:H/2+Math.round((b.maxZ-z)*16)};
}

export function loftAccess(id) {
  if(id!=='market')return paintPorch({kind:'home',facing:id==='library'?'w':'n',
    under:id==='library'?30:0,col:'#396654'});
  // The south-facing market has a strip of brick between the arched windows.
  const p=new Pix(28,36);
  p.rect(1,2,26,34,ink);
  casing(p,2,3,24,32,'#eadaba','#a08c74');
  p.rect(4,4,20,30,'#193b36');
  for(const x of [6,15]){
    p.rect(x,6,7,6,'#8bb1b3');
    casing(p,x,14,7,14,'#557d68','#295249');
  }
  p.rect(18,19,2,2,'#f2c377');
  p.rect(11,24,6,2,'#b68850');
  p.rect(0,0,28,3,'#d3c2a6');
  p.hline(0,0,28,'#efe5cc');
  p.rect(2,34,24,2,'#a8a299');
  return {canvas:p.toCanvas(),w:28,h:36,ax:14,ay:36};
}
