import { buildings, workplace } from '../../core/development-plan.js';
import { paint, disc, ink, cream, oak, honey } from './west-lane.js';

const blue='#3a636d', steel='#8eaaad', light='#cbdcd4', green='#479379', red='#bb5239';
const bespoke=new Set(['easel','ramp','rail','saw','press','generator','server','rotor','tools','dinghy','rack']);

export function fixture({kind,x,z,w,d,opts},hw=8,hd=6){
  const W=Math.round(w*16), D=Math.round(d*16), H=D+36;
  const art=paint(W,H,(p,g)=>{
    function slab(a,b,u,v,c) {
      p.rect(a,b,u,v,ink);p.rect(a+1,b+1,u-2,v-3,c);
      p.hline(a+1,b+1,u-2,light);
    }
    function lamp(a,b,c){
      p.rect(a,b,3,2,c);g.rect(a,b,3,2,c);
    }
    if(kind==='rack'){
      // A pegboard for reusable tools. It stays fitted even with empty stores.
      const top=H-40;
      slab(0,top,W,40,blue);
      p.rect(2,top+3,W-4,33,'#304754');
      for(let i=4;i<W-3;i+=4)for(let y=top+4;y<H-6;y+=4)p.set(i,y,steel);
      for(const y of [top+1,H-5])p.rect(1,y,W-2,2,oak);
      p.hline(1,top+1,W-2,honey);
      // Handsaw with a toothed blade and an open grip.
      p.poly([[5,top+7],[W-13,top+6],[W-13,top+14],[5,top+10]],light);
      for(let i=6;i<W-12;i+=3)p.vline(i,top+9+Math.floor(4*(i-5)/(W-18)),3,steel);
      p.rect(W-14,top+5,10,11,red);p.rect(W-11,top+8,5,5,ink);
      p.hline(W-13,top+6,8,honey);
      // Two hammers and a steel square.
      for(const a of [10,22]){
        p.rect(a-1,top+20,3,14,honey);p.rect(a-1,top+29,3,5,red);
        p.rect(a-5,top+18,10,5,steel);p.hline(a-5,top+18,10,light);
      }
      p.rect(W-16,top+19,3,14,light);p.rect(W-16,top+30,12,3,steel);
      return;
    }
    if(kind==='easel'){
      for(const a of [5,W-9])p.rect(a,6,4,H-6,oak);
      slab(0,4,W,32,honey);
      const winter=opts.side<0;
      p.rect(3,7,W-6,25,winter?'#7ba4c7':'#efa879');
      disc(p,12,14,5,5,cream);
      p.poly([[3,26],[19,13],[29,21],[36,15],[W-3,22],[W-3,32],[3,32]],winter?blue:'#95444b');
      p.rect(3,25,W-6,7,winter?light:'#337181');
      for(let i=0;i<9;i++)p.hline(4+i*4,26+i%4,3,winter?cream:honey);
      return;
    }
    if(kind==='ramp'){
      // Half-pipe transition. The two lips face out towards the walls.
      const curve=i=>Math.round(29*(i/W)**3);
      for(let i=0;i<W;i++){
        const a=opts.side>0?i:W-i-1, y=33-curve(i);
        p.vline(a,y,H-y,ink);p.vline(a,y,D,i%11===0?oak:i%11===1?cream:honey);
        p.vline(a,y+D+1,H-y-D-3,i%12<2?ink:blue);
        if(i===W-4)p.rect(a-1,y,3,D,light);
      }
      return;
    }
    if(kind==='rail'){
      for(const b of [28,H-14])slab(5,b,6,14,blue);
      slab(5,24,6,D,steel);p.vline(6,25,D-2,cream);return;
    }
    if(kind==='server'){
      for(const a of [0,16,32,48]){
        slab(a,8,16,H-8,blue);p.rect(a+2,11,12,12,steel);
        for(let i=0;i<7;i++){
          const b=25+i*5;
          p.rect(a+2,b,12,4,ink);p.hline(a+3,b+1,6,steel);
          lamp(a+10,b+1,(a+i)%3?'#79f5bc':'#ffc964');
        }
      }
      return;
    }
    if(kind==='dinghy'){
      for(const a of [14,47])slab(a,34,5,28,oak);
      p.poly([[0,30],[16,23],[49,23],[63,30],[58,53],[13,53],[0,45]],ink);
      p.poly([[2,31],[17,24],[48,24],[62,31],[55,50],[13,50],[2,44]],red);
      p.poly([[2,31],[18,24],[47,24],[61,31],[54,43],[14,43],[2,36]],cream);
      p.poly([[6,32],[19,27],[45,27],[57,32],[52,40],[16,40],[6,35]],blue);
      for(const a of [20,39])slab(a,26,5,16,honey);
      p.hline(14,46,41,cream);return;
    }
    slab(3,33,58,31,kind==='tools'?oak:blue);
    for(let a=6;a<58;a+=13)slab(a,49,12,11,steel);
    slab(1,24,62,24,kind==='tools'?honey:steel);
    if(kind==='tools'){
      slab(3,8,58,20,oak);
      for(let i=0;i<6;i++){
        const a=7+i*9;
        p.rect(a,11,3,13,i%2?red:blue);
        p.rect(a-2,10,7,4,light);
      }
      slab(6,34,15,8,blue);p.rect(8,35,10,3,red);
      p.rect(29,33,21,6,cream);p.hline(30,34,12,blue);return;
    }
    if(kind==='saw'){
      for(let i=0;i<4;i++)slab(i*5,20+i*5,44,7,honey);
      for(let i=0;i<22;i++){
        const a=i*Math.PI/11;
        p.rect(30+Math.cos(a)*12,31+Math.sin(a)*12,4,4,ink);
      }
      disc(p,32,33,12,12,light);disc(p,32,33,5,5,steel);
      disc(p,32,33,2,2,ink);slab(17,16,30,8,red);return;
    }
    if(kind==='press'){
      for(const a of [8,48])slab(a,8,8,32,blue);
      slab(7,4,50,13,red);slab(26,15,12,13,steel);slab(16,26,32,6,ink);
      for(let i=0;i<5;i++)p.rect(17+i*6,27,3,3,honey);
      slab(18,35,27,6,red);return;
    }
    if(kind==='rotor'){
      disc(p,32,31,16,16,ink);disc(p,32,31,15,15,blue);
      for(let i=0;i<3;i++){
        const a=i*2*Math.PI/3;
        p.poly([[32,31],[32+9*Math.cos(a),31-9*Math.sin(a)],
          [32+28*Math.sin(a),31+28*Math.cos(a)]],cream);
      }
      disc(p,32,31,5,5,red);return;
    }
    slab(6,9,52,32,green);
    for(const a of [10,25,40]){
      disc(p,a+5,17,5,5,ink);disc(p,a+5,17,4,4,cream);p.rect(a+5,14,2,4,red);
      for(let i=0;i<4;i++)p.hline(a,25+i*3,9,ink);
      lamp(a,36,a===10?'#ffab45':'#83ebbb');
    }
  },W/2,H);
  return {...art,kind,x:hw+x,z:hd+z+d/2,dz:d};
}

export function furnishWorkplace(I,items) {
  const k=I.spec.development;
  const study=k==='school'||k==='university', gallery=k==='gallery';
  const colour=study?'#35695c':gallery?'#87475b':'#385265';
  I.style.dado=colour;
  I.floor(study||gallery||k==='boathouse'?'wood':'flags',study||gallery?'#c19a70':'#9d998d');
  const sign=buildings[k][0].toUpperCase();
  I.wall('board',0,5.3,{title:sign,bg:colour});
  for(const s of [-1,1])I.wall(gallery?'picture':'window',s*5,3,{col:s<0?blue:red});
  if(gallery)I.rug(-1.3,-5.5,1.3,5.5,colour,honey);
  if(!study&&!gallery&&k!=='skatepark'){
    for(const x of [-1.5,1.5])I.floor('flags',honey,[x,-5,x+.16,5]);
  }
  for(const piece of workplace(k).pieces){
    const {kind,x,z,w,d,opts}=piece;
    if(bespoke.has(kind))items.push(fixture(piece));
    else I.at(kind,x,z,w,d,opts);
  }
  return {doorW:2};
}
