import {villageText} from '../core/village-name.js';
import {stoneLabel,serviceHour,standingPlace} from '../generations/remembrance.js';
import {drawParish} from '../pixel/art/parish.js';

const option=(label,value,hint)=>({label,value,hint});
const leave=option('Step away',null);
const row=m=>stoneLabel(m.stone)+' · Day '+m.day;
const live=(S,m,time)=>S.candles.some((expiry,i)=>expiry>time.worldSeconds&&S.votiveEntries?.[i]===m.entry);
const serviceNow=(m,time)=>m.buried===time.day&&time.hour>=serviceHour&&time.hour<serviceHour+1;

export function inscription(m,S,time){
  const lines=['In loving memory · Aged '+m.age+' · Died on day '+m.day];
  if(m.job&&m.job!=='retired')lines.push('In the village · '+m.job);
  if(m.circle?.length)lines.push('Family and friends · '+m.circle.slice(0,4).map(c=>c.name).join(', '));
  lines.push(m.buried?'Laid to rest on day '+m.buried+' · '+stoneLabel(m.stone):
    'Burial at '+stoneLabel(m.stone)+' on day '+(m.day+1)+' at 14:00.');
  if(serviceNow(m,time))lines.push('The graveside service continues until 15:00.');
  if(m.visits?.length){
    const v=m.visits[0];
    lines.push(v.name+(v.service?' came to the service':' visited')+' on day '+v.day+'.');
  }
  if(m.flowers>time.day)lines.push(m.flowers===time.day+1?'The petals are fading.':'Wildflowers lie against the stone.');
  if(live(S,m,time))lines.push('A candle burns for '+m.name+' in the church.');
  else if(m.candleDay)lines.push('You lit a candle on day '+m.candleDay+'.');
  if(m.playerDay)lines.push('You stood here in remembrance on day '+m.playerDay+'.');
  return lines.join('\n');
}

export function candleSlot(candles,now){
  for(let i=0;i<12;i++)if(!(candles[i]>now))return i;
  return -1;
}

export function installParish(A){
  const {ctx,state:S}=A;
  const church=ctx.world?.interiors?.church;
  const book=()=>ctx.generations?.remembrance;
  const choose=(title,text,options)=>ctx.ui.showChoice({title,text,options,cancelable:true});
  const note=text=>{ctx.ui.addNote?.(text,'activity');A.say(text,4,'good')};
  const entries=()=>ctx.generations?.s.memorial||[];
  const valid=m=>book()?.records.get(m.entry)===m;
  const navigate=(pos,name)=>{
    ctx.ui.setWaypoint?.({x:pos.x,z:pos.z,name,id:'parish'});
    A.say(name+' · Marked on your map.',3);
  };
  function remember(m,action){
    if(!valid(m))return;
    const stone=book().stones[m.stone],p=A.pl().position;
    if(Math.hypot(p.x-stone.x,p.z-stone.z)>2)return;
    const flowers=action==='flowers',service=serviceNow(m,ctx.time);
    A.run.start({id:flowers?'wildflowers':'remember',pose:flowers?'reach':null,dur:flowers?1.6:3,
      spot:{x:p.x,z:p.z,face:Math.atan2(stone.x-p.x,stone.z-p.z)},bar:flowers?'Laying wildflowers':service?'In memory of '+m.name:'A moment of silence',
      onEnd(_,reason){
        if(reason!=='done'||!valid(m))return;
        book().honour(m,action);
        note((flowers?'You laid a sprig of wildflowers for ':service?'You joined the graveside service for ':'You stood in silence for ')+m.name+' at St Brendan’s.');
      }});
  }
  async function namePage(list,title,description){
    let start=0;
    while(list.length){
      const options=list.slice(start,start+5).map(m=>option(m.name,m,row(m)));
      if(start+5<list.length)options.push(option('Older entries','more'));
      if(start>0)options.push(option('Newer entries','back'));
      const pick=await choose(title,description,[...options,leave]);
      if(pick==='more')start+=5;
      else if(pick==='back')start-=5;
      else return pick;
    }
  }
  async function register(){
    const m=await namePage(entries(),'St Brendan’s · Parish register','The newest entries are at the front. Shared stones carry every name.');
    if(!m||!valid(m))return;
    const go=await choose(m.name,inscription(m,S,ctx.time),[option('Mark '+stoneLabel(m.stone)+' on my map',true),leave]);
    if(go&&valid(m)){
      const s=book().stones[m.stone];
      navigate(standingPlace(ctx.world,s)||s,m.name+' · '+stoneLabel(m.stone));
    }
  }
  async function read(index){
    const names=book()?.plots[index]||[],place=stoneLabel(index);
    if(!names.length){
      const words=['Salt has softened the lettering. A small cross still catches the light.',
        'Lichen fills the last few letters. The name has weathered away.',
        'Under the moss you can just make out a line cut across the stone.'];
      const pick=await choose('St Brendan’s · '+place,words[index%3]+'\n'+
        (entries().length?'The parish register lists the recent burials.':'There are no recent entries in the parish register.'),
        entries().length?[option('Open the parish register','book'),leave]:[leave]);
      if(pick==='book')return register();
      return;
    }
    const m=names.length===1?names[0]:await namePage(names,place,'The names share a single stone.');
    if(!m||!valid(m))return;
    const options=[];
    if(m.buried&&!(m.flowers>ctx.time.day+1))options.push(option('Lay wildflowers','flowers','A free sprig from the churchyard'));
    if(m.buried&&m.playerDay!==ctx.time.day)options.push(option(serviceNow(m,ctx.time)?'Join the graveside silence':'Stand in silence','remember'));
    if(!live(S,m,ctx.time))options.push(option('Find the candle stand','candle','Inside St Brendan’s'));
    options.push(option('Open the parish register','book'),leave);
    const action=await choose(m.name,inscription(m,S,ctx.time),options);
    if(!valid(m))return;
    if(action==='book')return register();
    if(action==='candle'){
      S.votiveChoice=m.entry;
      navigate(A.spots.church.candles,'Light a candle for '+m.name);
    }else if(action)remember(m,action);
  }
  async function memorial(){
    const opts=[option('Stand in silence','still')];
    if(entries().length)opts.push(option('Read the parish register','book','Recent burials at St Brendan’s'));
    opts.push(option('Find St Brendan’s','church'),leave);
    const pick=await choose('Clock Square · The war memorial',
      villageText('In remembrance of the people of Merrowby lost in wartime.\n\nFor those who sailed from this harbour and never came home. For those who kept watch on the shore.\n\nAt the foot of the stone, a wreath of red poppies.'),opts);
    if(pick==='church')navigate(church.door,'St Brendan’s churchyard');
    if(pick==='book')return register();
    if(pick==='still'){
      A.run.start({id:'silence',dur:ctx.time.paused?3:60/Math.max(1,ctx.time.timeScale),bar:'In remembrance',
        onEnd(_,reason){if(reason==='done')note('You kept a quiet moment beside the wreath in Clock Square.')}});
    }
  }
  const monument=ctx.world?.landmarks?.memorial;
  if(monument)A.reg({id:'act_memorial',pos:monument,radius:4,height:2,priority:2,
    acts:()=>[{key:'E',label:'Read the war memorial',run:memorial}]});
  for(const [i,pos] of (church?.graves||[]).entries()){
    A.reg({id:'act_grave_'+i,pos,radius:1.75,priority:1,height:pos.height,
      when:()=>!ctx.world.playerIndoors,
      acts:()=>{
        const m=book()?.plots[i]?.[0],service=m&&serviceNow(m,ctx.time);
        const label=service?'Join the remembrance':m?'Read '+m.name+'’s stone':'Read headstone · '+stoneLabel(i);
        return [{key:'E',label,run:()=>read(i)}];
      }});
  }
  if(church?.graves){
    A.onUpdate(()=>{if(book())drawParish(ctx,book())});
    let tolled;
    ctx.bus.on?.('generations:burial',({day,name,stone})=>{
      const p=A.pl()?.position,at=church.graves[stone];
      if(!at||!p||day!==ctx.time.day||ctx.time.hour>=15||ctx.time.paused||tolled===day)return;
      if(Math.hypot(p.x-at.x,p.z-at.z)>34)return;
      tolled=day;A.snd.bell(.42);
      A.say('St Brendan’s tolls for '+name+' · '+stoneLabel(stone)+' until 15:00.',5);
    });
  }
  return {
    register,read,memorial,
    candleChoice(){
      const m=book()?.records.get(S.votiveChoice);
      return !entries().length?[]:[option(m?'In memory of '+m.name:'In memory of a resident','memorial','Choose from the parish register')];
    },
    async chooseName(){
      const names=entries().slice(),m=book()?.records.get(S.votiveChoice);
      if(m)names.unshift(...names.splice(names.indexOf(m),1));
      const pick=await namePage(names,'A candle of remembrance','Whose name would you like to leave by the flame?');
      if(pick&&valid(pick))return pick;
    },
    dedicate(m,i){
      (S.votiveEntries??=[])[i]=m?.entry??null;
      if(!m||!valid(m))return;
      delete S.votiveChoice;
      book().honour(m,'candle');
    },
    burning(){
      return (S.votiveEntries||[]).map((id,i)=>S.candles[i]>ctx.time.worldSeconds&&book()?.records.get(id)?.name).filter(Boolean);
    }
  };
}
