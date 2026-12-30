import {Img,sprite} from './tiles-img.js';

const stone=['#53443e','#86614d','#ac8363','#d2ab7f','#edcda0','#ffe7ba'];
const water=['#226c7a','#3d9da7','#62c5c3','#9de3d5','#eaffef'];

// A radial pattern of inlaid stone and small compass points. Leave the
// walking surface between the bands clear so the existing flags show.
function inlay(){
  const p=new Img(352,352);
  p.ell(176,176,176,176,(x,y,u,v,d)=>{
    const r=d*176;
    if(r<69||r>89&&r<148)return;
    const a=Math.atan2(u,v)/Math.PI;
    if(r>174||r<71||Math.abs(r-149)<1||Math.abs(r-88)<1)return stone[2];
    if(r<75||r>170||r>81&&r<86||r>151&&r<155)return stone[5];
    if(r<89)return Math.sin(a*64)>0?'#a96044':'#bb7350';
    const edge=Math.abs(Math.sin(a*32));
    if(edge<.12)return stone[2];
    return Math.abs(r-162)<6*edge?'#ad6048':stone[3];
  });
  for(let i=0;i<16;i++){
    const a=Math.PI*i/8;
    for(let j=0;j<29;j++){
      const w=Math.min(j*.33,(29-j)*.45);
      const r=147-j*(i%4?1:1.47),x=176+r*Math.cos(a),y=176+r*Math.sin(a);
      for(const side of [-1,1]){
        const u=x-side*w*Math.sin(a),v=y+side*w*Math.cos(a),colour=side>0?'#ac694d':stone[4];
        p.line(x,y,u,v,colour);
        p.line(x-Math.cos(a),y-Math.sin(a),u-Math.cos(a),v-Math.sin(a),colour);
      }
    }
  }
  return sprite(p,176,176);
}

function fountain(){
  const w=144,h=154,p=new Img(w*4,h),glow=new Img(w*4,h);
  for(let frame=0;frame<4;frame++){
    const x=w*frame+72;
    function bowl(y,r,d,depth){
      for(let j=depth;j>=0;j--)p.ell(x,y+j,r,d,(_x,_y,u)=>stone[j===depth?0:u<-.38?3:u>.48?1:2]);
      p.ell(x,y,r,d,(_x,_y,u,v,t)=>{
        if(t>.98)return stone[1];
        if(t>.85)return Math.abs(Math.sin(Math.atan2(v,u)*12))<.07?stone[2]:stone[u+v<.2?5:4];
        if(t>.82)return stone[1];
        return v<-.46?water[0]:t>.73?water[2]:water[1];
      });
    }
    bowl(72,69,67,10);
    glow.ell(x,72,54,52,(_x,_y,u,v,d)=>d>.96?'#063348':'#041a26');
    // Light running over the water around the bronze stem.
    for(let i=0;i<46;i++){
      const a=i*2.4,r=24+(i*7%29);
      p.hline(x+r*Math.sin(a),72+r*Math.cos(a),3+(i%4),water[(i+frame)%3+1]);
    }
    for(const [y,r,d] of [[74,22,13],[70,20,12],[65,15,10],[60,12,8],[55,10,7],[50,10,6],[45,13,7]]){
      p.ell(x,y,r,d,(_x,_y,u,v,t)=>stone[t>.91?1:v<-.24?4:u<-.51?5:u>.56?1:3]);
    }
    bowl(37,32,19,8);
    p.ell(x,35,9,6,'#27665a');p.ell(x,32,6,6,'#438571');p.ell(x-2,30,3,3,'#bfd79c');
    for(const side of [-1,1]){
      for(let k=0;k<=25;k++){
        const t=k/25,dx=side*(2+24*t),dy=28-58*t*(1-t)+10*t;
        p.set(x+dx,dy,water[(k+frame)%3+2]);
        if((k+frame)%6<2)p.set(x+dx,dy-2,water[4]);
      }
      for(const [dx,dy,len] of [[12,55,53],[28,48,42]]){
        for(let k=0;k<len;k++){
          p.hline(x+side*dx-2,dy+k,4,water[2]);
          p.set(x+side*dx-1,dy+k,water[(k-frame*2+8)%8<5?4:3]);
        }
        const u=x+side*dx,v=dy+len;
        p.ell(u,v,8+frame,3,(_x,_y,_u,_v,r)=>r>.58?water[3]:null);
        for(let i=0;i<7;i++)p.set(u+Math.sin(i*2)*7,v-((i+frame)%5),water[4]);
      }
    }
  }
  return sprite(p,72,78,{glow:glow.toCanvas(),frames:[0,1,2,3].map(i=>({x:i*w,y:0,w,h}))});
}

function monument(){
  const p=new Img(72,116);
  for(const [y,r,h] of [[102,32,9],[95,28,8],[86,24,10],[53,20,34],[48,22,6],[40,15,8],[11,10,29]]){
    p.rect(36-r,y,r*2,h,stone[1]);p.rect(36-r+1,y,r*2-6,h-1,stone[3]);
    p.hline(36-r,y,r*2,stone[5]);p.vline(37-r,y, h-1,stone[4]);
  }
  for(let i=0;i<9;i++)p.hline(36-i,3+i,i*2+1,stone[i===8?2:4]);
  p.rect(23,59,26,20,'#38514a');p.rect(24,60,24,18,'#253936');
  for(let j=0;j<5;j++)p.hline(28+j%2,63+j*3,16-j%2*2,stone[4]);
  for(let i=0;i<20;i++){
    const x=36+9*Math.sin(i*.314),y=91+8*Math.cos(i*.314);
    p.ell(x,y,3,3,'#234934');if(i%2)p.ell(x-1,y-1,2,2,'#d63125');
  }
  return sprite(p,36,110);
}

export function clockSquare(W,L,add){
  const square=L.buildRect(2,1);
  const centre=W?.water?.find(p=>p.kind==='disc'&&p.x===square.x1-16&&p.z===0);
  if(!centre)return;
  const {x,z}=centre;
  add('civic:inlay',inlay,{x,z,y:0,ground:true});
  let water,frame=-1;
  add('civic:fountain',fountain,{x,z,y:0},h=>water=h);
  add('civic:memorial',monument,{x,z:square.z0+11,y:0});
  return t=>{
    const f=Math.floor(t*6)%4;
    if(water&&f!==frame){water.set({frame:f});frame=f}
  };
}
