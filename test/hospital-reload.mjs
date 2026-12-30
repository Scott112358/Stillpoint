import test from 'node:test';
import assert from 'node:assert/strict';
import { makeWorld } from './play-traffic.mjs';
import { Dispatch } from '../src/life/dispatch.js';
import { clearAmbulances,saveAmbulances,restoreAmbulances } from '../src/life/ambulance-saves.js';
import { Emergency } from '../src/phones/emergency.js';
import { Health } from '../src/lives/health.js';
import { Hospital } from '../src/lives/hospital.js';

function setup(){
  const {ctx,traffic:T,step}=makeWorld(3);
  const D=ctx.life.dispatch=new Dispatch(ctx,T);
  D.crewOverride={ambulance:6};
  const n={id:'resident',name:'Resident',age:46,role:'townsfolk',position:{x:-75,z:115},
    life:{health:.27,today:{},shift:{place:'@depot'},injury:.61},setOverride(o){
      this.override=o;this.hidden=o?.type==='hide';this.inside=this.hidden;
    }};
  ctx.npcs={list:[n],get:id=>id===n.id?n:null};
  const player=ctx.player={position:{x:-70,z:115},enterVehicle(vehicle){return this.riding={vehicle,kind:'ambulance'};}};
  Object.assign(ctx.time,{worldSeconds:14400,simDt:.05,day:1,hour:4,timeScale:20,clockString:()=>''});
  ctx.qp=(k,d)=>k==='phonesambient'?'0':d;
  const admissions=[],calls=[],shifts=[],timers=[];
  const S={ctx,list:[n],byId:new Map([[n.id,n]]),phonesReal:()=>true,rng:()=>.5,
    services:{service:()=>({waitMinutes:30,open:true,quality:.85})},
    rhythm:{endShift(n){shifts.push(n.id);n.life.shift=null;}},
    now:()=>ctx.time.worldSeconds,day:()=>1,hour:()=>4,kin:()=>[],jobOf:()=>null,
    emit:(event,data)=>ctx.bus.emit(event,data),log(){},witness(){},remember(){},replan(){},
    door:id=>ctx.layout.place(id).entrance,nearName:()=>'',later:(t,fn)=>timers.push({t,fn})};
  const health=S.health=new Health(S),hospital=S.hospital=new Hospital(S);
  ctx.lives={life:id=>ctx.npcs.get(id)?.life};
  const P={list:[n],npc:ctx.npcs.get,has:()=>false,first:()=>n.name,name:()=>n.name};
  const em=new Emergency(ctx,P,{text(){}},()=>{});
  ctx.phones={dispatch:()=>D,emergency:em,_loadPatient:j=>em.loadPatient(j)};
  const job=()=>D.jobs.find(j=>j.service==='ambulance');
  ctx.bus.on('lives:incident',p=>em.incident(p));
  ctx.bus.on('phones:call',o=>calls.push(o));
  ctx.bus.on('lives:admitted',o=>admissions.push(o));
  ctx.bus.on('phones:dispatch',e=>{
    if (e.stage!=='handover'||e.service!=='ambulance'||job().patient!==n.id) return;
    em.handover(job());
    if(n.life.collapsed)hospital.treat(n);
  });
  function advance(until,limit=6500){
    for(let i=0;i<limit;i++){
      if (until()) return;
      ctx.time.worldSeconds++;
      step(.05);D.update(.05);
    }
    assert.fail('Stuck at '+JSON.stringify(D.active));
  }
  function save(){
    return JSON.parse(JSON.stringify({health:health.serialize(),calls:em.saveCalls(),
      vans:saveAmbulances(D),ward:n.life.hospital,when:ctx.time.worldSeconds}));
  }
  function load(data){
    clearAmbulances(D);
    em.reset();timers.length=0;hospital.patients.clear();
    n.position={x:0,z:0};n.setOverride(null);n.at=null;
    n.life.collapsed=null;n.life.hospital=data.ward;
    if(data.ward)hospital.patients.set(n.id,data.ward);
    ctx.time.worldSeconds=data.when;
    health.load(data.health);health.restorePatients(data.health);
    em.restoreCalls(data.calls);
    restoreAmbulances(D,data.vans);
  }
  const call=()=>{
    health.crisis(n,'injury');
    em.call999('player',{incident:em.incidents[0]});
  };
  return {n,D,T,em,advance,job,save,load,call,health,hospital,shifts,timers,admissions,calls,ctx,player};
}

test('a waiting casualty and a queued player call survive without repeating the incident or wages',()=>{
  const {n,health,em,calls,shifts,save,load,timers,ctx,D}=setup();
  health.crisis(n,'fall');
  em.tick(41);
  const original=em.incidents[0];
  original.declined=new Set(['witness']);
  const at={...n.position};
  ctx.time.paused=true;
  em.call999('player',{incident:original});
  const d=save();
  load(d);load(d);
  assert.equal(em.queue.length,1);
  assert.equal(em.queue[0].wait,original.wait);
  assert.ok(em.queue[0].declined.has('witness'));
  assert.equal(n.position.x,at.x);assert.equal(n.position.z,at.z);
  assert.equal(n.override.type,'sit');assert.equal(n.hidden,false);
  assert.equal(timers.length,1);
  assert.equal(timers[0].t,n.life.collapsed.checkAt);
  assert.equal(shifts.length,1);
  assert.equal(calls.length,0);assert.equal(D.jobs.length,0);
  ctx.time.paused=false;
  em.onPlay();em.tick(1500);
  assert.equal(calls.length,1);assert.equal(D.jobs.length,1);
  timers[0].fn();
  assert.ok(n.life.collapsed);assert.ok(!n.life.hospital);
});

test('same ambulance reloads en route, at scene, on board, on a turn and after handover',()=>{
  const {n,load,save,advance,job,call,D,em,shifts,calls,admissions,hospital}=setup();
  call();
  const id=job().id;
  function resume(){
    const d=save(),j=job(),stage=j.stage,onboard=!!n.life.collapsed?.job;
    const where=j.v&&{x:j.v.x,z:j.v.z,id:j.v.id};
    load(d);
    assert.equal(job().id,id);assert.equal(job().stage,stage);
    assert.equal(D.jobs.filter(j=>j.service==='ambulance').length,1);
    assert.equal(em.queue.length,d.calls.records.filter(i=>i.queued).length);
    assert.equal(shifts.length,1);assert.equal(calls.length,1);
    if (!where) return;
    const v=job().v;
    assert.equal(v.id,where.id);
    assert.ok(Math.hypot(v.x-where.x,v.z-where.z)<.01);
    assert.equal(v.job,job());
    assert.equal(v.path.vehicles.filter(u=>u===v).length,1);
    if (onboard) {
      assert.equal(n.life.collapsed.job,id);
      assert.equal(n.hidden,true);assert.equal(n.inside,false);
      assert.equal(n.position.x,v.x);assert.equal(n.position.z,v.z);
    }
  }
  resume();
  advance(()=>job().stage==='enroute');resume();
  advance(()=>job().stage==='onscene');resume();
  assert.equal(n.hidden,false);
  advance(()=>job().loaded);resume();
  advance(()=>job().stage==='transport'&&job().v.path.kind==='turn');resume();
  advance(()=>job().stage==='handover');resume();
  assert.equal(n.at,'hospital');assert.equal(n.hidden,true);
  assert.equal(n.life.collapsed,null);
  assert.equal(hospital.patients.size,1);
  advance(()=>!job());
  assert.equal(admissions.length,1);
  assert.equal(hospital.stats.admitted,1);
  assert.equal(D.traffic.sirens.length,0);
});

test('switching slots removes stale vehicles, sirens and calls. Re-entering restores the actual player ride',()=>{
  const {D,T,job,advance,save,load,player}=setup();
  const blank=save();
  D.request({service:'ambulance',at:{x:-75,z:115},caller:'player',patient:'player',severity:2});
  advance(()=>job().stage==='transport');
  const d=save();
  load(blank);
  assert.equal(job(),undefined);
  assert.equal(T.sirens.length,0);
  assert.ok(!T.vehicles.some(v=>v.job?.service==='ambulance'));
  load(d);
  assert.equal(player.riding.vehicle,job().v);
  assert.equal(player.position.x,job().v.x);
  assert.equal(player.position.z,job().v.z);
  assert.equal(T.sirens.length,1);
});

test('two calls cannot reserve the same patrol vehicle, and a queued call stays queued',()=>{
  const {D,T,save,load}=setup();
  D.crewOverride.ambulance=2;
  const at={x:T.ambulance.x,z:T.ambulance.z};
  D.request({service:'ambulance',at,patient:'resident'});
  D.request({service:'ambulance',at,patient:'player'});
  assert.deepEqual(D.jobs.map(j=>j.stage),['turnout','queued']);
  load(save());
  assert.deepEqual(D.jobs.map(j=>j.stage),['turnout','queued']);
  assert.equal(D.jobs[0].roam,T.ambulance);
  assert.ok(!D.jobs[1].roam);
});

test('a fresh world restores an ambulance and one independent fire job without crediting a crew arrival',()=>{
  const old=setup();
  old.call();
  old.advance(()=>old.job().stage==='transport');
  const shop=old.ctx.layout.place('bakery');
  const fire=old.D.fx.start(shop.x,shop.z,{placeId:shop.id,id:'bakery-test'});
  old.D.request({service:'fire',fire,at:shop.entrance});
  const fires=old.D.fx.serialize(),data=old.save();
  assert.equal(fires.length,1);
  const next=setup();
  next.load(data);
  next.D.fx.restore(fires);
  const active=next.D.jobs.filter(j=>j.service==='fire');
  assert.equal(active.length,1);
  assert.equal(active[0].fire.id,'bakery-test');
  assert.equal(active[0].fire.water,null);
  assert.notEqual(active[0].id,next.job().id);
  assert.equal(next.D.stats.arrived,0);
  assert.equal(next.job().stage,'transport');
  assert.equal(next.n.position.x,next.job().v.x);
  assert.equal(next.n.position.z,next.job().v.z);
  assert.equal(next.calls.length,0);
});

test('a ward round cannot give credit for a treatment that is still on hold',()=>{
  const {n,hospital}=setup(),L=n.life;
  L.hospital={quality:[],day:0,phase:'In surgery',pausedAt:20};
  hospital.patients.set(n.id,L.hospital);
  const previous={health:L.health,injury:L.injury};
  hospital.round();
  assert.equal(L.health,previous.health);
  assert.equal(L.injury,previous.injury);
  assert.equal(L.hospital.phase,'In surgery');
});

test('reused job numbers across different slots cannot lose the patient',()=>{
  const a=setup();
  a.call();
  a.advance(()=>a.job().stage==='transport');
  const slot=a.save();
  for (const service of ['fire','police']) {
    const b=setup();
    const previous=b.D.request({service,at:{x:-75,z:115}});
    assert.equal(previous.id,a.job().id);
    if (service==='police') b.advance(()=>previous.stage==='enroute');
    b.D.fx.reset();
    b.load(slot);
    assert.equal(b.D.jobs.filter(j=>j.id===a.job().id).length,1);
    assert.equal(b.job().stage,'transport');
    assert.equal(b.n.position.x,b.job().v.x);
    assert.equal(b.n.position.z,b.job().v.z);
    assert.ok(!b.T.vehicles.some(v=>v.job===previous));
    assert.equal(b.calls.length,0);
  }
});
