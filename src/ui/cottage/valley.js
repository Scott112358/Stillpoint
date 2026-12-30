import {leaves} from './leaves.js';
import { paint } from './studio.js';

// Give the painted valley three different depths. Coordinates use the window as
// a measuring plane, so the lanes line up at the opening camera angle.
const W=2048, H=512, scale=108, sunX=882, sunY=194;
function skyline() {
  const p=paint(W,H), {rect,oval,r,glow,fade}=p;
  rect(0,0,W,H,fade(125,228,'#397ba3','#56b5cc','#a3d9db','#fff0b9'));
  for(let i=0;i<62;i++) {
    const x=r()*W,y=95+r()*121,d=4+r()*16;
    for(let j=0;j<8;j++) {
      const u=x+r()*d*5,v=y-r()*d;
      oval(u,v,d*(.6+r()),d*.54,'#faf6dc55');
      oval(u,v+d*.41,d*1.2,d*.26,'#ffe7d244');
    }
    rect(x-12,y+1,d*5,1,'#fff8caa0');
  }
  glow(sunX,sunY,195,'#fff6bf','#ffd17c99','#ffb56f00');
  glow(sunX,sunY,59,'#fffdec','#ffe789cc','#ffca6000');
  oval(sunX,sunY,15,15,'#ffffeb');
  for(let i=0;i<3;i++) {
    const y=218+i*7;
    for(let x=0;x<W;x++) {
      const a=y+Math.sin(x*.014+i*4)*8+Math.cos(x*.033+i*2)*4+r()*.42;
      rect(x,a,1,H-a,['#afc7bf','#89b4b6','#6b9e9b'][i]);
    }
  }
  for(let i=0;i<7;i++){
    const x=744+i*10+r()*4,y=193-r()*15;
    p.poly([[x-5,y],[x-2,y],[x,y+2],[x+3,y-1],[x+5,y-1],[x,y+3]],'#39596b91');
  }
  return p.canvas;
}

function trees(p) {
  const {r,oval,rect,pick}=p;
  const palettes=[
    ['#5f897d','#749a7c','#90a67a','#bfc87c'],
    ['#416e68','#59875c','#8ba847','#c2c95c'],
    ['#285457','#3b745d','#719649','#b6c659'],
    ['#617848','#9a993d','#deaf45','#ffd678']
  ];
  return (x,y,d,index=0) => {
    const c=palettes[index];
    rect(x-d*.1,y-1.15*d,d*.18,d*1.15,index?'#4e4f37':'#537376');
    for(let j=0;j<9;j++) {
      const a=x+(r()-.5)*d*1.36,b=y-(1+r()*.79)*d,f=d*(.36+r()*.38);
      if(d>35){
        oval(a,b,f,f*1.13,c[0]);
        // Broad cool masses first, broken into little sunlit crowns.
        for(let n=0;n<65;n++) {
          const t=r()*Math.PI*2,k=Math.sqrt(r()),m=f*(.13+r()*.19);
          const x=a+f*k*Math.cos(t),y=b+f*k*Math.sin(t);
          const light=(a+b-x-y)/f;
          const level=light<-.52?0:light<.19?1:2;
          oval(x,y,m,m*.8,c[level],t);
          for(let l=0;l<6;l++){
            const u=x-m+r()*m*1.7,v=y-m*r();
            oval(u,v,.6+r()*m*.42,.45+r()*m*.23,c[Math.min(3,level+(r()<.55?1:0))],r()*3);
          }
        }
        continue;
      }
      oval(a,b,f,f*1.13,c[0]);
      oval(a-f*.1,b-f*.25,f*.91,f*.88,c[1]);
      oval(a-f*.28,b-f*.52,f*.64,f*.64,c[2]);
      for(let n=0;n<6;n++) {
        const xx=a-f*r(),yy=b-f*(.42+r()*.57);
        rect(xx,yy,1+r()*f*.4,1+r()*f*.2,pick([c[2],c[3]]));
      }
    }
  };
}
function house(p,x,y,s,tower=false) {
  const {rect,poly,r}=p;
  p.g.save(); p.g.translate(x,y); p.g.scale(s,s);
  if(tower){
    rect(-4,-28,9,29,'#ac986c'); rect(-4,-28,3,29,'#efdaa0');
    rect(1,-24,2,6,'#5d6a54'); rect(-5,-29,11,2,'#746c5c');
    poly([[-5,-29],[0,-48],[5,-29]],'#50716b');
    rect(0,-52,1,5,'#80724f'); rect(-2,-51,5,1,'#80724f');
  }else{
    const c=r()<.55?'#bb6042':'#726157';
    rect(-16,-12,32,12,'#fff2c2'); rect(6,-12,10,12,'#c08c61');
    poly([[-18,-11],[-11,-20],[11,-20],[6,-11]],c);
    poly([[6,-11],[11,-20],[17,-11]],'#edca91');
    poly([[11,-21],[12,-21],[19,-10],[17,-10]],'#794735');
    rect(-18,-12,24,2,'#825443'); rect(-8,-25,3,9,'#ad6646'); rect(-9,-26,5,2,'#714e45');
    rect(-8,-23,1,7,'#f1bc76');
    for(const dx of [-14,-8,1,10]){
      rect(dx,-8,2,4,'#496161');
      if(dx!==-8) p.lights.push([x+(dx+1)*s,y-6*s,s]);
    }
    rect(-4,-7,3,7,'#6d5137');
    rect(-17,-14,17,1,'#ffad6666');
    rect(-11,-20,21,1,'#e89a67');
  }
  p.g.restore();
}

function pastures(lights) {
  const p=paint(W,H,990), {r,rect,poly,oval,pick,fade}=p, tree=trees(p);
  p.lights=lights;
  for(let i=0;i<6;i++) {
    const base=231+i*19,c=['#a2b779','#d8ce69','#99b858','#b3c458','#d9bd58','#84ab56'][i];
    const h=x=>base+7*Math.sin(x*.016+i*2)+8*Math.cos(x*.008-i*.9);
    const row=leaves(p.g,base-48,base+36);
    const small=trees({...p,...row});
    for(let x=0;x<W;x+=2) {
      const y=h(x);
      row.rect(x,y,2,H-y,c);
      if(r()<.45)row.rect(x,y+r()*18,3+r()*10,1,'#fffac147');
      if(r()<.18)small(x,y+1,(2+i*.7)*(r()+.5),i<3?0:1);
    }
    row.finish();
    rect(0,base+36,W,H,c);
    for(let x=0;x<W;x+=65+r()*100) {
      const y=h(x),s=r()<.5?-1:1;
      poly([[x,y],[x+7,y],[x+s*86,y+45],[x+s*71,y+45]],'#547c5f66');
      for(let d=0;d<28;d+=2) oval(x+d*s*1.8,y+d,4,1+r()*3,'#518355');
    }
    if(i===1) {
      house(p,852,253,.78,true);
      for(const x of [220,409,576,704,783,848,883,1172,1345,1685])house(p,x,249+r()*9,.42+r()*.3);
    }
    if(i===2){
      for(const x of [280,501,630,766,871,1185,1232,1500]){
        tree(x-33,275,10,1);
        house(p,x,274,.86);
        tree(x+20,275,9,3);
      }
    }
  }
  poly([[818,268],[813,272],[844,287],[853,292],[751,321],[681,350],[724,356],[796,323],[868,296],[866,288]],'#f5d58c');
  for(let i=0;i<76;i++) {
    const x=r()*W;
    tree(x,317+r()*26,5+r()*12,pick([0,1,1,3]));
  }
  p.g.globalCompositeOperation='source-atop';
  rect(0,200,W,180,fade(218,329,'#9dc6c785','#ffd39223','#ffae6800'));
  p.glow(sunX,sunY,131,'#fff6aca0','#ffe78800');
  return p.canvas;
}

function orchard(){
  const p=paint(W,H,136), brush=leaves(p.g,95,512);
  const {r,pick}=p,{rect,oval}=brush,tree=trees({...p,...brush});
  rect(0,353,W,159,'#456442');
  for(let x=0;x<W;x+=13) {
    const d=12+14*r()+11*Math.sin(x*.027);
    tree(x,369,d,pick([1,2,2,3]));
  }
  for(const x of [307,537,620,736,1278,1559,1810]) tree(x,360,51+r()*29,2);
  for(let i=0;i<1100;i++) {
    const x=r()*W,y=350+r()*88;
    oval(x,y,1+r()*4,1+r()*4,pick(['#ffdd8d','#ff9566','#f4dcb6','#fffec2']));
  }
  brush.finish();
  return p.canvas;
}

export function valley({T,surface}) {
  const lamps=[];
  const layers = [skyline,()=>pastures(lamps),orchard].map((draw,i)=>{
    const z=[-12,-6,-3.25][i], k=(4.568-z)/(4.568+1.5);
    const y=2.61+(1.13-2.61+(sunY-H/2)/scale)*k;
    const geo=new T.PlaneGeometry(W*k*3/scale,H*k/scale);
    const mesh=surface(draw(),geo,0,y,z,{alphaTest:.64});
    mesh.material.map.wrapS=T.MirroredRepeatWrapping;
    mesh.material.map.repeat.x=3;
    mesh.material.map.offset.x=-1;
    return mesh;
  });
  const sky=paint(W,256);
  for(let i=0;i<470;i++) {
    const x=sky.r()*W,y=sky.r()*218;
    if(Math.hypot(x-sunX,y-sunY)>20) sky.oval(x,y,.35+sky.r()*.51,.65,'#cde9ff');
  }
  sky.glow(sunX,sunY,54,'#bde3ff','#78cbff50','#4aaaff00');
  sky.oval(sunX,sunY,15,15,'#d1ebff');
  sky.oval(sunX+5,sunY-4,12,12,'#93bed5');
  const moon=surface(sky.canvas,new T.PlaneGeometry(W/scale,256/scale),0,1.13+(sunY-128)/scale,-1.5,
    {transparent:true,depthWrite:false});
  const k=(4.568+12)/(4.568+1.5);
  moon.scale.setScalar(k);moon.position.y=2.61+(moon.position.y-2.61)*k;moon.position.z=-11.99;
  const twinkles=paint(W,64);
  for(const [x,y,s] of lamps){
    twinkles.glow(x,y-224,7*s,'#ffbf68c9','#ff973800');
    twinkles.oval(x,y-224,s,2*s,'#ffe591');
  }
  const field=layers[1];
  const lit=surface(twinkles.canvas,new T.PlaneGeometry(field.geometry.parameters.width/3,field.geometry.parameters.height/8),
    0,field.position.y,-5.994,{transparent:true,depthWrite:false,blending:T.AdditiveBlending});
  const dusk = [0x354e8c,0x4c6892,0x45608d].map(c=>new T.Color(c));
  const day=new T.Color(0xffffff);
  const overcast=new T.Color(0xb1bdce);
  return ({daylight,cloud=0})=>{
    moon.visible=daylight<.98;moon.material.opacity=1-daylight;
    lit.visible=daylight<.8;lit.material.opacity=1-daylight;
    layers.forEach((m,i)=>m.material.color.lerpColors(dusk[i],day,daylight).lerp(overcast,cloud*daylight*.81));
  };
}
