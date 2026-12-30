import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { DAY,TimeSystem } from '../src/core/time.js';
import * as layout from '../src/core/layout.js';
import { makeRng } from '../src/core/rng.js';
import { makeLook } from '../src/npc/look.js';
import { DEFAULT_LOOK, installAppearance, sanitizeLook } from '../src/player/appearance.js';
import { init } from '../src/wellbeing/index.js';
import { characterLook } from '../src/pixel/art/villager.js';
import { Clothes } from '../src/econ/clothes-npc.js';
import { GOODS } from '../src/econ/catalog.js';
import { ensureGarment } from '../src/econ/clothes.js';
import { residentLaundry, visibleOutfit } from '../src/econ/laundry.js';
import { experience,listenForStyle,preference,styleNotes } from '../src/econ/taste.js';

function village(){
  const time=new TimeSystem(),bus=new EventEmitter(),player={position:{x:72,z:10},stats:{}};
  const resident=(id,age)=>({id,first:id,name:id,sex:'m',age,look:makeLook(makeRng(age),{age,sex:'m'}),
    position:{x:0,z:0},rel:new Map(),life:{health:1},needs:{stress:.1},home:'cottage',at:'cottage',inside:true});
  const n=resident('Gus',35),b=resident('Ben',36),kid=resident('Jay',7);
  const list=[n,b,kid],npc=id=>list.find(n=>n.id===id);
  Object.assign(n.look,{hair:'short',beard:null,coat:null,top:'#2b3a4f'});
  Object.assign(b.look,{coat:null,top:'#b5543c',topStyle:'hoodie'});
  const ctx={layout,bus,player,time,world:{playerIndoors:'home'},npcs:{list,get:npc},lives:{divert(){}}};
  installAppearance(player,{look:{...DEFAULT_LOOK},setLook:sanitizeLook},ctx);
  const w=ctx.wellbeing=init(ctx),a=w.appearance;
  const cash={value:200000},hh={want:{Gus:'top'},wear:{}};
  const E={ctx,npc,api:{},rng:makeRng(23),emit(){},clock:{day:1},households:{of:()=>hh,payer:()=>n.id},
    ledger:{bal:()=>cash.value,note(){}}};
  const C=new Clothes(E);
  for(const v of list)C.initialLooks.set(v.id,structuredClone(v.look));
  listenForStyle(C,visibleOutfit);
  bus.emit('game:start',{first:true});
  return {ctx,time,advance:d=>{time.worldSeconds+=DAY*d;a.update();},w,a,n,b,kid,p:player,C,cash,hh};
}

test('the stillness cannot grow hair, change faces or fade a wound',()=>{
  const {a,p,time,w,advance}=village();
  w.injure(p,.36,'Hit by traffic');
  assert.equal(p.physical.marks[0].stage,'dressed');
  time.liveWhilePaused(43*365*DAY);a.update();
  assert.equal(p.physical.age,24);assert.equal(p.physical.beard,0);
  assert.equal(a.details().marks[0].stage,'dressed');
  advance(2);
  assert.equal(p.physical.beard,1);
  assert.equal(p.physical.marks[0].stage,'healing');
  advance(21);
  assert.equal(p.physical.beard,3);assert.equal(p.physical.hair,3);
  assert.equal(p.physical.marks[0].stage,'faded');
  assert.match(p.appearanceDetail,/faint scar/);
  assert.equal(p.appearance.beard,'none');
});

test('grooming works at home and survives a save, without rewriting the first portrait',()=>{
  const {a,p,w,ctx,advance,time}=village();
  advance(25);ctx.world.playerIndoors='library';
  assert.equal(a.groom('trim'),false);assert.equal(a.groom('shave'),false);
  ctx.world.playerIndoors='home';
  assert.ok(a.groom('grow'));advance(1);
  assert.equal(p.physical.beard,3);
  assert.ok(a.groom('grow'));assert.equal(p.physical.beard,3);
  assert.ok(a.groom('trim'));assert.ok(a.groom('tidy'));
  assert.equal(p.physical.beard,2);assert.ok(a.groom('tidy'));
  assert.equal(p.physical.beard,1);assert.equal(p.physical.hair,0);
  assert.ok(a.groom('shave'));assert.ok(a.groom('grow'));
  const slot=structuredClone({t:time.serialize(),p:p.serialize(),w:w.serialize()});
  a.groom('grow');advance(22);assert.equal(p.physical.beard,3);
  time.load(slot.t);p.load(slot.p);w.load(slot.w);
  advance(20);assert.equal(p.physical.beard,0);
  assert.equal(a.details().grow,false);assert.equal(a.details().firstDay,1);
  const before=p.appearance;
  p.setAppearance({...before,hair:'wavy'});a.restyled(before,p.appearance);
  assert.equal(p.physical.hair,0);assert.equal(a.details().first.hair,'short');
});

test('old saves begin with their actual look and never inherit marks from a later slot',()=>{
  const {w,a,p,advance,n}=village();
  advance(16);w.injure(n,.21,'minor');assert.equal(n.physical.marks.length,0);
  for(let i=0;i<7;i++){a.mark(n,.38,'a fall');advance(1);}
  assert.equal(new Set(n.physical.marks.map(m=>m.site)).size,3);
  const later=w.serialize();p.setAppearance({...p.appearance,hair:'buzz'});
  w.load({records:[]});
  assert.equal(n.physical.marks.length,0);assert.equal(p.physical.hair,0);
  assert.equal(a.details().first.hair,'buzz');
  w.load(later);assert.equal(n.physical.marks.length,3);
  assert.equal(a.details().first.hair,'short');
});

test('ageing changes the drawing, not the identity or the age gates',()=>{
  const {a,p,kid,advance}=village();
  const early=characterLook(p.appearance,true,p.physical);
  const small=characterLook(kid.look,false,kid.physical);
  advance(365*5);a.resident(kid,true);
  const taller=characterLook(kid.look,false,kid.physical);
  assert.ok(taller.H>small.H);assert.equal(kid.age,7);
  advance(365*40);
  const late=characterLook(p.appearance,true,p.physical);
  assert.equal(p.physical.age,69);assert.ok(late.grey>early.grey&&late.lines>0);
  assert.notEqual(late.hairColor,early.hairColor);
  assert.equal(late.eyeColor,early.eyeColor);assert.equal(late.face,early.face);
});

test('villagers wait for privacy and an awake moment to groom, and keep their scars',()=>{
  const {n,a,w,advance}=village();
  n.inside=false;w.injure(n,.42,'assault');advance(39);a.resident(n,false);
  assert.equal(n.physical.beard,3);
  n.inside=true;a.resident(n,true);assert.equal(n.physical.hair,3);
  n.life.hospital={};a.resident(n,false);assert.equal(n.physical.hair,3);
  delete n.life.hospital;a.resident(n,false);
  assert.equal(n.physical.beard,0);assert.equal(n.physical.hair,0);
  assert.equal(n.physical.marks[0].stage,'faded');
  assert.equal(a.details(n).marks[0].cause,'an assault');
});

test('dye covers grey until roots grow back, and a change in weight reaches the portrait',()=>{
  const {w,a,p,advance}=village();
  advance(50*365);
  assert.equal(p.physical.grey,8);
  const before=p.appearance;
  p.setAppearance({...before,hairColor:'#7a4e2c'});a.restyled(before,p.appearance);
  assert.equal(p.physical.grey,0);
  const baseline=characterLook(p.appearance,true,p.physical);
  for(let i=0;i<60;i++)w.meal(p,.5,false);
  advance(8);assert.equal(p.physical.grey,2);
  assert.ok(characterLook(p.appearance,true,p.physical).build.w>baseline.build.w);
});

test('an off-duty uniform wearer cannot donate the shirt on their back',()=>{
  const {n,C,hh}=village();
  hh.members=[n.id];
  n.look=makeLook(makeRng(21),{age:35,sex:'m',outfit:'police'});
  const w=C.wardrobe(n),id='cl.hoodie.2b3a4f';
  w.spare.push(id);
  residentLaundry(C,n,2,false);
  assert.ok(n.homeLook);assert.ok(C.owned(n).worn.includes(id));
  assert.equal(C.donate.clearOut(hh,'spring clean',n),0);
  assert.ok(w.spare.includes(id));
  n.inside=false;residentLaundry(C,n,0,false);
  assert.equal(C.donate.clearOut(hh,'spring clean',n),1);
  assert.deepEqual(hh.bag,[id]);
});

test('a real exchange with a friend can change the next outfit and preferences fade',()=>{
  const {ctx,n,b,C,advance}=village();
  const talk=()=>ctx.bus.emit('npc:chat',{a:n,b,lines:[[],[]]});
  const red='cl.hoodie.b5543c',navy='cl.hoodie.2b3a4f';
  experience(C,n);talk();assert.equal(styleNotes(C,n).notes.length,0);
  n.rel.set(b.id,{aff:64});
  ctx.bus.emit('npc:chat',{a:n,b,lines:[]});assert.equal(styleNotes(C,n).notes.length,0);
  talk();talk();assert.equal(styleNotes(C,n).notes.length,1);
  assert.match(styleNotes(C,n).notes[0].text,/Ben/);
  const score=preference(C,n,red);
  assert.ok(score>preference(C,n,navy));
  C.wardrobe(n).spare.push(navy,red);residentLaundry(C,n,22,false);
  assert.equal(n.look.top,'#b5543c');assert.equal(n.look.topStyle,'hoodie');
  const saved=structuredClone(C.serialize());C.load(saved);
  assert.equal(preference(C,n,red),score);
  advance(40);assert.ok(preference(C,n,red)<score/4);
});

test('money pressure and a soaking change choices while stock and price caps still bind',()=>{
  const {n,C,cash,ctx,advance,hh}=village();
  n.inside=false;ctx.world.weather='rain';cash.value=3000;
  for(let d=0;d<3;d++){advance(1);experience(C,n);}
  assert.match(styleNotes(C,n).summary,/practical.*price/);
  assert.ok(preference(C,n,'cl.raincoat.2f6f7a')>preference(C,n,'cl.woolcoat.2f6f7a'));
  const items=new Map();
  for(const [id,price,stock] of [['cl.tee.ffffff',4,1],['cl.hoodie.2b3a4f',12,1],['cl.sweat.5b6f7f',9,0]]){
    ensureGarment(GOODS,null,id);items.set(id,{id,price,stock});
  }
  let sold;
  C.E.supply={shop:()=>({items,def:{title:'Shop'}})};
  C.E.buy=(buyer,place,id)=>{sold=id;return {ok:true,price:4};};
  assert.ok(C.buyFor(n,n.id,'supermarket',hh,{for:n.id}).ok);
  assert.equal(sold,'cl.tee.ffffff');
  cash.value=400000;ctx.world.weather='clear';advance(24);experience(C,n);
  assert.doesNotMatch(styleNotes(C,n).summary,/watches the price/);
});
