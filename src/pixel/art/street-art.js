import { Pix, ramp } from './buildings-kit.js';
import { installation } from './street-works.js';

// Sizes are also used by the fitter. The anchor is always the bottom centre.
export const sizes = {
  flowers:[24,15], herbs:[21,14], ivy:[13,39], lights:[58,8], bunting:[48,10],
  wreath:[12,14], paint:[14,25], birdbox:[15,17], chalk:[28,18], mosaic:[17,17],
  litter:[29,13], crack:[11,12], weeds:[21,14], graffiti:[31,22],
  mural:[52,32], garden:[50,24], books:[25,33], lanterns:[52,34], gallery:[49,32],
  memorial:[32,33], habitat:[29,31], market:[46,34], rain:[38,25], stage:[52,35]
};
const colours = [
  ['#ec6757','#ffc857'], ['#179e91','#feefc5'], ['#8851c4','#e9baff'],
  ['#54953e','#ffe46b'], ['#cf3937','#fff6dc'], ['#366acc','#4ce6d6']
];
const ink='#2e2436', salt='#fff7d9', gold='#f5b454', pine='#1c4d41', fern='#539344', lime='#b6d965';

function bloom(p,x,y,c) {
  p.rect(x-1,y-2,3,5,c);
  p.rect(x-2,y-1,5,3,c);
  p.set(x,y,gold); p.set(x-1,y-1,salt);
}

// A 15 × 13 stencil. Also used on the hand-painted tiles and the community panels.
function motif(p,x,y,s,c,d) {
  const line=(a,b,w,k)=>p.hline(x+a,y+b,w,k);
  switch(s) {
    case 0:
      p.vline(x+7,y,11,ink);
      for(let i=0;i<8;i++){
        const w=1+Math.floor(i*.68);
        line(7-w,1+i,w,salt); line(8,1+i,w,d);
      }
      line(0,10,15,c); line(1,11,13,c); line(3,12,9,ink);
      break;
    case 1:
      for(let i=0;i<15;i++){
        const h=Math.round(5+3*Math.sin(i*.42));
        p.vline(x+i,y+h,12-h,c);
        line(i,h,1,d); line(i,h+2,1,salt);
      }
      line(9,2,5,d); line(8,3,2,d); line(7,5,1,salt);
      break;
    case 2:
      for(let i=0;i<11;i++){
        const w=Math.round(Math.sqrt(29-(5-i)**2));
        line(5-w,i+1,2*w+1-Math.round(w*1.35),d);
      }
      for(const [u,v] of [[10,4],[13,9],[8,11]]){
        line(u-1,v,3,salt); p.vline(x+u,y+v-1,3,salt);
      }
      break;
    case 3:
      for(const [u,v] of [[3,6],[8,2],[12,8]]){
        p.vline(x+u,y+v,13-v,pine);
        line(u-2,v+3,2,lime); bloom(p,x+u,y+v,d);
      }
      break;
    case 4:
      p.rect(x+5,y+2,5,11,salt);
      for(const v of [6,10])p.rect(x+5,y+v,5,2,c);
      line(3,4,9,ink); line(4,1,7,c); line(6,0,3,c);
      p.rect(x+6,y+2,3,2,gold); line(0,3,4,d); line(11,3,4,d);
      break;
    case 5:
      for(let i=0;i<15;i++){
        const h=Math.round(7-4*Math.sin(i*.45)**2);
        p.vline(x+i,y+h,i<2||i>12?2:3,i<2||i>12?ink:salt);
      }
      line(3,10,6,d); line(7,6,3,salt); line(10,6,2,gold);
  }
}

function planting(p,k,s,c,d) {
  const {w,h}=p, pot=k!=='weeds', y=h-(pot?6:2);
  if(pot){
    const r=ramp(k==='herbs'?'#b55c38':c);
    p.rect(2,y,w-4,6,ink); p.rect(3,y,w-6,5,r[1]);
    for(let x=4;x<w-4;x+=4)p.rect(x,y,3,4,r[2]);
    p.rect(1,y-1,w-2,2,r[3]); p.hline(1,y+1,w-2,r[0]);
  }else p.hline(1,h-1,w-2,'#62543c');
  for(let i=0;i<10;i++){
    const x=2+Math.floor(i*(w-5)/9), top=2+(i*7+s*3)%5;
    p.vline(x,top,y-top,pine);
    for(let j=top;j<y;j+=2)p.hline(x-((j+i)%3),j,3,j<top+2?lime:fern);
    if(k==='flowers' && !(i%2))bloom(p,x,top,i%4?c:d);
    if(k==='weeds' && !(i%3))p.rect(x,top-1,1,3,'#debe68');
  }
  if(k==='herbs'){
    p.vline(15,3,6,ink); p.rect(13,3,6,3,salt); p.hline(14,4,4,c);
  }
}

function graffiti(p,s,c,d,painted,keep,stamp) {
  if(painted){
    for(let i=0;i<29;i++){
      const h=Math.round(8*Math.sin(Math.PI*(i+1)/30));
      p.vline(1+i,9-h,2*h+1, i<17?ink:c);
      if(i%7===3)p.vline(1+i,10+h,3,c);
    }
    stamp(8,3);
  }else{
    // A crooked hand, doubled for the outline, with runs of wet paint.
    for(const edge of [true,false]){
      const n=edge?4:2;
      for(let i=0;i<22;i++){
        const y=8+Math.round(5*Math.sin(i*.65+s)-.14*i);
        p.rect(3+i-edge,y+4-edge,n,n+2,edge?ink:c);
        p.rect(2+i-edge,17-(i>>2)-edge,n,n,edge?ink:d);
      }
    }
    for(const x of [4,12,17])p.vline(x,18-(x>>2),4,c);
    p.rect(27,3,2,2,d); p.set(29,6,ink); p.set(1,7,c);
  }
  if(keep){
    p.rect(20,16,11,6,ink); p.rect(21,17,9,4,gold);
    p.hline(22,18,7,ink); p.hline(24,19,3,ink);
  }
}


// Two posts in cast iron shoes, with a framed, weatherproof face.
// Keep the space between the feet transparent so the ground shows through.
export const smallPaint={graffiti:[23,16],mural:[34,21]};
export const boardSize={graffiti:[37,40],mural:[42,40]};
export const narrowBoard=[36,40];
function easel(art,kind,kept,small){
  const [w,h]=small?narrowBoard:boardSize[kind],p=new Pix(w,h),oak='#a7653d',light='#e4ac65',shade='#633b32';
  for(const x of [4,w-9]){
    p.rect(x-1,h-2,8,2,'#40363f');
    p.rect(x,3,5,h-4,ink);
    p.rect(x+1,4,3,h-9,oak);p.vline(x+1,5,h-10,light);
    p.rect(x-1,h-6,7,5,ink);p.rect(x,h-5,5,3,'#536064');p.set(x+1,h-5,'#99a69f');
    p.rect(x,28,5,2,shade);
  }
  p.rect(0,0,w,28,ink);p.rect(1,1,w-2,26,oak);
  p.hline(1,1,w-2,light);p.hline(1,26,w-2,light);
  p.rect(2,2,w-4,24,shade);
  p.frect(3,3,w-6,22,(x,y)=>art.get(Math.floor((x-3)*art.w/(w-6)),Math.floor((y-3)*art.h/22))||
    (y%6===0?'#c7b490':'#ead9b5'));
  for(const x of [1,w-2])for(const y of [2,25])p.set(x,y,salt);
  if(kept){
    const x=(w>>1)-6;
    p.rect(x,25,13,6,ink);p.rect(x+1,26,11,4,gold);
    p.hline(x+3,27,7,shade);p.hline(x+4,28,4,shade);
  }
  return {canvas:p.toCanvas(),glow:null,w,h,ax:w>>1,ay:h};
}

export function paintStreet({kind:k,style:s,painted,protected:keep},panel=false,trim=false,small=false) {
  const [w,h]=sizes[k], [c,d]=colours[s] || colours[0], r=ramp(c);
  const p=new Pix(w,h), g=new Pix(w,h);
  const stamp=(x,y,v=s)=>motif(p,x,y,v,c,d);
  if(k==='graffiti')graffiti(p,s,c,d,painted,keep&&!panel,stamp);
  else if(['flowers','herbs','weeds'].includes(k))planting(p,k,s,c,d);
  else if(k==='ivy'){
    for(let y=1;y<h-1;y++){
      const x=6+Math.round(Math.sin(y*.38+s)*3);
      p.hline(x,y,2,pine);
      if(y%3===0){
        p.rect(x-3,y-1,6,3,fern); p.hline(x-2,y-1,3,lime);
        p.hline(x-1,y+2,2,pine);
        if(y%9===0)p.rect(x,y,2,2,d);
      }
    }
  }else if(k==='bunting'||k==='lights'){
    for(let x=0;x<w;x++){
      const y=Math.round(3*Math.sin(x*Math.PI/(w-1)));
      p.set(x,y,ink);
      if(x%8!==3)continue;
      const colour=[c,d,salt][(x>>3)%3];
      if(k==='bunting'){
        for(let j=0;j<6;j++)p.hline(x-3+(j>>1),y+1+j,6-2*(j>>1),colour);
      }else{
        p.vline(x,y,3,ink); p.rect(x-1,y+2,3,2,colour);
        g.rect(x-1,y+2,3,2,colour); g.set(x,y+3,salt);
      }
    }
  }else if(k==='paint'){
    p.rect(0,0,w,h,r[0]); p.rect(1,1,w-2,h-2,c);
    for(const x of [2,8])for(const y of [2,13]){
      p.rect(x,y,4,9,r[1]); p.hline(x,y,4,r[3]); p.vline(x+3,y,9,r[0]);
    }
    p.hline(4,11,6,ink); p.hline(5,11,4,gold); p.rect(11,12,2,2,gold);
    if(trim){
      p.rect(1,1,w-2,h-2,r[1]);
      for(let i=3;i<h-2;i+=3){
        p.hline(2,i,w-4,r[0]); p.hline(2,i+1,w-4,c); p.hline(2,i+2,w-4,r[3]);
      }
    }
  }else if(k==='wreath'){
    for(let i=0;i<16;i++){
      const x=Math.round(5+4*Math.cos(i*.393)), y=Math.round(6+4*Math.sin(i*.393));
      p.rect(x-1,y-1,3,3,i%2?pine:fern); p.set(x,y,i%3?lime:d);
    }
    p.rect(2,1,3,3,c); p.rect(6,1,3,3,c); p.rect(5,2,2,2,gold);
  }else if(k==='birdbox'){
    p.rect(2,6,11,10,ink); p.rect(3,6,9,9,d);
    for(let i=0;i<7;i++){p.hline(6-i,i,3+2*i,ink);p.hline(7-i,i,1+2*i,c);}
    p.rect(6,8,3,4,ink); p.rect(5,9,5,2,ink); p.hline(6,13,4,r[0]);
    p.hline(1,15,13,r[1]);
  }else if(k==='crack'){
    for(const [x,y] of [[0,2],[10,0],[7,11],[0,10],[9,7]]){
      for(let i=0;i<=6;i++){
        const a=Math.round(5+(x-5)*i/6), b=Math.round(5+(y-5)*i/6)+Number(i===3);
        p.set(a+1,b,'#dff6ef'); p.set(a,b,ink);
      }
    }
    p.rect(4,4,3,3,ink);
  }else if(k==='litter'){
    for(const [x,y,k] of [[0,4,c],[10,0,salt],[19,7,d]]){
      p.rect(x+1,y+1,8,5,'#665548'); p.rect(x,y,7,4,k);
      p.hline(x+2,y+2,4,ink); p.hline(x+1,y,5,salt); p.set(x+8,y+1,k);
    }
    p.rect(12,9,4,3,'#3b7560'); p.hline(16,10,2,pine);
  }else if(k==='chalk'||k==='mosaic'){
    if(k==='mosaic'){p.rect(0,0,w,h,ink);p.rect(1,1,w-2,h-2,r[0]);}
    stamp(k==='chalk'?6:1,2);
    if(k==='chalk'){
      p.hline(0,15,27,salt);p.hline(3,17,16,d);p.rect(23,7,4,2,c);
    }else for(let i=3;i<16;i+=4)for(let j=0;j<17;j+=2)p.set(i,j,ink);
  }else installation({p,g,s,c,d,r,k,stamp,bloom});
  if(panel)return easel(p,k,keep,small);
  if(small){
    const [sw,sh]=smallPaint[k],q=new Pix(sw,sh);
    q.frect(0,0,sw,sh,(x,y)=>p.get((x+.5)*w/sw,(y+.5)*h/sh));
    return {canvas:q.toCanvas(),glow:null,w:sw,h:sh,ax:sw>>1,ay:sh};
  }
  return {canvas:p.toCanvas(),glow:g.any()?g.toCanvas():null,w,h,ax:w>>1,ay:h};
}
