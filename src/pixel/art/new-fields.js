import { paint, disc, ink, oak, honey, cream } from './west-lane.js';
import { animal, board, coop, hay, strip } from './farmyard.js';
import { fields } from '../../core/development-plan.js';

function paddock(grass){
  return paint(256,192,p=>{
    const soil=grass?'#809849':'#9b7c52';
    p.rect(0,0,256,192,soil);
    for(let i=0;i<1300;i++){
      const x=(i*139)%256,y=(i*79+Math.floor(i/11))%192;
      p.hline(x,y,3,grass?i%2?'#9fae58':'#658143':i%2?'#c09a6b':'#805c44');
    }
    for(const x of [0,251]){
      p.rect(x,0,5,192,ink);p.rect(x+1,0,2,192,honey);
      for(let y=5;y<192;y+=22)p.rect(x,y,5,5,oak);
    }
  },128,192);
}
function fence(w){
  return paint(w,18,p=>{
    for(const y of [4,10]){
      p.rect(0,y,w,5,ink);p.rect(0,y+1,w,3,oak);p.hline(0,y+1,w,honey);
    }
    for(let i=0;i<=Math.round(w/24);i++){
      const x=(w-5)*i/Math.round(w/24);
      p.rect(x,0,5,18,ink);p.rect(x+1,1,3,15,oak);p.rect(x+1,1,3,4,honey);
    }
  });
}
function fruitTree(phase){
  return paint(50,63,p=>{
    disc(p,25,58,14,4,'#5c7a42');
    p.rect(21,18,8,42,ink);p.rect(22,18,5,41,oak);p.vline(23,18,41,honey);
    for(const [x,y] of [[13,28],[35,27],[26,16],[23,34]]){
      disc(p,x,y,13,13,'#385f3b');disc(p,x,y-3,12,11,'#599044');
      disc(p,x-3,y-5,8,7,'#8caf43');
      for(let j=0;j<3;j++){
        const a=x-7+j*7,b=y+(j===1?-6:1);
        if(phase>0){
          disc(p,a,b,2,2,[null,cream,'#bec64d','#c34530'][phase]);
          p.set(a-1,b-1,cream);
        }
      }
    }
  },25,60);
}
export function showField(S,p,use,phase,handles) {
  const crop=use==='wheat'||use==='vegetables', orchard=use==='orchard';
  const put=(key,fn,x,z,ground=false)=>handles.push(S.add(S.asset('plot:'+key,fn),{x:p.x+x,z:p.z+z,ground}));
  put('soil:'+crop,()=>paddock(!crop),0,6,true);
  put('back',()=>fence(256),0,-5.75);
  for(const s of [-1,1])put('rail',()=>fence(112),s*4.5,6);
  if(orchard){
    for(const x of [-5.4,-1.8,1.8,5.4])for(const z of [-3.7,.1,4]){
      put('fruit:'+phase,()=>fruitTree(phase),x,z);
    }
  }else if(crop){
    for(let i=0;i<7;i++)for(let j=0;j<3;j++){
      const seed=(i+j)%3;
      put(use+phase+seed,()=>strip(use==='wheat'?'wheat':'veg',phase,seed),-4+4*j,-3.9+i*1.4);
    }
  }else{
    if(use==='hens')put('coop',coop,-5.3,-3);
    else for(const x of [-5.9,-4.6])put('hay',hay,x,-3);
  }
  put('board:'+use,()=>board(fields[use].toUpperCase()),-3.5,6.1);
}

import { herds, grazingAnimal } from '../../core/herd.js';
export function graze(S,p,use,seconds,animals){
  const stock=herds[use];
  if(!stock)return;
  const [kind,count]=stock;
  for(let i=0;i<count;i++){
    const {x,z,frame:pose,flip,lift}=animals?.get(p.id+'_'+i)?.position??grazingAnimal(p,i,seconds);
    const art=S.asset('plot:'+kind+pose,()=>animal(kind,pose));
    S.draw(art,0,x,lift||0,z,{flip});
  }
}
