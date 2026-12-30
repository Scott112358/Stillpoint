import { Px, C, outline } from './art/people-px.js';
import { drinks } from '../npc/handover.js';

function tray(count,cup,carried,steam){
  const w=count*8+4,p=new Px(w,16);
  if(carried){
    p.rect(0,10,w,3,C('#75402c'));p.rect(1,9,w-2,2,C('#dda552'));
  }
  for(let i=0;i<count;i++){
    const x=2+i*8;
    if(cup[i]==='1'){
      p.rect(x,5,5,5,C('#fff9eb'));p.rect(x+5,6,1,3,C('#ffe9c5'));
      p.rect(x+1,5,3,1,C('#844d33'));p.rect(x,8,5,1,C('#398682'));
      if(steam)p.rect(x+2,2,1,2,C('#d3e5e5'));
    }else{
      p.rect(x,6,6,4,C('#dd8d35'));p.rect(x,7,6,1,C('#f9d18a'));
      p.rect(x-1,9,8,1,C('#fff9eb'));
    }
  }
  return {canvas:outline(p).toCanvas(),w,h:p.h,ax:Math.floor(w/2),ay:11};
}

export function drawOrder(S,n,sim,y){
  if(n.carried||n.animMode==='lie')return;
  const meal=!n.tableRun?.item && n.life?.counterMeal?.items;
  const carrying=!!(n.tableRun?.item||meal?.length);
  const item=n.tableRun?.item||meal?.[0]?.id||n.pocket?.find(i=>i.fromPlayer&&drinks.has(i.id))?.id;
  if(!item)return;
  const count=carrying?Math.min(3,meal?.length||n.tableRun.qty):1;
  const cup=meal ? meal.slice(0,count).map(i=>i.drink?'1':'0').join('') : (drinks.has(item)?'1':'0').repeat(count);
  const steam=(item==='tea'||item==='coffee')&&Math.floor(sim*2)%2;
  const a=S.asset('serving:'+count+cup+carrying+steam,()=>tray(count,cup,carrying,steam));
  // Keep the tray at arm level. A cup over a walking customer's face
  // makes the person hard to recognise from the front.
  const side=Math.cos(n.yaw||0);
  const x=n.position.x+(side<0?-1:1)*Math.max(.17,.34*Math.abs(side));
  S.draw(a,0,x,y+(n.animMode==='sit'?.65:.84),n.position.z,{bias:.53});
}
