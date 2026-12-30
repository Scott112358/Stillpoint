import { paint } from './studio.js';

const span=10.4, back=-1.7, front=1.42;
const posts=[-4.4,-3.07,-1.91,.88,2.57,4.4];

function oak() {
  const W=2048,H=616,p=paint(W,H),{g,r,pick,rect,oval,fade}=p;
  const knots=[[727,473],[1190,113],[1326,554],[547,162],[942,214],[1515,300]];
  rect(0,0,W,H,fade(0,H,'#76402a','#b56836','#d99656','#b57340','#985330'));
  for(let i=0;i<3100;i++) {
    const a=r()*W,b=r()*H,phi=r()*6, length=30+r()*321;
    g.strokeStyle=pick(['#50221129','#fff29930','#53201335','#ffc3664a','#5a230f21']);
    g.lineWidth=.25+r()*2;
    g.beginPath();
    for(let x=a;x<a+length;x+=7){
      let y=b+Math.sin(x*.021+phi)*1.45+Math.sin(x*.061+phi)*.5;
      for(const [u,v] of knots){
        const d=((x-u)/52)**2+((y-v)/27)**2;
        if(d<4)y+=Math.sign(y-v)*15*Math.exp(-d);
      }
      g.lineTo(x,y);
    }
    g.stroke();
  }
  for(const [x,y] of knots){
    for(let i=6;i>0;i--){
      g.strokeStyle=i%2?'#51251b75':'#ffad654d';
      g.lineWidth=1.8;g.beginPath();g.ellipse(x-i,y,i*5,i*2,.05,0,Math.PI*2);g.stroke();
    }
    oval(x,y,12,3.7,'#532616a8');
  }
  for(const y of [181,390,569]){
    rect(0,y-3,W,3,'#ffa65387');rect(0,y,W,3,'#371722c5');rect(0,y+3,W,2,'#ffe5a556');
    for(let j=0;j<115;j++)rect(r()*W,y-2+r()*6,r()*32,1,'#3f1e1899');
  }
  for(let i=0;i<5200;i++)rect(r()*W,r()*H,1+r()*11,1,pick(['#5b24103d','#fffac040','#ffdc7a41']));
  rect(0,0,W,H,fade(0,H,'#3c192190','#ffe49633','#ffcf6509','#581a1e44'));
  g.save();
  g.scale(W/span,H/(front-back)); g.translate(span/2,-back);
  // Filter layers otherwise cover the entire 2048 × 616 canvas for each
  // small shadow. Allow four blur radii beyond the rotated silhouette.
  function clip(x,y,w,h,pad){
    g.save();g.beginPath();g.rect(x-w-pad,y-h-pad,2*(w+pad),2*(h+pad));g.clip();
  }
  function shadow(x,y,w,h,c,angle=0,pad=.05){
    const radius=Math.max(w,h);
    clip(x,y,radius,radius,pad);
    oval(x,y,w,h,c,angle);g.restore();
  }
  // The muntins project diagonally across the ledge from the upper left.
  g.filter='blur(6px)';
  for(const x of posts){
    const w=Math.abs(x)>4?2:.16;
    clip(x+1,(back+front)/2,1+w/2,(front-back)/2,.13);
    p.poly([[x-w/2,back],[x+w/2,back],[x+2+w/2,front],[x+2-w/2,front]],'#29152b8a');
    g.restore();
  }
  for(let i=0;i<91;i++) {
    const x=(r()<.5?-1:1)*(1.63+r()*1.62);
    shadow(x,r()*3.1+back,.06+r()*.18,.03+r()*.1,'#201b2f42',r()*3,.13);
  }
  g.filter='blur(4px)';
  function shade(x,z,w,d,a=0) {
    clip(x,z,Math.max(w,d),Math.max(w,d),.09);
    g.translate(x,z);g.rotate(a);g.scale(w,d);
    p.glow(0,0,1,'#20101cd9','#1f101a8e','#200d2400');g.restore();
  }
  shade(-1.44,.23,.53,.77,-.52);shade(-1.57,.02,.5,.5);
  shade(1.8,-.17,.58,1.3,-.46);shade(1.55,-.65,.58,.56);
  shade(-2.31,-.19,.89,1.18,-.45);
  // The foot touches down at r=.972 and turns out to a bead at r=1.
  // Catch a little of the refracted light again beyond the far edge.
  const contact=g.createRadialGradient(.015,.018,.96,.015,.018,1.21);
  contact.addColorStop(0,'#1a0910fb');contact.addColorStop(.2,'#240b13eb');
  contact.addColorStop(.49,'#34101a86');contact.addColorStop(1,'#35121f00');
  shadow(.015,.018,1.21,1.21,contact,0,.09);
  g.filter='blur(10px)';
  shadow(.188,.27,1.01,1.06,'#27111e88',-.41,.21);
  g.filter='blur(4px)';
  clip(0,0,1.25,1.25,.14);
  g.lineCap='round';
  for(const [rad,from,to,c,w] of [[1.18,.08,1.19,'#ffb54249',.071],[1.22,.42,1.09,'#ffee9f85',.014],
    [1.245,.61,.94,'#ffffaf8e',.01],[1.13,2.22,2.95,'#ffb0405e',.037],[1.142,2.45,2.8,'#ffefa469',.012]]){
    g.globalAlpha=.78;
    g.strokeStyle=c;g.lineWidth=w;g.beginPath();g.arc(0,0,rad,from,to);g.stroke();
  }
  g.restore();
  // Ground contact is much harder than the penumbra beneath the rim.
  g.filter='blur(2px)';
  shadow(-1.55,.057,.383,.403,'#29111ddb');
  shadow(-1.44,.24,.255,.413,'#2a12219f',-.47);
  shadow(1.57,-.63,.324,.339,'#210e1bfa');
  shadow(1.74,-.335,.305,.539,'#230f16bd',-.53);
  g.translate(-2.51,-.5);g.rotate(-.09);
  clip(.07,.14,.59,.54,.05);
  g.fillStyle='#210d18e8';g.fillRect(-.51,-.39,1.07,.825);
  g.fillStyle='#2613239f';g.fillRect(-.401,-.1,1.05,.763);
  g.restore();
  g.restore();
  rect(0,0,W,72,fade(0,72,'#1d141afb','#47231f00'));
  rect(0,H-3,W,3,'#ffcf7a99');
  return p.canvas;
}

export function ledge(s) {
  const {box,T,surface,flush}=s, depth=front-back,z=(back+front)/2;
  const top=surface(oak(),new T.PlaneGeometry(span,depth),0,0,z,{roughness:.77,name:'oak'},true);
  top.rotation.x=-Math.PI/2;
  top.material.map.anisotropy=4;
  // In a reverse or steep view the camera is looking over the removable
  // window. Return the sill into a shallow, shaded exterior ledge.
  const apron=new T.Mesh(new T.PlaneGeometry(span+4,depth),new T.MeshStandardMaterial({color:0x594533}));
  apron.rotation.x=-Math.PI/2;
  apron.position.set(0,-.075,back-depth/2);
  s.root.add(apron);
  box(0,-.07,back,span+4,.134,.063,'#704027');
  box(0,-.064,back-.22,span+4,.058,.39,'#97613c');
  box(0,-.065,back-.444,span+4,.05,.027,'#553825');
  for(const side of [-1,1])box(6.54*side,1.43,-3.13,1.08,3.51,3.01,'#5e432f');
  box(0,-.094,-6,22,.09,2.5,'#513c31');
  const extension=flush();
  const outer=new T.Mesh(new T.PlaneGeometry(30,15),new T.MeshStandardMaterial({color:0x414c2c}));
  outer.rotation.x=-Math.PI/2;outer.position.set(0,-.285,-8.97);s.root.add(outer);
  box(0,-.118,z,span,.23,depth,'#7f4129');
  for(const [y,h,d,c] of [[-.015,.034,.019,'#d29754'],[-.045,.03,.036,'#a36a3c'],
    [-.066,.015,.03,'#562b21'],[-.087,.024,.019,'#79452e'],[-.128,.059,.004,'#703b28'],
    [-.178,.041,.02,'#4c2820'],[-.208,.024,.025,'#905031'],[-.235,.04,.01,'#45201b']]){
    box(0,y,front,span,h,d*2,c);
  }
  box(0,-2,-.39,span,3.5,2.56,'#504136');
  box(0,-1.75,-1.66,span,3.49,.23,'#4f3326');
  for(let x=-5;x<5;x+=.63)box(x,-1.91,.895,.61,3.3,.04,'#56716a');
  box(0,-.317,.94,span,.147,.17,'#59412a');
  box(0,-.417,.91,span,.062,.16,'#a56c3a');
  flush();
  return slide=>{
    apron.visible=extension.visible=outer.visible=slide>0;
    extension.position.y=-4*(1-slide);
  };
}

export function casement(s) {
  const {box,bead,flush,T,surface}=s;
  const z=back-.09;
  for(const [y,h,d,c] of [[.042,.084,.47,'#7d5840'],[.092,.037,.43,'#f5ce89'],
    [.142,.075,.29,'#ac8761'],[.194,.038,.32,'#f5e7ba'],[.226,.026,.23,'#fff2c0']]){
    box(0,y,z,span,h,d,c);
  }
  for(const x of posts){
    const w=Math.abs(x)>4?.31:.112;
    box(x,2.59,z,w,4.8,.21,'#926849');
    box(x,2.6,z+.052,w-.029,4.8,.139,'#edd19b');
    box(x-.46*w,2.6,z+.057,.017,4.8,.145,'#fff3c7');
    box(x+.46*w,2.6,z+.043,.019,4.8,.142,'#633e2f');
    box(x-.6*w,2.6,z-.043,.038,4.8,.06,'#e7cb96');
  }
  for(const y of [1.74,3.29,4.89]){
    box(0,y,z,span,.095,.15,'#af8356');
    box(0,y+.021,z+.055,span,.053,.108,'#ecd19f');
    box(0,y-.028,z+.042,span,.018,.085,'#6c4b36');
  }
  for(const side of [-1,1]){
    box(8.45*side,2.5,z,8,5,.53,'#775a43');
    box(4.82*side,.11,z+.145,1,.22,.65,'#7d5840');
    box(4.56*side,2.45,z+.1,.26,4.9,.66,'#a8835a');
    box(4.42*side,2.45,z+.216,.066,4.9,.49,'#d9b77c');
  }
  flush();
  for(const x of [-1.91,.88]){
    box(x,.374,z+.132,.08,.261,.038,'#936128');
    for(const y of [.264,.476])bead(x,y,z+.156,.015,.015,.009,'#ffda7e');
    bead(x,.362,z+.18,.041,.048,.045,'#b9832f');
    box(x+.078,.364,z+.226,.168,.031,.047,'#b27a2d',0,0,.057);
    bead(x+.178,.37,z+.226,.056,.032,.035,'#e6b14e');
  }
  const fittings=flush(true);
  Object.assign(fittings.material,{name:'brass',roughness:.34,metalness:.76});
  const p=paint(768,352);
  for(let i=0;i<580;i++){
    const x=p.r()*768,y=p.r()*352;
    p.rect(x,y,1,1,'#fffee691');
    p.rect(x+.4,y+1,1,1,'#6a968631');
  }
  for(let i=0;i<8;i++) {
    const x=p.r()*768;
    p.poly([[x,0],[x+p.r()*34,0],[x-195,352],[x-200,352]],'#ffffdf17');
  }
  surface(p.canvas,new T.PlaneGeometry(8.8,4),0,2.21,z+.012,{transparent:true,depthWrite:false});
}
