import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { AnimalCare } from '../src/life/animal-care.js';
import { species } from '../src/life/animal-memory.js';
import { createInventory } from '../src/player/needs.js';
import { yardActions } from '../src/rural/yard-actions.js';

function world(name='deer',dist=4){
  const bus=new EventEmitter(),time={worldSeconds:3600};
  const player={position:{x:0,y:0,z:dist},forward:{x:0,z:-1},speed:0};
  const raw={id:'raw',friendship:0};
  const a={id:'animal_1',species:name,position:{x:0,y:0,z:0},radius:.5,raw};
  const b={...a,id:'animal_2',position:{x:1.5,y:0,z:0},raw:{}};
  const list=[a,b];
  const ctx={player,bus,time,world:{},animals:{list,get:id=>list.find(q=>q.id===id)},
    awareness:{canSee:()=>true}};
  const inv=player.inventory=createInventory(ctx,player);
  const care=ctx.animalCare=new AnimalCare(ctx);
  const step=(count=1)=>{for(let i=0;i<count;i++){time.worldSeconds+=2;care.observe(a,.1);care.update();}};
  return {ctx,a,b,care,player,raw,time,inv,step};
}

test('watching requires stillness, changes one individual, and survives save and load',()=>{
  const {a,b,care,step}=world();
  const base=care.info(a).trust;
  step();
  assert.equal(care.focus,a);
  care.actions(a).find(x=>x.key==='E').run();
  assert.equal(care.info(a).trust,base);
  step(30);
  assert.ok(care.info(a).trust>base);
  assert.equal(care.info(b).trust,base);
  const data=care.serialize();
  care.load(JSON.parse(JSON.stringify(data)));
  assert.equal(care.info(a).last,'waited quietly');
  assert.deepEqual(care.serialize(),data);
  care.load();
  assert.equal(care.info(a).trust,base);
});

test('chasing and repeated crowding cause flight and lasting distrust, fear eases over time',()=>{
  const {a,b,care,player,time,step}=world();
  const base=care.info(a).trust;
  step();
  for(let i=0;i<4;i++){player.position.z-=.48;step();}
  assert.equal(care.info(a).intent,'flee');
  assert.ok(care.info(a).trust<base);
  assert.equal(care.info(b).trust,base);
  const trust=care.info(a).trust;
  care.load(care.serialize());
  time.worldSeconds+=3600;
  assert.equal(care.info(a).trust,trust);
  assert.equal(care.info(a).fear,0);
  assert.equal(care.info(a).intent,'idle');
  step();
  for(let i=0;i<6;i++){player.position.z-=.08;step();}
  assert.equal(care.info(a).last,'crowded');
});

test('feeding checks bag, distance, consent, pause and stale controls before spending exactly once',()=>{
  const {ctx,a,care,player,time,inv,step}=world();
  step();
  const feed=care.actions(a).find(x=>x.key==='F').run;
  assert.equal(feed(),false);
  inv.add('apple',2);inv.add('chocolate');
  assert.equal(care.feed(a,'chocolate'),false);
  player.position.z=5;
  assert.equal(feed(),false);
  player.position.z=4;
  time.paused=true;
  assert.equal(feed(),false);
  time.paused=false;
  ctx.awareness.canSee=()=>false;
  assert.equal(feed(),false);
  assert.equal(care.observe(a,.1).visible,false);
  ctx.awareness.canSee=()=>true;
  a.flying=true;
  assert.equal(feed(),false);
  a.flying=false;
  ctx.bus.once('inventory:remove',()=>assert.equal(feed(),false));
  assert.equal(feed(),true);
  assert.equal(feed(),false);
  care.load(care.serialize());
  assert.equal(feed(),false);
  assert.equal(inv.count('apple'),1);
  assert.equal(inv.count('chocolate'),1);
  time.worldSeconds+=3000;
  care.frighten(a);
  assert.equal(feed(),false);
  assert.equal(inv.count('apple'),1);
});

test('diet and stroke consent differ between species, accepting food never forces petting',()=>{
  for(const [name,s] of Object.entries(species)){
    const {a,inv,player,care,step}=world(name,s.offer-.1);
    const id=s.food[0];
    if(name==='hare'){step();care.watch(a);step(30);}
    inv.add(id,1);assert.ok(care.feed(a,id),name);
    assert.equal(inv.count(id),0,name);
    player.position.z=1.2;
    if(!s.pet)assert.equal(care.pet(a),false,name);
    if(name==='deer')assert.equal(care.pet(a),false,name);
  }
});

test('gradual familiarity allows the deer to approach, respectful petting is rate limited',()=>{
  const {a,inv,player,care,time,step}=world();
  inv.add('apple',6);
  for(let i=0;i<6;i++){
    assert.ok(care.feed(a,'apple'));
    time.worldSeconds+=2800;
  }
  step();
  assert.equal(care.info(a).intent,'approach');
  player.position.z=1.4;
  assert.ok(care.pet(a));
  assert.equal(care.pet(a),false);
});

test('yard shift remains on E, owned meals are separate, and a village cat may decline',()=>{
  const {ctx,care,a,inv,raw}=world('cow',1.5);
  const acts=yardActions({ctx},{animal:true,id:a.id,kind:'cow'});
  assert.deepEqual(acts.map(t=>t.key),['E','F','G']);
  assert.match(acts[0].label,/Check cow/);
  inv.add('apple');acts[1].run();assert.equal(inv.count('apple'),0);
  a.species='cat';ctx.life={pets:{pet(){}}};
  assert.equal(care.pet(a),false);
  assert.equal(care.info(a).last,'declined a stroke');
  a.id='miggles';
  assert.equal(care.feed(a,'catfood'),false);
  assert.ok(care.pet(a,()=>raw.petT=5));
  assert.equal(raw.petT,5);
});
