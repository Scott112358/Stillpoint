import { livestock } from './husbandry.js';
import { recipes, options, reason, condition } from './production.js';
import { describe } from './fleet.js';
import { waiting } from './consignments.js';
import { demand } from './work.js';
import { label } from './orders.js';
import { money } from '../town/util.js';

const names={hen:'Hen',cow:'Cow',sheep:'Sheep',van:'Delivery van',tractor:'Field tractor',
  implement:'Tractor implement',parked:'Farm tractor',cutter:'Forestry machine'};
const jobs={
  hen:['eggs','coop_feed'],cow:['milk','pasture_feed','dairy_milk','dairy_feed'],
  sheep:['wool','sheep_wool','pasture_feed','sheep_feed'],
  parked:['sow','harvest','tools','repair']
};
function visible(R,b){
  const p=R.ctx.player?.position;
  return b&&p&&!R.ctx.observer?.active&&Math.hypot(p.x-b.x,p.z-b.z)<(b.animal?2.6:3.8);
}
const stock=(R,site,item)=>R.stock(site,item)+' × '+label(item);
const wage=id=>id==='repair'?6:4;
function canWork(R,site,id){
  const s=R.s,h=R.U.hour();
  return !R.ctx.time.paused&&s.started&&!s.player&&!(s.tasks[site]?.until>R.U.now())&&
    h>=6&&h<21&&R.balance(site)>=wage(id)&&options(R,site).includes(id)&&demand(R,site,id);
}
const slip=(R,x)=>x.qty+' × '+label(x.item)+' · '+R.name(x.from)+' → '+R.name(x.to);
async function inspect(R,key){
  const {ctx,s,U}=R,b=R.yard.get(key);
  if(!visible(R,b)||!ctx.ui?.showChoice)return;
  const {kind,site}=b,text=[R.name(site)],choices=[];
  const v=R.fleet?.find(v=>v.id===b.vehicle);
  const title=['timber','planks'].includes(b.cargo)?'Timber lorry':names[kind];
  if(v){
    text.push(describe(R,v));
    if(v.driver)text.push('Driver · '+U.name(v.driver));
    for(const x of s.loads.filter(x=>x.van===v.id&&!x.done&&!x.failed))text.push(slip(R,x)+' · '+money(x.price));
    text.push('Condition '+Math.floor(v.condition)+'%');
    if(v.kind==='van'&&v.mode==='parked'){
      const loads=s.loads.filter(waiting);
      text.push(loads.length?'Flag a consignment for the next available driver. Payment waits until delivery.':
        'No local collections waiting. Keys stay with the duty driver.');
      if(!ctx.time.paused)for(const x of loads.slice(0,8))
        choices.push({label:slip(R,x),hint:x.priorityUntil>U.now()?'Already flagged':'Request early collection',value:'priority/'+x.id});
    }
    if(v.kind==='tractor'&&v.mode==='parked'){
      text.push('Keys stay with the crew. Request a willing driver for the next available field job.');
      for(const id of ['farm','allotments']){
        text.push(R.name(id)+' · '+['bare','seedlings','growing','ripe'][R.phase(id)]);
        const op=options(R,id).find(o=>/sow|harvest/.test(o));
        if(op&&canWork(R,id,op))choices.push({label:R.name(id)+' · '+recipes[op].label,
          hint:'Post to the tractor board for six hours',value:'tractor/'+id+'/'+op});
      }
    }
  }else if(kind==='cutter'){
    text.push(U.name(b.worker)+' · '+(R.forestWork(site)?.job==='fell'?'Felling and stacking':'Planting a replacement'));
    text.push(stock(R,site,'timber')+' · '+stock(R,site,'seed'));
  }else{
    const herd=livestock(R,site);
    if(herd){
      text.push(herd.animals+' · Welfare '+herd.welfare+'% · '+(herd.due?'Care due':'Fed and checked'));
      const actor=ctx.animals?.get(key),care=ctx.animalCare;
      if(actor&&care){
        const r=care.info(actor);
        text.push('This '+kind+' is '+r.feeling+'.'+(r.last?' Last encounter · '+r.last+'.':''));
        for(const action of care.actions(actor))
          choices.push({label:action.label,value:'animal/'+action.key,hint:'Personal care, separate from the farm shift'});
      }
      if(herd.carer)text.push('Last tended by '+U.name(herd.carer));
      text.push(stock(R,site,'wheat')+' · '+stock(R,site,kind==='cow'?'milk':kind==='hen'?'eggs':'wool'));
    }else text.push('Equipment '+condition(R,site)+'% · '+stock(R,site,site==='garage'?'parts':'seed'));
    const task=s.tasks[site];
    if(task?.until>U.now())text.push(U.name(task.id)+' · '+task.label);
    else if(U.hour()<6||U.hour()>=21)text.push('Paid shifts start from 06:00 to 21:00.');
    else for(const id of jobs[kind]||[]){
      if(id!=='repair'&&recipes[id].type!==R.type(site))continue;
      const why=reason(R,site,id);
      if(canWork(R,site,id))choices.push({label:recipes[id].label+' · '+money(wage(id)),
        value:'shift/'+id,hint:'Stay nearby for 30 game minutes'});
      else if(id!=='repair')text.push(recipes[id].label+' · '+(why||'No shift available'));
    }
  }
  choices.push({label:'Leave',value:null});
  const result=await ctx.ui.showChoice({title,text:text.join('\n'),options:choices,cancelable:true});
  if(!result||s!==R.s||ctx.time.paused||!choices.some(o=>o.value===result))return;
  const current=R.yard.get(key);
  if(!visible(R,current)||current.kind!==kind)return;
  const [act,id,op]=result.split('/');
  if(act==='animal'){
    const a=ctx.animals?.get(key);
    return ctx.animalCare?.actions(a).find(o=>o.key===id)?.run();
  }
  if(act==='tractor'){
    if(v.mode!=='parked'||!canWork(R,id,op))return U.toast('The field job has changed.');
    s.transport.fieldRequest={site:id,op,until:U.now()+6*3600};
    return U.toast('Driver requested at the barn for '+R.name(id)+'.');
  }
  if(act==='priority'){
    const load=s.loads.find(x=>x.id===+id);
    if(v.mode!=='parked'||!load||!waiting(load))return U.toast('That round has already changed.');
    load.priorityUntil=U.now()+6*3600;
    U.toast('Early collection requested for '+R.name(load.to)+'.');
    return;
  }
  if(!canWork(R,site,id))return U.toast('That shift is no longer available.');
  const {x,z}=ctx.player.position;
  s.player={site,id,start:U.now(),yard:key,x,z};
  s.tasks[site]={id:'player',label:recipes[id].label,until:U.now()+2450,job:id,start:U.now()};
  U.toast('Stay within four metres for 30 game minutes. Walk away to cancel.','info');
}
export function yardActions(R,b){
  const acts=[{key:'E',label:b.animal?'Check '+b.kind+' and offer care':
    b.kind==='van'?'Inspect delivery round':'Inspect '+names[b.kind].toLowerCase(),run:()=>inspect(R,b.id)}];
  if(b.animal&&R.ctx.animalCare){
    const actor=R.ctx.animals?.get(b.id);
    if(actor)acts.push(...R.ctx.animalCare.actions(actor).filter(x=>x.key!=='E'));
  }
  return acts;
}
