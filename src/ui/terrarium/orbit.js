import {initial} from './view.js';
const RAD=Math.PI/180,limit=(n,a,b)=>Math.min(b,Math.max(a,n));
export function constrain(pose){
 const {x,z,yaw}=pose;
 const d=Math.hypot(x,z),max=.85;
 if(d>max){pose.x=x*max/d;pose.z=z*max/d}
 pose.zoom=limit(pose.zoom,.68,6);
 pose.tilt=limit(pose.tilt,(15+16*Math.pow(Math.cos(yaw-1.78),6))*RAD,84*RAD);
 return pose;
}

export function orbit(area,{change,pick,mark,hover,reduce}){
 let pose=initial(),aim=initial(),touched=false,last,drag,pinch,until=0,pending=false;
 const held=new Map();
 const changed=()=>{pending=touched=true;constrain(aim);change(aim)};
 function reset(){
   pose=initial();aim=initial();touched=false;last=null;drag=null;
   held.clear();pinch=null;until=0;pending=false;
 }
 function turn(dx,dy){
   aim.yaw-=dx*.009;aim.tilt+=dy*.0065;changed();
 }
 function pan(dx,dy){
   const {yaw,zoom}=aim,sin=Math.sin(yaw),cos=Math.cos(yaw);
   const scale=2.65/Math.min(innerWidth,innerHeight)/zoom;
   const rise=dy/Math.max(.37,Math.sin(aim.tilt));
   aim.x-=(cos*dx+sin*rise)*scale;
   aim.z-=(cos*rise-sin*dx)*scale;changed();
 }
 function zoom(k){aim.zoom*=k;changed()}
 function command(cmd){
   if(cmd==='home'){
     aim=initial();aim.yaw=Math.round(pose.yaw/(2*Math.PI))*2*Math.PI;changed();
   }else if(cmd==='bird'){
     aim={...initial(),centred:1,zoom:1.035,tilt:79*RAD,yaw:Math.round(pose.yaw/(2*Math.PI))*2*Math.PI-.21};
     changed();
   }else if(cmd==='minus'||cmd==='plus')zoom(cmd==='plus'?1.26:1/1.26);
   else if(cmd==='left'||cmd==='right')turn(cmd==='left'?43:-43,0);
   else if(cmd==='full'){aim.centred=1-aim.centred;changed()}
 }
 function move(e){
   const p=held.get(e.pointerId);
   if(!p){hover(pick(e));return}
   const dx=e.clientX-p.x,dy=e.clientY-p.y;
   p.x=e.clientX;p.y=e.clientY;
   if(!drag)return;
   if(held.size===2){
     const [a,b]=held.values();
     const span=Math.hypot(a.x-b.x,a.y-b.y);
     if(pinch&&span>8)zoom(span/pinch);
     pinch=span;pan(dx/2,dy/2);drag.moved=true;
   }else{
     if(Math.hypot(e.clientX-drag.x,e.clientY-drag.y)>4)drag.moved=true;
     if(drag.moved)(drag.pan?pan:turn)(dx,dy);
   }
 }
 area.onpointerdown=e=>{
   if(held.size>=2)return;
   const p={x:e.clientX,y:e.clientY};
   held.set(e.pointerId,p);
   area.setPointerCapture(e.pointerId);
   drag={...p,moved:held.size>1,pan:e.button!==0||e.shiftKey};
   if(held.size===2){const [a,b]=held.values();pinch=Math.hypot(a.x-b.x,a.y-b.y)}
   hover(null);area.classList.add('turning');e.preventDefault();e.stopPropagation();
 };
 area.onpointermove=move;
 area.oncontextmenu=e=>e.preventDefault();
 area.onpointerleave=()=>hover(null);
 area.onlostpointercapture=area.onpointercancel=area.onpointerup=e=>{
   if(!held.has(e.pointerId))return;
   held.delete(e.pointerId);
   if(!held.size){
     const click=drag&&!drag.moved&&!drag.pan&&e.type==='pointerup'&&e.button===0&&Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<=4;
     drag=null;pinch=null;area.classList.remove('turning');
     if(click)mark(pick(e));
   }
 };
 area.addEventListener('wheel',e=>{
   e.stopPropagation();e.preventDefault();
   zoom(Math.exp(limit(-e.deltaY*(e.deltaMode===1?.025:.0013),-.3,.3)));
 },{passive:false});
 return {
   command,reset,
   key(e){
     const dx=({ArrowLeft:-1,ArrowRight:1})[e.code]||0,dy=({ArrowUp:1,ArrowDown:-1})[e.code]||0;
     if(dx||dy)(e.shiftKey?pan:turn)(dx*20,dy*15);
     else if(['Equal','Minus','NumpadAdd','NumpadSubtract','Home'].includes(e.code))
       command(e.code==='Home'?'home':e.code==='Equal'||e.code==='NumpadAdd'?'plus':'minus');
     else return false;
     return true;
   },
   update(now,title,quick){
     // A keyboard repeat or button press has no pointer held. Start the
     // settling window at the first sample, even after a long GPU frame.
     if(pending){pending=false;until=now+225}
     const dt=last==null?16:Math.min(120,now-last);
     last=now;
     let moving=false;
     for(const key in aim){
       const delta=aim[key]-pose[key];
       if(Math.abs(delta)<.0002||reduce.matches||quick)pose[key]=aim[key];
       else{pose[key]+=delta*(1-Math.exp(-dt*(held.size?.025:.013)));moving=true}
     }
     const drift=title&&!quick&&!touched&&!reduce.matches?Math.sin(now*.00014)*.024:0;
     return {pose:{...pose,yaw:pose.yaw+drift},moving:moving||!!held.size||now<until};
   }
 };
}
