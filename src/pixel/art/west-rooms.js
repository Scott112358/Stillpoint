import { fixture } from './workplaces.js';
import { paint, disc, ink, cream, oak, honey, tower, shed } from './west-lane.js';
import { hayloft } from './farmyard.js';

export function westExterior(kind,phase=0){
  const a=kind==='mill'?tower():kind==='barn'?hayloft():shed(kind,phase);
  return {...a,facadeY:a.ay-72,topY:1,doors:[{x:a.ax,y:a.ay-2,w:kind==='barn'?22:26,h:32}]};
}

function special(piece,I){
  const {x,z,w,d,kind}=piece,W=Math.round(w*16),D=Math.round(d*16),H=D+22;
  const a=paint(W,H,p=>{
    if(kind==='millstone'){
      const c=W/2;
      for(let y=H-16;y>=H-27;y-=2)disc(p,c,y,c-1,14,ink);
      for(let y=H-17;y>=H-26;y-=2)disc(p,c,y,c-2,13,'#867766');
      disc(p,c,H-27,c-2,13,'#b9a68b');disc(p,c,H-27,8,5,ink);
      for(let i=0;i<10;i++){
        const r=i*.628;
        for(let j=9;j<18;j++)p.set(c+Math.cos(r)*j,H-27+Math.sin(r)*j*.6,'#756655');
      }
      p.rect(c-2,4,4,H-31,oak);p.rect(2,6,W-4,6,ink);p.rect(4,7,W-8,3,honey);
      return;
    }
    if(kind==='churn'){
      for(const x of [11,30]){
        p.rect(x-8,14,16,H-15,ink);p.rect(x-7,14,14,H-17,'#8baba8');
        p.rect(x-4,14,3,H-17,'#c8e3d8');
        for(const y of [18,H-6])p.rect(x-7,y,14,3,'#4a6266');
        disc(p,x,14,9,5,ink);disc(p,x,13,8,4,cream);p.rect(x-1,1,3,13,oak);
      }
      return;
    }
    if(kind==='loom'){
      p.rect(0,3,W,H-3,ink);p.rect(2,5,W-4,H-7,oak);
      for(let i=5;i<W-4;i+=2)p.vline(i,8,H-15,cream);
      for(let j=0;j<7;j++)p.rect(6,H-24+j*2,W-12,2,['#457777',honey,'#af5345'][j%3]);
      p.rect(1,10,W-2,4,honey);p.rect(8,19,21,4,ink);
      return;
    }
    p.rect(0,20,W,H-20,ink);p.rect(1,21,W-2,H-23,oak);
    p.rect(3,23,W-6,H-31,'#68432d');p.hline(1,H-7,W-2,honey);
    const phase=I.spec.phase??0;
    for(let i=0;i<7;i++)for(let j=0;j<2;j++){
      const u=6+i*8,v=24+j*8;
      p.rect(u-1,v+1,4,1,'#452f27');
      if(!phase)continue;
      const h=phase*3;
      p.rect(u,v-h,2,h+2,'#587842');
      disc(p,u-1,v-h,phase+1,phase,'#779746');disc(p,u+1,v-h+2,phase,phase,'#a7c65c');
      if(phase===3)disc(p,u+2,v-h+3,2,2,'#bd5234');
    }
  },W/2,H);
  return {...a,x:I.hw+x,z:I.hd+z+d/2,kind,dz:d};
}

export function fitWestRoom(I,items){
  const {west:k,pieces,name}=I.spec,green=k==='greenhouse'||k==='farm';
  const wood=['workshop','joinery','barn','weavery','mill'].includes(k);
  const tint=green?'#3c6343':wood?'#825035':'#3d6067';
  I.style.dado=tint;
  I.floor(wood?'wood':green?'flags':'check',wood?'#b98959':green?'#88714e':'#a6b9b4');
  const board={workshop:'JOINERY',garage:'MOTORS',depot:'STORES',salvage:'YARD',mill:'MILL',barn:'BARN'};
  I.wall('board',0,board[k]?2.45:3.5,{title:board[k]||name.split(' · ')[0].toUpperCase(),bg:tint});
  if(I.hw>=5)for(const s of [-1,1])I.wall('window',s*(I.hw-1.72),2);
  for(const piece of pieces){
    const {kind,x,z,w,d,opts}=piece;
    if(['saw','tools','press','generator','rack'].includes(kind))items.push(fixture(piece,I.hw,I.hd));
    else if(['millstone','planter','churn','loom'].includes(kind))items.push(special(piece,I));
    else I.at(kind,x,z,w,d,opts);
  }
  return {doorW:2};
}
