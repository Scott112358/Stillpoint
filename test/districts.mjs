import test from 'node:test';
import assert from 'node:assert/strict';
import { bus } from '../src/core/events.js';
import * as layout from '../src/core/layout.js';
import { makeU, money } from '../src/town/util.js';
import { Districts } from '../src/town/districts.js';
import { mapHomes } from '../src/town/district-profile.js';
import { areaPage } from '../src/ui/districts.js';
import { esc } from '../src/ui/phone-kit.js';

function survey(){
  const people=Array.from({length:8},(_,i)=>({
    id:'n'+i,age:22+i*3,home:i<4?'hill':'lane',role:'townsfolk',traits:[],
    name:'Resident '+i,cash:i===0?101:i<3?50:200+i,life:{hobbies:i<3?['reading','painting']:['reading']}
  }));
  const history=[],memories=[],firms=[];
  const ctx={time:{day:1,hour:9},bus:new bus.constructor(),
    layout:{RESIDENCES:[{id:'hill',x:2,z:100,block:[0,0]},{id:'lane',x:4,z:0,block:[0,1]}],
      ROADS:[{axis:'x',start:0,end:8,fixed:0}]},
    npcs:{list:people,get:id=>people.find(n=>n.id===id)},
    generations:{moves:{view:()=>({history})}}};
  const T=ctx.town={U:makeU(ctx),council:{affordable:{view:()=>null}}};
  T.U.remember=(id,text)=>memories.push({id,text});
  const D=T.districts=new Districts(T);
  ctx.econ={account:id=>({balance:ctx.npcs.get(id).cash}),ventures:{localFirms:()=>firms},
    mortgages:{quote(id){const price=D.forHome(id).priceFactor*500;return {price,deposit:price/5};},
      rents(id){const d=D.forHome(id);return {private:d.rentFactor*10,bank:d.bankRentFactor*10};}}};
  const tick=(day,hour=9)=>{Object.assign(ctx.time,{day,hour});D.tick();};
  tick(1);
  return {ctx,T,D,tick,people,history,memories,firms};
}

test('every original address and each potential development maps to its physical street',()=>{
  const mapped=mapHomes(layout);
  assert.equal(mapped.size,layout.RESIDENCES.length+layout.FLATS.length+layout.HOUSING_SITES.length);
  for(const p of mapped.values())assert.ok(Number.isFinite(p.quiet)&&p.quiet>=0&&p.quiet<=1);
  const {T,ctx}=survey();
  ctx.layout=layout;
  const district=new Districts(T);
  let stage=3;
  T.council.office={planning:{stage:()=>stage}};
  ctx.econ.mortgages.quote=()=>({price:300,deposit:60});
  district.tick();
  assert.equal(district.forHome('flat_loft_supermarket'),undefined);
  stage=4;ctx.time.hour++;district.tick();
  assert.equal(district.forHome('flat_loft_supermarket').name,'Lantern Way');
  assert.equal(district.forHome('res_east1').name,'Gorse Close');
  assert.equal(district.forHome('flat_loft_library').id,district.forHome('flat_loft_market').id);
});

test('a local speciality stands out against a common pastime, travels with its people and affects choices',()=>{
  const {D,people,firms,ctx,tick}=survey();
  const artist={life:{hobbies:['painting']}};
  assert.equal(D.forHome('hill').leader,'arts');
  assert.equal(D.forHome('lane').leader,'books');
  assert.ok(D.preference(artist,'hill')>D.preference(artist,'lane'));
  assert.match(D.describe('hill'),/Quiet streets/);
  firms.push({owner:'n0',kind:'artist'});
  people.forEach(n=>n.home=n.home==='lane'?'hill':'lane');
  ctx.bus.emit('generations:roster');
  tick(1);
  assert.equal(D.forHome('hill').leader,'books');
  assert.equal(D.forHome('lane').leader,'arts');
  assert.equal(D.forHome('lane').profiles.arts.businesses,1);
  assert.ok(D.preference(artist,'lane')>D.preference(artist,'hill'));
  assert.equal(D.preference(artist,'absent'),0);
  assert.equal(D.forHome('hill').priceFactor,1);
  assert.equal(D.view()[0].trend.length,1);
});

test('observed help, participation and nearby reports affect the street once and fade after a week',()=>{
  const {D,ctx,tick}=survey();
  const signal=kind=>ctx.bus.emit('society:event',{kind,npcs:['n0','n1'],place:'pier'});
  signal('help');signal('help');signal('outing');
  ctx.bus.emit('justice:report',{at:{x:3,z:100}});
  ctx.bus.emit('justice:report',{at:{x:400,z:100}});
  tick(1,10);
  const a=D.forHome('hill');
  assert.match(a.identity,/Neighbours helping/);
  assert.equal(a.incidents,1);
  assert.equal(a.profiles.coast.outings,1);
  assert.ok(a.quiet<1);
  assert.equal(D.forHome('lane').help,0);
  tick(8);
  assert.equal(D.forHome('hill').incidents,0);
  assert.equal(D.forHome('hill').help,0);
  assert.equal(D.forHome('hill').profiles.coast.outings,0);
});

test('daily limits, deposits, personal memories and history persist without price drift within a day',()=>{
  const {D,tick,memories,T}=survey();
  assert.equal(D.forHome('hill').short,2);
  tick(2);
  const d=D.forHome('hill');
  assert.equal(d.priceFactor,1.015);
  assert.equal(d.rentFactor,1.002);
  assert.equal(d.short,3);
  assert.equal(d.youngShort,3);
  assert.match(memories.find(m=>m.id==='n0').text,/out of reach/);
  assert.ok(D.forHome('lane').priceFactor<1);
  const save=D.serialize();
  D.load(JSON.parse(JSON.stringify(save)));
  assert.deepEqual(D.serialize(),save);
  tick(2,15);
  assert.equal(D.forHome('hill').priceFactor,d.priceFactor);
  assert.equal(memories.length,1);
  T.council.affordable.view=id=>id==='alma'?{stage:'relief',until:8}:null;
  assert.equal(D.forHome('hill').bankRentFactor,d.rentFactor*.85);
  assert.equal(D.forHome('lane').bankRentFactor,D.forHome('lane').rentFactor);
  T.council.affordable.view=()=>null;
  for(let day=3;day<70;day++){
    const {priceFactor,rentFactor}=D.forHome('hill');tick(day);
    assert.ok(Math.abs(D.forHome('hill').priceFactor-priceFactor)<=.015001);
    assert.ok(Math.abs(D.forHome('hill').rentFactor-rentFactor)<=.008001);
  }
  assert.equal(D.view()[0].trend.length,28);
  D.load();tick(70);
  assert.equal(D.forHome('hill').priceFactor,1);
  assert.equal(D.view()[0].trend.length,1);
});

test('a rising market alone is insufficient evidence for displacement, and moves are counted only once',()=>{
  const {D,people,tick,history}=survey();
  for(let day=2;day<=7;day++)tick(day);
  assert.ok(D.forHome('hill').growth>5);
  assert.equal(D.forHome('hill').changing,false);
  people[7].home='hill';people[1].home='lane';
  history.push({day:7,from:'lane',to:'hill',kind:'rent',reason:'work',ids:['n7']},
    {day:7,from:'hill',to:'lane',kind:'share',reason:'bills',ids:['n1'],previousRent:20,rentAfter:25,cheaperShare:true},
    {day:7,from:'hill',to:'lane',kind:'return',reason:'bills',ids:['n3']});
  tick(7,10);tick(7,11);
  const d=D.forHome('hill');
  assert.equal(d.changing,true);
  assert.deepEqual([d.above,d.incoming,d.leaving],[1,1,1]);
  tick(21);
  assert.equal(D.forHome('hill').changing,false);
  assert.equal(D.forHome('hill').leaving,0);
});

test('public reports escape names and only the player phone offers a petition signature',()=>{
  const {D}=survey(),areas=D.view();
  areas[0].campaign={name:'<unsafe>',organiser:'<b>',stage:'petition',close:4,
    signers:['<b>'],modelSigners:1,needed:3,id:'alma',signed:false};
  const helpers={note:esc,line:(k,v)=>esc(k)+esc(v),money};
  const phone=areaPage(areas,helpers,false),observer=areaPage(areas,helpers,true);
  assert.match(phone,/data-sign-area="alma"/);
  assert.doesNotMatch(phone,/<unsafe>/);
  assert.doesNotMatch(observer,/data-sign-area/);
  assert.match(observer,/1 model · 0 local/);
  assert.match(observer,/village-wide/);
});
