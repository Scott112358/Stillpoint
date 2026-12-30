import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { makeRng } from '../src/core/rng.js';
import { DEFAULT_LOOK, OPTIONS, installAppearance, sanitizeLook, randomLook } from '../src/player/appearance.js';
import { createInventory } from '../src/player/needs.js';
import { characterLook, animation } from '../src/pixel/art/villager.js';
import { expression } from '../src/pixel/art/expressions.js';
import { Clothes } from '../src/econ/clothes-npc.js';
import { garment } from '../src/econ/clothes.js';
import { laundryStatus,residentLaundry,visibleOutfit } from '../src/econ/laundry.js';
import { makeLook } from '../src/npc/look.js';

function setup(home=true) {
  const ctx={bus:new EventEmitter(),world:{playerIndoors:home?'home':null},time:{worldSeconds:0,day:1}};
  const p=ctx.player={};
  p.inventory=createInventory(ctx,p);
  p.serialize=()=>({items:p.inventory.serialize()});
  p.load=d=>p.inventory.load(d?.items);
  installAppearance(p,{look:DEFAULT_LOOK,setLook:sanitizeLook},ctx);
  const n={id:'test',name:'Jay',age:25,at:'house',home:'house',inside:true,life:{},
    look:makeLook(makeRng(123),{age:25,sex:'m'})};
  const C=new Clothes({ctx,npc:()=>n});
  C.initialLooks.set(n.id,structuredClone(n.look));
  return {ctx,p,n,C,home:()=>{ctx.world.playerIndoors='home';},advance:h=>{ctx.time.worldSeconds+=h*3600;}};
}

test('old looks load with validated features. Cut, fabric, glasses and eyes reach the drawing',()=>{
  assert.deepEqual(sanitizeLook({}),DEFAULT_LOOK);
  for(const body of ['male','female'])for(const {id} of OPTIONS.hair[body])
    assert.equal(sanitizeLook({body,hair:id}).hair,id);
  const bad=sanitizeLook({detail:'<img>',face:'fake',brows:null,eyeColor:'red',beard:'hmm'});
  assert.deepEqual(bad,DEFAULT_LOOK);
  const gold='#ffd280', l=characterLook(sanitizeLook({accessory:'glasses',accessoryColor:gold,beard:'tache',
    eyeColor:'#222211',face:'round',top:'hoodie',pattern:'check',detail:'freckles'}),true);
  assert.equal(l.glasses,gold);assert.equal(l.topStyle,'hoodie');assert.equal(l.pattern,'check');
  assert.equal(l.beard,'tache');assert.equal(l.eyeColor,'#222211');assert.equal(l.detail,'freckles');
  for(let i=0;i<60;i++){
    const a=randomLook(makeRng(i));assert.deepEqual(sanitizeLook(a),a);
  }
});

test('mood, illness, sleep, blinking and speech drive the visible pose',()=>{
  assert.equal(expression({mood:'cheerful'}),'happy');
  assert.equal(expression({mood:'cheerful',life:{ill:{}}}),'tired');
  assert.equal(expression({goalBlock:{kind:'sleep'}}),'asleep');
  assert.equal(expression({needs:{stress:.91}}),'worried');
  assert.equal(expression({stats:{mood:10}}),'worried');
  assert.equal(expression({stats:{mood:86}},undefined,{condition:'Flu'}),'tired');
  assert.equal(expression({stats:{mood:86}},undefined,{condition:'Well'}),'happy');
  assert.equal(characterLook({outfit:'scrubs'}).topStyle,'scrubs');
  assert.equal(expression({},'cold'),'cross');
  assert.ok(animation('talk',0).speaking);assert.ok(!animation('talk',.18).speaking);
  assert.ok(animation('idle',4.34).blink);assert.ok(!animation('idle',4).blink);
});

test('change at home starts a two-hour wash. No duplicate, early wear or lost custom print on reload',()=>{
  const {p,advance,ctx}=setup();
  p.setAppearance({...p.appearance,pattern:'sprig',topColor:'#236382',hair:'wavy',detail:'mole'});
  const laundry=p.laundry, old=p.wornItems().find(w=>w.sub==='top').id;
  const other=laundry.inspect().clean.find(id=>garment(id).sub==='top');
  laundry.tick(20);assert.equal(p.dirtyClothes,true);
  assert.ok(!p.wearItem('cl.knit.ff0000',true).ok);
  assert.ok(p.wearItem(other,true).ok);
  assert.equal(p.dirtyClothes,false);assert.equal(p.appearance.pattern,'plain');
  assert.equal(laundry.inspect().loads[0].minutes,120);assert.ok(!p.inventory.has(old));
  advance(1);const saved=structuredClone(p.serialize()), savedTime=ctx.time.worldSeconds;
  assert.ok(!p.wearItem(old,true).ok);
  advance(1);assert.ok(p.wearItem(old,true).ok);
  ctx.time.worldSeconds=savedTime;
  p.load(saved);assert.ok(!p.wearItem(old,true).ok);
  assert.equal(laundry.inspect().loads[0].minutes,60);
  advance(1);laundry.tick(0);laundry.tick(0);
  assert.equal(laundry.inspect().clean.filter(id=>id===old).length,1);
  assert.ok(p.wearItem(old,true).ok);
  assert.equal(p.appearance.pattern,'sprig');assert.equal(p.appearance.detail,'mole');
  assert.equal(p.appearance.topColor,'#236382');assert.equal(p.inventory.count(other),1);
});

test('changing away carries dirty clothes home. World time, not personal elapsed time, runs the machine',()=>{
  const {p,home,advance}=setup(false);
  const coat=p.wornItems().find(w=>w.sub==='coat').id;
  p.laundry.tick(50);assert.ok(p.takeOff('coat').wash);advance(4);
  assert.ok(!p.inventory.has(coat));
  assert.ok(!p.wearItem(p.laundry.inspect().clean[0],true).ok);
  assert.equal(p.laundry.inspect().loads[0].minutes,null);
  home();p.laundry.tick(1);p.laundry.tick(2);
  assert.equal(p.laundry.inspect().loads[0].minutes,120);
  advance(2);assert.ok(p.laundry.inspect().clean.includes(coat));
  assert.ok(p.dirtyClothes,'the dirty shirt and trousers still need washing');
});

test('saves predating laundry get just one change. A clean purchase returns old clothes to the bag',()=>{
  const {p}=setup();
  p.load({look:{hair:'curly'},items:[]});
  assert.equal(p.laundry.inspect().clean.length,2);
  const spare=p.laundry.inspect().clean[1];assert.ok(p.wearItem(spare,true).ok);
  const saved=p.serialize();p.load(saved);p.load(saved);
  assert.equal(p.laundry.inspect().clean.length,1);
  assert.equal(p.inventory.list().length,1);
  assert.equal(p.appearance.hair,'curly');
});

test('a villager must be awake and home. An owned spare is worn without a new sale',()=>{
  const {n,C,advance,ctx}=setup(),w=C.wardrobe(n);
  w.spare.push('cl.hoodie.8fa58a');
  n.inside=false;residentLaundry(C,n,23,false);
  assert.equal(n.dirtyClothes,true);assert.equal(w.spare.length,1);
  n.inside=true;n.at='friend';residentLaundry(C,n,1,false);
  assert.equal(w.spare.length,1);
  n.at=n.home;residentLaundry(C,n,1,true);assert.equal(w.spare.length,1);
  ctx.time.paused=true;residentLaundry(C,n,0,false);assert.equal(w.spare.length,1);
  ctx.time.paused=false;residentLaundry(C,n,.01,false);
  assert.equal(w.spare.length,0);assert.equal(n.look.top,'#8fa58a');assert.equal(n.look.topStyle,'hoodie');
  assert.equal(C.stats.bought,0);assert.equal(n.dirtyClothes,false);
  const saved=structuredClone(C.serialize());advance(1);C.load(saved);
  assert.equal(laundryStatus(C,n).loads[0].minutes,60);
  assert.equal(n.look.top,'#8fa58a');
  advance(1);residentLaundry(C,n,0,false);
  assert.equal(laundryStatus(C,n).clean.length,3);
  assert.equal(laundryStatus(C,n).loads.length,0);
});

test('off-duty clothes do not replace a uniform or its work equipment',()=>{
  const {n,C,advance}=setup();
  n.look=makeLook(makeRng(14),{age:32,sex:'f',outfit:'police'});
  const uniform=structuredClone(n.look);
  n.inside=false;residentLaundry(C,n,22,false);
  n.inside=true;residentLaundry(C,n,.1,false);
  assert.equal(n.homeLook.vest,null);assert.equal(n.homeLook.hat,null);
  assert.ok(laundryStatus(C,n).washing);
  advance(2);n.inside=false;residentLaundry(C,n,2,false);
  assert.deepEqual(n.look,uniform);assert.equal(n.homeLook,undefined);
  assert.equal(laundryStatus(C,n).washing,false);
});

test('changing early keeps the time worn and a shop label survives a wash',()=>{
  const {p,advance}=setup();
  const id='cl.gansey.2b3a4f', g=garment(id);
  p.inventory.add({...g,wear:{sub:g.sub}});
  const jumper=p.wornItems().find(w=>w.sub==='top').id;
  assert.ok(p.inventory.use(id));
  p.laundry.tick(16);
  assert.ok(p.inventory.use(jumper));
  assert.ok(p.inventory.use(id));
  assert.equal(p.laundry.inspect().wear.top,'Worn');
  p.laundry.tick(4);
  assert.ok(p.inventory.use(jumper));
  assert.equal(p.laundry.inspect().loads[0].id,id);
  advance(2);
  assert.ok(p.wearItem(id,true).ok);
  assert.equal(p.wornItems().find(w=>w.sub==='top').id,id);
  assert.equal(p.laundry.inspect().wear.top,'Clean');
});

test('a coat is hung up at home and goes back on outside',()=>{
  const {n}=setup();
  n.look.coat={color:'#123456',len:.5};
  assert.equal(visibleOutfit(n).coat,null);
  const home=visibleOutfit(n);
  assert.equal(visibleOutfit(n),home);
  n.look.top='#e7a9b8';n.lookV=2;
  assert.equal(visibleOutfit(n).top,n.look.top);
  n.inside=false;
  assert.equal(visibleOutfit(n).coat.color,'#123456');
});
