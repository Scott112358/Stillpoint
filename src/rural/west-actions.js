import { westDoors, nearWest } from '../core/west-rooms.js';
import { bales, fields, hives } from '../core/countryside.js';
import { buildShift, canWork } from './development.js';
import { canPut, put, recipes, reason } from './production.js';
import { label } from './orders.js';
import { waiting } from './consignments.js';
import { money } from '../town/util.js';

const actions={workshop:'Saw timber and make furniture',joinery:'Make boards and furniture',garage:'Assemble tools',
  mill:'Mill grain into flour',salvage:'Recover parts and paper',depot:'Dispatch deliveries',
  greenhouse:'Inspect glasshouse beds',farm:'Tend crops',weavery:'Weave cloth',bakery:'Bake goods',dairy:'Process milk',
  barn:'Sort seed and check the tractor',woodland:'Coppice timber',apiary:'Tend hives and make candles',
  allotments:'Check fruit and vegetables',pasture:'Tend livestock',coop:'Feed hens and collect eggs'};

// Equipment wins the normal prompt. Keep the worker within talking reach
// using the same distance and availability checks as a direct conversation.
export function shiftActions(R,site,label,run){
  const {ctx}=R;
  if(ctx.time.paused)return [];
  const actions=[{key:'E',label,run}],n=R.workerAt(site);
  const q=n&&ctx.rooms?.visible?.(n),p=ctx.player.position;
  if(!q)return actions;
  const item=ctx.interact.items?.get('npc:'+n.id);
  if(!item||Math.hypot(q.x-p.x,q.z-p.z)>item.radius)return actions;
  const talk=item.actions(ctx).find(a=>a.talk);
  if(talk)actions.push({key:'F',label:talk.label,run:talk.run});
  return actions;
}

export function westPrompts(R,counter){
  const {ctx}=R;
  // A single moving prompt for the indoor stations and a second one for
  // field rows and yard objects. No per-crop registration or saved handles.
  function register(id,find,priority){
    let target;
    ctx.interact.register({id,kind:'task',radius:3.8,height:1.15,priority,
      getPosition:o=>{
        const p=ctx.player?.position;
        target=p&&find(p);
        return target?o.set(target.x,.2,target.z):o.set(0,-100,0);
      },actions:()=>{
        const t=target;
        return t?shiftActions(R,t.site,t.label,()=>counter(R,t.site)):[];
      }});
  }
  const rooms=Object.values(westDoors).filter(p=>p.id!=='farmshop');
  register('west_bench',p=>{
    for(const room of rooms){
      const {id:site,bounds:b}=room;
      if(p.x<=b.minX||p.x>=b.maxX||p.z<=b.minZ||p.z>=b.maxZ)continue;
      const type=room.dynamic?R.type(site):site;
      if(!type)continue;
      // The room itself is the work area. Facing the back wall must not
      // hide the prompt once the player has passed the machine.
      return {site,x:p.x,z:p.z,
        label:actions[type]||'Use equipment'};
    }
  },3);
  register('west_yard',p=>{
    if(p.x> -189)return;
    for(const {x0,x1,z0,z1,crop} of fields){
      if(!crop||p.x<x0||p.x>x1||p.z<z0||p.z>z1)continue;
      const site=crop==='veg'?'allotments':'farm';
      return {site,x:p.x,z:p.z,label:'Inspect '+crop+' · '+['bare soil','seedlings','growing','ripe'][R.phase(site)]};
    }
    for(const [x,z] of hives)if(Math.hypot(p.x-x,p.z-z)<3.3)return {site:'apiary',x,z,label:actions.apiary};
    for(const [x,z] of bales)if(Math.hypot(p.x-x,p.z-z)<3.3)return {site:'barn',x,z,label:'Inspect bales and farm stores'};
    if(nearWest(R,'woodland',p))return {site:'woodland',x:p.x,z:p.z,label:'Inspect the coppice and cut timber'};
  },1.7);
}

function seedReady(R){
  return R.stock('farm','wheat')>=2&&R.stock('farm','seed')<2&&canPut(R,'farm','seed',1)&&R.balance('farm')>=4;
}
export function siteOrders(R,site,choices){
  const {s,U}=R,lines=[],type=R.type(site),p=s.plots[site];
  if(type&&site!=='farmshop'&&site!=='depot'){
    const items=new Set((s.production.batches[site]||[]).map(b=>b.item));
    const live=[...items].filter(k=>R.stock(site,k)).map(k=>R.stock(site,k)+' × '+label(k));
    lines.push(live.length?'In store · '+live.join(', '):'Stores empty');
    if(['farm','allotments','greenhouse'].includes(type))lines.push('Beds · '+['Bare','Seedlings','Growing','Ripe'][R.phase(site)]);
    for(const [id,job] of Object.entries(recipes)){
      if(job.type!==type)continue;
      const why=reason(R,site,id);
      if(why)lines.push(job.label+' · '+why);
    }
  }
  if(site==='barn'){
    lines.push(R.stock('farm','wheat')+' wheat · '+R.stock('farm','seed')+' seed packs at Mill Fields.');
    if(!seedReady(R))lines.push('Seed sorting needs two wheat and fewer than two packs in store.');
  }
  if(p?.stage==='building')lines.push(Object.entries(p.materials).map(([k,v])=>label(k)+' '+R.stock(site,k)+'/'+v).join(' · '));
  const free=!s.player&&!(s.tasks[site]?.until>U.now())&&U.hour()>=6&&U.hour()<21;
  if(free&&canWork(R,p))choices.push({label:'Build on this plot · £8',hint:'Stay for 30 game minutes',value:'special/build'});
  if(free&&site==='barn'&&seedReady(R))choices.push({label:'Sort seed grain · £4',hint:'Two wheat into one seed pack · 30 game minutes',value:'special/seed'});
  const loads=s.loads.filter(x=>site==='depot'||x.to===site||x.from===site);
  for(const x of loads.filter(waiting).slice(0,5)){
    choices.push({label:x.qty+' × '+label(x.item)+' to '+R.name(x.to),value:'priority/'+x.id,
      hint:x.priorityUntil>U.now()?'Early collection requested':'Ask for early van collection'});
  }
  const due=loads.filter(x=>!x.done&&!x.failed&&!waiting(x)).slice(0,3);
  for(const x of due)lines.push((x.van?'On the road':'Incoming')+' · '+x.qty+' × '+label(x.item)+' to '+R.name(x.to));
  if(!free) return lines;
  if(site==='depot'&&!loads.some(waiting))lines.push('No collections waiting for a driver.');
  return lines;
}
export function requestRound(R,site,id){
  const load=R.s.loads.find(x=>x.id===Number(id)&&(site==='depot'||x.to===site||x.from===site));
  if(!load||!waiting(load))return R.U.toast('The collection has already changed.');
  load.priorityUntil=R.U.now()+6*3600;
  R.U.toast('Early collection requested for '+R.name(load.to)+'.');
}

export function beginExtra(R,site,id){
  const {s,U}=R,now=U.now();
  if(s.player||s.tasks[site]?.until>now||U.hour()<6||U.hour()>=21)return;
  const build=id==='build'&&canWork(R,s.plots[site]);
  if(!build&&!(id==='seed'&&site==='barn'&&seedReady(R)))return;
  s.player={site,id,start:now,extra:true};
  s.tasks[site]={id:'player',label:build?'Building on site':'Sorting seed grain',until:now+2450,start:now};
  U.toast('Stay on site for 30 game minutes. Walk away to cancel.','info');
}
export function finishExtra(R,site,id){
  if(id==='build')return buildShift(R,R.s.plots[site],{id:'player',name:'You'},'player');
  if(site!=='barn'||id!=='seed'||!seedReady(R)||!R.pay('farm','player',4,'seed sorting'))return;
  R.take('farm','wheat',2);
  put(R,'farm','seed',1,'Mill Fields','player');
  R.s.totals.wages+=4;
  const text='Sorted two wheat into one seed pack · earned '+money(4);
  R.note(text,site,'player','player');
  return text;
}
