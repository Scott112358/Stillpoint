import { open } from '../town/agency-commerce.js';
import { railStops } from '../core/rail-line.js';
import { noticeStreet } from '../town/street-observations.js';
import { makeU } from '../town/util.js';

const spaces=new Set(['townhall','library','hall','pier','park','square','marina']);
const shop=(ctx,id)=>ctx.econ?.shops?.[id]?.player&&id!=='hospital'&&id!=='vet';
const stop=(ctx,id)=>ctx.layout?.BUS_STOPS?.find(s=>s.id===id)||railStops.find(s=>s.id===id);
const country=(ctx,id)=>ctx.town?.rural?.sites?.().some(s=>s.id===id)&&!['housing','outside'].includes(id);
export function inquiryPlace(ctx,id){
  return !!id&&!!(shop(ctx,id)||spaces.has(id)||stop(ctx,id)||country(ctx,id));
}
export function inquiryPoint(ctx,id){
  if(!inquiryPlace(ctx,id))return;
  return stop(ctx,id)||(country(ctx,id)&&ctx.town.rural.location?.(id))||ctx.layout?.placePos?.(id);
}

const fields=new Set(['farm','allotments','wheat','greenhouse','vegetables','orchard']);
const distance=(n,p)=>Math.hypot(n.position.x-p.x,n.position.z-p.z);
export function alert(ctx,n){
  const t=ctx.time;
  return !t.paused&&!t.hold&&!ctx.catchingUp&&n?.age>=16&&ctx.npcs?.get?.(n.id)===n&&
    !n.hidden&&!n.extHidden&&!n.despawned&&!n.departed&&
    !n.life?.dead&&!n.life?.hospital&&!n.life?.collapsed&&!n.life?.holiday?.away&&
    !n.carried&&!n.onBus&&!n.driving&&!n.talkingToPlayer&&!n.chatWith&&!n.onPhone&&
    Number.isFinite(n.position?.x)&&Number.isFinite(n.position.z)&&n.animMode!=='sleep'&&
    !n.plan?.some(p=>p.kind==='sleep'&&p.s<=t.hour&&t.hour<p.e);
}

export function contact(ctx,n,other){
  return n!==other&&alert(ctx,n)&&alert(ctx,other)&&other.role!=='story'&&
    !!n.inside===!!other.inside&&(!n.inside||n.at===other.at)&&
    distance(n,other.position)<=4&&Math.abs((n.position.y||0)-(other.position.y||0))<=1.45&&
    (!ctx.world?.isIndoors||[n,other].every(p=>
      (ctx.world.isIndoors(p.position.x,p.position.z,p.position.y)||null)===(p.inside?p.at:null)))&&
    ctx.awareness?.canSee?.(n,other,undefined,4)===true;
}
export function willing(person,n){
  const affinity=person.rel?.get(n.id)?.aff||0;
  return affinity>=-15&&(affinity>=10||person.traits?.includes('chatty')||
    !person.traits?.some(t=>['shy','anxious','careful'].includes(t)));
}
function visible(ctx,n,p,range){
  return !!p&&!n.inside&&distance(n,p)<=range&&
    ctx.awareness?.sense?.(n,{position:p},{sight:range,detail:range})==='seen';
}
export function present(ctx,n,place){
  if(!inquiryPlace(ctx,place))return false;
  if(n.inside){
    const physical=ctx.world?.isIndoors?.(n.position.x,n.position.z,n.position.y);
    return n.at===place&&(!ctx.world?.isIndoors||physical===place)&&!stop(ctx,place)&&
      ctx.awareness?.sense?.(n,{position:n.position,inside:true,at:place})==='seen';
  }
  return visible(ctx,n,inquiryPoint(ctx,place),8);
}

// A catalogue identifies what to look for. Never use current stock, prices,
// shop accounts or another resident's reasons for being there to pick a lead.
export function subject(ctx,a,n){
  let place=a.place;
  if(!place&&a.kind==='bulletin'){
    const U=makeU(ctx);
    place=Object.keys(ctx.econ?.shops||{}).find(id=>[U.placeName(id),ctx.econ.shops[id].title].some(title=>
      title&&(a.text.startsWith(title+' reported ')||a.text.startsWith('Offer advertised at '+title+' on '))));
  }
  if(!place&&a.topic==='bus')place=ctx.layout?.BUS_STOPS?.find(p=>visible(ctx,n,p,8))?.id;
  const def=shop(ctx,place)&&ctx.econ.shops[place];
  if(!def)return {place};
  const items=(def.items||[]).map(row=>row[0]).filter(id=>!ctx.econ.goods?.[id]?.npc&&!id.startsWith('cl.'));
  const till=a.kind==='stock'&&a.event.split(':')[2];
  if(a.kind==='stock'&&a.mode==='seen'&&a.version==='available'){
    // They just saw the sale. A different line can still surprise them.
    const peers=items.filter(id=>id!==till);
    const item=peers.find(id=>ctx.econ.goods?.[id]?.cat===ctx.econ.goods?.[till]?.cat)||peers[0];
    return {place,item};
  }
  const item=items.find(id=>id===a.item||id===till)||
    items.find(id=>a.text.toLowerCase().includes(label(ctx,id)))||
    (items.includes('bread')?'bread':items[0]);
  return {place,item};
}
const label=(ctx,item)=>(ctx.econ.goods?.[item]?.name||item.replaceAll('_',' ')).toLowerCase();
export function checkQuestion(ctx,n,a,place,item){
  if(a.topic==='weather'&&!n.inside)return 'What is the weather like out here now?';
  if(a.kind==='street'&&visible(ctx,n,ctx.town?.T?.districts?.plots?.get(a.place),9))
    return 'Has anything changed on the street?';
  if(!inquiryPlace(ctx,place))return;
  if(shop(ctx,place))return item?'How much for '+label(ctx,item)+' at '+ctx.econ.shops[place].title+' today?':
    a.kind==='stock'?undefined:'Is '+ctx.econ.shops[place].title+' open?';
  if(stop(ctx,place))return 'Is there a service at the stop now?';
  if(fields.has(ctx.town?.rural?.type?.(place)))return 'How does the crop look now?';
  if(a.topic==='election'&&place==='townhall')return 'What does the election notice say?';
  if(a.topic==='project')return 'What is scheduled here today?';
}

function browse(ctx,n,place,item){
  const {econ:E}=ctx, title=E.shops[place].title,topic='shop';
  if(!open(ctx,place)||ctx.npcs?.fireClosed?.(place)){
    return {topic,version:'closed',text:title+' was closed when I checked.'};
  }
  if(!n.inside||!item||ctx.staffing?.isDesk?.(place)&&!ctx.staffing.present(place).length)
    return {topic,version:'open',text:title+' was open when I passed.'};
  const price=E.price?.(place,item),amount=E.stock?.(place,item);
  if(!(price>0&&Number.isFinite(price)&&Number.isFinite(amount)&&amount>=0))return;
  const available=amount>=1;
  const previous=ctx.minds.knowledge.list(n.id,{topic}).filter(b=>b.mode==='seen'&&b.kind==='inspection'&&
    !b.corrected&&!b.doubted&&!b.conflict&&b.item===item&&b.price>0&&
    b.t<ctx.time.worldSeconds&&ctx.time.worldSeconds-b.t<=7*86400).sort((a,b)=>b.t-a.t)[0];
  const text=title+' listed '+label(ctx,item)+' at £'+price.toFixed(2)+
    (available?' and had some in stock.':' but had sold out.');
  const reason=previous?'My previous check at '+(E.shops[previous.place]?.title||'another shop')+
    ' on day '+previous.day+' was £'+previous.price.toFixed(2)+'.':'I checked the shelf and price label.';
  return {topic,item,price,available,previousPrice:previous?.price,version:available?'available':'soldout',text,reason};
}

export function look(ctx,n,a){
  const {place,item}=subject(ctx,a,n),t=ctx.time;
  if(a.topic==='weather'&&!n.inside&&visible(ctx,n,n.position,1)){
    const weather=ctx.world?.weatherState?.kind||ctx.world?.weather;
    const text={clear:'The sky was clear.',rain:'It was raining.',fog:'There was fog.',storm:'There was a storm.'}[weather];
    if(text)return {version:weather,topic:'weather',text};
  }
  if(a.kind==='street'){
    const S=ctx.town?.T?.streets;
    if(!S||n.inside)return;
    const removed=S.s.cleared?.find(m=>m.id===a.event);
    const item=removed||S.s.items.find(m=>m.id===a.event);
    if(!item||!visible(ctx,n,S.T.districts.plots.get(item.home),9))return;
    noticeStreet(S,item,!!removed,[n]);
    return ctx.minds.knowledge.list(n.id,{event:a.event}).find(m=>m.mode==='seen'&&!m.corrected&&m.t===t.worldSeconds);
  }
  if(!present(ctx,n,place))return;
  if(shop(ctx,place))return {place,...browse(ctx,n,place,item)};
  const st=stop(ctx,place);
  if(st){
    if(st.tram&&!ctx.life?.train)return;
    const here=st.tram?ctx.life.train.at?.id===place:ctx.life?.bus?.atStop?.(place);
    if(here==null)return;
    const vehicle=st.tram?'tram':'number 7';
    return {place,topic:st.tram?'tram':'bus',version:here?'arrived':'empty',
      text:(here?'The '+vehicle+' was':'There was no '+vehicle)+' at '+st.name+' when I looked.'};
  }
  const R=ctx.town?.rural;
  if(!n.inside&&fields.has(R?.type?.(place))){
    const phase=R.phase(place),crop=['bare','newly planted','growing','ripe'][phase];
    if(crop)return {place,topic:'farming',version:'crop'+phase,text:'The field at '+R.name(place)+' looked '+crop+'.'};
  }
  if(a.topic==='election'&&place==='townhall'&&n.inside){
    const e=ctx.town.election?.current();
    if(['nominations','campaign','polling'].includes(e?.phase)&&Number.isInteger(e.pollDay))
      return {topic:'election',place,version:e.phase,text:'The election notice listed polling day as day '+e.pollDay+'.'};
  }
  if(a.topic==='project'){
    const p=ctx.town.projects?.current();
    if(p?.venue===place&&p.stage==='day'&&t.worldSeconds>=p.startsAt&&t.worldSeconds<p.endsAt&&
      (n.inside||p.outdoor))return {place,topic:'project',version:'scheduled',text:p.title+' was scheduled at '+p.venueName+'.'};
  }
}
