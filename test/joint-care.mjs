import assert from 'node:assert/strict';
import { checkStep } from '../src/town/agency-actions.js';
import { village } from './joint-fixture.mjs';
import { careAssets, careOptions, finishCare, tickCare } from '../src/town/joint-care.js';
import { OUTDOOR } from '../src/town/util.js';
import { Support } from '../src/town/support.js';

function neighbourhood(type){
  const v=village(),{board:B,ctx,list}=v;
  const [helper,host,,reader]=list;
  const p={id:'test-care',type,title:'Neighbours',stage:'ready',shares:[],due:[],jobs:[],log:[]};
  B.rows.push(p);
  const site=ctx.layout.RESIDENCES[0].id;
  ctx.world.interiors={[site]:{spots:[{},{}]}};
  let mess=1.2;
  ctx.lives.mess=id=>id===site?mess:0;
  ctx.lives.cleanWindows=id=>{assert.equal(id,site);mess=Math.max(0,mess-.4);};
  const resident=type==='storybox'?reader:host;
  Object.assign(resident,{home:site,at:site,needs:{social:.2,stress:.5}});
  const options=()=>careOptions(B,p,helper);
  const finish=choice=>finishCare(B,p,helper,choice,'local').status;
  tickCare(B);
  return {...v,B,p,site,helper,resident,options,finish};
}

for(const d of Object.values(careAssets)){
  assert.equal(d.mode,'care');assert.ok(d.volunteer);
  assert.ok(d.tasks.length>=2);assert.equal(d.lessons.length,3);
  assert.ok(d.price>=20&&d.price<=60);
}

{
  const {site,p,helper,resident,B,options,finish,ledger,memories,ctx}=neighbourhood('homehelp');
  const support=ctx.town.support=new Support(ctx);
  const initial=ledger.audit();
  assert.deepEqual(careOptions(B,p,resident),[]);
  assert.equal(options().length,1);
  const [choice]=options();
  assert.equal(choice.person,resident.id);
  assert.equal(choice.site,site);
  assert.equal(finish(choice),'failed'); // wrong address
  helper.at=site;
  assert.equal(finish({...choice,person:helper.id}),'failed');
  resident.rel.set(helper.id,{aff:-10});
  assert.equal(finish(choice),'failed');
  resident.rel.clear();
  resident.at='park';
  assert.equal(finish(choice),'failed');
  tickCare(B);
  resident.at=site;tickCare(B);
  assert.notEqual(options()[0].id,choice.id);
  assert.equal(finish(choice),'failed'); // old invitation
  resident.age=16;
  assert.deepEqual(options(),[]);
  resident.age=28;
  helper.home=site;
  assert.deepEqual(options(),[]);
  helper.home=null;
  const clean=ctx.lives.cleanWindows;
  ctx.lives.cleanWindows=()=>{};
  assert.equal(finish(options()[0]),'failed');
  assert.equal(p.uses,undefined);
  ctx.lives.cleanWindows=clean;
  const [live]=options();
  const before=ledger.balance(helper.id);
  assert.deepEqual(support.list(resident),[]);
  assert.equal(finish(live),'done');
  assert.equal(support.list(resident)[0].from,helper.id);
  assert.equal(support.list(resident)[0].place,undefined);
  assert.equal(ledger.balance(helper.id),before);
  assert.ok(Math.abs(ctx.lives.mess(site)-.8)<1e-8);
  assert.ok(resident.needs.stress<.5);
  assert.equal(B.U.aff(resident.id,helper.id),3);
  assert.ok(memories.some(([id])=>id===resident.id));
  assert.equal(p.uses,1);assert.equal(p.events.length,1);
  assert.equal(p.events[0].before,1.2);assert.equal(p.events[0].after,ctx.lives.mess(site));
  assert.equal(finish(live),'failed');
  assert.equal(support.list(resident).length,1);
  assert.equal(initial.grand,4*8000);
  assert.deepEqual(ledger.audit(),initial);
  assert.equal(ledger.audit().drift,0);
  tickCare(B);assert.deepEqual(B.care.requests,[]);
}

{
  const {helper,resident,site,options,finish,ctx}=neighbourhood('storybox');
  const support=ctx.town.support=new Support(ctx);
  helper.at=site;
  const [choice]=options();
  resident.needs.social=.9;
  assert.equal(finish(choice),'failed');
  resident.needs.social=.2;
  assert.deepEqual(support.list(resident),[]);
  assert.equal(finish(choice),'done');
  assert.match(support.list(resident)[0].text,/reading/);
  assert.equal(resident.needs.social,.55);
  assert.equal(ctx.lives.mess(site),1.2);
}

{
  const {helper,resident,p,options,finish,B,ctx}=neighbourhood('litterpick');
  const support=ctx.town.support=new Support(ctx);
  assert.equal(options().length,OUTDOOR.size);
  const [choice]=options(),site=choice.site;
  const before=B.care.litter[site];
  helper.at=site;helper.inside=false;
  resident.at=site;resident.inside=false;
  ctx.time.paused=true;
  assert.equal(finish(choice),'failed');
  ctx.time.paused=false;
  assert.equal(finish(choice),'done');
  assert.equal(B.care.litter[site],Math.max(0,before-5));
  assert.deepEqual(support.list(resident),[]);
  assert.ok(resident.needs.stress<.5);
  assert.equal(p.events[0].before,before);
  assert.equal(finish(choice),'failed');
  tickCare(B);ctx.time.day++;tickCare(B);
  assert.equal(B.care.litter[site],Math.max(0,before-5)+1);
  const pier=B.care.litter.pier;
  ctx.world.weather='storm';tickCare(B);tickCare(B);
  assert.deepEqual(options(),[]);
  assert.equal(B.care.litter.pier,pier+2);
  ctx.world.weather='clear';
  for(let i=0;i<19;i++){
    ctx.time.day++;tickCare(B);
    const o=options().find(o=>o.site===site);
    assert.equal(finish(o),'done');
    assert.equal(B.care.litter[site],0);
  }
  assert.equal(p.events.length,16);
  assert.equal(p.events[0].day,ctx.time.day);
  assert.equal(p.uses,20);
}

{
  const {B,helper,resident,options}=neighbourhood('homehelp');
  resident.at='library';tickCare(B);
  resident.at=resident.home;resident.traits=['private'];tickCare(B);
  assert.deepEqual(options(),[]);
  resident.rel.set(helper.id,{aff:12});
  assert.equal(options().length,1);
  resident.life.hospital=true;
  assert.deepEqual(options(),[]);
}

// Direct travel cannot select a home. An invitation allows the journey,
// with a full shift still required after arrival.
{
  const {helper,site,B,ctx,options,time,p}=neighbourhood('homehelp');
  const support=ctx.town.support=new Support(ctx);
  const [invite]=options();
  const step={kind:'operate',project:p.id,choice:invite.id};
  const run=s=>B.run(helper,s,{source:'local',link:'volunteer'});
  assert.equal(checkStep(ctx,helper,{kind:'travel',place:site}),null);
  assert.equal(run({...step,choice:'forged'}).status,'failed');
  assert.equal(run({kind:'operate',project:p.id}).status,'failed');
  ctx.lives.divert=(id,{kind,place,from,until,reason})=>{
    assert.equal(id,helper.id);assert.equal(kind,'visit');assert.equal(place,site);
    helper.plan=[{s:from,e:until,kind,place,act:reason}];
    return true;
  };
  assert.equal(run(step).status,'wait');
  assert.equal(p.slot.site,site);
  assert.equal(p.slot.choice,invite.id);
  time(1,10+1/6);
  assert.equal(run(step).status,'wait');
  assert.equal(p.uses,undefined);
  helper.at=site;
  for(let m=20;m<=50;m+=10){
    time(1,10+m/60);
    assert.equal(run(step).status,m===50?'done':'wait');
    assert.equal(support.list(helper).length,m===50?1:0);
  }
  assert.equal(p.uses,1);
  assert.equal(p.events[0].site,site);
  assert.equal(run(step).status,'failed');
  B.load(JSON.parse(JSON.stringify(B.serialize())));
  assert.ok(B.care.visited.includes(site));
  assert.equal(B.find(p.id).uses,1);
  assert.equal(B.check(helper,step),null);
}

// A cutaway flat has its own fixtures. A hidden guest must be on a
// current invited visit, and still cannot use ordinary travel to get in.
{
  const {B,ctx,site,resident,helper,options,finish}=neighbourhood('homehelp');
  ctx.world.interiors={};
  ctx.rooms={addresses:new Map([[site,{spots:[{kind:'sink'}]}]])};
  resident.hidden=true;
  B.care.requests=[]; tickCare(B);
  const [visit]=options();
  assert.equal(visit.person,resident.id);
  Object.assign(helper,{hidden:true,at:site,inside:true});
  assert.equal(finish(visit),'failed');
  helper.plan=[{s:9,e:12,kind:'visit',act:'agency',place:site}];
  assert.equal(checkStep(ctx,helper,{kind:'travel',place:site}),null);
  assert.equal(finish(visit),'done');
}

{
  const {B,p,ctx,site,helper,resident,options}=neighbourhood('homehelp');
  helper.home='other';
  p.slot={id:helper.id,site,choice:options()[0].id,until:B.U.now()+3600};
  helper.plan=[{s:9,e:11,kind:'visit',act:'agency',place:site}];
  assert.equal(B.canVisit(helper,site),true);
  resident.at='park';
  assert.equal(B.canVisit(helper,site),false);
  let away;
  ctx.lives.divert=(id,o)=>{away=[id,o.place,o.kind];};
  tickCare(B);
  assert.deepEqual(away,[helper.id,helper.home,'home']);
  assert.equal(p.slot,undefined);
}

// Two owners pay for the cart and both repair shifts. A third person
// can volunteer without a stake or a change in anyone's balance.
{
  const {board:B,run,time,list,work,ledger}=village();
  const [a,b,helper]=list;
  assert.equal(run(0,{kind:'launch',lot:'lot-litterpick',title:'Tidy by the tide',amount:21}).status,'done');
  const p=B.rows[0];
  assert.equal(run(1,{kind:'back',project:p.id,amount:21}).status,'done');
  assert.equal(ledger.balance(p.id),18);
  a.at=b.at='park';a.inside=b.inside=false;
  work(p,0,2);work(p,1,3);
  assert.equal(p.stage,'ready');
  assert.equal(ledger.balance(p.id),0);
  time(4);
  const before=list.map(n=>ledger.balance(n.id));
  const row=B.options(helper).projects.find(r=>r.project===p.id);
  assert.equal(row.mine,false);
  const choice=row.choices[0].id;
  const step={kind:'operate',project:p.id,choice};
  helper.at=careOptions(B,p,helper).find(o=>o.id===choice).site;
  helper.inside=false;
  for(let m=0;m<=30;m+=10){
    time(4,10+m/60);
    assert.equal(run(2,step).status,m===30?'done':'wait');
  }
  assert.equal(p.uses,1);assert.equal(p.sales,0);
  assert.deepEqual(list.map(n=>ledger.balance(n.id)),before);
  assert.equal(ledger.balance(p.id),0);
}

console.log('PASS funding, invitation-only visits, timed shifts, housework, company, litter, weather and volunteer history');
