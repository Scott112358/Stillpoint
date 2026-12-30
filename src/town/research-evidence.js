import { villageText } from '../core/village-name.js';
import { country } from '../core/countryside.js';
import { playgroundBird } from '../core/songbird.js';
import { alert } from '../minds/inquiry-site.js';
import { open } from './agency-commerce.js';
import { insideResearch, readResearch, publishResearch, publication, canRead, canPublish } from '../library/research.js';
import { near, visible, outside, indoors, sight, wildlife, checkRegister, habitatRisk } from './research-wildlife.js';
export { readResearch, publishResearch, canRead, canPublish, habitatRisk };
export { researchTitle } from './research-subject.js';

const publicSky=['park','pier','promenade','marina','square'];
const landmarks=['townhall','library','church','station'];
const direction=side=>({N:'north',S:'south',E:'east',W:'west'})[side];
function roomDetails(ctx,n,place){
  const spots=ctx.world.interiors?.[place]?.spots||[];
  const views=spots.filter(a=>['seat','counter'].includes(a.kind)&&near(n,a,9)&&
    ctx.awareness?.sense?.(n,{position:a,inside:true,at:place},{sight:9,detail:9})==='seen');
  const seats=views.filter(a=>a.kind==='seat'),counter=views.find(a=>a.kind==='counter');
  const details=[];
  if(seats.length>=2){
    const [a,b]=seats,span=Math.hypot(a.x-b.x,a.z-b.z);
    details.push(['spacing','I marked two visible seats on the plan, about '+span.toFixed(1)+' metres apart.']);
  }
  if(counter&&seats.length){
    const d=Math.hypot(counter.x-seats[0].x,counter.z-seats[0].z);
    details.push(['counter','A seat and a counter were about '+d.toFixed(1)+' metres apart in a straight line.']);
  }
  if(seats.length){
    const facing=seats[0].rotY;
    if(Number.isFinite(facing)){
      const side=['south','east','north','west'][(Math.round(facing*2/Math.PI)%4+4)%4];
      details.push(['seating','I drew a seat facing roughly '+side+' in the room.']);
    }
  }
  return details;
}
function architecture(ctx,n,projects){
  for(const place of landmarks){
    const p=ctx.layout?.place?.(place);
    if(!p?.entrance||!direction(p.side))continue;
    const inside=indoors(ctx,n,place);
    if(!inside&&!visible(ctx,n,p.entrance,11))continue;
    const width=['N','S'].includes(p.side)?p.w:p.d;
    if(!Number.isFinite(width))continue;
    const known=projects.find(s=>s.id==='front/'+place);
    const choices=inside?[['interior','From inside I traced the entrance on the '+direction(p.side)+' wall.'],
      ...(known?roomDetails(ctx,n,place):[])]:
      [['frontage','I estimated a street frontage of about '+Math.round(width)+' metres facing '+direction(p.side)+'.']];
    const detail=choices.find(([v])=>!known||known.origin?.version!==v&&!known.notes.some(a=>a.version===v));
    if(!detail)continue;
    const [version,view]=detail;
    return sight(ctx,'architecture','front/'+place,'Sketching the entrance to '+p.name,place,
      p.name+' · '+view,{version});
  }
}

function sky(ctx,n){
  const w=ctx.world,place=publicSky.find(id=>id===n.at&&near(n,ctx.layout?.place?.(id)?.center,40));
  if(!place||w?.weather!=='clear')return;
  const moon=w.sunElevation<0,dir=moon?w.moonDir:w.sunDir;
  if(!(dir?.y>.06&&dir.y<=1))return;
  // Check the view in the observed direction, not just the clock.
  const sightline={x:n.position.x+dir.x*7,z:n.position.z+dir.z*7,y:n.position.y};
  if(!visible(ctx,n,sightline,8))return;
  const body=moon?'moon':'sun',degrees=Math.round(Math.asin(dir.y)*180/Math.PI);
  const where=villageText(ctx.layout.place(place).name);
  return sight(ctx,'astronomy','sky/'+place,'Sun and moon heights from '+where,place,
    'In clear skies at '+where+' I put the '+body+' about '+degrees+'° above the horizon.',
    {version:body,degrees});
}

function machines(ctx,n){
  const v=ctx.town?.rural?.vehicles?.().find(v=>['tractor','van'].includes(v.kind)&&visible(ctx,n,v,11));
  if(!v)return;
  const place=v.kind==='tractor'?'barn':'depot';
  const state=v.moving?'moving':v.handling==='load'?'being loaded':v.handling==='unload'?'being unloaded':'stationary';
  const site=Object.values(country).find(p=>near(n,p,12));
  const where=site?' near '+site.name:' on the road';
  return sight(ctx,'machinery','machine/'+place,'The '+v.kind+'s of '+country[place].name,place,
    'I saw a '+v.kind+' '+state+where+'.',{version:state});
}

function prices(ctx,n,s){
  const place=n.at,E=ctx.econ,shop=E?.shops?.[place];
  if(!shop?.player||!['bakery','cornershop','supermarket','market','cafe'].includes(place)||
     !indoors(ctx,n,place)||!open(ctx,place)||ctx.npcs.fireClosed?.(place))return;
  // Follow their own recent transaction, never a random line of another
  // business's accounts. On a return visit compare that very same product.
  const seen=s?null:ctx.minds?.knowledge?.list(n.id,{topic:'shop'})?.find(a=>
    a.mode==='seen'&&a.source==='self'&&a.place===place&&['stock','inspection'].includes(a.kind)&&!a.partial&&!a.private&&
    !a.corrected&&!a.doubted&&a.t<=ctx.time.worldSeconds&&ctx.time.worldSeconds-a.t<3600);
  const item=s?.origin?.item||seen?.item||seen?.event.split(':')[2];
  if(!item||!shop.items.some(row=>row[0]===item)||E.goods?.[item]?.npc)return;
  const price=E.price?.(place,item),label=E.goods?.[item]?.name;
  if(!label||!Number.isFinite(price)||price<=0)return;
  const old=s?.origin?.price;
  const delta=old>0?(old===price?' It matched my first visit.':' My first reading was £'+old.toFixed(2)+'.'):'';
  return sight(ctx,'economics','prices/'+place+'/'+item,label+' prices at '+shop.title,place,
    'At '+shop.title+' the label for '+label.toLowerCase()+' read £'+price.toFixed(2)+'.'+delta,
    {version:'price',price,item,lead:seen?.event});
}

function politics(ctx,n){
  if(!indoors(ctx,n,'townhall'))return;
  const e=ctx.town.election?.current?.();
  const phase={nominations:'Nominations were open',campaign:'Campaigning was under way',polling:'Polls were open',result:'The result was posted'}[e?.phase];
  if(!phase||!Number.isInteger(e.pollDay))return;
  return sight(ctx,'politics','poll/townhall','The mayoral poll at the Village Hall','townhall',
    phase+'. The election notice gave day '+e.pollDay+' as polling day.',{version:e.phase});
}

function history(ctx,n){
  if(!insideResearch(ctx,n))return;
  const book=ctx.library?.get?.('ref_story_seats');
  if(!book?.permanent||!ctx.library.loans.canRead(n.id,book.id))return;
  // The catalogue is a source of questions, never a substitute for reading.
  const count=book.reads;
  if(!Number.isInteger(count))return;
  return sight(ctx,'history','archive/library','Who reads the village history shelf?','library',
    'The catalogue listed '+count+' readers for “'+book.title+'”.',{version:'catalogue',count});
}
function field(ctx,n,projects,s){
  if(n.at==='school'&&n.settled&&n.spot?.tag==='playground'&&n.goalBlock?.act==='lunch'){
    const b=playgroundBird(ctx);
    // The routine marks the yard as inside school. Preserve that label on
    // both ends of the sight line and separately check the outdoor footprint.
    const outdoor=p=>!ctx.world.isIndoors?.(p.x,p.z,p.y);
    if(b&&outdoor(n.position)&&outdoor(b.position)&&near(n,b.position,7)&&
      ctx.awareness?.sense?.(n,{position:b.position,inside:n.inside,at:'school'},{sight:7,detail:7})==='seen')
      return [sight(ctx,'birds','songbird/school','The robin in the playground','school',
        'I watched a robin foraging in the playground at lunchtime.',{animal:'songbird/school',version:b.mode})];
    return [];
  }
  if(outside(ctx,n))return [...wildlife(ctx,n),machines(ctx,n),architecture(ctx,n,projects),sky(ctx,n)].filter(Boolean);
  return [prices(ctx,n,s),politics(ctx,n),history(ctx,n),architecture(ctx,n,projects)].filter(Boolean);
}
function awake(ctx,n){
  if(!n||ctx.justice?.isHeld?.(n.id))return false;
  if(n.age>=16)return alert(ctx,n);
  const t=ctx.time;
  return n.age>=5&&ctx.npcs?.get?.(n.id)===n&&!t.paused&&!t.hold&&!ctx.catchingUp&&
    !n.despawned&&!n.departed&&!n.hidden&&!n.extHidden&&!n.carried&&!n.driving&&!n.onBus&&
    !n.life?.dead&&!n.life?.hospital&&!n.life?.collapsed&&!n.life?.holiday?.away&&
    !n.talkingToPlayer&&!n.chatWith&&!n.onPhone&&n.animMode!=='sleep'&&
    Number.isFinite(n.position?.x)&&Number.isFinite(n.position.z)&&
    !n.plan?.some(p=>p.kind==='sleep'&&p.s<=t.hour&&t.hour<p.e);
}
const untimed=text=>text?.replace(/^\d\d:\d\d · /,'');
function novel(s,note,ctx){
  if(s&&note?.mode==='seen'&&!['wildlife','birds','astronomy','economics'].includes(s.topic)&&
    [s.origin,...s.notes].some(a=>a?.mode==='seen'&&untimed(a.text)===untimed(note.text)))return false;
  return !!note&&(note.mode!=='seen'||!s||s.fieldDay!==ctx.time.day||typeof note.threat==='boolean')&&
    !s?.notes?.some(a=>a.event===note.event)&&s?.origin?.event!==note.event;
}
export function discover(ctx,n,subjects=[]){
  if(!awake(ctx,n))return [];
  const out=[];
  for(const s of subjects){
    const note=publication(ctx,n,s)||(outside(ctx,n)&&checkRegister(ctx,n,s));
    if(note&&novel(s,note,ctx))out.push({id:s.id,topic:s.topic,title:s.title,place:s.place,note});
  }
  for(const f of field(ctx,n,subjects)){
    if(!out.some(r=>r.id===f.id)&&novel(subjects.find(s=>s.id===f.id),f.note,ctx))out.push(f);
  }
  return out;
}
export function observe(ctx,n,s){
  if(n.age<18||!awake(ctx,n)||n.at!==s.place||!n.settled)return;
  const note=(outside(ctx,n)&&checkRegister(ctx,n,s))||
    field(ctx,n,[s],s).find(f=>f.id===s.id&&f.topic===s.topic&&f.place===s.place)?.note;
  if(novel(s,note,ctx))return note;
}
export function destination(ctx,n,s,action){
  if(['study','publish'].includes(action))return 'library';
  if(s.place!=='school')return s.place;
}
