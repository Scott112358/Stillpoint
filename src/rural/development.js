import { adult } from '../town/circles.js';
import { divide } from '../town/joint-assets.js';
import { clamp, hash, money } from '../town/util.js';
import { goods } from './recipes.js';

const wage=8;
function plan(label,fee,shifts,timber,planks,tools,outputs,interest){
  const materials={timber,planks,tools};
  const cost=Object.entries(materials).reduce((sum,[k,q])=>sum+goods[k].price*q,0);
  // Allow for delivery, wages and the first production runs before any sales.
  const target=fee+wage*shifts+Math.ceil(cost*1.5)+80;
  return {label,fee,shifts,materials,outputs,interest,target};
}
export const developmentTypes={
  greenhouse:plan('Greenhouse',45,4,2,3,1,['veg','strawberries','fruit'],/garden|allotment|fruit|grow|horticultur/i),
  mill:plan('Flour mill',70,6,4,5,2,['flour'],/mill|grain|flour|baker/i),
  bakery:plan('Bakery',65,5,3,5,2,['bread','scone','pastry','cake','sausage_roll'],/bak|pastry|cook|cake|bread/i),
  dairy:plan('Dairy',60,5,3,4,1,['milk','butter','cheese'],/dairy|milk|cheese|cattle|vet/i),
  joinery:plan('Joinery',55,4,3,4,2,['planks','furniture'],/wood|craft|carpent|joiner|build|furniture/i),
  farm:plan('Farm',75,6,4,6,2,['wheat','veg','potato'],/grow|garden|harvest|farm|crop|market/i),
  weavery:plan('Weaving shed',55,5,3,5,1,['yarn','socks','clothes','scarf'],/loom|knit|weav|sew|cloth|fashion|outfit/i),
};

const stake=(p,id)=>p.shares.find(s=>s.id===id);
const pennies=(R,id)=>Math.round(R.balance(id)*100);
const limit=(R,id)=>Math.min(85,Math.floor((R.balance(id)-100)*.22));
const plotIds=['plot1','plot2','plot3','plot4'];
const active=n=>adult(n)&&n.role==='townsfolk';
function affinity(R,n,type){
  const aim=R.ctx.town?.agency?.of?.(n.id)?.project?.aim;
  const goal=R.ctx.lives?.ambitions?.of?.(n.id)?.title;
  return developmentTypes[type].interest.test([aim,goal,n.jobKey,n.job,n.life?.hobbies,n.persona?.want].join(' '));
}

function market(R,type){
  const spec=developmentTypes[type];
  const products=spec.outputs.map(k=>({k,missed:R.s.missed?.[k]||0}))
    .sort((a,b)=>b.missed-a.missed);
  const other=R.sites().filter(s=>s.type===type).length+
    Object.values(R.s.plots).filter(p=>p.type===type&&p.stage==='building').length;
  const {k,missed}=products[0];
  const why=missed?'unfilled orders for '+goods[k].label.toLowerCase():
    other?'another local producer':'a new trade for the village';
  return {why,pressure:clamp(missed*.65,0,3)+(other?-1.4*other:1)};
}

export function canWork(R,p){
  if(p?.stage!=='building')return false;
  if(p.jobs.filter(j=>j.day===R.U.day()).length>=2||R.balance(p.id)<wage)return false;
  return Object.entries(p.materials).every(([k,q])=>R.stock(p.id,k)>=q);
}

export function developmentOptions(R,n){
  const {U,s}=R,day=U.day(),out=[];
  if(!active(n)||U.npc(n.id)!==n)return out;
  const plots=Object.values(s.plots),cash=limit(R,n.id);
  const plot=plotIds.find(k=>!s.plots[k]);
  // One appeal at a time. The founder buys the first stake and runs the firm.
  if(plot&&cash>=30&&!plots.some(p=>p.stage==='planned'||p.lead===n.id)){
    for(const [type,d] of Object.entries(developmentTypes)){
      const {why,pressure}=market(R,type),amount=Math.min(60,cash);
      const score=3+pressure+(affinity(R,n,type)?3:0)+hash([n.id,type,day])%16/10;
      out.push({id:['propose',plot,type,day,amount].join(':'),plot,type,amount,score:clamp(score,0,10),
        label:'Propose and manage '+d.label+' on '+R.name(plot)+' for '+money(amount)+' towards '+money(d.target)+' · '+why});
    }
  }
  for(const p of plots){
    const d=developmentTypes[p.type],holding=stake(p,n.id);
    if(p.stage==='planned'&&p.approved&&!p.refunding&&day<p.until&&holding?.paidDay!==day){
      const remaining=p.target*100-pennies(R,p.id);
      const cap=Math.floor(p.target*.65)*100-(holding?.pence||0);
      const amount=Math.min(cash*100,remaining,cap)/100;
      if(amount<Math.min(10,remaining/100)||amount<=0||(!holding&&p.shares.length>=10))continue;
      const {why,pressure}=market(R,p.type);
      const score=5+pressure*.5+(affinity(R,n,p.type)?2:0)+clamp(U.aff(n.id,p.lead)/20,-4,2);
      out.push({id:['invest',p.id,p.day,day,amount].join(':'),plot:p.id,amount,score:clamp(score,0,10),
        label:'Invest '+money(amount)+' in '+U.first(p.lead)+'’s '+d.label+' · '+money(remaining/100)+' left to raise · '+why});
    }
    if(p.stage==='building'&&canWork(R,p)){
      out.push({id:['build',p.id,p.day,day].join(':'),site:p.id,plot:p.id,score:6.5+(holding?1:0)+(n.jobKey==='builder'?2:0)+(cash<10 ? .5 : 0),
        label:'Build '+d.label+' at '+R.name(p.id)+' · 30 minutes for '+money(wage)+' · '+p.work+'/'+p.shifts+' done'});
    }
  }
  return out;
}

function order(R,p){
  for(const [k,q] of Object.entries(p.materials))R.need(p.id,k,q);
}

function start(R,p){
  const d=developmentTypes[p.type];
  if(p.shares.length<2||pennies(R,p.id)<p.target*100||!R.pay(p.id,'council',d.fee,'land purchase'))return;
  p.stage='building';
  order(R,p);
  R.ctx?.bus?.emit('land:decision',{people:p.shares.map(h=>h.id),result:'purchased'});
  R.note(d.label+' bought '+R.name(p.id)+' from the council for '+money(d.fee)+'. Materials ordered for '+
    p.shifts+' paid shifts at '+money(wage)+' each.',p.id,p.lead,'local');
}

export function develop(R,n,id,source='local'){
  const choice=developmentOptions(R,n).find(o=>o.id===id);
  if(!choice)return null;
  const {plot,type,amount}=choice,{U,s}=R,day=U.day();
  let p=s.plots[plot],text;
  if(type){
    const {materials,shifts,target,label}=developmentTypes[type];
    if(!R.pay(n.id,plot,amount,'building deposit'))return null;
    p=s.plots[plot]={id:plot,type,day,lead:n.id,stage:'planned',materials:{...materials},shifts,target,
      shares:[{id:n.id,pence:amount*100,paidDay:day}],work:0,jobs:[]};
    text=n.name+' proposed '+label+' on '+R.name(plot)+' and put in '+money(amount)+'. Residents vote tomorrow.';
  }else if(amount){
    if(!R.pay(n.id,plot,amount,'building investment'))return null;
    let h=stake(p,n.id);
    if(!h){h={id:n.id,pence:0};p.shares.push(h);}
    h.pence+=Math.round(amount*100);
    h.paidDay=day;
    text=n.name+' invested '+money(amount)+' in '+developmentTypes[p.type].label+' · '+money(R.balance(plot))+' of '+money(p.target)+'.';
  }else{
    return buildShift(R,p,n,source);
  }
  R.note(text,plot,n.id,source);
  R.ctx?.bus?.emit('land:decision',{people:[n.id],result:type?'proposal':'stake'});
  if(amount&&p.approved)start(R,p);
  return text;
}

export function buildShift(R,p,n,source){
  if(!canWork(R,p))return null;
  const U=R.U,day=U.day(),plot=p.id;
  let text;
  // The caller has already verified attendance. The entire kit stays on
  // site between shifts. Consume it once when the building is completed.
  if(!R.pay(plot,n.id,wage,'construction wage'))return null;
  p.jobs.push({id:n.id,day});
  p.work++;
  text=n.name+' earned '+money(wage)+' building '+developmentTypes[p.type].label+' · '+p.work+'/'+p.shifts+' shifts.';
  if(p.work===p.shifts){
    for(const [k,q] of Object.entries(p.materials)){
      R.take(plot,k,q);
      R.need(plot,k,0);
    }
    p.stage='open';p.opened=day;
    p.float=Math.max(8000,pennies(R,plot));
    text+=' Now open for work and orders under '+U.name(p.lead)+'.';
  }
  R.note(text,plot,n.id,source);
  R.refresh?.();
  R.ctx?.bus?.emit('land:build',{actor:n.id,point:R.location?.(plot),open:p.stage==='open',kind:'business'});
  return text;
}

function review(R,p){
  const {U}=R,{pressure,why}=market(R,p.type);
  const rank=n=>hash([p.day,p.id,n.id,'panel']);
  const panel=U.list().filter(n=>active(n)&&!stake(p,n.id)).sort((a,b)=>rank(a)-rank(b)).slice(0,5);
  p.votes=panel.map(n=>{
    const support=58+pressure*12+(affinity(R,n,p.type)?20:0)+clamp(U.aff(n.id,p.lead),-20,20);
    return {id:n.id,yes:hash([p.day,n.id,p.type,'land'])%100<support};
  });
  const yes=p.votes.filter(v=>v.yes).length,approved=yes>panel.length/2;
  const verdict=approved?'approved':'refused';
  if(approved){p.approved=U.day();p.until=p.approved+7;}
  else p.refunding=true;
  R.ctx?.bus?.emit('land:decision',{people:[p.lead,...panel.map(n=>n.id)],result:approved?'approved':'declined'});
  const votes=p.votes.map(v=>U.first(v.id)+(v.yes?' for':' against')).join(', ')||'no eligible voters';
  R.note(developmentTypes[p.type].label+' '+verdict+' ('+yes+'/'+panel.length+') · '+votes+' · '+why+'. '+
    (approved?'Invest before day '+p.until+' to reach '+money(p.target)+'.':'Returning the deposit.'),p.id,p.lead,'local');
}

function refund(R,p){
  p.refunding=true;
  // A failed payment keeps that claim alive for the next settlement.
  p.shares=p.shares.filter(h=>{
    if(!R.pay(p.id,h.id,h.pence/100,'building refund'))return true;
    R.ctx?.bus?.emit('land:decision',{people:[h.id],result:'refunded'});
    return false;
  });
  if(p.shares.length)return;
  R.note(developmentTypes[p.type].label+' plans closed. All stakes returned. Land available again.',p.id,p.lead,'local');
  delete R.s.plots[p.id];
}

function distribute(R,p){
  // Only cash earned above the opening float is available to share.
  const surplus=pennies(R,p.id)-p.float;
  if(surplus<200)return;
  let paid=0;
  for(const h of divide(Math.floor(surplus/2),p.shares)){
    if(h.pence&&R.pay(p.id,h.id,h.pence/100,'building dividend'))paid+=h.pence;
  }
  if(paid){
    p.dividends=(p.dividends||0)+paid;
    R.note(R.name(p.id)+' paid '+money(paid/100)+' to shareholders.',p.id,p.lead,'local');
  }
}

export function tickDevelopment(R){
  const day=R.U.day();
  for(const p of Object.values(R.s.plots)){
    if(p.stage==='open')distribute(R,p);
    else if(p.stage==='building')order(R,p);
    else{
      if(!p.approved&&!p.refunding&&day>p.day)review(R,p);
      if(p.refunding||day>=p.until)refund(R,p);
      else if(p.approved)start(R,p);
    }
  }
}

export function inheritDevelopment(R,id,to){
  const {U}=R,heir=U.npc(to);
  const next=heir&&to!==id&&!heir.life?.dead&&!heir.despawned?to:'council';
  for(const p of Object.values(R.s.plots)){
    const h=stake(p,id);
    if(!h&&p.lead!==id)continue;
    if(h){
      const existing=stake(p,next);
      if(existing){
        existing.pence+=h.pence;
        existing.paidDay=Math.max(h.paidDay,existing.paidDay);
        p.shares=p.shares.filter(s=>s!==h);
      }else h.id=next;
    }
    if(p.lead===id){
      const partner=p.shares.filter(s=>active(U.npc(s.id))).sort((a,b)=>b.pence-a.pence)[0];
      p.lead=active(heir)&&to!==id?to:partner?.id||'council';
    }
    R.note(U.name(next)+' inherited '+U.name(id)+'’s stake in '+developmentTypes[p.type].label+
      '. Managed by '+U.name(p.lead)+'.',p.id,p.lead,'local');
  }
}
