import { Pix, text, textW, ramp } from './buildings-kit.js';

export const ink = '#372e38', cream = '#fff0c3', oak = '#935b39', honey = '#dfaa63';
const moss = '#486443', slate = '#364055', rust = '#a14637', teal = '#22534d';
export function paint(w,h,fn,ax=w/2,ay=h-1) {
  const p = new Pix(w,h), g = new Pix(w,h);
  fn(p,g);
  return {canvas:p.toCanvas(), glow:g.any()?g.toCanvas():null, w,h,ax,ay};
}
export function disc(p,x,y,w,h,c) {
  for (let i=-h;i<=h;i++) {
    const a=Math.round(w*Math.sqrt(1-(i/(h+0.3))**2));
    p.hline(x-a,y+i,2*a+1,c);
  }
}
export function title(p,x,y,s,c=cream,scale=1) {
  text(p,Math.round(x-textW(s,scale)/2),y,s,c,{scale});
}
function panes(p,g,x,y,w,h) {
  p.rect(x-2,y-2,w+4,h+4,ink);
  p.rect(x,y,w,h,'#63929a'); g.rect(x,y,w,h,'#ffb854');
  p.rect(x+1,y+2,w-2,3,'#aad2cb');
  for(let i=0;i<w;i+=8) { p.vline(x+i,y,h,cream); g.vline(x+i,y,h,0); }
  for(let i=0;i<h;i+=8) { p.hline(x,y+i,w,cream); g.hline(x,y+i,w,0); }
  p.rect(x-3,y+h+1,w+6,2,cream);
}
function door(p,x,y,colour) {
  p.rect(x-13,y,26,32,ink);
  p.rect(x-11,y+2,22,30,colour);
  for(let i=-10;i<11;i+=4) p.vline(x+i,y+3,29,ramp(colour)[1]);
  for (const h of [5,24]) p.rect(x-11,y+h,10,2,ink);
  p.rect(x+6,y+14,3,3,honey);
}
function trough(p,x,y,w) {
  p.rect(x,y,w,8,ink); p.rect(x+1,y+1,w-2,5,oak);
  p.hline(x+1,y+1,w-2,honey);
  for (let i=1;i<w;i+=2) {
    const h=(i*13)%7;
    p.vline(x+i,y-h,4+h,moss);
    p.rect(x+i-1,y-h,3,2,['#b34d54','#fff0b4','#cc7483','#95af5a'][i%5%4]);
  }
}

// Tapered sandstone tower. Each course dips at the front, as do the gallery rails.
export function tower() {
  return paint(168,198,(p,g)=>{
    const stone=['#887467','#ab9580','#ceb797','#e5cda8','#f5dfb6'];
    for(let y=48;y<196;y++) {
      const r=40+(y-48)*0.19;
      for(let i=-Math.floor(r);i<=r;i++) {
        const u=i/r, j=y+Math.round(11*u*u);
        if(j>195) continue;
        const row=Math.floor(j/5), a=i+100+row*7, k=Math.floor(a/12);
        const light=3.6-2.6*Math.abs(u+0.24)**1.8+((row*13+k*23)%9)/7;
        const tone=Math.max(0,Math.min(4,Math.floor(light)-(a%12===0||j%5===0?1:0)));
        p.set(84+i,y,Math.abs(u)>.965||j===195?ink:j>189?slate:stone[tone]);
      }
    }
    door(p,84,163,teal);
    for(const [x,y] of [[76,76],[76,125],[36,143],[116,143]]) panes(p,g,x,y,16,20);
    // Curved cap with fish-scale slates, copper ridge and weather vane.
    p.rect(82,2,4,24,ink); p.rect(71,6,26,2,honey);
    p.poly([[69,2],[79,7],[69,12]],rust); p.poly([[102,7],[95,3],[95,11]],honey);
    disc(p,84,17,5,4,honey);
    for(let y=19;y<=58;y++) {
      const a=Math.round(6+42*Math.sin((y-19)/40*Math.PI/2)**0.76);
      for(let i=-a;i<=a;i++) {
        const j=y+Math.floor(6*(i/a)**2);
        if(j>58)continue;
        const shine=(i+Math.floor(j/5)*5+50)%10;
        p.set(84+i,y,Math.abs(i)===a||j>54?ink:j%5===1&&shine<7?'#768497':i<-9?'#4c6073':i>18?'#303449':slate);
      }
    }
    for(let x=12;x<=156;x++) {
      const y=112-Math.round(9*((x-84)/72)**2);
      p.vline(x,y,6,ink); p.vline(x,y,2,oak);
      p.vline(x,y-14,2,ink); p.set(x,y-15,honey);
      p.set(x,y-7,oak);
      if((x-12)%9<2) p.vline(x,y-15,15,ink);
    }
    for (let x of [24,48,120,144]) p.poly([[x-3,115],[x+3,115],[x+(x<84?13:-13),133]],oak);
    trough(p,25,183,33); trough(p,110,183,33);
  });
}

// Four identical stocks, a quarter-turn per animation cycle. Linen stops short
// of the trailing edge to expose the ladder of wooden sail bars against the sky.
export const steps=48;
export function sails(frame) {
  return paint(234,234,p=>{
    for(let i=0;i<4;i++) {
      const a=(i+frame/steps)*Math.PI/2, s=Math.sin(a), c=Math.cos(a);
      const point=(u,v)=>[117+s*v+c*u,117-c*v+s*u];
      const patch=(x,y,w,h,col)=>p.poly([point(x,y),point(x+w,y),point(x+w,y+h),point(x,y+h)],col);
      patch(-4,0,8,114,ink); patch(-2,1,4,112,oak); patch(-2,5,1.8,107,honey);
      patch(3,35,14,76,'#d1b388');
      patch(3,35,12,74,'#fff1c9');
      for(let j=34;j<=111;j+=7) {
        patch(-7,j,31,2.1,ink); patch(3,j,13,1.5,'#be925c');
      }
      for(let x of [-7,10,16,22]) patch(x,34,1.8,79,x===10?'#c59e75':ink);
      patch(-7,109,31,3.5,rust);
    }
    disc(p,117,117,12,12,ink); disc(p,117,117,10,10,rust);
    disc(p,116,116,7,7,honey); disc(p,117,117,4,4,ink); disc(p,115,115,2,2,cream);
  },117,117);
}

const styles = {
  farmshop:['FARM SHOP',teal,rust], workshop:['JOINERY',oak,slate], garage:['MOTORS','#27546d',slate],
  depot:['WEST LANE STORES',rust,'#50655f'], salvage:['RECLAMATION',moss,'#755742'],
  greenhouse:['GLASSHOUSE',teal,'#679ca0'], dairy:['DAIRY','#4e7984',slate],
  bakery:['BAKERY',rust,'#834e3f'], weavery:['WEAVERY','#75516e',slate],
  farm:['FARM',rust,'#68554a'], joinery:['JOINERY',oak,slate],
};
export function shed(kind,phase=0) {
  const [label,trim,roof]=styles[kind]||[kind.toUpperCase().slice(0,18),teal,slate];
  const R=ramp(roof), T=ramp(trim), glass=kind==='greenhouse', shop=kind==='farmshop';
  return paint(208,152,(p,g)=>{
    p.rect(8,64,192,85,ink); p.rect(10,67,188,78,'#c69a77');
    for(let y=77;y<145;y+=5) for(let x=10;x<=188;x+=10)
      p.rect(x+(y%2)*4,y,9,4,(x+y)%3?'#e4c7a3':'#d4b397');
    if(!glass) {
      p.rect(158,3,16,45,ink);p.rect(160,4,11,38,'#ab664f');
      p.rect(155,1,22,5,ink);p.hline(156,2,20,honey);
    }
    p.rect(4,14,200,65,ink); p.rect(6,15,196,61,R[1]);
    for(let y=16;y<=69;y+=6) for(let x=6;x<195;x+=12) {
      p.rect(x,y,11,5,R[2+((x+y*7)%5===0?1:0)]);
      p.hline(x,y,11,R[3]); p.vline(x+1,y+1,5,glass?cream:R[3]);
    }
    p.rect(2,12,204,5,ink);p.rect(3,13,202,2,R[4]);
    p.rect(6,75,196,23,ink);p.rect(8,77,192,18,trim);
    p.hline(9,78,190,honey);p.hline(9,93,190,honey);
    title(p,104,81,label,cream,2);
    for (const x of [12,82,121,191]) p.rect(x,97,5,50,T[1]);
    door(p,104,116,trim);
    for (const x of [22,132]) {
      panes(p,g,x,104,54,32);
      if(kind==='garage'||kind==='depot'||kind==='salvage') {
        p.rect(x-2,101,58,46,ink); g.rect(x-2,101,58,46,0);
        for(let y=102;y<144;y+=4) p.rect(x,y,54,3,T[2]);
        p.rect(x+20,135,14,3,honey);
      } else if(shop) {
        for(let i=0;i<12;i++) {
          const a=x-3+i*5;
          p.rect(a,97,5,14,i%2?rust:cream);p.rect(a+1,111,3,2,i%2?rust:cream);
        }
        for(let j=0;j<3;j++){
          const a=x-3+j*20;
          p.rect(a,133,19,15,ink);p.rect(a+1,134,17,13,oak);
          p.hline(a+1,139,17,honey);p.hline(a+1,144,17,honey);
        }
      } else if(glass||kind==='farm') {
        p.rect(x-1,135,56,12,ink);p.rect(x,136,54,8,oak);p.hline(x,137,54,honey);
        for(let i=0;phase&&i<7;i++) {
          const a=x+3+i*8,b=134-(phase*7+i%3);
          p.vline(a,b,135-b,teal);
          for(let j=b;j<133;j+=6) {
            disc(p,a-2,j+2,2,2,moss);disc(p,a+2,j,2,2,'#9db456');
          }
          if(phase===3)disc(p,a,b+2,2,2,rust);
        }
      } else trough(p,x-2,138,58);
    }
  });
}

// An empty crate stays on the forecourt when the last item is bought.
export function produce(item,count) {
  const colour={apple:rust,pear:'#8daa4d',bread:'#ebaa5e',eggs:cream,honey:'#ffc24a',
    strawberries:'#d44745',jam:'#a4354f',cheese:'#ffe264',groceries:'#679455'}[item];
  return paint(20,16,p=>{
    for(let i=0;i<count;i++) {
      const x=4+(i%3)*6, y=i<3?10:5;
      if(item==='honey'||item==='jam') {
        p.rect(x-2,y-3,5,6,colour);p.hline(x-2,y-4,5,cream);p.hline(x-1,y,3,cream);
      } else {
        disc(p,x,y,2,item==='eggs'||item==='pear'?3:2,colour);
        p.rect(x-1,y-1,2,1,cream);
      }
    }
  },10,14);
}

export function works(stage,n) {
  return paint(196,154,p=>{
    const build=stage==='building', planned=stage==='planned';
    p.rect(2,56,192,94,planned||build?'#9b775c':'#878650');
    for(let x of [2,190]) p.rect(x,56,4,95,oak);
    for(let y of [56,147]) p.rect(2,y,192,4,oak);
    for(let x=2;x<=190;x+=47) {
      p.rect(x,build?9:134,4,build?141:16,ink);p.rect(x,build?8:133,3,4,honey);
      if(build) p.poly([[x,142],[x+4,142],[x+51,51],[x+47,51]],honey);
    }
    if(build) for(let y=14;y<145;y+=38) {
      p.rect(0,y,196,6,ink); p.rect(0,y,196,3,honey);
    }
    for(let y=133;y>114;y-=5) p.rect(14,y,42,4,planned||build?honey:moss);
    p.rect(66,121,64,24,ink);p.rect(68,123,60,20,teal);
    title(p,98,126,'PLOT '+n);title(p,98,135,build?'BUILDING':planned?'PLANNED':'AVAILABLE',honey);
  });
}
