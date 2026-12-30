import test from 'node:test';
import assert from 'node:assert/strict';
import { Services } from '../src/econ/services.js';
import { TRADES } from '../src/econ/trades.js';
import { Households } from '../src/econ/households.js';
import { buildGraph } from '../src/life/graph.js';
import { Dispatch } from '../src/life/dispatch.js';
import * as layout from '../src/core/layout.js';

function village(){
  const people={},visits=[],payments=[],news=[];
  const resident=(id,age=38,home='res_a')=>people[id]={id,age,home,role:'townsfolk',first:id,name:id,
    life:{happy:.5,health:.9,today:{},bike:true,fitness:.5},needs:{social:.1,energy:.4,stress:.7}};
  const a=resident('A',70),b=resident('B'),child=resident('C',7),w=resident('W',40,'res_b');
  const p={position:{...layout.placePos('home')},stats:{energy:55,mood:50},appearance:{top:'shirt',pattern:'plain'},
    teleport(x,z){Object.assign(this.position,{x,z});},setAppearance(x){this.appearance=x;}};
  const ctx={player:p,layout,time:{hour:11,worldSeconds:39600,day:1,simDt:1},world:{},
    lives:{divert:(id,job)=>visits.push({id,...job}),mess:()=>.7,cleanWindows:id=>ctx.cleaned=id},
    wellbeing:{assistedWash:n=>ctx.washed=n},pursuits:{serialize:()=>({bike:true,metres:0,dog:{exercise:15}}),
      dogWalk:()=>ctx.walked=true,tuneBike:()=>ctx.tuned=true}};
  const E={ctx,clock:{day:1},livesReal:()=>false,npc:id=>people[id],npcList:()=>Object.values(people),
    powerTariff:1,shockActive:()=>false,earns:()=>true};
  E.households=new Households(E);E.households.build(E.npcList(),()=>.5);
  const h=E.households.of(a.id);
  const V=E.ventures={E,state:{},day:1,worker:()=>w.id,
    sale:(...args)=>!!payments.push(args),news:(f,text)=>news.push(text)};
  const S=V.services=new Services(V);
  const firm=kind=>({id:kind,kind,name:kind,price:TRADES[kind].price,owner:w.id,staff:[]});
  function order(kind,id='player',key){
    const f=firm(kind),o=S.options(f,id);
    assert.ok(o.length,kind+' available to '+id);
    assert.ok(o.every(q=>q.need>0&&q.need<=1&&q.price===f.price));
    const result=S.order(f,id,key??o[0].id);
    assert.equal(result.ok,true,result.text);
    return result;
  }
  return {ctx,V,E,S,firm,order,p,a,b,child,w,h,visits,payments,news};
}
test('a rejected or obsolete booking changes neither people nor schedules',()=>{
  const {S,V,firm,visits,p,payments}=village();
  const f=firm('coach');
  assert.equal(S.order(f,'player','forged').ok,false);
  assert.equal(payments.length,0);
  V.sale=()=>false;
  assert.equal(S.order(f,'player','coach').ok,false);
  assert.equal(p.stats.mood,50);
  assert.equal(visits.length,0);
  assert.ok(S.options(f,'player').length);
  V.worker=()=>null;
  assert.equal(S.options(f,'player').length,0);
});
test('childcare, personal care and coaching support real residents',()=>{
  const {order,visits,a,child,ctx,S,firm}=village();
  order('childcare',a.id);
  assert.equal(visits[0].place,a.home);
  assert.ok(child.needs.social>.1&&a.needs.energy>.4);
  assert.equal(S.options(firm('childcare'),'player').length,0);
  order('carer',a.id);assert.equal(ctx.washed,a);
  const stress=a.needs.stress;order('coach',a.id);assert.ok(a.needs.stress<stress);
});
test('dog walks and bike jobs require ownership and activate the relevant pursuit',()=>{
  const {order,visits,ctx,p,firm,S}=village();
  assert.equal(S.options(firm('dogwalker'),'player').length,0);
  p.__dog={name:'Pip'};order('dogwalker');
  assert.equal(visits[0].place,'park');assert.ok(ctx.walked);
  order('bike');assert.ok(ctx.tuned);
  ctx.pursuits.serialize=()=>({bike:false});
  assert.equal(S.options(firm('bike'),'player').length,0);
});
test('gardens yield food, cleaning reduces mess and tailoring delays replacement',()=>{
  const {order,a,h,p,ctx}=village();
  const before=h.pantry.food;
  order('gardener',a.id);assert.equal(h.pantry.food,before+3);
  order('cleaner',a.id);assert.equal(ctx.cleaned,h.id);
  h.wear.A=1.1;h.want={A:'legs'};order('tailor',a.id);
  assert.ok(h.wear.A<1&&!h.want.A);
  order('tailor','player','check');assert.equal(p.appearance.pattern,'check');
});
test('home repairs last six weeks, cover all members and survive a save change',()=>{
  const {order,S,E,V,firm,h,p,ctx}=village();
  const before=E.households.bill(h).power;
  for(let day=1;day<=42;day++){
    V.day=day;
    if(S.options(firm('electrician'),'A').length)break;
  }
  order('electrician','A');assert.equal(S.options(firm('electrician'),'B').length,0);
  assert.ok(E.households.bill(h).power<before);
  const saved=structuredClone(V.state);V.state={};assert.equal(E.households.bill(h).power,before);
  V.state=saved;assert.ok(E.households.bill(h).power<before);
  for(const k of ['joiner','plasterer','plumber','electrician'])order(k);
  ctx.world.playerIndoors='home';S.hour();S.hour();assert.equal(p.stats.energy,63);
  V.day+=42;S.daily();assert.equal(E.households.bill(h).power,before);
});
test('three energy surveys lower real bills across the village for four weeks',()=>{
  const {V,E,order,h,news,S}=village();
  const bill=()=>E.households.bill(h).power,before=bill();
  order('scientist','A');order('scientist','B');assert.equal(bill(),before);
  order('scientist');assert.equal(news.length,1);assert.equal(bill(),+(before*.95).toFixed(2));
  assert.equal(S.powerFactor('res_b'),.95);
  V.day+=28;S.daily();assert.equal(bill(),before);
});
function cabRide(){
  const {ctx,order,p,w}=village(),G=buildGraph(layout);
  const dispatch=Object.assign(Object.create(Dispatch.prototype),{G,traffic:{sirens:[],_pickTurn:()=>null}});
  ctx.life={dispatch,spawnVehicle:(kind,opt)=>({id:'cab',kind,active:true,path:G.laneById.get(opt.laneId),s:opt.s,speed:0,half:2})};
  w.setOverride=o=>w.override=o;
  p.enterVehicle=(vehicle,{taxi})=>p.riding={taxi,vehicle};
  p.exitVehicle=({stop})=>{p.riding.release();p.riding=null;p.teleport(stop.x,stop.z);};
  order('taxi','player','hospital');
  return {ctx,p,w};
}
test('player cab uses village lanes, stays put during a pause and releases on arrival',()=>{
  const {ctx,p,w}=cabRide();
  const ride=p.riding,v=ride.vehicle;
  assert.ok(ride.taxi&&v.keep&&v.stopLane&&v.goalLane);
  assert.equal(w.override.taxiFare,v.id);
  v.path=v.stopLane;v.s=v.stopAt-v.half;
  ctx.time.simDt=0;ride.checkArrival();assert.equal(p.riding,ride);
  ctx.time.simDt=.1;ride.checkArrival();assert.ok(!p.riding&&!v.keep&&!v.goalLane&&!v.stopLane);
  assert.equal(w.override,null);
  assert.deepEqual(p.position,layout.placePos('hospital'));
});
test('a stranded cab completes the paid journey and preserves an intervening override',()=>{
  const {p,w}=cabRide(),ride=p.riding;
  w.override={type:'hide',emergency:true};
  for(let i=0;i<120;i++)ride.checkArrival();
  assert.equal(p.riding,null);
  assert.equal(w.override.emergency,true);
  assert.deepEqual(p.position,layout.placePos('hospital'));
});
test('NPC fares shorten an existing long walk and preserve the destination',()=>{
  const {a,order,ctx}=village();
  Object.assign(a,{goal:{kind:'place',place:'hospital',x:0,z:150},nav:{path:[1]},position:{x:0,z:0},
    teleport(x,z){Object.assign(this.position,{x,z});}});
  order('taxi','A');
  assert.ok(a.hidden&&a.driving.until>ctx.time.worldSeconds);
  assert.equal(a.driving.place,'hospital');assert.equal(a.position.z,150);
});
