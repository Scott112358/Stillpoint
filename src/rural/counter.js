import { beginExtra, finishExtra, requestRound, siteOrders, westPrompts, shiftActions } from './west-actions.js';
import { farmShop, inFarmShop } from '../core/farm-shop.js';
import { country } from '../core/countryside.js';
import { woodland, onPlot } from './forestry.js';
import { money } from '../town/util.js';
import { options, condition } from './production.js';
import { jobAt } from './recipes.js';
import { developmentTypes } from './development.js';
import { label } from './orders.js';
import { demand } from './work.js';
import { prices, farmGoods, shop } from './retail.js';

export function counters(R){
  const {ctx}=R;
  if(!ctx.interact?.register)return;
  westPrompts(R,counter);
  for(const [site,{gate:p}] of woodland){
    ctx.interact.register({id:'work_'+site,kind:'task',radius:3.6,height:1.3,priority:2,
      getPosition:o=>o.set(p.x,.2,p.z),
      actions:()=>R.type(site)&&!ctx.time.paused?[...(ctx.town.land?.actions(site)||[]),
        {key:'F',label:'Paid shifts and stock',run:()=>counter(R,site)}]:[]});
  }
  let plot;
  ctx.interact.register({id:'woodland_work',kind:'task',radius:1,height:1.3,priority:0,
    getPosition:o=>{
      const p=ctx.player?.position;
      plot=null;
      if(p&&!ctx.time.paused)for(const {id} of woodland.values())if(onPlot(R,id,p)){
        plot=id;
        return o.set(p.x,.2,p.z);
      }
      return o.set(0,-100,0);
    },actions:()=>{
      const site=plot;
      return site?shiftActions(R,site,'Paid shifts and stock · '+R.name(site),()=>counter(R,site)):[];
    }});
  for(const [key,p] of [['till',farmShop.till],['west',{x:farmShop.x-2.92,z:farmShop.z+1.3}],
    ['east',{x:farmShop.x+2.92,z:farmShop.z+1.3}]]){
    ctx.interact.register({id:'farmshop_'+key,kind:'task',radius:3.4,height:1,priority:3,
      getPosition:o=>o.set(p.x,.2,p.z),
      actions:()=>inFarmShop(ctx.player?.position)?shiftActions(R,'farmshop',
        key==='till'?'Pay at the farm shop':'Browse local produce',()=>counter(R,'farmshop')):[]});
  }
  for(const [site,p] of Object.entries(country)){
    ctx.interact.register({id:'west_'+site,kind:'task',radius:3.6,height:1.3,priority:2,
      getPosition:o=>o.set(p.x,.2,p.z),
      actions:()=>ctx.time.paused||site==='farmshop'&&inFarmShop(ctx.player?.position)?[]:[{key:'E',label:site==='farmshop'?'Browse the farm shop':R.name(site)+(R.type(site)?' · Work and supplies':' · Site and deliveries'),
        run:()=>counter(R,site)}]});
  }
}

export async function counter(R,site){
  if(!R.near(site)||R.ctx.time.paused)return;
  const {s,ctx,U}=R,now=U.now(),p=s.plots[site],choices=[];
  let text='Equipment condition '+condition(R,site)+'%';
  if(woodland.has(site)){
    if(R.type(site)==='boathouse'&&condition(R,site)<=25)text+=' · Boat refit due. One tool kit and one plank needed.';
    if(R.type(site)==='gallery')text+=' · Each exhibition needs one plank, three paper and one ink.';
    const stocked=[...new Set((s.production.batches[site]||[]).map(b=>b.item))];
    const lines=stocked.filter(k=>R.stock(site,k)).map(k=>R.stock(site,k)+' × '+label(k));
    text+=' · '+money(R.balance(site))+' in hand. '+(lines.join(', ')||'Stores empty')+'.';
    if(R.type(site)==='forestry'){
      const cuts=Object.values(ctx.town.land.get(site).cuts);
      if(ctx.town.land.get(site).resting)text+=' Resting this grove. No felling.';
      text+=' '+(woodland.get(site).trees.length-cuts.length)+' mature trees. '+
        (cuts.some(c=>c.planted==null)?'Replant with a seed pack before felling again.':'Saplings mature in 14 days.');
    }
  }
  if(site==='farmshop'){
    if(U.hour()<7||U.hour()>=19||ctx.town?.society?.isClosed?.(site)){
      U.toast('Farm shop closed · Normal hours 07:00 to 19:00','info');return;
    }
    for(const k of farmGoods){
      const qty=R.stock(site,k);
      if(qty)choices.push({label:label(k)+' · £'+prices(k).toFixed(2),value:'buy/'+k,hint:qty+' in stock'});
    }
    const assistant=R.farmAssistant();
    const who=assistant?assistant.name+' is serving':'Honesty counter';
    text=choices.length?who+' · Pay for one item and take it with you.':'Sold out. Waiting for the next delivery.';
  }else if(site==='depot'){
    const waiting=s.loads.filter(x=>x.road&&!x.van&&!x.done).length;
    text=waiting+' collections waiting · '+(s.transport?.totals.drops||0)+' drops completed. '+s.totals.local+' local deliveries and '+s.totals.imports+' imports received.';
  }else if(site==='barn'){
    const v=s.transport?.tractor;
    text=v?.driver?U.name(v.driver)+' has the tractor for '+R.name(v.site)+'.':'Field tractor available for the next sowing or harvest.';
  }else if(site.startsWith('plot')&&p?.stage!=='open'){
    text=!p?'Council land available for proposals.':developmentTypes[p.type].label+' · '+(p.stage==='building'?
      p.work+' of '+p.shifts+' shifts complete':p.approved?money(R.balance(site))+' of '+money(p.target)+' raised':'Awaiting a vote');
  }
  const task=s.tasks[site];
  if(task?.until>now)text+=' · '+(task.id==='player'?'Your shift is under way. Stay nearby.':U.name(task.id)+' is on the rota.');
  else if(!s.player&&R.type(site)&&U.hour()>=6&&U.hour()<21){
    for(const id of options(R,site)){
      const pay=id==='repair'?6:4;
      if(R.balance(site)>=pay&&demand(R,site,id))choices.push({label:jobAt(R.type(site),id).label+' · '+money(pay),hint:'Stay here for 30 game minutes',value:'work/'+id});
    }
  }
  if(country[site]&&site!=='farmshop'){
    const lines=siteOrders(R,site,choices);
    if(lines.length)text+='\n'+lines.join('\n');
    if(!choices.length&&R.type(site)&&!task){
      text+='\n'+(U.hour()<6||U.hour()>=21?'Shifts available 06:00 to 21:00.':'No paid work available at present.');
    }
  }
  if(ctx.raids?.site(site))choices.push({label:'Check for wildlife',value:'wildlife',hint:'Look for tracks, report losses or help secure the gate'});
  choices.push({label:'Leave',value:null});
  const result=await ctx.ui.showChoice({title:R.name(site),text,cancelable:true,options:choices});
  if(!result||R.s!==s||!R.near(site)||!choices.some(o=>o.value===result))return;
  const [action,id]=result.split('/');
  if(action==='wildlife')return ctx.raids.inspect(site);
  if(action==='priority')return requestRound(R,site,id);
  if(action==='special')return beginExtra(R,site,id);
  if(action==='buy'){
    U.toast(shop(R,id,'player','player')||'Check your wallet and the remaining stock.');
  }else if(!(s.tasks[site]?.until>U.now())&&!s.player&&options(R,site).includes(id)){
    s.player={site,id,start:U.now()};
    s.tasks[site]={id:'player',label:jobAt(R.type(site),id).label,until:U.now()+2450,job:id,start:U.now()};
    U.toast('Stay on site for 30 game minutes. Walk away to cancel.','info');
  }
}

export function playerShift(R){
  const {s,U,ctx}=R;
  if(!s.player)return;
  const {site,id,start}=s.player;
  const here=R.near(site)&&ctx.player.state!=='down'&&s.tasks[site]?.id==='player'&&!ctx.observer?.active&&
    !ctx.catchingUp&&U.now()-start<=2450&&!ctx.player.resting;
  if(here&&U.now()-start<1800)return;
  const text=here&&(s.player.extra?finishExtra(R,site,id):
    demand(R,site,id)&&R.produce(site,id,{id:'player',name:'You'},'player',true));
  delete s.player;
  if(s.tasks[site]?.id==='player')delete s.tasks[site];
  U.toast(text||'Shift interrupted. No materials or wages taken.',text?'good':'info');
}
