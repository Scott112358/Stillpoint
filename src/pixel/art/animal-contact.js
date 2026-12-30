import { Pix } from './buildings-kit.js';

// Quantise the arm swing to the same small set of poses in both portrait atlases.
export function contactPose(g){
  const {animal,elapsed,duration,kind}=g;
  const feed=kind==='feed', u=Math.min(1,elapsed/duration);
  const reach=Math.round(6*Math.min(1,u*5,(1-u)*5));
  const height=feed?0:animal.species==='cat'||animal.species==='hen'?1:animal.species==='cow'||animal.species==='deer'?3:2;
  const beat=Math.round(3*Math.sin(4*Math.PI*u));
  return {reach:reach/6,height,beat,key:height+'-'+reach+'-'+beat};
}
const colours={apple:'#e9523d',pear:'#abc552',eggs:'#fff0bb',bread:'#f7bc64',groceries:'#92bf5f'};
export function drawMorsel(S,g,player,h) {
  const u=g.elapsed/g.duration;
  if(u<.16||u>.83)return;
  const p=g.animal.position,dx=p.x-player.x,dz=p.z-player.z,d=Math.hypot(dx,dz)||1;
  const mouth=g.animal.species==='dog'?.62:g.animal.species==='cat'?.41:.22;
  const a=Math.min(.5,d*.45),b=Math.max(a,d-mouth);
  const t=Math.min(1,(u-.16)/.32);
  const s=(a+(b-a)*t)/d;
  const y=h+(p.y-player.y)*t+.3*(1-t)+.12*t+Math.max(0,d-.9)*.14*4*t*(1-t);
  const colour=colours[g.food]||'#c57d44';
  const asset=S.asset('offer:'+colour,()=>{
    const px=new Pix(6,5);
    px.rect(0,1,6,3,'#502f24');px.rect(1,0,4,5,'#502f24');
    px.rect(1,1,4,3,colour);px.rect(1,1,2,1,'#fff2d0');
    return {canvas:px.toCanvas(),ax:3,ay:3,w:6,h:5};
  });
  S.draw(asset,0,player.x+s*dx,y,player.z+s*dz,{bias:.08});
}
