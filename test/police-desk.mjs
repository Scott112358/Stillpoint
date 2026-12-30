import test from 'node:test';
import assert from 'node:assert/strict';
import { init } from '../src/justice/index.js';
import { fitPublic } from '../src/world/fit-public.js';
import { makeCollision } from '../src/world/collide.js';
import { InteractRegistry } from '../src/core/interact.js';
import * as layout from '../src/core/layout.js';
import { makeRng } from '../src/core/rng.js';

function fixture() {
  const W={L:layout,interiors:{},surfaces:{},reserved:[],furniture:[],colliders:[]};
  fitPublic(W,layout.place('police'));
  Object.assign(W,makeCollision(layout,W.colliders,[]));
  const room=W.interiors.police, b=room.bounds;
  W.isIndoors=(x,z)=>x>b.minX&&x<b.maxX&&z>b.minZ&&z<b.maxZ?'police':null;
  const spot=room.spots.find(s=>s.kind==='counter');
  const records=[],calls=[],choices=[],messages=[];
  const player={position:{x:spot.x+2.25,y:spot.y,z:spot.z},id:'player'};
  const officer={id:'p',jobKey:'police',name:'PC Thomas',goalBlock:{kind:'work',place:'police'},position:spot,
    inside:true,at:'police',remember:t=>records.push(t),setOverride(o){this.override=o;}};
  const ctx={world:W,player,interact:new InteractRegistry(),rng:makeRng(9),layout,
    time:{hour:11,worldSeconds:39600},npcs:{list:[officer],get:id=>id==='p'?officer:null},
    bus:{on(){},emit(){}},phones:{call:(...a)=>calls.push(a)},
    ui:{toast:t=>messages.push(t),showChoice:async opt=>{
      messages.push(opt.text);
      const answer=choices.shift();assert.ok(opt.options.some(o=>o.value===answer));
      return answer;
    }}};
  const j=init(ctx);
  const c={id:'case-19',kind:'theft',summary:'A witnessed theft.',victim:'v',offender:'o',saw:true,time:39000,
    status:'fined',closed:39400,returned:true};
  j.load({cases:[c]});
  const run=async (...answers)=>{
    choices.push(...answers);
    const selected=ctx.interact.nearest(ctx,player.position,{x:-1,z:0});
    assert.ok(selected.item.id.startsWith('police_enquiries_'));
    await selected.actions[0].run();
  };
  return {officer,records,calls,messages,j,run,ctx,c,room};
}

test('walking past the middle of the desk still offers enquiries at the counter',()=>{
  const {ctx}=fixture();
  const p={...ctx.player.position,z:ctx.player.position.z+.66};
  ctx.player.position=p;
  const selected=ctx.interact.nearest(ctx,p,{x:0,z:1});
  assert.ok(selected.item.id.startsWith('police_enquiries_'));
});

test('late statement at the real front desk survives reload and does not open a second case',async()=>{
  const f=fixture();
  await f.run('case-19');f.j.load(f.j.serialize());
  const [c]=f.j.cases();
  assert.equal(c.statement.by,'p');assert.equal(c.status,'fined');assert.equal(f.j.cases().length,1);
  assert.equal(f.calls.length,0);assert.equal(f.records.length,1);
  await f.run('updates','next');
  assert.match(f.messages.at(-1),/Case 19.*Property returned.*PC Thomas/);
  assert.ok(!f.messages.at(-1).includes('case-19'));
});

test('no phantom officers, no duplicate emergency call and real handover after a break',async()=>{
  const f=fixture();
  f.officer.hidden=true;
  f.j.load({cases:[{...f.c,status:'witnessed',closed:null}]});
  await f.run('case-19');
  assert.equal(f.j.cases()[0].status,'reported');assert.equal(f.calls.length,0);
  assert.equal(f.j.cases()[0].statement.by,undefined);
  f.j.load(f.j.serialize());f.officer.hidden=false;f.j.update();
  assert.equal(f.j.cases()[0].statement.by,'p');assert.equal(f.records.length,1);
});

test('cell gates are solid on foot, with custody placing and releasing the actual detainee',()=>{
  const {ctx,j,c,room}=fixture();
  for(const cell of room.cells){
    let {x,z}=cell;
    z+=4;
    for(let i=0;i<55;i++)({x,z}=ctx.world.collide(x,z-.1,.4));
    assert.ok(z>cell.z+2,'walked through locked cell grille');
  }
  const p=ctx.player;
  p.lockControls=()=>{p.locked=true;};p.unlockControls=()=>{p.locked=false;};
  p.teleport=(x,z)=>{p.position={x,z};};
  j.load({cases:[{...c,status:'reported',offender:'player',kind:'assault',closed:null}]});
  assert.ok(j.surrender().ok);assert.ok(j.isHeld());assert.ok(p.locked);
  assert.equal(p.position.x,room.cells[0].x);
  ctx.time.worldSeconds+=75*60;j.update();
  assert.ok(!j.isHeld()&&!p.locked);assert.equal(p.position.x,layout.place('police').entrance.x);
});
