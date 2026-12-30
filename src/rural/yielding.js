import { STOP_BEFORE_BOX } from '../life/graph.js';
import { ROAD_W } from '../core/layout.js';

const rolling=new Set(['fetch','deliver','home','field']);
const stopLine=ROAD_W/2+STOP_BEFORE_BOX;
const empty=[];

function stoppedAtLight(p,hx,hz,signals){
  // Check the front bumper on approach only. Once committed, clear the box.
  const axis=Math.abs(hx)>Math.abs(hz)?'x':'z';
  for(const light of signals){
    const dx=light.x-p.x,dz=light.z-p.z;
    const remaining=dx*hx+dz*hz-2.25-stopLine;
    if(remaining< -1.7||remaining>1||Math.abs(dx*hz-dz*hx)>ROAD_W/2)continue;
    const state=light.stateFor(axis);
    if(state==='red'||state==='amber')return true;
  }
  return false;
}

function blocked(ctx,p,poses){
  const traffic=ctx.life?.traffic,hx=Math.sin(p.yaw),hz=Math.cos(p.yaw);
  if(stoppedAtLight(p,hx,hz,ctx.life?.signals??traffic?.signals?.list??empty))return true;

  function ahead(q,width,range){
    if(!q)return false;
    const dx=q.x-p.x,dz=q.z-p.z;
    const distance=dx*hx+dz*hz;
    return distance>0&&distance<range&&Math.abs(dx*hz-dz*hx)<width;
  }
  const player=ctx.player;
  if(!player?.riding&&ahead(player?.position,player?.driving?1.8:1.4,player?.driving?7:4.3))return true;
  for(const n of ctx.npcs?.list??empty){
    if(n.id===p.driver||n.hidden||n.inside||n.driving||n.onBus||n.inVehicle||n.object3D?.visible===false)continue;
    if(ahead(n.position??n.object3D?.position,1.4,4.3))return true;
  }
  for(const car of traffic?.vehicles??empty){
    if(car.active!==false&&ahead(car,.85+(car.wid??1.9)/2,4.7+(car.half??2.25)))return true;
  }
  for(const car of traffic?.free?.cars??empty){
    if(car.active!==false&&ahead(car,1.8,4.7+(car.half??2.25)))return true;
  }
  for(const other of poses){
    if(other===p||!other.driver||!ahead(other,1.8,6.5))continue;
    // Followers queue behind their leader. On a crossing or single-track
    // approach use a stable priority so two drivers never wait for each other.
    if(Math.cos(other.yaw-p.yaw)>.6||p.id>other.id)return true;
  }
  return false;
}

// Called before moveCrew. A pause shifts the leg's origin and arrival together,
// preserving its distance travelled and the original end of the driver's shift.
export function yieldTraffic(R,now){
  const {ctx,fleet}=R;
  if(!fleet)return;
  const dt=now-R.lastTraffic;
  if(dt===0)return;
  R.lastTraffic=now;
  R.waitingTraffic??=new Set();
  R.waitingTraffic.clear();
  R.trafficPoses=null;
  if(!fleet.some(v=>v.driver)||ctx.brain?.loadingAway||ctx.brain?.fastForward||ctx.econ?.simulating||
    ctx.time?.hold||ctx.time?.paused)return;
  if(!(dt>0&&dt<=4))return;
  const poses=R.vehicles();
  R.trafficPoses=poses;
  for(let i=0;i<fleet.length;i++){
    const v=fleet[i];
    if(!rolling.has(v.mode)||v.end<=now-dt||v.start>=now)continue;
    if(!blocked(ctx,poses[i],poses))continue;
    const delay=Math.min(dt,now-v.start);
    v.start+=delay;
    v.end+=delay;
    R.waitingTraffic.add(v.id);
  }
}
