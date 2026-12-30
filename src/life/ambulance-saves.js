// Ambulances and police share the lane, dispatch and radio state.
// A job is linked to scene, crew, lane and patient objects at runtime.
// Save only the decision, the elapsed time and one physical road position.
import { runningOffset,moveLat } from './lateral.js';

const keys=[
  'id','reason','caller','incident','patient','patientName','severity','loaded',
  'stage','stageT','delay','lastMoving','crew','crewNote','mutual','slow',
  'own','response','resolved','note','statementAsked'
];
const travelling=['enroute','onscene','transport','handover','return'];
const scalars=j=>Object.fromEntries(keys.map(k=>[k,j[k]]));
const finite=Number.isFinite;

function progress(T,v) {
  if (!v?.path) return;
  const onTurn=v.path.kind!=='lane';
  const lane=onTurn?v.path.inLane:v.path;
  return {
    id:v.id,lane:lane.id,turn:onTurn?v.path.outLane.id:null,s:v.s,speed:v.speed,
    lat:v.lat||0,move:v.lm&&{b:v.lm.b,sB:v.lm.sB},yaw:v.yaw,
    siren:T.sirens.includes(v),moment:v.moment,pull:v.pullDone,stillT:v.stillT,
    stop:v.stopLane?.id,goal:v.goalLane?.id,stopAt:v.stopAt
  };
}
export const saveAmbulances=D=>saveUnits(D,'ambulance');
export const savePatrols=D=>saveUnits(D,'police');
function saveUnits(D,service) {
  const calls=[];
  for (const j of D.jobs) if (j.service===service && j.stage!=='done') {
    calls.push({...scalars(j),at:{...j.at},elapsed:D.T-j.t0,
      unit:progress(D.traffic,j.v||j.roam)});
  }
  return {seq:D.seq,calls};
}
export const clearAmbulances=D=>clearUnits(D,'ambulance');
export const clearPatrols=D=>clearUnits(D,'police');
function clearUnits(D,service) {
  for (let i=D.jobs.length-1;i>=0;i--) {
    const j=D.jobs[i];
    if (j.service!==service) continue;
    // A returning unit diverted to another call is committed before launch.
    if (!j.v && j.roam && j.stage==='turnout' && !j.roam.job) j.v=j.roam;
    if (j.v) j.v.moment=null;
    D._release(j);
    D.jobs.splice(i,1);
  }
  D.done=D.done.filter(j=>j.service!==service);
}

// Only regenerated cars may yield the original space. If another journey
// has that kerb, queue just behind it, never inside a bus or a taxi.
function berth(T,v,data) {
  const lane=T.G.laneById.get(data.lane);
  if (!lane || !finite(data.s)) return;
  const turn=data.turn && lane.nexts.find(t=>t.outLane.id===data.turn);
  const path=turn||lane;
  if ((data.turn&&!turn) || data.s<0 || data.s>path.len) return;
  const lat=finite(data.lat)?Math.max(-6,Math.min(6,data.lat)):0;
  for (let back=0;back<=24;back+=2) {
    const s=data.s-back;
    if (s<0) break;
    const p=path.sample(s,{}),offset=runningOffset(v,path,s,lat);
    const x=p.x-p.hz*offset,z=p.z+p.hx*offset;
    const overlap=T.vehicles.filter(u=>{
      if (v===u) return false;
      const dx=u.x-x,dz=u.z-z;
      return Math.abs(dx*p.hx+dz*p.hz)<v.half+u.half+.2 &&
        Math.abs(dx*p.hz-dz*p.hx)<(v.wid+u.wid)/2+.1;
    });
    if (overlap.some(u=>u.job||u.isBus||u.emergency||u.keep||u.script||u.driven)) continue;
    for (const u of overlap) T._deactivate(u);
    return {x,z,lat,s,turn,lane,back};
  }
}

function restoreUnit(D,j,data) {
  if (!data) return;
  const T=D.traffic;
  const v=T.pool.find(u=>u.id===data.id && u.model===j.service &&
    !u.job && !u.driven && !u.script) || T._free(j.service);
  if (!v) return;
  const pos=berth(T,v,data);
  if (!pos) return;
  const {x,z,lat,s,turn,lane,back}=pos;
  if (v.active) T._deactivate(v);
  T._activate(v,lane,turn?lane.len:s,back?0:Math.max(0,Math.min(30,data.speed||0)));
  if (turn) { v.n1=turn; T._advance(v,s); }
  Object.assign(v,{x,z,lat,moment:data.moment});
  if (finite(data.yaw)) v.prevYaw=v.yaw=data.yaw;
  if (data.move && finite(data.move.sB) && finite(data.move.b))
    moveLat(v,v.s,data.move.sB,data.move.b);
  T._sync(v);
  if (j.stage==='turnout') { j.roam=v;return v; }
  j.v=v;v.job=j;v.keep=true;
  if (j.stage==='onscene'||j.stage==='handover') {
    D._park(v);v.speed=0;
  } else {
    const goal=T.G.laneById.get(data.goal);
    const route=goal&&finite(data.stopAt)?{lane:goal,s:data.stopAt}:
      j.stage==='enroute'?j.slot:D.stations[j.service].slot;
    D._goal(v,route,!!data.siren);
    if (data.goal&&!data.stop) v.stopLane=null;
    v.pullDone=!!data.pull;
    v.stillT=data.stillT||0;
  }
  return v;
}

function seatPatient(ctx,j) {
  if (!j.patient || !['onscene','transport'].includes(j.stage)) return;
  const v=j.v;
  if (j.patient==='player') {
    if (!ctx.player.enterVehicle(v,{ambulance:true})) { j.patient=null;return; }
    ctx.player.position.x=v.x; ctx.player.position.z=v.z;
    return;
  }
  if (!j.loaded) return;
  const n=ctx.npcs?.get?.(j.patient);
  if (!n || n.life?.hospital || n.life?.dead) { j.patient=null;return; }
  if (!n.hidden) n.setOverride?.({type:'hide'});
  if (n.life?.collapsed) n.life.collapsed.job=j.id;
  n.position.x=v.x;n.position.z=v.z;n.at=null;n.inside=false;
}

export const restoreAmbulances=(D,data)=>restoreUnits(D,data,'ambulance');
export const restorePatrols=(D,data)=>restoreUnits(D,data,'police');
function restoreUnits(D,data,service) {
  if (!Array.isArray(data?.calls)) return;
  if (Number.isSafeInteger(data.seq)) D.seq=Math.max(D.seq,data.seq);
  for (const row of data.calls) {
    if (!finite(row.at?.x)||!finite(row.at?.z)||!finite(row.stageT)||
        !['queued','turnout',...travelling].includes(row.stage)) continue;
    if (service==='police' && (row.stage==='transport'||row.stage==='handover')) continue;
    const slot=D.laneFor(row.at.x,row.at.z,60);
    if (!slot) continue;
    // Job numbers are local to each save. Fire reset leaves a retired job
    // in the list until the next traffic tick. A previous slot's police
    // call may also have used this number. Never release a working engine.
    const previous=D.jobs.find(j=>j.id===row.id);
    if (previous) {
      if (previous.stage!=='done' && (previous.service!=='police'||service==='police')) continue;
      if (previous.stage!=='done') D._release(previous);
      D.jobs.splice(D.jobs.indexOf(previous),1);
    }
    const j={...scalars(row),service,slot,at:{...row.at},
      v:null,t0:D.T-(row.elapsed||0)};
    j.inc=D.ctx.phones?.emergency?.incidents.find(i=>i.id===j.incident);
    if (travelling.includes(j.stage) || j.stage==='turnout'&&row.unit) {
      const unit=restoreUnit(D,j,row.unit);
      if (!unit) {
        if (j.stage==='return'||j.stage==='handover') continue;
        // A removed route or unavailable vehicle cannot deliver a patient.
        // Re-queue this same call, without repeating the call or the injury.
        const n=j.patient && D.ctx.npcs?.get?.(j.patient);
        if (n?.life?.collapsed) {
          delete n.life.collapsed.job;
          n.setOverride({type:'sit',ground:true,at:j.at});
        }
        if (j.patient==='player') j.patient=null;
        Object.assign(j,{stage:'queued',stageT:0,loaded:false,resolved:null});
      } else if (service==='ambulance') seatPatient(D.ctx,j);
    }
    D.jobs.push(j);
  }
}
