import {paint} from './studio.js';

// Local pixels on the 320 square brick panel. The roots stay on the coals
// while the tips bend together in the draught and separate as they rise.
export function flame(i,t){
  const phase=i*3.67, x=81+i*14.4+4*Math.sin(phase);
  const pulse=Math.sin(t*6.2+phase)*.23+Math.sin(t*9.7-i*1.3)*.16;
  const fuel=.8+.21*Math.cos(i*2.15+t*1.95)+.14*Math.sin(t*4.5+i);
  return {x,y:258+6*Math.cos(phase),w:16+5*Math.sin(phase+t*3.7),
    h:(106-Math.abs(5.5-i)*10)*(.97+pulse)*fuel,
    bend:11*Math.sin(3.2*t)+12*Math.sin(t*5.6+phase),
    curl:9*Math.sin(7.7*t-i*1.61)};
}

function burn(p,t){
  const {g}=p;
  g.clearRect(0,0,224,192);
  g.save();
  g.translate(-48,-108);
  p.glow(160,239,96+8*Math.sin(t*5.3),'#ffd572bc','#ff832965','#ff471400');
  for(let layer=0;layer<3;layer++)for(let i=0;i<12;i++){
    const {x,y,w,h,bend,curl}=flame(i,t);
    const b=bend*(1-.27*layer),a=h*(1-.325*layer),r=w*(1-.18*layer);
    g.beginPath();
    g.moveTo(x-r,y);
    g.bezierCurveTo(x-r*1.24,y-a*.42,x+b-r*.16,y-a*.61,x+b*.77+curl,y-a);
    g.bezierCurveTo(x+b+r*.72,y-a*.55,x+1.34*r,y-a*.32,x+r,y);
    g.quadraticCurveTo(x,y+10,x-r,y);
    g.fillStyle=layer===0?p.fade(y-a,y,'#ff3a1100','#ff7818b8','#ffb121')
      :layer===1?p.fade(y-a,y,'#ffc51e3a','#ffd84dda','#fff2a0')
      :p.fade(y-a,y,'#fffcd200','#ffffe5','#ffde5c');
    g.fill();
  }
  for(let i=0;i<9;i++){
    const k=(i*.315+t*(.38+.09*(i%5)))%1;
    g.globalAlpha=Math.sin(Math.PI*k)**2;
    p.oval(97+(i*37)%125+Math.sin(t*5+i)*5,251-k*(75+6*i),1,2,'#ffe56c');
  }
  g.restore();
  for(let i=0;i<9;i++)p.rect(52+i*27-48,147,5,38,'#211c1a');
}

export function hearthFire({T,surface}){
  const p=paint(224,192);
  const flameBed=surface(p.canvas,new T.PlaneGeometry(2.39*224/320,2.71*192/320),
    0,-1.95-44*2.71/320,6.974,{transparent:true,depthWrite:false});
  flameBed.rotation.y=Math.PI;
  flameBed.renderOrder=-1;
  const bounds=new T.Box3(new T.Vector3(-.83,-3,6.97),new T.Vector3(.83,-1.6,6.99));
  const lens=new T.Frustum(),vp=new T.Matrix4();
  let last;
  return ({camera,time,soft})=>{
    lens.setFromProjectionMatrix(vp.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
    flameBed.visible=lens.intersectsBox(bounds);
    if(!flameBed.visible)return false;
    const rate=soft?6:16,tick=Math.floor(time*rate);
    if(last!==tick){
      burn(p,tick/rate);
      flameBed.material.map.needsUpdate=true;
      last=tick;
    }
    return true;
  };
}
