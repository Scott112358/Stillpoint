import { paint } from './studio.js';

function china(){
  const p=paint(576,112),{rect,oval,poly}=p;
  rect(0,0,576,112,'#ffeed3');
  for(const y of [5,8,18,97,101]) rect(0,y,576,y===8?4:2,'#30587e');
  for(let x=0;x<576;x+=9) oval(x,14,2,2,'#3f6790');
  for(let x=36;x<576;x+=72){
    for(const d of [-1,1]){
      poly([[x,84],[x+d*19,62],[x+d*24,45],[x+d*21,64]],'#326475');
      for(let j=0;j<4;j++) {
        oval(x+d*(12+5*j),78-j*9,8,3,'#578787',d*(j%2?-.5:.4));
        oval(x+d*(15+5*j),79-j*9,6,1,'#215475',d*(j%2?-.5:.4));
      }
    }
    for(const [dx,y,f] of [[0,54,9],[20,36,5],[-20,36,5]]){
      for(let j=0;j<6;j++){
        const a=j*Math.PI/3;
        oval(x+dx+f*Math.cos(a),y+f*Math.sin(a),f,f*.59,j%2?'#4170a4':'#27548a',a);
      }
      oval(x+dx,y,f*.6,f*.6,'#d4923b');
    }
  }
  return p.canvas;
}

export function teatime(s) {
  const {T,turned,shape,surface,flush}=s;
  const x=-1.57,z=.02,cream='#ffedce',blue='#244f73',gold='#be8332';
  const ring=(r,y,w,c)=>shape(new T.TorusGeometry(r,w,6,48),c,x,y,z,Math.PI/2);
  turned(x,z,[[0,.002],[.23,.002],[.34,.038],[.387,.072],[.39,.09],[.38,.096],[.33,.077],[.21,.039],[0,.032]],cream,48);
  ring(.383,.093,.006,gold);ring(.36,.088,.008,blue);ring(.3,.068,.005,blue);
  turned(x,z,[[.128,.036],[.152,.045],[.146,.073],[.13,.08]],cream);
  ring(.15,.05,.007,blue);
  const curve=[[.126,.066],[.167,.089],[.2,.131],[.224,.179],[.242,.23],[.253,.29],[.263,.339],[.278,.382]];
  const bowl=new T.LatheGeometry(curve.map(v=>new T.Vector2(...v)),48);
  surface(china(),bowl,x,0,z,{roughness:.19,name:'china'},true);
  turned(x,z,[[.278,.382],[.261,.385],[.24,.312],[.224,.25],[0,.249]],cream,48);
  ring(.273,.385,.006,gold);ring(.26,.369,.004,blue);
  turned(x,z,[[.25,.337],[.244,.33],[0,.33]],'#852f0f',48);
  ring(.239,.331,.004,'#d58128');
  const tea=paint(128,128);
  tea.rect(0,0,128,128,tea.fade(0,128,'#4f1c11','#a64210','#62200e'));
  tea.glow(49,27,32,'#ffe9ac9e','#fff3be00');
  tea.oval(58,20,24,4,'#ffefb581',-.14);
  tea.oval(31,29,6,3,'#ffe7a686',-.3);
  const brew=surface(tea.canvas,new T.CircleGeometry(.241,48),x,.331,z,{roughness:.13,name:'tea'},true);
  brew.rotation.x=-Math.PI/2;
  const curve3=new T.CatmullRomCurve3([[.263,.309],[.32,.351],[.389,.323],[.39,.244],[.31,.183],[.211,.145]].map(
    ([u,y])=>new T.Vector3(x-u*.85,y,z+u*.53)));
  shape(new T.TubeGeometry(curve3,20,.025,8),cream,0,0,0);
  const glaze=flush(true);
  glaze.material.name='china';
  glaze.material.roughness=.23;
}

function filigree(){
  const p=paint(320,208),{g,rect,r,oval}=p;
  rect(0,0,320,208,p.fade(0,208,'#794530','#9d5740','#7d4328'));
  for(let i=0;i<7300;i++)rect(r()*320,r()*208,r()*2,r()*3,r()<.5?'#52210f2b':'#ffe99421');
  g.strokeStyle='#ce9148';g.lineWidth=1.7;
  for(const d of [9,15])g.strokeRect(d,d,320-2*d,208-2*d);
  for(const x of [16,304])for(const y of [16,192]){
    oval(x,y,6,6,'#c78747');
    for(let j=0;j<4;j++){
      const t=.8+j*.5;
      oval(x+Math.sign(160-x)*t*13,y+Math.sign(104-y)*(3-t)*13,9,3,'#edba69',x*y===3072?.74:-.74);
    }
  }
  g.save();g.translate(160,104);g.rotate(.51);
  g.beginPath();g.ellipse(0,0,58,74,0,0,2*Math.PI);g.stroke();
  rect(-1,-46,2,108,'#e8b35c');
  for(const d of [-1,1])for(let j=0;j<9;j++){
    const a=5+Math.sin(j*.39)*14;
    oval(a*.89*d,-42+j*10,a,3.7,'#edb864',-d*.58);
  }
  g.restore();
  for(let i=0;i<270;i++)rect(r()*320,r()*208,r()*5,1,'#71382277');
  return p.canvas;
}

export function bindings({box,flush,T,surface},x,z) {
  let y=.006;
  for(const [w,h,d,c,a] of [[1,.155,.71,'#74332b',.09],[.89,.147,.652,'#1d534b',-.18],[.92,.12,.595,'#805228',-.04]]){
    const part=(u,v,q,W,H,D,C)=>box(x+u*Math.cos(a)+q*Math.sin(a),y+v,z+q*Math.cos(a)-u*Math.sin(a),W,H,D,C,0,a);
    part(0,h/2,0,w-.033,h-.023,d-.04,'#ddba82');
    for(let j=0;j<4;j++)part(0,h*(.24+j*.155),0,w-.029,.004,d-.039,'#ad8752');
    for(const v of [0,h])part(0,v,0,w,.019,d,c);
    part(0,h/2,d/2,w,h,.036,c);
    for(const u of [-.43,-.39,.39,.43])part(u*w,h/2,d/2,w*.014,h,.041,'#e2b76d');
    part(0,h/2,d/2,.31,h*.56,.041,'#43272a');
    for(const v of [.28,.72])part(0,h*v,d/2,.31,.006,.044,'#d3914c');
    for(const u of [-.08,0,.08])part(u,h/2,d/2,.03,.014,.045,'#e7b05e');
    y+=h+.021;
  }
  const stamp=surface(filigree(),new T.PlaneGeometry(.918,.592),x,y-.01,z,{},true);
  stamp.rotation.order='YXZ';stamp.rotation.set(-Math.PI/2,-.04,0);
  flush();
}

export function vine(s) {
  const {T,bead,turned,shape,flush}=s,x=1.55,z=-.65;
  const p=paint(1,1,41), {r,pick}=p;
  turned(x,z,[[0,0],[.25,0],[.31,.039],[.317,.082],[.288,.082],[.264,.043],[0,.04]],'#8a4730');
  turned(x,z,[[.212,.031],[.241,.046],[.305,.462],[.29,.5]],'#ac5132');
  turned(x,z,[[.286,.394],[.33,.407],[.339,.501],[.335,.518],[.303,.518],[.297,.464]],'#cd6e40');
  turned(x,z,[[.298,.475],[0,.475]],'#4e3123');
  turned(x,z,[[.34,.484],[.34,.496]],'#e79759');
  turned(x,z,[[.298,.375],[.3,.394]],'#853e2a');
  turned(x,z,[[.285,.304],[.287,.318]],'#da8050');
  const green=['#457333','#799641','#a5ac42','#296044','#6d9335','#325b30'];
  function leaf(x,y,z,a,b,l,w){
    const geo=new T.BufferGeometry();
    const points=[0,0,0,-.49,.07,.24,-.44,-.46,.22,0,-1,.1,.44,-.46,.22,.49,.07,.24,0,-.38,.33];
    geo.setAttribute('position',new T.Float32BufferAttribute(points,3));
    geo.setIndex([6,0,1,6,1,2,6,2,3,6,3,4,6,4,5,6,5,0]);
    geo.scale(w,l,l);geo.computeVertexNormals();
    shape(geo,pick(green),x,y,z,b,a,l*4-1);
    const rib=new T.BufferGeometry();
    rib.setAttribute('position',new T.Float32BufferAttribute([
      0,0,.004, -.016*w,-.38*l,.34*l, 0,-.94*l,.133*l, .016*w,-.38*l,.34*l
    ],3));
    rib.setIndex([0,1,3,1,2,3]);rib.computeVertexNormals();
    shape(rib,'#adc064',x,y,z,b,a,l*4-1);
  }
  for(let i=0;i<20;i++) {
    const a=i*2.4,l=.21+r()*.35,h=.13+r()*.36,dx=Math.cos(a),dz=Math.sin(a);
    const pts=[];
    for(let j=0;j<=8;j++) {
      const f=j/8, u=x+dx*l*f,v=.47+Math.sin(f*2.42)*h,q=z+dz*l*f;
      pts.push(new T.Vector3(u,v,q));
      if(j>2&&j%2===0)leaf(u,v,q,a+(j%4?1:-1),r()*1.65-.85,.13+r()*.15,.14+r()*.11);
    }
    shape(new T.TubeGeometry(new T.CatmullRomCurve3(pts),9,.008,4),'#648139',0,0,0);
    if(i%3===0){
      const {x:u,y:v,z:q}=pts[6];
      for(let j=0;j<8;j++){
        const b=j*Math.PI*.25;
        bead(u+.043*Math.cos(b),v+.041*Math.sin(b),q,.043,.023,.029,j%2?'#ef7052':'#ffaa84',0,0,b);
      }
      bead(u,v,q+.023,.028,.028,.021,'#ffbf37');
    }
  }
  for(let i=0;i<42;i++){
    const a=i*2.4,u=x+.339*Math.sin(a),v=z+.339*Math.cos(a);
    s.box(u,.42+r()*.075,v,.008+r()*.022,.002+r()*.015,.004,pick(['#92401e','#f9b878']),0,a,.18);
  }
  for(const sign of [-1,1]){
    const start=x+.136*sign, reach=.21*sign;
    const curve=new T.CatmullRomCurve3([
      new T.Vector3(start,.663,z+.142),new T.Vector3(start,.575,z+.374),
      new T.Vector3(start+reach*.42,.29,z+.405),new T.Vector3(start+reach,.121,z+.513)
    ]);
    shape(new T.TubeGeometry(curve,16,.007,5),'#5a7026',0,0,0);
    for(let j=0;j<10;j++) {
      const t=(j+.43)/10,u=curve.getPoint(t),d=j%2?1:-1;
      leaf(u.x,u.y,u.z,d*1.05,-.51,.14-.041*t,.129-.044*t);
    }
  }
  flush();
}
