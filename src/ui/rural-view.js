import { describe } from '../rural/fleet.js';
import { livestock } from '../rural/husbandry.js';
import { country } from '../core/countryside.js';
import { recipes, condition, reason } from '../rural/production.js';
import { label } from '../rural/orders.js';
import { developmentTypes } from '../rural/development.js';
import { fmtH, money } from '../town/util.js';

const chains=[
  ['Bread',['farm','mill','bakery'],['wheat','flour','bread']],
  ['Fish and chips',['marina','farm','chippy'],['fish','potato','fish_chips']],
  ['Woollens',['pasture','market','townhall'],['wool','yarn','scarf']]
];
export function ruralView(ctx,page,add){
  const R=ctx.town.rural,s=R.s,U=R.U,site=page.split('/')[1];
  const jump=(text,target,box,who)=>{
    const b=add('button',text+'  ›','ob-link',box);
    b.dataset.page=target;if(who)b.dataset.who=who;
    return b;
  };
  const title=t=>add('h3',t),small=(t,p)=>add('div',t,'ob-sub',p);
  const count=(n,word)=>n+' '+word+(n===1?'':'s');
  const pair=(a,b,box)=>{
    const r=add('div','','ob-joint-pair',box);
    add('span',a,'',r);add('strong',b,'',r);
  };
  function entries(rows){
    if(!rows.length)small('Waiting for the first entry.');
    for(const r of rows){
      const row=add('div','','ob-line');
      add('time','Day '+r.day+'  ·  '+fmtH(r.hour)+'  ·  '+({model:'Model',player:'You'}[r.source]||'Local'),'',row);
      add('p',r.text,'',row);
    }
  }
  const link=(id,box)=>jump(R.name(id),'rural/'+id,box);
  if(!site){
    const t=s.totals;
    title('West Lane · Working countryside');
    const box=add('div','','ob-path-now');
    add('div','From field to counter','ob-quote',box);
    add('p',t.made+' batches and jobs  ·  '+t.local+' local loads  ·  '+t.imports+' imported loads','',box);
    small(t.shelf+' local items delivered to shops  ·  '+t.counter+' farm shop sales',box);
    if(s.transport)jump('Follow a tractor or van','rural/fleet',box);
    jump('Visit the windmill','rural/mill',box);jump('Find the farm shop','rural/farmshop',box);
    jump('Planning register  ·  '+Object.keys(s.plots).length+' of 4 plots in use','rural/land');
    jump('Orders and agreements  ·  '+s.loads.filter(x=>!x.done).length+' pending','rural/orders');
    jump('Flocks, herds and farm skills','rural/animals');
    title('Supply chains');
    for(const [name,ids,items] of chains){
      const card=add('div','','ob-kit');
      add('div',name,'ob-joint-name',card);
      for(const [i,id] of ids.entries()){
        const item=items[i],r=add('div','','ob-joint-pair',card);
        link(id,r);
        add('strong',R.stock(id,item)+' × '+label(item),'',r);
      }
    }
    title('All workplaces');
    for(const {id} of R.sites())link(id);
    title('Last deliveries and decisions');entries(s.log.slice(0,8));
    return;
  }
  jump('Back to West Lane','rural');
  if(site==='animals'){
    title('Livestock rounds');
    for(const {id} of R.sites()){
      const a=livestock(R,id);if(!a)continue;
      const box=add('div','','ob-path-now');
      link(id,box);pair(a.animals,a.welfare+'%',box);
      small(a.due?'Feed and care due':'Fed and checked',box);
      if(a.lastFed!=null)small('Last fed by '+U.name(a.carer)+' · Day '+U.dayOf(a.lastFed)+' · '+fmtH(U.hourOf(a.lastFed)),box);
    }
    title('Learning on the farm');
    const people=Object.entries(s.production.farmers||{}).sort((a,b)=>b[1].skill-a[1].skill);
    if(!people.length)small('No farm shifts completed yet.');
    for(const [id,f] of people){
      if(!U.npc(id))continue;
      const box=add('div','','ob-kit');
      jump(U.name(id),'plans',box,id);
      pair(count(f.shifts,'shift'),'Skill '+f.skill+'/12',box);
      if(f.mentor)small('Last handover from '+U.name(f.mentor)+' · '+count(f.lessons,'lesson'),box);
    }
    return;
  }
  if(site==='fleet'){
    const id=page.split('/')[2],t=s.transport,totals=t.totals;
    const list=R.fleet.filter(v=>!id||v.id===id);
    title(id?'Following the vehicle':'West Lane · Duty board');
    if(id)jump('All vehicles','rural/fleet');
    for(const v of list){
      const box=add('div','','ob-path-now');
      const name=v.kind==='van'?'Van '+v.id.slice(3):'Field tractor';
      if(!id)jump('Follow '+name,'rural/fleet/'+v.id,box,v.driver);
      else add('div',name,'ob-joint-name',box);
      if(v.driver)jump(U.name(v.driver),'day',box,v.driver);
      add('p',describe(R,v),'',box);
      if(v.driver)small((v.source==='model'?'Model':'Local')+' · Shift ends '+fmtH(U.hourOf(v.shiftEnd)),box);
      const x=s.loads.find(x=>x.id===v.load);
      if(x)small(R.name(x.from)+' → '+R.name(x.to)+' · '+money(x.price),box);
      if(v.mode==='field'||v.mode==='deliver'||v.mode==='fetch'||v.mode==='home')
        pair('Journey',Math.min(100,Math.max(0,Math.floor((U.now()-v.start)/(v.end-v.start)*100)))+'%',box);
      if(v.kind==='van'&&v.driver){
        const loads=v.mode==='fetch'||v.mode==='load'?v.manifest.length:v.load?1+v.manifest.length:0;
        small(money(v.rate)+' per drop · '+v.trips+' paid · '+count(loads,'consignment')+' assigned',box);
      }
      if(v.mode==='repair')small('Roadside repair until '+fmtH(U.hourOf(v.end)),box);
      if(v.kind==='van')pair('Condition',Math.round(v.condition)+'%',box);
    }
    jump('View orders and supplies','rural/orders');
    title('Fleet accounts');
    pair('Goods handed over',count(totals.drops,'drop'));
    pair('Distance travelled',totals.km.toFixed(1)+' km');
    pair('Tractor jobs',totals.fields);
    pair('Breakdowns',totals.repairs);
    pair('Delayed drops',totals.late);
    pair('Delivery pay',money(totals.wages));
    pair('Customer fees',money(totals.fees/100));
    pair('Trade reserve support',money(totals.subsidy/100));
    if(t.replies?.length){title('Replies to work notices');entries(t.replies);}
    title('Recent rounds');entries(t.log.slice(0,16));
    return;
  }
  if(site==='orders'){
    if(s.transport)jump('Follow the drivers','rural/fleet');
    title('Collections and deliveries');
    if(!s.loads.length)small('All loads accounted for.');
    for(const x of s.loads){
      if(x.done)continue;
      const box=add('div','','ob-kit');
      pair(x.qty+' × '+label(x.item),money(x.price),box);
      small((x.from==='outside'?'Goods depot':R.name(x.from))+' → '+R.name(x.to),box);
      if(x.van)jump('Follow van '+x.van.slice(3),'rural/fleet/'+x.van,box,R.fleet?.find(v=>v.id===x.van)?.driver);
      else if(x.road)small('Awaiting a driver',box);
      small('Due day '+U.dayOf(x.due)+' · '+fmtH(U.hourOf(x.due))+(x.deal?' · Under contract':''),box);
    }
    title('Trading agreements');
    if(!s.contracts.length)small('No outstanding quotes or agreements.');
    for(const c of s.contracts){
      link(c.from);
      add('p',label(c.item)+' → '+R.name(c.to)+' · '+(c.agreed?'Signed':c.counter?'Counteroffer':'Offer')+' through day '+c.until);
      if(!c.agreed)jump('Waiting for '+U.name(c.reply),'plans',undefined,c.reply);
    }
    title('Depot trade');
    pair('Export orders',s.totals.exports);
    pair('Short-dated items sold on',s.totals.rescued||0);
    pair('Imported shop top-ups · items',s.totals.topUps);
    title('Recent shortages');
    for(const [k,v] of Object.entries(s.missed))if(v)pair(label(k),v);
    return;
  }
  if(site==='land'){
    title('Planning register');
    for(const id of Object.keys(country).filter(k=>k.startsWith('plot'))){
      const p=s.plots[id],box=add('div','','ob-path-now');
      link(id,box);
      if(!p){small('Council land · available',box);continue;}
      add('p',developmentTypes[p.type].label+' · '+(p.stage==='open'?'Trading since day '+p.opened:
        p.stage==='building'?p.work+'/'+p.shifts+' building shifts':p.approved?'Raising funds':'Awaiting a decision'),'',box);
      if(p.votes)small(p.votes.filter(v=>v.yes).length+' of '+p.votes.length+' voted in favour',box);
      small('Account '+money(R.balance(id))+' · '+p.shares.length+' backers',box);
    }
    title('Decisions and work');entries(s.land.slice(0,15));return;
  }
  title(R.name(site));
  const mark=add('button','Leave Observer and mark on map  ›','ob-link');mark.dataset.west=site;
  const manager=R.lead(site),p=s.plots[site],task=s.tasks[site];
  if(manager&&U.npc(manager))jump((p?'Manager':'Steward')+' · '+U.name(manager),'plans',undefined,manager);
  const box=add('div','','ob-path-now');
  if(task?.until>U.now())small(U.name(task.id)+' · '+task.label,box);
  pair('Working balance',money(R.balance(site)),box);
  if(p){
    if(p.stage==='planned')pair('Funding target',money(p.target),box);
    if(p.stage==='building'){
      pair('Work complete',p.work+' / '+p.shifts,box);
      for(const [k,v] of Object.entries(p.materials))pair(label(k),R.stock(site,k)+' / '+v,box);
    }
    for(const h of p.shares)pair(U.name(h.id),money(h.pence/100),box);
    if(p.dividends)pair('Dividends paid',money(p.dividends/100),box);
  }
  if(R.type(site)&&site!=='depot')pair('Equipment',condition(R,site)+'%',box);
  if(s.production.fields[site])pair('Crop',['Bare earth','Seedlings','Growing','Ripe'][R.phase(site)],box);
  if(livestock(R,site))jump('See the animals and their carers','rural/animals',box);
  if(['farm','allotments','depot','barn'].includes(site))jump('Follow a tractor or van','rural/fleet',box);
  if(site==='farmshop'){
    const assistant=R.farmAssistant();
    small((assistant?assistant.name+' is serving':'Honesty counter')+' · Open 07:00 to 19:00',box);
  }
  if(s.production.waste[site])pair('Spoiled units',s.production.waste[site],box);
  const lots=s.production.batches[site]||[];
  title('Stock and origins');
  if(!lots.length)small('No stock on hand.');
  for(const k of new Set(lots.map(b=>b.item))){
    const b=lots.find(x=>x.item===k);
    pair(label(k),R.stock(site,k));
    small('First batch · '+b.source.replace(/\b[a-z]+\d*\b/g,id=>R.type(id)?R.name(id):id)+
      (b.expires?' · Use by day '+U.dayOf(b.expires)+' '+fmtH(U.hourOf(b.expires)):''));
  }
  for(const x of s.loads.filter(x=>x.to===site))small('On the way · '+x.qty+' × '+label(x.item)+' · '+money(x.price));
  const jobs=Object.entries(recipes).filter(([id,d])=>d.type===R.type(site)||id==='repair'&&condition(R,site)<=25);
  if(jobs.length)title('Production');
  for(const [id,d] of jobs){
    const row=add('div','','ob-kit');
    add('strong',d.label,'',row);
    const items=o=>Object.entries(o).map(([k,q])=>q+' × '+label(k)).join(', ');
    small([items(d.inputs),items(d.outputs)].filter(Boolean).join(' → '),row);
    small(reason(R,site,id)||'Ready for a worker',row);
  }
  title('Recent activity');entries(s.log.filter(x=>x.site===site||x.other===site).slice(0,8));
}
