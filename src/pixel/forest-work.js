import { workingVehicle, chaff } from './art/working-vehicles.js';
import { box, renderHeading } from './art/vehicles-raster.js';
import { forestryPose } from '../rural/forestry.js';

function cutter(phase,plant){
  const parts=[];
  const section=(x,z,w,l,y0,y1,c)=>parts.push({p:box(x,z,w,l),y0,y1,c});
  const yellow='#efad35', iron='#363335';
  for(let i=0;i<10;i++){
    const h=.95+Math.sin(i*Math.PI/10)*.93-i*.06+phase*.13;
    section(0,i*.22,.16,.32,h,h+.33,i===5?iron:yellow);
  }
  section(0,2.1,.55,.48,.23,1.15+phase*.13,iron);
  section(0,2.1,.65,.53,.45,.73,plant?'#6b984b':yellow);
  for(const side of [-1,1])section(side*.27,2.36,.15,.52,.19,.37,'#bebdbc');
  return renderHeading({parts:()=>parts,len:5.8,wid:1,h:2.8,phases:1},0,8);
}

export function drawForestWork(ctx,S,view){
  const rural=ctx.town?.rural;
  if(!rural?.forestWork)return;
  for(const id of Object.keys(rural.s.tasks)){
    const pose=forestryPose(rural,id);
    if(!pose)continue;
    const {x,z,reach,work}=pose,{tree,progress:t}=work,plant=work.job==='replant';
    const frame=Math.floor(t*80)%2;
    S.draw(S.asset('wood:machine',()=>workingVehicle('tractor',0,false)),frame,x,0,z,{bias:1.2,glow:1});
    const arm=reach===1?frame:1;
    S.draw(S.asset('wood:cutter:'+arm+plant,()=>cutter(arm,plant)),0,x,0,z-1.55,{bias:2.8});
    if(reach===1&&!plant){
      const dust=Math.floor(t*180)%4;
      S.draw(S.asset('wood:dust:'+dust,()=>chaff(dust)),0,tree.x,.4,tree.z+.4,{bias:1.5});
    }
  }
}
