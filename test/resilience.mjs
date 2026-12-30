import test from 'node:test';
import assert from 'node:assert/strict';
import { Payroll } from '../src/econ/payroll.js';
import { Ledger } from '../src/econ/ledger.js';
import { Services } from '../src/lives/services.js';
import { Shoppers } from '../src/econ/shoppers.js';
import { Supply } from '../src/econ/supply.js';
import { JOBS, worksToday } from '../src/npc/jobs.js';
import { WAGES } from '../src/econ/catalog.js';
import { Walker } from '../src/npc/walker.js';
import { wageTrends } from './years.cjs';

test('the audit separates persistent wage pressure from a brief delay in paying workers',()=>{
  const review=(...amounts)=>wageTrends(amounts.map(owed=>({owed})));
  assert.deepEqual(review(0,45,60,15,0),[]);
  assert.deepEqual(review(0,45,60,90,110,0,1,2,3),[
    {type:'rising unpaid wages',firstWeek:2,lastWeek:5,weeks:4,owed:110},
    {type:'rising unpaid wages',firstWeek:7,lastWeek:9,weeks:3,owed:3}
  ]);
});

test('replanning the same blocked doorway cannot reset actual progress or push a walker into the road',()=>{
  const ctx={layout:{isOnRoad:(x,z)=>z>0},life:{blockers:(x,z)=>x>0&&Math.abs(z)<.3 ? {x:0,z:0} : null}};
  const w=new Walker(ctx),n={nav:{},position:{x:0,z:0},walkSpeed:1.3,yaw:0};
  for(let i=0;i<60;i++){
    if(i%10===0)w.go(n,5,0,{direct:true});
    w.step(n,.1,false);
  }
  assert.ok(w.stats.nudges>0);
  assert.ok(n.position.z<0);
  assert.equal(n.nav.arrived,false);
  w.stop(n);
  assert.equal(n.nav.progress,null);
});

test('a red crossing signal suspends stuck detection',()=>{
  const w=new Walker({life:{pedestrianCanCross:()=>false}});
  const n={nav:{path:[{x:5,z:0,edge:{crossing:true}}],i:0},position:{x:0,z:0},walkSpeed:1.3,yaw:0};
  for(let i=0;i<300;i++) w.step(n,.1,false);
  assert.equal(n.waitingCross,true);
  assert.deepEqual(n.position,{x:0,z:0});
  assert.equal(w.stats.nudges,0);
});

test('shops under pressure review margins gradually and return towards normal after recovery',()=>{
  const E={clock:{day:1},payroll:{loans:{bakery:700}},stats:{priceMoves:0},emit(){}};
  const supply=new Supply(E), bakery=supply.shop('bakery');
  bakery.primed=true;
  for(const it of bakery.items.values())it.sold=it.cap/2;
  const bread=bakery.items.get('bread');
  for(let i=0;i<8;i++)supply.reprice(bakery);
  const raised=bread.mult;
  assert.ok(raised>1 && raised<1.12);
  E.payroll.loans={};
  supply.reprice(bakery);
  assert.ok(bread.mult<raised && bread.mult>1);
});

test('forecasting trade allows for a changed roster without restocking or assuming today’s closure is permanent',()=>{
  const supply=new Supply({});
  const bakery=supply.shop('bakery'),item=bakery.items.values().next().value;
  const shoppers=new Shoppers({supply});
  const staff=[{jobKey:'baker'}];
  shoppers.calibrate(staff,JOBS,WAGES,worksToday,true);
  const before=bakery.calib.wages;
  item.stock=1;
  supply.isOpen=()=>false;
  staff.push({jobKey:'bakeshop'});
  shoppers.calibrate(staff,JOBS,WAGES,worksToday);
  assert.ok(bakery.calib.wages>before);
  assert.equal(item.stock,1);
  assert.ok(bakery.calib.perDay>0&&bakery.calib.perDay<1000);
});

function workplace(){
  const ledger=new Ledger({time:{day:1,clockString:()=> '10:00'}});
  const locals=[{id:'a',jobKey:'barista'},{id:'b',jobKey:'barista'}];
  const events=[];
  const econ={ledger,stats:{wages:0},npc:id=>locals.find(n=>id===n.id),
    orgName:id=>id,emit:(event,data)=>events.push([event,data])};
  ledger.open('cafe','shop','Cafe',0);
  for(const n of locals)ledger.open(n.id,'npc',n.id);
  ledger.seal();
  return {pay:new Payroll(econ),ledger,locals,econ,events};
}

test('short pay survives a new job and a reload, then spare cash is shared without creating money',()=>{
  const {pay,ledger,locals,econ,events}=workplace();
  pay.wage('a',4);pay.wage('b',2);
  assert.equal(pay.owed.get('a'),46);
  assert.equal(pay.owed.get('b'),23);
  locals[0].jobKey='banker';
  ledger.open('bank','shop','Bank',2000);
  const save=pay.serialize(), payroll=new Payroll(econ);
  payroll.load(save);
  payroll.settle();
  assert.equal(ledger.balance('bank'),2000);
  ledger.pay('outside','cafe',434.50,'sales');
  payroll.settle();
  assert.equal(ledger.balance('cafe'),400);
  assert.equal(payroll.owed.get('a'),23);
  assert.equal(payroll.owed.get('b'),11.50);
  assert.ok(ledger.balance('a')>ledger.balance('b'));
  assert.equal(save.claims[0].pence,4600);
  ledger.pay('outside','cafe',100,'sales');
  payroll.settle();payroll.settle();
  assert.equal(payroll.owed.size,0);
  assert.equal(payroll.claims.length,0);
  assert.equal(econ.stats.wages,69);
  assert.equal(events.filter(([event])=>event==='econ:backpay').length,4);
  assert.equal(ledger.audit().drift,0);
});

test('a penny of unpaid wages follows the estate and legacy totals have no invented debtor',()=>{
  const {pay,ledger}=workplace();
  ledger.pay('outside','cafe',11.49,'sales');
  pay.wage('a',1);
  pay.inherit('a','b');
  assert.equal(pay.owed.get('b'),.01);
  ledger.pay('outside','cafe',500,'sales');
  pay.settle();
  assert.equal(ledger.balance('b'),.01);
  pay.load([['b',125]]);pay.settle();
  assert.equal(pay.owed.get('b'),125);
  assert.equal(ledger.audit().drift,0);
});

function staffing(){
  const worker=(id,jobKey)=>({id,jobKey,age:29,life:{health:1}});
  const list=[worker('till','gymdesk'),worker('trainee','student')],plans=[];
  const s={list,ctx:{npcs:{replan:id=>plans.push(id)}},wd:()=>1,log(){},emit(){},remember(){},placeName:id=>id,
    changeJob(n,key){n.jobKey=key;services.index();}};
  const services=new Services(s); services.index();
  return {list,services,plans,s,worker};
}
test('a vacant counter can hire a fit adult, but not a child or a worker in hospital',()=>{
  const {list,services,plans}=staffing();
  list[1].age=17;
  assert.equal(services.hire('outfitters'),null);
  list[1].age=20;list[1].life.hospital={};
  assert.equal(services.hire('outfitters'),null);
  list[1].life.hospital=null;
  assert.equal(services.hire('outfitters'),list[1]);
  assert.deepEqual(plans,['trainee']);
  assert.equal(services.staffBy.get('outfitters')[0].jobKey,'outfitassist');
});

test('a prolonged vacancy can attract a spare counter worker without emptying the other premises',()=>{
  const {list,services,worker}=staffing();
  list.pop();
  services.unstaffed.market=3;
  assert.equal(services.hire('market'),null);
  list.push(worker('coach','trainer'));services.index();
  assert.equal(services.hire('market'),list[0]);
  assert.equal(services.staffBy.get('gym').length,1);
  assert.equal(services.staffBy.get('market')[0].jobKey,'trader');
  assert.equal(services.unstaffed.market,0);
});

test('a healthy retiree can cover a vacant charity shop without losing their pension',()=>{
  const {list,services,s,worker}=staffing();
  const pensioner=worker('pensioner','retired');
  pensioner.age=69;
  list.splice(0,list.length,pensioner);
  services.index();
  s.ctx.generations={s:{people:{pensioner:{frailty:.8}}}};
  assert.equal(services.hire('hospiceshop'),null);
  s.ctx.generations.s.people.pensioner.frailty=.12;
  assert.equal(services.hire('hospiceshop'),pensioner);
  assert.equal(pensioner.jobKey,'hospicevol');
  assert.equal(pensioner.life.pensioner,true);
});
