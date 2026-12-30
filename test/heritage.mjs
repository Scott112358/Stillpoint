import assert from 'node:assert/strict';
import test from 'node:test';
import { village } from './joint-fixture.mjs';
import { HomeLife } from '../src/lives/homelife.js';
import { Food } from '../src/lives/food.js';
import { indoorActivity } from '../src/lives/indoors.js';
import { Awareness } from '../src/town/awareness.js';
import { Land } from '../src/town/land.js';
import { Research } from '../src/town/research.js';
import { Memories } from '../src/town/memories.js';
import { Attachment } from '../src/town/attachment.js';
import { knownLoss } from '../src/town/attachment-loyalty.js';
import { Heritage } from '../src/town/heritage.js';
import { objections } from '../src/town/heritage-fieldwork.js';
import { parcels } from '../src/core/woodland.js';
import { speciesAt } from '../src/core/songbird.js';
import { hash, makeU } from '../src/town/util.js';
import { patchPlan } from '../src/npc/schedule.js';
import { Chat } from '../src/town/chat.js';

const copy=o=>JSON.parse(JSON.stringify(o));
function family(){
  const v=village(149),{list,ctx,time}=v,T=ctx.town;
  const [a,b,c,d]=list;
  list.forEach((n,i)=>{
    Object.assign(n,{age:[69,39,14,70][i],first:n.name,home:'flat',traits:['kind','bookish'],
      needs:{energy:.8,hunger:.3,stress:.1},kin:{},yaw:Math.PI});
    Object.assign(n.life,{today:{},hobbies:['birds','baking']});
    for(const p of list)if(p!==n)n.rel.set(p.id,{aff:60,kind:'family'});
  });
  a.kin={children:[b.id],grandchildren:[c.id],partner:d.id};
  b.kin={parents:[a.id],children:[c.id]};c.kin={parents:[b.id],grandparents:[a.id]};
  d.kin.partner=a.id;
  ctx.time.daylight=1;ctx.awareness=new Awareness(ctx);
  const books=new Map();
  T.agency={ctx,person(id){if(!books.has(id))books.set(id,{});return books.get(id);},of:id=>books.get(id)};
  T.agency.research=new Research(T.agency);
  T.U=makeU(ctx);T.rural={s:{}};
  T.election={board:()=>({term:1,members:[a,d].map(n=>({id:n.id}))})};
  const land=T.land=new Land(T),H=T.heritage=new Heritage(ctx);
  const M=T.memories=new Memories(ctx),A=T.attachment=new Attachment(ctx);
  const p=parcels.find(p=>!p.protected&&speciesAt(ctx,p)==='robin');
  const visit=(day,party,place=p)=>{
    time(day,11);
    for(const [i,n] of party.entries()){
      Object.assign(n,{inside:false,at:place.id,position:{...place.gate,x:place.gate.x+i*.3},
        plan:[{place:place.id,kind:'leisure',s:10,e:13}]});
    }
    H.observe(party);time(day,11+1/6);H.observe(party);
  };
  const reload=()=>{for(const store of [H,M,A])store.load(copy(store.serialize()));land.load(copy(land.s));};
  return {...v,H,M,A,T,a,b,c,d,land,p,visit,reload};
}
function kitchen(v,cook,pupil){
  const {ctx,H,time}=v,pair=[cook,pupil],stock={food:8,drink:8};
  const S={ctx,hour:H.U.hour,day:H.U.day,blockNow:n=>H.U.blockAt(n,H.U.hour()),
    homes:new Map([['flat',pair]]),list:pair,rng:()=>.8,log(){},placeName:x=>x,hash:()=>0,
    econ:()=>({pantry:()=>stock,consume:(place,items)=>{
      assert.equal(place,'flat');
      const [k]=Object.keys(items);
      if(stock[k]<items[k])return false;
      stock[k]-=items[k];return true;
    }})};
  S.food=new Food(S);
  const home=S.home=new HomeLife(S);
  const setup=day=>{
    time(day,18);
    for(const n of pair){
      Object.assign(n,{at:'flat',inside:true,plan:[{kind:'home',place:'flat',act:'dinner',s:18,e:19}]});
      Object.assign(n.life,{ate:{},status:{kind:'home',place:'flat',home:true},
        acts:[{s:18,e:18.45,...(n===cook?{act:'making dinner',cook:'dinner'}:{act:'laying the table'})},
          {s:18.45,e:19,eat:'dinner',act:'having dinner'}]});
    }
  };
  function tick(h,n=cook){
    time(H.U.day(),h);
    n.life.status.indoor=indoorActivity(ctx,n);
    home.tick(n);
  }
  const tray=()=>home.st('flat').portions?.dinner;
  return {setup,home,tick,tray,stock};
}
function choose(v,a,b,kind,start=1,extra=()=>true){
  for(let d=start;d<start+100;d++){
    v.time(d);
    if(v.H.agrees(a,b,kind)&&extra(d))return d;
  }
  assert.fail('no mutually agreeable date');
}
test('a recipe is watched, shared, retained across bereavement, cooked and taught to a third generation',()=>{
  const v=family(),{a,b,c,H,M,ledger}=v;
  const day=choose(v,a,b,'recipe'),one=kitchen(v,a,b);
  one.setup(day);one.tick(18);one.tick(18.1);
  assert.match(indoorActivity(v.ctx,b).label,/learning to make/);
  assert.deepEqual(one.stock,{food:6,drink:8});
  assert.ok(!one.tray().recipe.finished);
  one.home.load(copy(one.home.serialize()));v.reload();
  one.tick(18.3);assert.ok(one.tray().recipe.finished);
  assert.equal(indoorActivity(v.ctx,a).label,one.tray().recipe.idea.finish);
  one.tick(18.5,b);assert.equal(H.list(b).length,0);
  one.tick(18.5);one.tick(18.6,b);
  const r=H.list(b)[0];
  assert.equal(r.teacher,a.id);assert.equal(r.practised,0);
  assert.equal(one.tray().left,0);assert.deepEqual(one.stock,{food:6,drink:6});
  assert.notEqual(M.get(b,r.memory).text,M.get(a,r.memory).text);
  a.life.dead=true;v.reload();
  const when=choose(v,b,c,'recipe',day+1,d=>hash([d,b.id,'cook'])%100<74);
  const two=kitchen(v,b,c);two.setup(when);
  two.tick(18);two.tick(18.3);two.tick(18.5);two.tick(18.5,c);
  const passed=H.list(c)[0];
  assert.equal(passed.id,r.id);assert.equal(passed.step,r.step);
  assert.deepEqual(passed.lineage.map(x=>x.id),[a.id,b.id,c.id]);
  assert.equal(H.list(b)[0].practised,1);assert.equal(M.get(b,r.memory).recalls,1);
  assert.equal(two.tray().recipe.idea.minutes,r.minutes);
  assert.deepEqual(two.stock,{food:6,drink:6});assert.equal(ledger.audit().grand,1192000);
  assert.equal(ledger.audit().drift,0);
  c.name='Someone else';assert.equal(H.list(c).length,0);
});
test('a five-minute delay still allows a complete lesson and the founder can cook again alone',()=>{
  const v=family(),{a,b,H}=v,k=kitchen(v,a,b),day=choose(v,a,b,'recipe');
  k.setup(day);b.inside=false;k.tick(18);assert.equal(k.tray().recipe,undefined);
  b.inside=true;k.tick(18+5/60);assert.equal(k.tray().recipe.pupilId,b.id);
  k.tick(18.4);k.tick(18.5);k.tick(18.5,b);
  assert.deepEqual(k.stock,{food:6,drink:6});
  assert.equal(H.list(b)[0].teacher,a.id);v.reload();
  let later=day+1;
  while(hash([later,a.id,'cook'])%100>=74)later++;
  k.setup(later);b.inside=false;k.tick(18);k.tick(18.3);k.tick(18.5);
  assert.equal(k.tray().recipe.pupilId,undefined);
  assert.equal(H.list(a)[0].practised,1);assert.equal(H.list(b)[0].practised,0);
  assert.deepEqual(k.stock,{food:4,drink:5});
});
test('no lesson from a partial tray, a takeaway, contention, absence, refusal or a skipped step',()=>{
  for(const reason of ['partial','takeaway','conflict','absent','refused','interrupted','skipped','offline']){
    const v=family(),{a,b,H,d}=v,k=kitchen(v,a,b);
    let day=choose(v,a,b,'recipe');
    if(reason==='refused')while(H.agrees(a,b,'recipe'))v.time(++day);
    k.setup(day);
    if(reason==='partial')k.stock.food=1;
    if(reason==='takeaway')k.home.st('flat').takeaway={bought:2};
    if(reason==='conflict')Object.assign(d,{inside:true,at:'flat',plan:a.plan,life:{acts:[{act:'making dinner',s:17.9,e:18.5,cook:'dinner'}]}});
    if(reason==='absent')b.inside=false;
    if(reason==='offline')v.ctx.catchingUp=true;
    k.tick(18);b.inside=true;
    if(reason==='interrupted')b.onPhone=true;
    if(reason!=='skipped')k.tick(18.3);
    b.onPhone=false;v.ctx.catchingUp=false;
    k.tick(18.5);k.tick(18.5,b);
    assert.equal(H.list(b).length,0,reason);
  }
});
test('visible partners can decline birdwatching, including when the organiser is listed second',()=>{
  const {a,d,visit,time,H,M}=family();
  let day=1;
  time(day);
  while(H.agrees(a,d,'place')&&day<70)time(++day);
  assert.equal(H.agrees(a,d,'place'),false);
  visit(day,[a,d]);
  assert.equal(H.list(a).length,0);assert.equal(M.list(d).length,0);
  time(day,12);
  for(const n of [a,d])n.plan[0].birdLeader=a.id;
  H.observe([d,a]);time(day,12+1/6);H.observe([d,a]);
  assert.equal(H.list(a).length,0);assert.equal(M.list(d).length,0);
});
test('a living robin, an earlier visit with a late partner, and a privately witnessed family lesson',()=>{
  const v=family(),{a,c,d,p,visit,reload,H,M,A,T}=v;
  visit(1,[a,d]);assert.equal(H.list(a)[0].bird,'robin');
  d.life.dead=true;knownLoss(v.ctx,a,d,'partner');reload();
  assert.equal(A.get(a,d).phase,'grieving');
  const day=choose(v,a,c,'place',2);
  visit(day,[a,c]);
  const r=H.list(c)[0];
  assert.equal(r.place,p.id);assert.equal(r.teacherName,a.name);
  assert.match(r.story,/told me.*late partner Tess/);
  assert.match(M.get(c,r.memory).text,/I saw a robin/);assert.ok(M.get(c,r.memory).private);
  assert.equal(M.get(c,H.list(a)[0].memory),undefined);
  assert.equal(r.civic,undefined);
  const journal=T.agency.of(c.id).research?.find(s=>s.place===p.id);
  assert.equal(journal?.origin.private,true);assert.equal(journal.origin.source,'self');
  assert.doesNotMatch(journal.origin.text,/Tess/);
  reload();assert.deepEqual(H.list(c)[0].lineage,r.lineage);
});
test('the adult chooses to object on fresh evidence, councillors can still disagree and votes settle',()=>{
  const v=family(),{ctx,a,b,c,d,land,p,visit,H,ledger,time}=v;
  visit(1,[a,d]);
  const lesson=choose(v,a,c,'place',2);visit(lesson,[a,c]);v.reload();
  let day=lesson+5;
  while(hash([c.id,'notice/'+p.id+'/sawmill/'+day,'speak'])%100>=70)day++;
  time(day);assert.equal(land.propose(p.id,b,'sawmill'),true);
  const chat=ctx.town.chat=new Chat(ctx.town);chat.ids=[c.id];ctx.phones.has=()=>true;
  visit(day,[c]);assert.equal(land.s.pending.objections,undefined);
  c.age=20;visit(day+1,[c],parcels[1]);assert.equal(land.s.pending.objections,undefined);
  visit(day+2,[c]);assert.match(H.list(c)[0].civic,/asked the council/);
  assert.equal(chat.list().length,1);assert.match(chat.list()[0].text,/have your say/);
  assert.doesNotMatch(chat.list()[0].text,/late partner|Tess|Jo/);
  v.reload();const m=land.s.pending;
  assert.equal(objections(m,day+2),1);assert.equal(objections({...m,id:'wood_23'},day+2),0);
  assert.equal(objections({...m,use:'reserve'},day+2),0);
  assert.equal(objections({...m,day:day+1},day+2),0);
  const opts=[];ctx.econ.decide=rows=>opts.push(...rows);
  for(let seed=1;seed<2000;seed++){
    const roll=hash([day+2,p.id,a.id,seed])%100;
    if(roll>=64&&roll<70){land.s.seed=seed;break;}
  }
  land.vote();assert.equal(opts.length,2);
  assert.equal(opts[0].details.residentsRequestingHabitatProtection,1);
  assert.equal(opts[0].fallback,'no');
  assert.doesNotMatch(JSON.stringify(opts[0].details),/Tess|late partner/);
  opts[0].apply('no','local','wildlife');opts[1].apply('yes','local','jobs');
  assert.equal(land.s.pending,undefined);assert.equal(land.get(p.id).use,'woodland');
  assert.equal(land.s.history[0].objections,1);assert.equal(ledger.audit().grand,1192000);
  assert.equal(ledger.audit().drift,0);
});
test('a shared address, bad weather, work, occlusion and a discontinuous visit teach nothing',()=>{
  for(const reason of ['storm','work','wall','reload','absence','care']){
    const {ctx,a,d,H,visit,time}=family();
    if(reason==='storm')ctx.world.weather='storm';
    if(reason==='wall')ctx.world.blocked=()=>true;
    if(reason==='care')a.life.today.caring=true;
    visit(1,[a]);Object.assign(d,{at:a.at,inside:false,position:a.position,plan:a.plan});
    if(reason==='work')a.plan[0].kind='work';
    if(reason==='absence')d.position={x:100,z:100};
    time(1,12);H.observe([a,d]);
    if(reason==='reload')H.load(copy(H.serialize()));
    time(1,12+1/6);H.observe([a,d]);assert.equal(H.list(a).length,0,reason);
  }
});
test('a grandparent arranges the outward and return walk, keeping school and other commitments intact',()=>{
  const v=family(),{ctx,a,c,d,H,p,time,visit}=v;
  visit(1,[a,d]);
  d.life.dead=true;knownLoss(ctx,a,d,'partner');
  c.age=10;
  const day=choose(v,a,c,'place',5,x=>hash([a.id,x,'outing'])%100<56);
  const h=9+(hash([a.id,day,'walk'])%6+.02)/6;
  time(day,h);
  const school={kind:'school',place:'school',s:13,e:16};
  const original=[{kind:'home',place:'flat',s:0,e:13},school,{kind:'home',place:'flat',s:16,e:24}];
  const party=[a,c];
  for(const n of party)Object.assign(n,{inside:true,at:n.home,position:{x:p.gate.x,z:p.gate.z+20},plan:copy(original)});
  let reject=true;
  ctx.lives.divert=(id,o)=>{
    if(reject&&id===c.id)return false;
    const n=ctx.npcs.get(id);
    n.plan=patchPlan(n.plan,o.from,o.until,o.kind,o.place,{act:o.reason});
    n.life.acts=[];
    return true;
  };
  c.life.today.sick=true;H.observe(party);
  assert.deepEqual(c.plan,original);assert.equal(H.list(c).length,0);
  // Recreate the same day without the illness to test a failed second reservation.
  c.life.today.sick=false;a.plan=copy(original);H.attempts.clear();H.observe(party);
  assert.deepEqual(a.plan,original);assert.deepEqual(c.plan,original);
  reject=false;H.attempts.clear();H.observe(party);
  const out=a.plan.find(b=>b.act==='watching the birds');
  assert.equal(out.place,p.id);
  for(const n of party){
    const blocks=n.plan.filter(b=>b.escort);
    assert.equal(blocks.length,2);assert.equal(blocks[1].place,n.home);
    assert.equal(blocks[0].escort.leader,a.id);assert.deepEqual(blocks[1].escort.children,[c.id]);
    assert.deepEqual(n.plan.find(b=>b.kind==='school'),school);
    assert.equal(H.list(c).length,0);
    Object.assign(n,{at:p.id,inside:false,position:{...p.gate}});
  }
  time(day,h+.3);H.observe(party);assert.equal(H.list(c).length,0);
  time(day,h+.3+1/6);H.observe(party);assert.equal(H.list(c)[0].teacher,a.id);
});
test('an adult can keep the family tradition yet decline to object to the same development',()=>{
  const v=family(),{a,b,c,d,H,land,p,time,visit}=v;
  visit(1,[a,d]);const lesson=choose(v,a,c,'place',2);visit(lesson,[a,c]);
  c.age=23;c.traits=['guarded'];c.life.hobbies=[];
  let day=lesson+8;
  while(hash([c.id,'notice/'+p.id+'/sawmill/'+day,'speak'])%100<65)day++;
  time(day);assert.equal(land.propose(p.id,b,'sawmill'),true);
  visit(day,[c]);v.reload();visit(day+1,[c]);
  const r=H.list(c)[0];
  assert.equal(r.practised,2);assert.ok(r.considered);
  assert.equal(r.civic,undefined);assert.equal(land.s.pending.objections,undefined);
});
