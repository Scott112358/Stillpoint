// The two cameras look through the same patch of ground. A step doubles
// the width of the view until the whole village fits. The last part moves
// the eye down to the glass rather than shrinking the village to a dot.
import {scale,soil} from './craft.js';
export const LOW=1.62, HIGH=4.85, SILL=6.8, MAX=SILL;
const RAD=Math.PI/180;
export const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));
export const mix=(a,b,t)=>a+(b-a)*t;
export function ease(a,b,n){
 const t=clamp((n-a)/(b-a),0,1);
 return t*t*(3-2*t);
}
export const pitchFloor=yaw=>RAD*(18+12*ease(.65,1,Math.sin(yaw)*.92-Math.cos(yaw)*.39)
 +8*ease(.7,1,-Math.sin(yaw)*.92-Math.cos(yaw)*.39));
export function flight(n,view,W,H,drift={}){
 const {x,z}=view.cam;
 const sy=Math.sin(-.21),cy=Math.cos(-.21);
 const w=x*cy+z*sy,h=z*cy-x*sy;
 const ground=ease(LOW,HIGH,n),reveal=ease(HIGH,SILL,n),free=ease(LOW,LOW+1.3,n);
 const D=Math.max(5.22,4.22*H/(W*.94));
 const focus=2*Math.tan(RAD*13.5);
 const near=16*(W/view.W)**-1*2**-Math.min(n,LOW);
 const top=scale*H/(D*focus);
 const k=clamp((n-LOW)/(HIGH-LOW),0,1);
 // Interpolate log magnification, with a soft arrival at overhead.
 const f=k+k*k*(1-k);
 const gap=Math.min(66,H*.19);
 const safe=ease(3.14,HIGH,n)*gap/H;
 const ppm=near*(top/near)**f*(1-safe);
 const yaw=mix(-.21,0,reveal)+(drift.yaw||0)*free;
 const tilt=clamp((mix(mix(66,79,ground),25,reveal)*RAD)+(drift.tilt||0)*free,
   pitchFloor(yaw),87*RAD);
 const towards=clamp(Math.min(.4*W/(Math.abs(x)*ppm||1),.39*H/(Math.abs(z)*ppm||1)),0,1)*ease(LOW,HIGH-.28,n);
 // Aim at the local ground plane throughout the handover. Lift the
 // composition only once the glass and wooden plinth start to matter.
 return {x:w*scale*(1-towards)+(drift.x||0)*free,z:h*scale*(1-towards)+(drift.z||0)*free,
   yaw,tilt,zoom:ppm/top * 2**(-.5*Math.max(0,n-SILL)),centred:1,ppm,
   shift:safe*.46,height:soil+.385*reveal,vertical:mix(1/Math.sin(tilt),1,ground),
   flat:1-ease(LOW,3.14,n),pin:ease(1.32,2.15,n)};
}
export function nudge(pose,delta,dx,dy,pan,W,H){
 if(pan){
   const k=scale/pose.ppm,c=Math.cos(pose.yaw),s=Math.sin(pose.yaw);
   const x=delta.x-k*(dx*c+dy*s/Math.sin(pose.tilt));
   const z=delta.z-k*(-dx*s+dy*c/Math.sin(pose.tilt));
   const f=Math.max(1,Math.hypot(x,z)/.78);
   delta.x=x/f;delta.z=z/f;
 }else{
   delta.yaw-=dx*4/Math.min(W,H);
   delta.tilt=clamp(delta.tilt+dy*1.65/Math.min(W,H),-.85,1.2);
 }
}
