import { hash } from './util.js';

// Decorations are derived from the village, never saved sprite handles.
// Reuse the town atlas and only move objects when the underlying counts change.
const rendered=new WeakMap();
const signs={fair:'SUMMER FAIR',market:'WINTER MARKET',party:'STREET PARTY',
  theatre:'THE LAST FERRY',stories:'STORY SWAP',surprise:'SURPRISE',lanterns:'LANTERN WALK'};

// Leave a little room between guests. At a play they watch the stage,
// at a party they face each other, and lantern walkers circle the square.
export function festivalSpot(ctx,n,c){
  const e=ctx.town?.agency?.joint?.rows.find(p=>p.event?.guests.includes(n.id))?.event;
  if(!e)return;
  const i=e.guests.indexOf(n.id),total=e.guests.length;
  const progress=Math.max(0,ctx.time.hour-e.start);
  const a=2*Math.PI*(i/total+(e.kind==='lanterns'?progress*2:0))-.23;
  const r=Math.max(2.2,total*.25)+Math.sin(progress*20+i)*.32;
  const theatre=e.kind==='theatre';
  const x=c.x+(theatre?(i%5-2)*1.65+Math.floor(i/5)%2*.6:Math.cos(a)*r);
  const z=c.z+(theatre?-1.7+Math.floor(i/5)*2:Math.sin(a)*r);
  if(ctx.world?.blocked?.(x,z,.45))return;
  return {x,z,enter:false,face:Math.atan2(c.x-x,c.z-z-(theatre?4.4:0))};
}

function decorate(props,centre,e){
  const winter=e.kind==='market',night=e.start>=18,colour=winter?'#23584d':'#a34047';
  const add=(key,kind,dx,dz,opt={},width=1.5)=>{
    const at=props.free(centre.x+dx,centre.z+dz,5,e.id+key,.35,width);
    if(at)props.add('joint:show:'+key,kind,opt,at);
  };
  add('stage','stage',0,-4.4,{text:signs[e.kind],col:colour},2.3);
  if(e.kind==='surprise'||e.kind==='party'){
    add('cake','celebration',-4.8,1.6,{},1.2);
    add('presents','celebration',4.8,1.6,{gifts:true},1.2);
  }
  const trim=winter||night?'lights':'bunting';
  for(const side of [-1,1]){
    add('trim'+side,trim,side*5.5,-4.5,{},2.2);
    if(winter||e.kind==='fair'||e.kind==='party'){
      add('stall'+side,'stall',side*5.6,.9,{col:side===1?'#407b79':'#ac4832'});
      if(winter||e.kind==='fair')add('tent'+side,'stall',side*5.6,4.6,{col:side===1?'#a86335':'#4d6047'});
    }
  }
}

function scatter(B,props,site,n,previous){
  const c=B.U.placePos(site);
  if(!c)return;
  for(let i=n;i<previous;i++)props.remove('joint:debris:'+site+i);
  for(let i=previous;i<n;i++){
    const seed=hash([site,i]),a=(seed%360)*Math.PI/180,r=3+(seed%63)/10;
    const dx=Math.cos(a)*(site==='pier'?1.2:r),dz=Math.sin(a)*(site==='promenade'?1.3:r);
    const at=props.free(c.x+dx,c.z+dz,3,seed,.25,.15);
    if(at)props.add('joint:debris:'+site+i,'wrapper',{variant:seed%3},at);
  }
}

export function projectScene(B){
  const props=B.ctx.town?.T?.props;
  if(!props?.S)return;
  const previous=rendered.get(props)||{counts:{}};
  const {U}=B;
  const e=B.rows.find(p=>p.event?.guests?.length&&p.event.day===U.day()&&U.hour()>=p.event.start-.5&&
    U.hour()<p.event.end&&(!p.event.person||p.event.began))?.event;
  const show=e&&e.id+'/'+e.day;
  if(show!==previous.show){
    props.removePrefix('joint:show:');
    const c=e&&U.placePos(e.site);
    if(c)decorate(props,c,e);
  }
  const counts=B.care?.litter||{};
  for(const site of Object.keys({...counts,...previous.counts})){
    const n=counts[site]||0,old=previous.counts[site]||0;
    if(n!==old)scatter(B,props,site,n,old);
  }
  rendered.set(props,{show,counts:{...counts}});
}
