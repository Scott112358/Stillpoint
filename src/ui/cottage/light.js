import {paint} from './studio.js';

export function light(s){
  const {surface,T,root}=s;
  const p=paint(256,256);
  p.glow(128,128,128,'#ffdc85ee','#ffd97d67','#ffad451e','#ff893700');
  const effects={transparent:true,depthWrite:false,blending:T.AdditiveBlending};
  const warm=surface(p.canvas,new T.PlaneGeometry(3.12,3.12),-1.22,1.18,-1.31,effects);
  const rays=paint(512,256);
  for(let i=0;i<35;i++) {
    const x=80+rays.r()*184;
    rays.poly([[x,0],[x+rays.r()*48,0],[x+244,256],[x+161,256]],rays.fade(0,256,'#ffdc7810','#ffdf9c08','#ffa54300'));
  }
  const shafts=surface(rays.canvas,new T.PlaneGeometry(4.22,2.42),-.95,1.21,-.94,effects);
  const embers=surface(p.canvas,new T.PlaneGeometry(4.74,4.74),0,-2.35,6.27,{...effects,side:T.DoubleSide});
  const count=72, points=new Float32Array(count*3), geom=new T.BufferGeometry();
  for(let i=0;i<count;i++){
    points[3*i]=(p.r()-.5)*5.4;points[3*i+1]=.13+1.7*p.r();points[3*i+2]=p.r()*2.7-1.5;
  }
  const start=points.slice();
  geom.setAttribute('position',new T.BufferAttribute(points,3));
  const dust=new T.Points(geom,new T.PointsMaterial({map:warm.material.map,size:.037,...effects}));
  root.add(dust);
  const vapour=paint(96,192);
  for(let i=0;i<56;i++){
    const t=i/56;
    vapour.glow(45+Math.sin(7*t)*11,178-t*166,13+t*18,'#fffaf013','#fffaed00');
  }
  const steam=[0,1].map(i=>surface(vapour.canvas,new T.PlaneGeometry(.139,.32),-1.63+i*.103,.522,.015,
    {...effects,side:T.DoubleSide}));
  return ({camera,daylight,time,brightness=daylight})=>{
    warm.visible=shafts.visible=camera.position.z>-.7;
    const alignment=Math.max(0,1-Math.hypot(camera.position.x,camera.position.y-2.61)*.63);
    warm.material.opacity=brightness*(.07+.11*alignment);
    shafts.material.opacity=brightness*.37;
    embers.material.opacity=.49+Math.sin(time*4.8)*.036+Math.sin(time*8.7)*.022;
    dust.material.opacity=.2+daylight*.69;
    steam.forEach((wisp,i)=>{
      const phase=time*.63+i*3;
      wisp.position.y=.501+.036*Math.sin(phase);
      wisp.rotation.y=Math.atan2(camera.position.x+1.57,camera.position.z);
      wisp.rotation.z=.16*Math.cos(phase);
      wisp.material.opacity=(.11+.075*Math.sin(phase))*(.46+.54*daylight);
    });
    for(let i=0;i<count;i++){
      points[3*i]=start[3*i]+Math.sin(i*8+time*.26)*.137;
      points[3*i+1]=start[3*i+1]+Math.cos(i*5+time*.42)*.093;
    }
    geom.attributes.position.needsUpdate=true;
  };
}
