import test from 'node:test';
import assert from 'node:assert/strict';
import { Care } from '../src/lives/care.js';
import { patchPlan, blockAt } from '../src/npc/schedule.js';

function school() {
  function resident(id,age,place,kind,act,e,home='flat') {
    const b={s:0,e,place,kind,act};
    return {id,name:id,first:id,age,at:place,inside:true,settled:true,home,goalBlock:b,
      plan:[b,{kind:'home',place:home,act:'dinner',s:e,e:24}],
      life:{today:{}},position:{x:0,z:0},spot:{tag:'playground'}};
  }
  const k=resident('pupil',5,'school','school','waiting',18);
  const c=resident('parent',30,'school','errand','collect',16.4);
  const other=resident('gran',67,'house','home','rest',21,'house');
  const teacher=resident('miss',40,'school','work',null,16.25,'other');
  teacher.jobKey='teacher';
  c.at=null;c.settled=false;c.inside=false;c.life.today.pickup=[{s:15,child:k.id}];
  k.kin={parents:[c.id],grandparents:[other.id]};
  k.life.today.collected=c.id;
  const list=[c,other,k,teacher],called=[];
  const S={ctx:{},h:16.19,hour:()=>S.h,list,byId:new Map(list.map(n=>[n.id,n])),
    homes:new Map([['flat',[k,c]]]),log(){},text:(...args)=>called.push(args),
    blockNow:n=>blockAt(n.plan,S.h),
    replan:(n,...args)=>{n.plan=patchPlan(n.plan,...args);}
  };
  const care=new Care(S);care.pickups.set(k.id,c.id);
  const tick=()=>care.atGate(k);
  return {S,k,c,other,teacher,care,tick,called};
}

test('a long journey does not time out into dinner or a lone walk home',()=>{
  const {S,k,c,teacher,tick,called}=school();
  tick();
  assert.equal(S.blockNow(teacher).act,'gate duty');
  S.h=16.45;tick();
  assert.equal(S.blockNow(c).act,'collect');
  assert.equal(called.length,1);
  S.h=17.6;tick();
  S.h=19;tick();
  assert.equal(S.blockNow(k).act,'waiting');
  assert.equal(k.life.today.pickedUp,undefined);
  Object.assign(c,{at:'school',inside:true,settled:true});
  c.position.x=17;tick();
  assert.equal(k.life.today.pickedUp,undefined);
  c.position.x=2;tick();
  assert.equal(k.life.today.pickedUp,c.id);
  assert.equal(S.blockNow(k).escort.leader,c.id);
});

test('an ill, missing or held collector can be replaced by a free grandparent',()=>{
  for (const unavailable of [
    ({c})=>c.life.today.sick=true,({c})=>c.life.hospital={},
    ({c})=>c.departed=true,({S,c})=>S.byId.delete(c.id),
    ({S,c})=>S.ctx.justice={isHeld:id=>id===c.id}
  ]) {
    const s=school();unavailable(s);s.tick();
    const {k,other,S}=s;
    assert.equal(k.life.today.collected,other.id);
    assert.equal(S.blockNow(other).act,'collect');
    assert.equal(k.life.today.pickedUp,undefined);
  }
});

test('a teacher can escort the last child after school, only once they meet in the yard',()=>{
  const {S,k,c,other,teacher,tick}=school();
  c.life.hospital={};other.life.today.sick=true;
  tick();
  assert.equal(k.life.today.supervisor,teacher.id);
  S.h=17.2;tick();
  assert.equal(S.blockNow(teacher).act,'collect');
  assert.equal(k.life.today.pickedUp,undefined);
  teacher.goalBlock=S.blockNow(teacher);tick();
  assert.equal(k.life.today.pickedUp,teacher.id);
  assert.equal(S.blockNow(teacher).place,k.home);
});
