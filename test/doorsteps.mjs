import test from 'node:test';
import assert from 'node:assert/strict';
import { installDoorsteps, freeToAnswer } from '../src/activities/doorstep.js';
import { familyPace } from '../src/npc/school.js';

function street() {
  const person=(id,home)=>({id,age:29,home,at:home,inside:true,hidden:true,
    plan:[{kind:'home',place:home,s:8,e:20}],life:{today:{},acts:[]}});
  const n=person('resident','house'), guest=person('visitor','flat');
  guest.at='house';
  const list=[guest,n], answered=[],messages=[],doors={};
  const ctx={
    player:{position:{x:0,z:0}},time:{hour:10,worldSeconds:36000},
    npcs:{list,answerDoor(who){answered.push(who.id);return true;}}
  };
  const A={ctx,state:{},reg:d=>doors[d.id]=d,free:()=>true,onUpdate:f=>A.tick=f,say:t=>messages.push(t)};
  installDoorsteps(A,['house','flat','vacant'].map((id,i)=>({id,name:id,entrance:{x:i*5,z:0}})));
  const knock=()=>doors.knock_house.acts()[0]?.run();
  return {ctx,A,n,guest,doors,answered,messages,knock};
}

test('the real resident can answer a knock, but a visitor cannot answer for them',()=>{
  const {ctx,A,doors,n,answered,messages,knock}=street();
  knock(); A.tick(.7);
  assert.equal(answered.length,0);
  ctx.time.paused=true; A.tick(3);
  assert.equal(answered.length,0);
  ctx.time.paused=false; A.tick(1);
  assert.deepEqual(answered,[n.id]);
  assert.equal(doors.knock_house.acts().length,0);
  ctx.time.worldSeconds+=1201;
  n.inside=false;
  knock(); A.tick(2);
  assert.deepEqual(answered,[n.id]);
  assert.equal(messages.at(-1),'No answer. The door stays shut.');
  ctx.player.position.x=10;
  assert.equal(doors.knock_vacant.acts().length,0);
});

test('the resident keeps their privacy during sleep, care, illness, meals and personal routines',()=>{
  for(const deny of [
    n=>n.age=12,n=>n.override={},n=>n.life.dead=true,n=>n.life.hospital={},n=>n.life.collapsed=true,
    n=>n.life.collecting={},n=>n.plan[0].kind='sleep',n=>n.relationshipWithPlayer=-17,
    (n,c)=>c.time.hour=22,
    ...['using the loo','in the shower','in the bath','looking after Clare','having lunch','asleep after a night shift']
      .map(act=>n=>n.life.acts=[{act,s:9,e:11}])
  ]) {
    const {ctx,n,A,knock,messages,answered}=street();
    // Keep the address occupied even when the sole adult has died.
    ctx.npcs.list.push({...structuredClone(n),id:'child',age:12});
    deny(n,ctx);
    assert.equal(freeToAnswer(ctx,n),false);
    knock(); A.tick(2);
    assert.equal(answered.length,0);
    assert.equal(messages.at(-1),'No answer. The door stays shut.');
  }
});

test('walking away cancels the knock and a loaded save cannot replay it',()=>{
  for(const leave of [({ctx})=>ctx.player.position.x=7,({A})=>A.state.knocks={}]) {
    const s=street();s.knock();leave(s);s.A.tick(2);
    assert.equal(s.answered.length,0);
  }
});

test('an escort waits at the pavement on a winding route but never stops in a crossing',()=>{
  const group={leader:'parent',children:['child']};
  const make=(id,d)=>({id,d,walkSpeed:1.4,goalBlock:{escort:group},nav:{dest:{x:5,z:0},path:[1]}});
  const parent=make('parent',30),child=make('child',36);
  const ctx={npcs:{get:id=>id==='child'?child:parent}},walker={remaining:n=>n.d};
  const speed=n=>familyPace(ctx,n,group,walker);
  assert.equal(speed(parent),0);
  assert.equal(speed(child),1.4);
  parent.nav.crossing=true;
  assert.equal(speed(parent),1.4);
  parent.nav.crossing=false; child.d=31;
  assert.equal(speed(parent),1.4);
  child.d=40; child.override={};
  assert.equal(speed(parent),1.4);
});
