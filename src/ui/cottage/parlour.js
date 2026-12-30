import { paint } from './studio.js';
import { hearthFire } from './hearth.js';

function wallpaper(){
  const p=paint(256,256),{rect,oval}=p;
  rect(0,0,256,256,'#6c7a65');
  for(let x=0;x<=256;x+=64) {
    rect(x,0,5,256,'#65745e');
    for(let y=-64;y<=320;y+=128){
      const u=x+32,v=y+(x%128?64:0);
      rect(u,v,2,42,'#a59861');
      for(const d of [-1,1]){
        oval(u+d*6,v+26,11,4,'#c0b07a',d*.9);
        oval(u+d*7,v+17,12,4,'#adb07e',d*.46);
      }
      for(let j=0;j<5;j++){
        const a=j*1.257;
        oval(u+6*Math.cos(a),v+6*Math.sin(a),6,4,'#d98a65',a);
      }
      oval(u,v,4,4,'#ffbd70');
    }
  }
  for(let i=0;i<3200;i++)rect(p.r()*256,p.r()*256,1,p.r()*8,'#33212a1c');
  return p.canvas;
}
function shelves(){
  const p=paint(512,512),{r,pick,rect,fade}=p;
  rect(0,0,512,512,'#291b1c');
  const colours=['#9f503a','#765335','#30504b','#a57136','#66302a','#8a854a','#4a4846','#9a745a'];
  for(let y=0;y<512;y+=85) {
    const sideways=r()<.66;
    if(sideways)for(let j=0;j<3;j++){
      rect(7,y+61-j*16,65-j*6,15,pick(colours));
      rect(8,y+64-j*16,63-j*6,9,'#ccb276');rect(8,y+69-j*16,56-j*6,1,'#a97c4f');
    }
    for(let x=sideways?78:5;x<491;) {
      const w=7+Math.floor(r()*23),h=28+r()*38;
      p.g.save();
      if(x>105&&r()<.09){p.g.translate(x,y+76);p.g.rotate(-.17);p.g.translate(-x,-y-76);}
      rect(x,y+76-h,w,h,pick(colours));
      rect(x,y+76-h,2,h,'#ffc99055');
      if(r()<.86){
        for(const v of [6,10,h-8])rect(x,y+75-h+v,w,1,'#eaaa5c');
        rect(x+2,y+94-h,w-4,9,'#301b1ab8');
        rect(x+4,y+97-h,w-7,2,'#e9bc6f');
      }
      p.g.restore();x+=w+2;
    }
    rect(0,y,512,75,fade(y,y+75,'#130c16ea','#1f0e1500','#120e1270'));
    rect(0,y+76,512,9,'#693828');
    rect(0,y+76,512,2,'#b7703c');
  }
  return p.canvas;
}

function hearth(s) {
  const {box,surface,T}=s;
  const c='#6c4129', edge='#bd854e';
  box(0,-.76,7.46,3.68,6.6,.49,'#926342');
  box(0,-1.93,7.16,2.68,2.88,.28,'#2e1919');
  for(const x of [-1.49,1.49]){
    box(x,-1.91,7.02,.6,2.9,.58,c);
    for(const u of [-.19,.19])box(x+u,-1.91,6.723,.044,2.88,.05,edge);
    for(const y of [-3.17,-.67])box(x,y,7.02,.73,.28,.69,edge);
  }
  for(const [y,w,h,d,m] of [[-.4,3.72,.36,.61,c],[-.2,4,.103,.84,edge],[-.095,4.34,.14,1,c],[.002,4.44,.065,1.12,edge]]){
    box(0,y,7,w,h,d,m);
  }
  for(let i=-4;i<=4;i++)box(i*.33,-.41,6.67,.12,.12,.058,edge,0,0,.78);
  const p=paint(320,320);
  p.rect(0,0,320,320,'#23161a');
  for(let y=0;y<320;y+=19)for(let x=(y%2?-24:0);x<320;x+=48)
    p.rect(x,y,46,17,p.pick(['#4f2b24','#613629','#452428']));
  p.glow(160,274,300,'#ff7e21','#cf521473','#180f15e8');
  for(let j=0;j<60;j++){
    const x=75+p.r()*170,y=272-p.r()*24;
    p.oval(x,y,p.r()*21,8,p.pick(['#2d1612','#893327','#ffb328','#dc5121']));
  }
  p.rect(0,292,320,28,'#271e19');
  for(let i=0;i<9;i++)p.rect(52+i*27,255,5,38,'#211c1a');
  surface(p.canvas,new T.PlaneGeometry(2.39,2.71),0,-1.95,6.985).rotation.y=Math.PI;
  box(0,-3.34,6.63,3.98,.24,1.3,'#6f5543');
  for(const x of [-1.5,1.5]){
    box(x,.336,6.61,.121,.604,.121,'#efcb8a');
    box(x,.106,6.61,.32,.14,.32,'#865d2c');
    s.bead(x,.71,6.61,.042,.107,.043,'#ffbc47');
  }
  const dial=paint(160,160);
  dial.oval(80,80,80,80,'#af702a');
  dial.oval(80,80,75,75,'#e5bc6c');
  dial.oval(80,80,69,69,'#e9d7a0');
  for(let j=0;j<12;j++){
    const a=j*Math.PI/6;
    dial.oval(80+59*Math.cos(a),80+59*Math.sin(a),7,2,'#432f25',a);
  }
  dial.poly([[76,84],[45,48],[84,76],[103,36],[84,85]],'#422d28');
  box(.61,.095,6.61,.824,.144,.39,'#5b3423');
  box(.61,.244,6.61,.663,.271,.305,'#704127');
  s.bead(.61,.401,6.61,.348,.346,.176,'#6a3b20');
  const clock=surface(dial.canvas,new T.CircleGeometry(.272,32),.61,.398,6.427,{},true);
  clock.rotation.y=Math.PI;
}

export function parlour(s){
  const {box,surface,T,flush}=s;
  const walls=wallpaper(),books=shelves();
  function wall(x,z,w,yaw){
    const panel=surface(walls,new T.PlaneGeometry(w,9),x,1.1,z,{color:0x8e8782},true);
    panel.rotation.y=yaw;
    panel.material.map.wrapS=panel.material.map.wrapT=T.RepeatWrapping;
    panel.material.map.repeat.set(w/1.74,9/1.74);
  }
  wall(0,7.91,14,Math.PI);
  box(0,-3.43,3.04,14,.05,10,'#4f3020');
  for(const d of [-1,1]){
    wall(d*6.98,3,10,-d*Math.PI/2);
    box(d*6.85,-2.34,3,.23,2.15,10,'#463729');
    box(d*6.79,-1.24,3,.32,.124,10,'#906136');
    box(d*6.74,-1.36,3,.37,.095,10,'#60442a');
    const x=d*4.51;
    box(x,-.96,7.35,3.79,4.88,.74,'#593422');
    const bookcase=surface(books,new T.PlaneGeometry(3.54,4.65),x,-.99,6.961,{},true);
    bookcase.rotation.y=Math.PI;
    box(x,1.48,7.33,3.93,.145,.86,'#845231');
    for(let i=0;i<7;i++)box(x,-3.308+i*.773,6.954,3.67,.064,.074,'#684028');
    for(const l of [-1,0,1])box(x+1.769*l,-.97,6.88,.097,4.78,.154,'#6b4028');
    // Window returns and a plate rack on each of the two side walls.
    box(5.96*d,-1.71,-.27,1.7,3.42,3.11,'#563c2f');
    box(6.06*d,-.063,-.27,1.7,.12,3.11,'#77482b');
    for(let i=0;i<4;i++)box(d*(5.28+i*.51),-.003,-.27,.022,.004,3.1,'#532719');
    for(const y of [-.7,.08,.86]){
      box(6.5*d,y,3.2,.95,.096,3.49,'#71422a');
      for(let i=0;i<5;i++){
        const z=1.93+i*.62;
        const ink=i%2?'#37637b':'#854237';
        s.bead(d*6.62,y+.318,z,.064,.269,.269,'#dbbb8b');
        s.bead(d*6.58,y+.318,z,.032,.221,.221,ink);
        s.bead(d*6.54,y+.318,z,.018,.177,.177,'#ecd094');
        s.bead(d*6.515,y+.318,z,.014,.068,.068,ink);
      }
    }
  }
  hearth(s);
  flush();
  return hearthFire(s);
}
