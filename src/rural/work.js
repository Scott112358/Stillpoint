import { farmFit, livestock } from './husbandry.js';
import { driverOffer, tractorOffer } from './fleet.js';
import { country } from '../core/countryside.js';
import { woodland } from './forestry.js';
import { adult } from '../town/circles.js';
import { hash, OUTDOOR, money } from '../town/util.js';
import { travel, isAvailable } from '../town/agency-actions.js';
import { open } from '../town/agency-commerce.js';
import { developmentOptions, develop } from './development.js';
import { choices, agree, label, cost } from './orders.js';
import { exportBatch, farmGoods, shop, prices } from './retail.js';
import { recipes, options, condition } from './production.js';
import { jobAt } from './recipes.js';
import { fieldPreference } from '../minds/rural-choices.js';

const outdoor=id=>country[id]||woodland.has(id)||OUTDOOR.has(id);
export function atSite(R,n,site){
  if(n.at!==site||n.hidden||n.driving||n.onBus||n.carried||n.override)return false;
  if(!outdoor(site))return !!n.inside;
  if(n.inside)return false;
  const p=country[site]||woodland.get(site)?.gate;
  return !p||!!n.position&&Math.hypot(n.position.x-p.x,n.position.z-p.z)<4;
}

const trades={
  forestry:/wood|tree|forest|nature|outdoor/i,sawmill:/carpen|wood|builder/i,factory:/engine|mechanic|repair/i,
  cabinetry:/craft|carpen|wood/i,orchard:/fruit|garden/i,vegetables:/garden|grow/i,wheat:/farm|baker/i,
  sheep:/wool|animal|knit/i,gallery:/art|paint|print/i,boathouse:/fish|boat/i,
  farm:/garden|farm|grow|baker|crop|outdoor|plant/i,greenhouse:/garden|flower|plant|grow/i,
  allotments:/garden|fruit|grow|nature/i,pasture:/wool|outdoor|animal|vet|knit/i,coop:/bird|hen|animal|egg/i,
  mill:/bake|mill|bread|engine/i,woodland:/wood|forest|nature|outdoor/i,apiary:/bee|honey|garden/i,
  salvage:/litter|waste|environment|repair/i,garage:/engine|repair|car\b|mechani/i,
  market:/cloth|craft|knit|sew/i,weavery:/wool|cloth|sew|knit/i,workshop:/carpen|builder|wood/i,
  farmshop:/dairy|cook|food|jam|cheese/i,joinery:/wood|joiner|craft/i,dairy:/milk|cheese|animal/i,
  library:/book|print|read/i,townhall:/knit|wool/i
};

export function demand(R,site,id){
  if(id.endsWith('_feed'))return livestock(R,site)?.welfare<85?55:22;
  if(id==='repair')return condition(R,site)===0?50:28;
  const outputs=Object.entries(recipes[id].outputs);
  if(!outputs.length||id.includes('harvest'))return 25;
  let rank=0;
  for(const [item,count] of outputs){
    const stock=R.stock(site,item);
    if(stock>=Math.max(count*2,6))continue;
    const urgent=Object.values(R.s.retail).some(o=>o.item===item);
    const short=Object.entries(R.s.demand).some(([other,d])=>d[item]&&R.stock(other,item)<d[item]);
    if(site==='chippy'&&!urgent)continue;
    if(!short&&!urgent&&stock>=count)continue;
    if(!short&&!urgent&&site==='farmshop'&&stock>0)continue;
    rank=Math.max(rank,(urgent?16:short?11:5)-3*stock/count);
  }
  return rank;
}

export function recommend(R,site,list){
  let pick,best=0;
  for(const id of list){
    const score=demand(R,site,id);
    if(score>best){best=score;pick=id;}
  }
  return pick;
}

export function opportunities(R,n,all=false){
  const s=R.s,U=R.U,day=U.day();
  if(!adult(n)||!s.started||n.role!=='townsfolk'||U.npc(n.id)!==n)return [];
  const list=choices(R,n);
  const van=driverOffer(R,n);
  if(van)list.push(van);
  const likes=[n.job,n.persona?.want,n.life?.hobbies,R.ctx.town?.agency?.of(n.id)?.project?.aim].join(' ');
  const seed=n.id+'/'+day;
  const worker=s.workers[n.id];
  for(const o of developmentOptions(R,n)){
    // Many residents have the money to build. Few consider leading a
    // development today. Keep all feasible options available to the model.
    o.score*=o.id.startsWith('propose:')?.48:o.amount?.73:.9;
    list.push(o);
  }
  for(const {id:site,type,lead} of R.sites()){
    const draw=hash([seed,site])%100;
    const manager=lead===n.id;
    if(manager){
      for(const item of new Set((s.production.batches[site]||[]).map(b=>b.item))){
        const spare=R.stock(site,item)-(s.demand[site]?.[item]||0);
        const count=Math.min(6,spare);
        if(count<=0||!R.produces(site,item))continue;
        list.push({id:'export/'+site+'/'+item+'/'+count,label:'Export '+count+' × '+label(item)+' from '+R.name(site)+' for '+money(cost(item,count,.85)),score:spare>8?4:2});
      }
    }
    if(site==='depot'||s.tasks[site]?.until>U.now()&&s.tasks[site].id!==n.id)continue;
    const rural=!!country[site]||woodland.has(site)||site==='marina';
    const skills=farmFit(R,site,n);
    const interest=trades[type]?.test(likes);
    const familiar=worker?.site===site;
    if(!all&&!manager&&!interest&&!familiar&&!skills&&draw>(rural?12:2))continue;
    if(R.balance(site)<4||!open(R.ctx,site))continue;
    const protection=R.ctx.raids?.offer(site,n);
    if(protection)list.push(protection);
    if(site==='farmshop'&&U.hour()>=7&&U.hour()<19){
      // Fund a morning and an afternoon shift from the shop's own till.
      // Once a worker has arrived, selling the last item won't forfeit pay.
      const duty=s.tasks[site],onDuty=duty?.id===n.id&&duty.job==='serve';
      if(s.lastCounterShift!==day*2+Number(U.hour()>=13)&&
        (onDuty||U.hour()<=18.5&&R.balance(site)>=16&&farmGoods.some(item=>R.stock(site,item)))){
        list.push({id:'shift/farmshop/serve',site,label:'Serve at West Lane Farm Shop · 30 min for £4',
          score:manager?10:n.jobKey==='jobless'?8:5});
      }
    }
    const jobs=options(R,site);
    const top=recommend(R,site,jobs);
    if(!all&&site==='chippy')continue;
    for(const job of all?jobs:[top]){
      if(!job||job==='repair'&&R.balance(site)<6||!demand(R,site,job))continue;
      const score=skills+fieldPreference(R.ctx,n,site,job)+(manager?2:0)+(interest?1:0)+(familiar?1.5:0)+(draw%11)/10+
        (rural?1.3:.5)+(n.jobKey==='jobless'||U.balance(n.id)<100?1:0)+Math.min(3,demand(R,site,job)/8);
      if(s.transport&&(site==='farm'||site==='allotments')&&/sow|harvest/.test(job)){
        const tractor=tractorOffer(R,n,site,job,score);
        if(tractor)list.push(tractor);
        continue;
      }
      list.push({id:'shift/'+site+'/'+job,site,label:jobAt(type,job).label+' at '+R.name(site)+' · 30 min for '+money(job==='repair'?6:4),score});
    }
  }
  if(U.hour()>=7&&U.hour()<19){
    for(const item of farmGoods)if(R.stock('farmshop',item)&&U.balance(n.id)>prices(item)){
      list.push({id:'farmBuy/'+item,site:'farmshop',label:'Buy '+label(item)+' at West Lane Farm Shop for '+money(prices(item)),
        score:(n.needs?.hunger>.45?5:n.needs?.hunger>.25?2.5:1)+hash([seed,'fresh',item])%14/10});
    }
  }
  const declined=R.ctx.town?.agency?.of?.(n.id)?.declinedShift;
  if(declined?.day===day){
    const pos=list.findIndex(o=>o.id===declined.id);if(pos>=0)list.splice(pos,1);
  }
  if(all)return list;
  list.sort((a,b)=>b.score-a.score||hash([seed,a.id])-hash([seed,b.id]));
  const out=[],seen=new Set();
  for(const o of list){
    const kind=o.id.split(/[:/]/)[0];
    if(seen.has(kind)&&kind!=='shift')continue;
    if(o.site)o.destination=R.name(o.site);
    seen.add(kind);out.push(o);
    if(out.length===4)break;
  }
  return out;
}

const failed=text=>({status:'failed',text});
const wait=text=>({status:'wait',text});
export function work(R,n,step,plan){
  const s=R.s,U=R.U,h=U.hour(),now=U.now(),site=step.place;
  const release=()=>{if(s.tasks[site]?.link===plan.link)delete s.tasks[site];};
  const stop=text=>{release();return failed(text);};
  const retry=text=>{
    if(!step.choice.startsWith('shift/')||step.since||step.until)return stop(text);
    step.retryBy??=now+7200;
    return now<step.retryBy?wait('Checking for a free shift and fresh supplies.'):stop(text);
  };
  if(!adult(n)||U.npc(n.id)!==n)return stop('Unavailable for work.');
  if(site){
    const task=s.tasks[site],buy=step.choice.startsWith('farmBuy/');
    if(!buy&&task?.until>now&&task.link!==plan.link)return retry('Another worker took the shift.');
    if(!task||task.link!==plan.link){
      const checked=R.check(n,step);
      if(!checked||checked.place!==site)return retry('The offer changed before departure.');
    }
    if(!open(R.ctx,site)||(country[site]||woodland.has(site))&&(h<6||h>=22))return stop('The gate is closed.');
    if(step.choice==='shift/farmshop/serve'&&(h<7||h>=19))return stop('The shop is closed.');
    if(!atSite(R,n,site)){
      delete step.since;
      const result=travel(U,n,step);
      if(result.status==='failed'&&result.text==='No free time to get there.'&&h<20)return wait('Waiting for a longer break.');
      if(result.status==='failed')return stop(result.text);
      if(result.status==='done')return stop('Could not reach the work area.');
      if(!buy)s.tasks[site]={id:n.id,link:plan.link,label:step.label,until:step.until||now+650};
      return wait('Heading to '+R.name(site)+'.');
    }
    delete step.until;
    if(!isAvailable(R.ctx,n))return stop('Another commitment interrupted my visit.');
    if(!buy){
      if(!step.since||now-step.last>650){
        step.since=now;
        U.say(n.id,step.label.split(' · ')[0]+'.',4);
      }
      step.last=now;
      s.tasks[site]={id:n.id,link:plan.link,label:step.label,until:now+650,
        start:step.since,job:step.choice.split('/')[2]};
      if(now-step.since<1800)return wait('Working at '+R.name(site)+'.');
    }
  }
  const checked=R.check(n,step);
  if(!checked||checked.place!==site||!isAvailable(R.ctx,n))return stop('The work or order is no longer available.');
  const id=step.choice,[kind,a,b,c]=id.split('/');
  let text;
  if(id==='shift/farmshop/serve'){
    if(R.pay(site,n.id,4,'farm shop counter shift')){
      const w=s.workers[n.id]??={shifts:0,earned:0};
      w.site=site;w.day=U.day();w.shifts++;w.earned+=4;
      s.lastCounterShift=U.day()*2+Number(h>=13);
      s.totals.wages+=4;
      text=n.name+' served at West Lane Farm Shop · earned £4';
      R.note(text,site,n.id,plan.source);
    }
  }else if(kind==='shift'&&(b==='brace'||b==='watch'))text=R.ctx.raids?.install(site,n,b,plan,step);
  else if(kind==='shift')text=R.produce(site,b,n,plan.source,true);
  else if(kind==='farmBuy')text=shop(R,a,n.id,plan.source);
  else if(kind==='export')text=exportBatch(R,a,b,+c,n.id,plan.source);
  else if(id.includes(':')){
    text=develop(R,n,id,plan.source);
    R.refresh();
  }else text=agree(R,n,id,plan.source);
  release();
  return text?{status:'done',text}:failed('Could not complete the order. No payment taken.');
}
