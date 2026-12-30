import test from 'node:test';
import assert from 'node:assert/strict';
import { init } from '../src/justice/index.js';
import { fitPublic } from '../src/world/fit-public.js';
import * as layout from '../src/core/layout.js';
import { makeRng } from '../src/core/rng.js';

function fixture() {
  const events = new Map(), calls = [], notes = [];
  const bus = { on(k, f) { events.set(k, f); }, emit(k, e) { events.get(k)?.(e); } };
  const W = { L: layout, interiors: {}, surfaces: {}, reserved: [], furniture: [], colliders: [] };
  fitPublic(W, layout.place('police'));
  const person = (id,x) => ({ age: 30, position: { x, z: 0 }, id, name: id, home: id,
    needs: { social: 0.8, money: 0.8 }, life: { happy: 0.6 }, rel: new Map(),
    remember(t) { notes.push(t); }, setOverride(o) { this.override = o; },
    teleport(x,z) { this.position = { x,z }; }, lockControls() { this.lock = true; }, unlockControls() { this.lock = false; } });
  const player = person('player', 0), victim = person('Ali', 1), officer = person('Pat', 25), adult = person('Bea', 2);
  officer.jobKey = 'police'; officer.goalBlock = { kind:'work', place:'police' };
  const list = [victim, officer, adult];
  const bank = { player:100, Ali:100, Pat:100, Bea:100, council:0 };
  const econ = { account(id) { return { balance:bank[id] }; }, pay(a,b,n) {
    if (bank[a] < n) return 0;
    bank[a] -= n; bank[b] += n; return n;
  } };
  let qty=1;
  const trade = { contents: () => [{id:'tea',name:'tea',qty}], take() { qty--; return true; }, give() { qty++; return true; } };
  const ctx={ player, time:{worldSeconds:7200,hour:2}, bus, npcs:{list,get:id=>list.find(n=>n.id===id)}, layout,
    world:W, econ, rng:makeRng(8), trade,
    phones:{call(...args){ calls.push(args); }}, wellbeing:{injure(n,damage){n.life.injury=damage;},aid(n){n.life.injury=0;}} };
  const j=init(ctx), step=s=>{ctx.time.worldSeconds+=s;j.update(s);};
  return {ctx,j,step,notes,bank,officer,victim,adult,calls,player};
}
test('theft moves goods once, sends a real call and pursues a reported location',()=>{
  const {j,ctx,step,calls,player,bank,officer,victim}=fixture();
  assert.ok(j.steal(victim,'tea').ok);
  assert.equal(ctx.trade.contents()[0].qty,0);
  assert.equal(j.steal(victim,'tea').ok,false);
  step(90);
  assert.equal(calls[0][1],'999');
  assert.equal(calls[0][2].service,'police');
  assert.equal(officer.override.x,1);
  player.teleport(60,60);
  officer.teleport(1,0); officer.override.done=true;
  step(10);
  assert.equal(j.status().wanted,true);
  assert.equal(bank.player,100);
  officer.teleport(61,60); step(10);
  assert.equal(bank.player,85);
  assert.equal(bank.council,15);
  assert.equal(ctx.trade.contents()[0].qty,1);
  assert.equal(j.status().wanted,false);
  assert.equal(j.status().held,false);
  step(60); assert.equal(bank.player,85);
});
test('assault, unaffordable fine, save/load and world-clock custody',()=>{
  const {ctx,j,step,player,bank,victim}=fixture();
  bank.player=3;
  assert.ok(j.assault(victim).ok);
  assert.ok(victim.life.injury>0);
  assert.ok(j.surrender().ok);
  assert.equal(j.status().fine,37);
  assert.equal(j.status().minutes,75);
  assert.ok(player.lock);
  const cells=ctx.world.interiors.police.cells;
  assert.equal(cells.length,3);
  assert.equal(player.position.x,cells[0].x);
  for (const p of cells) assert.ok(!ctx.world.colliders.some(f=>p.x>f.minX-0.35 && p.x<f.maxX+0.35 && p.z>f.minZ-0.35 && p.z<f.maxZ+0.35));
  assert.equal(j.steal(victim,'tea').ok,false);
  const data=JSON.parse(JSON.stringify(j.serialize()));
  j.load({}); assert.equal(player.lock,false);
  j.load(data); assert.equal(player.lock,true);
  step(4490); assert.equal(j.status().minutes,1);
  step(10); assert.equal(player.lock,false);
  assert.equal(player.position.x,layout.place('police').entrance.x);
  bank.player=50; assert.equal(j.payFine().ok,true);
  assert.equal(bank.council,40);
});
test('welfare check sends a constable to aid an injured neighbour',()=>{
  const {j,step,victim,officer}=fixture();
  victim.life.injury=0.2;
  assert.ok(j.assist(victim).ok);
  step(5);
  assert.equal(officer.override.x,1);
  officer.teleport(1,0); step(5);
  assert.equal(victim.life.injury,0);
  assert.equal(officer.override,null);
  assert.equal(j.canAssist(victim),false);
});
test('paused theft leaves no imaginary witness or automatic arrest',()=>{
  const {j,step,ctx,victim}=fixture();
  ctx.time.paused=true;
  assert.ok(j.steal(victim,'tea').ok);
  ctx.time.paused=false;
  step(900);
  assert.equal(j.cases()[0].status,'unidentified');
  assert.equal(j.status().pending,false);
  assert.equal(j.surrender().ok,false);
});
test('a nearby witnessed NPC crime can be reported once and the actual suspect held',()=>{
  const {j,step,victim,adult,officer,ctx}=fixture();
  adult.life.happy=0.2;
  adult.rel.set(victim.id,{aff:-80});
  for (let i=0;i<100 && !j.cases().length;i++) step(901);
  const c=j.cases()[0];
  assert.ok(c.canReport);
  assert.equal(c.offender,adult.id);
  assert.ok(j.report(c.id).ok);
  assert.equal(j.report(c.id).ok,false);
  ctx.bus.emit('phones:dispatch',{service:'police',stage:'onscene',at:c.at});
  assert.ok(j.isHeld(adult.id));
  assert.equal(adult.at,'police');
  assert.equal(adult.noInteract,true);
  const data=j.serialize(); j.load(data);
  assert.ok(j.isHeld(adult.id));
  step(4600);
  assert.equal(j.isHeld(adult.id),false);
  assert.equal(adult.noInteract,false);
  assert.equal(officer.override,undefined);
});
test('custody ends a drive and bars rides until medical care takes priority',()=>{
  const {j,ctx,step,player,victim}=fixture();
  assert.ok(j.assault(victim).ok);
  player.driving={}; player.exitVehicle=()=>{ player.driving=null; player.riding=null; };
  j.surrender();
  assert.equal(player.driving,null);
  player.riding={}; ctx.bus.emit('player:enterVehicle',{});
  assert.equal(player.riding,null);
  ctx.wellbeing.status=()=>({ care:'Ambulance' });
  player.riding={ambulance:true}; ctx.bus.emit('player:enterVehicle',{});
  step(10);
  assert.equal(player.riding.ambulance,true);
  assert.equal(player.lock,false);
});
test('no remote arrest if a wall blocks the view, passing police can recognise wanted people',()=>{
  const {j,ctx,step,player,victim,officer}=fixture();
  ctx.world.blocked=()=>true;
  assert.equal(j.assault(victim).ok,false);
  ctx.world.blocked=()=>false;
  assert.ok(j.steal(victim,'tea').ok);
  officer.goalBlock=null; player.teleport(110,10); step(200); step(1000);
  assert.ok(j.status().wanted);
  ctx.life={traffic:{police:{x:110,z:12,active:true}}};
  step(20);
  assert.equal(j.status().wanted,false);
  assert.equal(j.cases()[0].status,'fined');
});
test('library slip identifies the borrower without 999, return cancels pursuit without a prior',()=>{
  const {ctx,j,calls,step,bank}=fixture();
  const slip={id:'loan-2',borrower:'player',title:'Fog',book:'bk-10'};
  const id=j.reportLibraryTheft(slip);
  assert.ok(id);
  assert.equal(j.reportLibraryTheft(slip),id);
  assert.equal(j.cases().length,1);
  assert.equal(calls.length,0);
  assert.equal(j.status().pending,true);
  j.load(j.serialize()); step(960);
  assert.equal(j.status().wanted,true);
  j.resolveLibraryTheft(id);
  assert.equal(j.status().wanted,false);
  assert.equal(j.cases()[0].status,'returned');
  assert.equal(bank.player,100);
  const recovered=[];
  ctx.library={loans:{recover(l){recovered.push(l);return true;}}};
  j.reportLibraryTheft({...slip,id:'loan-4'});
  assert.ok(j.surrender().ok);
  assert.equal(j.status().held,false);
  assert.equal(bank.player,85);
  assert.deepEqual(recovered,['loan-4']);
  assert.equal(j.cases()[0].returned,true);
  assert.equal(j.surrender().ok,false);
});
