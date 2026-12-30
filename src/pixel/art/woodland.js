import { paint, disc, oak, ink, cream, honey } from './west-lane.js';

const umber='#623e33', rust='#ba5630', sienna='#e57c35', sun='#ffbb59';
const moss='#44623c', leaf='#69933c', lime='#b7d456', spruce='#294c42';

// Little woodland animals face east. The resting pose lowers the nose
// to the verge, the two travelling poses swap the nearest pair of feet.
export function wildlife(kind, pose, scale=1) {
  if(scale<1){
    const base=wildlife(kind,pose);
    const w=Math.round(base.w*scale),h=Math.round(base.h*scale);
    const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;
    const pen=canvas.getContext('2d');pen.imageSmoothingEnabled=false;
    pen.drawImage(base.canvas,0,0,w,h);
    if(kind==='doe'){
      pen.fillStyle=cream;
      for(const [x,y] of [[12,17],[16,15],[18,18],[21,16],[24,18]])
        pen.fillRect(Math.round(x*scale),Math.round(y*scale),1,1);
    }
    return {canvas,glow:null,w,h,ax:w/2,ay:h-1};
  }
  const down=pose===2, step=pose===1?2:0;
  if (kind==='hare') return paint(19,20,p=>{
    const y=down?14:9;
    disc(p,3,14,2,2,cream);
    disc(p,8,13,5,5,umber); disc(p,8,12,4,4,'#ab8062');
    disc(p,7,14,3,3,'#d3a378');
    for(const x of [6+step,11+step])p.rect(x,17,4,2,umber);
    p.poly([[9,y],[6,y-9],[9,y-8],[13,y]],umber);
    p.poly([[13,y],[13,y-9],[15,y-8],[15,y]],umber);
    p.vline(14,y-7,5,'#e39989');
    disc(p,13,y,4,4,umber);disc(p,13,y,3,3,'#c09066');
    p.rect(14,y-1,2,2,ink); p.set(14,y-1,cream);
    p.hline(14,y+2,3,cream);p.set(17,y+1,ink);
  });
  const fox=kind==='fox';
  return paint(42,36,p=>{
    const y=fox?25:19, x=fox?24:19;
    if(fox){
      const points=[[1,y-7+step],[9,y-5+step],[19,y+1],[17,y+5],[6,y+2]];
      p.poly(points,umber);
      p.poly([[2,y-6+step],[9,y-4+step],[18,y+1],[14,y+3],[7,y+1]],rust);
      p.poly([[1,y-7+step],[9,y-4+step],[6,y+1]],cream);
    } else disc(p,8,y-2,3,4,cream);
    for(const i of [-8,5,-5,8]){
      const u=x+i, a=u+(i===5||i===-5?2-step*2:step*2-2);
      p.poly([[u-2,y],[u+2,y],[a+1,34],[a-1,34]],i===5||i===-8?ink:umber);
      p.rect(a-1,33,3,2,ink);
    }
    const coat=fox?sienna:'#c88649';
    disc(p,x,y,11,5,umber);disc(p,x,y,10,4,cream);
    disc(p,x,y-1,10,4,fox?rust:oak);disc(p,x,y-2,9,3,coat);
    for(let i=0;i<7;i++)p.hline(x-8+i*2,y-4+i%3,2,fox?sun:cream);
    const u=x+10, v=down?30:fox?21:9;
    p.poly([[x+3,y-2],[u-3,v],[u+2,v],[x+9,y+3]],coat);
    p.poly([[u+1,v],[u+3,v],[x+10,y+4],[x+8,y+4]],cream);
    for(const a of [-4,3]) {
      p.poly([[u+a-3,v-7],[u+a+2,v-3],[u+a,v]],umber);
      p.rect(u+a-1,v-4,2,2,'#f59e77');
    }
    disc(p,u,v,5,4,umber);disc(p,u,v,4,4,coat);
    disc(p,u+3,v+2,4,2,cream);
    p.rect(u+6,v+1,2,2,ink); p.rect(u+1,v-1,2,2,ink);p.set(u+1,v-1,cream);
  });
}

export function afterCut(growth) {
  return paint(32,44,p=>{
    disc(p,16,39,14,3,moss);
    p.rect(10,33,13,7,umber);p.rect(12,34,3,5,oak);
    disc(p,16,33,7,3,ink);disc(p,16,33,6,2,honey);
    disc(p,16,33,3,1,oak);p.hline(12,32,5,cream);
    if(!growth)return;
    const height=growth*9;
    p.rect(17,33-height,2,height,umber);
    for(let i=1;i<=growth*2;i++){
      const x=i%2?12:22, y=34-i*4;
      disc(p,x,y,6,3,spruce);disc(p,x,y-1,5,3,leaf);
      p.hline(x-3,y-3,5,lime);
    }
    disc(p,18,32-height,3,4,leaf);p.vline(17,29-height,3,lime);
  });
}

export function undergrowth(seed) {
  return paint(49,26,p=>{
    // Curled fronds, bellflowers and spotted toadstools on feathered moss.
    for(let i=0;i<13;i++){
      const x=4+(i*17+seed*3)%40, y=19+(i*7+seed)%6;
      disc(p,x,y,4,1,i%2?leaf:moss);
      p.vline(x,y-4-i%4,5+i%4,i%3?spruce:lime);
      if(i%3===0) {
        p.rect(x-1,y-6-i%4,3,3,['#7860be','#a993f2',cream,'#ffc76b'][seed%4]);
        p.hline(x-1,y-6-i%4,2,'#f9e4f9');
      }
    }
    if(seed%3===0) {
      for(const [x,y,r] of [[13,15,6],[21,18,4]]){
        p.rect(x-1,y,3,6,cream);p.vline(x+1,y,4,honey);
        disc(p,x,y,r,2,umber);disc(p,x,y-2,r,3,'#c54530');
        p.hline(x-3,y-4,3,cream);p.hline(x+1,y-2,2,cream);
      }
    } else {
      for(let i=0;i<12;i++){
        const x=19+Math.round(Math.sin(i*.16)*10), y=20-i;
        p.rect(x,y,2,2,spruce);
        p.hline(x-6+i%2,y,5,i%2?leaf:lime);
        p.hline(x+2,y+1,5,i%2?moss:leaf);
      }
    }
  });
}

export function waymark(safe,notice=false) {
  return paint(20,29,p=>{
    p.rect(7,1,6,28,umber);p.rect(8,1,3,26,oak);
    p.rect(9,1,2,21,honey);p.hline(7,1,6,cream);
    p.rect(2,5,16,14,ink);p.rect(3,6,14,12,safe?spruce:'#38638a');
    p.poly([[10,7],[15,14],[5,14]],safe?lime:cream);p.rect(9,13,2,4,cream);
    if(notice){
      p.rect(3,13,14,13,ink);p.rect(4,14,12,11,'#fff1ad');
      p.hline(6,16,8,'#c84532');p.hline(6,19,7,ink);p.hline(6,21,5,ink);
    }
  });
}
