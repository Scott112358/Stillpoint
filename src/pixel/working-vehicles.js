import { workingVehicle, implement, driver, chaff, repairSign, loadBox } from './art/working-vehicles.js';
import { fields } from '../core/countryside.js';

const views=['up','right','right','right','down','left','left','left'];

// Simulation yaw starts at south. The road sprite painter starts at north.
export function drawWorkingVehicles(ctx,S,near,sim,resident){
  const fleet=ctx.town?.rural?.vehicles?.();
  if(!fleet)return 0;
  let count=0;
  for(const v of fleet){
    const {kind,x,z,broken}=v;
    if(!near(x,z,6))continue;
    count++;
    const d=(Math.round((Math.PI-v.yaw)*4/Math.PI)+8)%8;
    const dx=Math.sin(d*Math.PI/4), dz=-Math.cos(d*Math.PI/4);
    const tractor=kind==='tractor', loaded=!tractor&&!!v.loaded;
    const moving=v.moving&&!broken, frame=moving?Math.floor(sim*9)%2:0;
    const occupied=v.driver!=null;
    const model=v.cargo==='timber'||v.cargo==='planks'?'flatbed':kind;
    const body=S.asset('veh:west:'+model+d+loaded,()=>workingVehicle(model,d,loaded));
    // Sort near the front tyre contact line so crops between the axles
    // don't grow through the driver's seat.
    const bias=.85+Math.abs(dz)*.62;
    S.draw(body,frame,x,0,z,{bias,glow:occupied&&!broken?1:0});

    if(occupied&&v.port&&resident){
      const n=ctx.npcs?.get(v.driver),p=v.port;
      if(n)resident(n,p.x,0,p.z,p.yaw,'walk',sim,{sil:1},false,false,null);
      if(p.carry)S.draw(S.asset('veh:west:load',loadBox),0,p.x+Math.sin(p.yaw)*.38,.85,p.z+Math.cos(p.yaw)*.38,{bias:.46});
    }else if(occupied){
      const n=ctx.npcs?.get(v.driver), view=views[d];
      // Share the portrait between vehicles and wheel phases.
      const head=S.asset('west:driver:'+v.driver+':'+(n?.lookV||0)+':'+view,()=>driver(n?.look,view));
      const seat=tractor?-.54:1.32, right=tractor?0:.29;
      S.draw(head,0,x+seat*dx-right*dz,tractor?1.45:1.31,z+seat*dz+right*dx,
        {bias:bias-seat*dz-right*dx+.03});
    }

    if(tractor){
      const harvest=v.job?.endsWith('harvest')||false;
      const tool=S.asset('veh:west:tool'+d+harvest,()=>implement(d,harvest));
      const tx=x-2.55*dx, tz=z-2.55*dz;
      S.draw(tool,0,tx,0,tz,{bias:.63});
      if(moving&&fields.some(f=>f.crop&&tx>f.x0&&tx<f.x1&&tz>f.z0&&tz<f.z1)){
        const phase=Math.floor(sim*11)%4;
        const dust=S.asset('west:chaff'+phase,()=>chaff(phase));
        const weather=ctx.world?.weatherState, wind=weather?.wind??.25;
        const dry=1-(weather?.wet||0);
        S.draw(dust,0,tx-dx*.45,.26,tz-dz*.45,{bias:1.15,alpha:.32+.49*dry});
        if(dry>.38&&ctx.graphics?.level>=2) {
          const trail=1.08+phase*.18;
          S.draw(dust,0,tx-dx*trail+wind*trail,.43+phase*.08,tz-dz*trail,{bias:1.12,alpha:dry*(.44-phase*.08)});
        }
      }
    }
    if(broken)S.draw(S.asset('west:repair',repairSign),0,x,3.14,z,{bias:bias+.07});
  }
  return count;
}
