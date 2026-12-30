import { drawVillager,characterLook,animation } from './art/villager.js';
import { brushes } from './art/ink.js';
import { makeRng } from '../core/rng.js';

const order=['down','downLeft','left','upLeft','up','upRight','right','downRight'];
const moods=['calm','happy','surprised','worried','cross','tired'];
// A tiny piece of the village green in a brass specimen tray.
function meadow(g) {
  const {oval,line,grad,path}=brushes(g), rnd=makeRng(350);
  oval(0,7,52,8,'#06151270');
  oval(0,4,47,8,grad(-47,0,47,0,'#a5783a','#fcdda5','#9e7745','#61472f','#c99f66'),'#332921',.75);
  oval(0,2,48,8.6,'#23372e','#e6bc78',.65);
  oval(0,1.3,46.8,7.8,grad(-18,-5,5,9,'#a6bb79','#6a935b','#405d3f','#2d4836'));
  for(let i=0;i<440;i++) {
    const a=rnd()*Math.PI*2,r=Math.sqrt(rnd()),x=Math.cos(a)*45*r,y=Math.sin(a)*7.5*r+1;
    oval(x,y,.18+rnd()*.65,.16+rnd()*.3,rnd.pick(['#24452e77','#efda9077','#b6c07c77']));
  }
  for(let i=0;i<100;i++){
    const x=(i%2?1:-1)*(16+28*rnd()),y=(rnd()-.5)*6,h=1+Math.pow(rnd(),2)*Math.abs(x)*.2;
    const tilt=x>0?1:-1;
    line('M'+x+' '+y+' q'+(-tilt)+' '+(-h*.54)+' '+tilt+' '+(-h),rnd.pick(['#466447','#95ac5d','#d6cd85','#5f8c61']),.54);
    if(i%6===0){
      for(let j=0;j<5;j++)oval(x+tilt+Math.sin(j*1.257)*.8,y-h+Math.cos(j*1.257)*.8,.55,.55,i%4?'#fff2cd':'#ed9970');
      oval(x+tilt,y-h,.53,.53,'#efb244');
    }
  }
  oval(0,1.2,22,3.3,'#12201870');oval(0,.5,16,1.8,'#101a197d');
}
export function createPixelPreview(ctx,host,look) {
  const el=document.createElement('canvas'),g=el.getContext('2d');
  el.style.cssText='position:absolute;inset:0;width:100%;height:100%;touch-action:none';
  host.appendChild(el);
  let dir=0,walk=false,t=0,zoom=1,drag=null,alive=true,close=false,focus='',m=0,cache='',l=look;
  let history;
  const turn=d=>{dir=(dir+(d>0?1:7))%8;};
  el.onpointerdown=e=>{drag=e.clientX;el.setPointerCapture(e.pointerId);};
  el.onpointermove=e=>{if(drag!=null && Math.abs(e.clientX-drag)>45){turn(e.clientX-drag);drag=e.clientX;}};
  el.onpointerup=el.onpointercancel=()=>{drag=null;};
  el.onwheel=e=>{e.preventDefault();zoom=Math.max(.74,Math.min(1.15,zoom*Math.exp(-e.deltaY*.001)));};
  const stage=document.createElement('canvas');
  function draw() {
    const d=Math.min(2,devicePixelRatio||1),w=host.clientWidth,h=host.clientHeight;
    if(!w||!h)return;
    const fit=Math.min(w*.74,h*.73),mode=walk?'walk':'idle',a=animation(mode,t,0);
    const key=[w,h,d,dir,mode,a.frame,a.blink,zoom,m,close,focus].join('/');
    if(cache===key)return;cache=key;
    if(el.width!==Math.round(w*d)||el.height!==Math.round(h*d)){
      stage.width=el.width=Math.round(w*d);stage.height=el.height=Math.round(h*d);
      const b=stage.getContext('2d'),B=brushes(b);b.scale(d,d);b.translate(w/2,h*.445);
      const r=fit*.58,s=makeRng(180);
      const light=b.createRadialGradient(0,-.15*r,0,0,0,r);
      light.addColorStop(0,'#dfb77838');light.addColorStop(.64,'#85b99b19');light.addColorStop(1,'#58948500');
      B.oval(0,0,r,r,light);
      for(const [k,c] of [[1,'#e5c58651'],[.965,'#e5c58626']])B.oval(0,0,r*k,r*k,null,c,.9);
      for(let i=0;i<120;i++){
        b.rotate(Math.PI/60);
        B.line('M0 '+(-r-3)+' v'+(i%10===0?14:6),i%10===0?'#ffe2a9ab':'#fae6ac50',i%10===0?1.4:.9);
      }
      for(let i=0;i<90;i++){
        const x=(s()-.5)*w,y=(s()-.5)*h;
        b.save();b.translate(x,y);
        if(i%12===0)B.path('M0 -5 Q0 0 4 0 Q0 0 0 6 Q0 0 -4 0 Q0 0 0 -5','#ffe7b2ae',null);
        else B.oval(0,0,s()+.35,s()+.35,'#fff3bd61');
        b.restore();
      }
    }
    g.setTransform(1,0,0,1,0,0);g.clearRect(0,0,el.width,el.height);g.drawImage(stage,0,0);g.scale(d,d);
    g.save();g.translate(w/2,h*.445);
    if(close){g.beginPath();g.arc(0,0,fit*.55,0,Math.PI*2);g.clip();}
    const scale=fit*(close?1/65:1/132)*zoom;
    g.scale(scale,scale);g.translate(0,close?90:57);
    if(!close)meadow(g);
    const without=focus==='top'?{coat:'none',bag:'none',accessory:'none'}:focus==='hair'&&l.accessory==='beanie'?{accessory:'none'}:{};
    const f=history?{...history,grey:l.hairColor===look.hairColor?history.grey:0,hair:l.hair===look.hair?history.hair:0,beard:l.beard===look.beard?history.beard:0}:null;
    drawVillager(g,characterLook({...l,...without},true,f),{...a,dir:order[dir],mode,mood:moods[m]});
    g.restore();
  }
  return {
    canvas:el,pixel:true,turn,history(f){history=f;cache='';},
    setLook(v){l=v;cache='';draw();},
    focus(part){focus=part;dir=0;zoom=1;draw();},
    setYaw(y){dir=(Math.round(y/(Math.PI/4))+8)%8;},
    setWalk(on){walk=!!on;},get walking(){return walk;},
    closeUp(){close=!close;zoom=1;dir=0;draw();return close;},
    emote(){m=(m+1)%moods.length;dir=0;draw();return moods[m];},
    tick(dt){if(alive){t+=dt;draw();}},
    dispose(){alive=false;el.remove();stage.width=stage.height=0;},
  };
}
