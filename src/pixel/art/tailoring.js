import { foot } from '../../core/gait.js';
import { ink, glow, shade, mix } from './ink.js';

export function lower(B,L,pose,far) {
  const {g,path,line,oval,cloth}=B;
  const {side,back,diagonal,run,sit}=pose;
  const dir=far?1:-1, shorts=L.legsKind==='shorts';
  if(pose.mode==='kneel'){
    const x=side?0:dir*7, knee=side?(far?4:14):x;
    const leg=far?`M${x} 89 L${knee} 101 h${side?-19:8}`:`M${x} 90 L${knee} 85 v16`;
    line(leg,ink,12);line(leg,far?shade(L.legs,.24):L.legs,10);
    oval(far?(side?-16:x+9):knee+2,102,7,4,L.shoes,ink,1);
    return;
  }
  const f=pose.moving?foot(pose.cycle,far):{forward:0,lift:0};
  const hip=side?(sit?7:0):diagonal?dir*(back?-5:5):dir*7.15;
  g.save();g.translate(hip,0);
  const across=side?1:diagonal?.71:0;
  const depth=diagonal?.71:side?0:1;
  const x=sit?(side?6:diagonal?5:0):f.forward*across*(run?23:17);
  const lift=sit?2:f.lift*(run?12:7);
  const y=106-lift+(back?-1:1)*f.forward*depth*(run?8:6)-(diagonal?dir*1.8:0);
  const knee=sit?(side?x+1:0):x*.5+across*(2+f.lift*(run?9:5));
  const col=far&&(side||diagonal)?shade(L.legs,.28):L.legs;
  const a='M0 '+(sit?81:65)+' L'+knee+' '+(sit?85:84-lift*.5)+' L'+x+' '+(y-6);
  line(a,ink,12.6);
  line(a,cloth(shorts?L.skin:col,-6,82,11,4),10);
  if(shorts){
    line('M0 69 L'+(knee*.76)+' 80',col,12);
    line('M-5 80 l10 1',shade(col),1.5);
  }else{
    line('M'+(x-4)+' '+(y-10)+' l8 -1',shade(col,.38),1.1);
    line('M'+(x-3)+' '+(y-12)+' l6 -.6',glow(col,.14),1);
    if(L.legStyle==='jeans')line('M4 73 L'+(x+4)+' '+(y-10),'#d9ad766e',.68);
  }
  if((L.dirty&2)&&!shorts){
    oval(knee,86-lift*.48,2.3,1.8,'#865331bd');oval(knee-2,89-lift*.48,.9,.8,'#aa7b46');
  }
  g.translate(x,y);
  const boot=L.shoeKind==='boot',train=L.shoeKind==='trainer';
  const c=(side||diagonal)&&far?shade(L.shoes):L.shoes,toe=side?10:diagonal?9:6;
  if(boot){
    path('M-5 -17 H5 L5 -4 H-5Z',cloth(c,-5,-10,10,0),ink,1);
    line('M-5 -16 h10',glow(c,.33),1.4);
    if(L.footStyle==='wellies')line('M-4 -13 h8','#dfbc74',1.35);
    else for(let i=0;i<3;i++)line('M-2 '+(-13+i*2.3)+' l5 .6',glow(c,.22),.85);
  }
  path('M-6 -1 L-5 -7 Q1 -10 5 -7 Q'+toe+' -6 '+toe+' -1 L'+toe+' .4 H-5Z',cloth(c,0,-8,2,9));
  line('M-5 -.7 H'+(toe-.6),train?'#f6eacf':shade(c,.55),1.8);
  if(!back){
    line('M-3 -4 Q0 -6 3 -5',glow(c,.34),1.1);
    if(train)line('M-2 -6 l6 1 M-2 -4 l6 1','#f7f2dd',.8);
  }
  g.restore();
}

export function arm(B,L,P,far) {
  const {g,line,path,oval,cloth}=B;
  const {side,back,diagonal,step,run,sit,mode,swing}=P;
  const wave=mode==='wave'&&!far,box=mode==='carry',talk=mode==='talk'&&!far;
  const dir=far?1:-1;
  g.save();g.translate(side?0:diagonal?dir*(back?-10:10):dir*13,diagonal?45-dir*1.4:45);
  if(!side&&!diagonal)g.scale(dir,1);
  const short=!L.coat && L.sleeves==='short', outer=L.coat?.color||L.top;
  const c=(side||diagonal)&&far?shade(outer):outer;
  let x=wave?11+swing*4:box?(side?14:0):sit?(side?15:1):talk?10:diagonal?dir*((back?-3:3)-step*(run?14:10)):side?-dir*step*(run?18:12):5+(run?3:1)*Math.abs(step);
  let y=mode==='shelter'&&!side&&!back?9:wave?-11:box?14:sit?23:talk?10+swing*3:21-(side||diagonal?Math.abs(x)*.5:Math.max(0,-step*dir)*(run?9:4));
  if(!far&&P.contact){
    const {height,reach,beat}=P.contact;
    x+=( (side?29+beat:diagonal?25+beat:-5-beat) - x)*reach;
    y+=([19,4,-10,-20][height]+(side?0:back?-9:10)+beat-y)*reach;
  }
  const d='M0 0 Q'+(side||diagonal?x*.4-2:5)+' '+(wave?5:run?17:12)+' '+x+' '+y;
  if(L.cane&&(!far||(side&&P.umbrella)))line('M'+x+' '+y+' q5 -2 5 2 L'+(x+6)+' 62','#5b3928',2.5);
  line(d,ink,10.3);line(d,cloth(short?L.skin:c,-3,3,6,7),7.9);
  if(short)line('M0 0 L'+(x*.32)+' 7',c,10);
  else {
    const cuff=shade(c,.32);oval(x,y,4.56,3.2,cuff,ink,.8);
    if(L.coat)oval(x+2,y-.6,1,1,'#d4ad60',shade(c),.45);
  }
  const hand=y+(wave?-4:talk?-2.6:3.6);
  oval(x,hand,3.8,wave?5.5:4.4,cloth(L.skin,x-2,hand-4,6,6),ink,1.1);
  oval(x-2.8,hand-.7,1.52,2.1,glow(L.skin,.08));
  if(wave)line('M'+(x-1.3)+' '+(hand-4)+' v2',shade(L.skin),.55);
  g.restore();
}

export function torso(B,L,P) {
  const {g,line,oval,path,clip,cloth,both}=B;
  const {back,side,sit}=P;
  const c=L.coat?.color||L.top, edge=shade(c,.42),hi=glow(c,.3);
  const bump=back?0:L.bump||0;
  const width=side?.8:1+bump*.054;
  const end=sit?79:L.coat?70+L.coat.len*23:71;
  g.save();g.scale(width,1);
  if(L.skirt){
    path('M-12 62 L-17 82 Q0 86 17 82 L12 62Z',cloth(L.skirt.color,-12,70,30,5));
    for(let i=-2;i<=2;i++)line('M'+(5*i)+' 69 l'+(i*1.6)+' 13',shade(L.skirt.color,.32),1.2);
  }
  const d='M-7 37 Q-16 38 -15 49 L-14 59 L-16 '+(end-2)+' Q0 '+(end+2)+' 16 '+(end-2)+' '+(side&&bump?'C'+(17+bump*6)+' 68 '+(18+bump*5)+' 54 15 48':'L14 59 L15 48')+' Q16 38 7 37Z';
  path(d,cloth(c,-12,43,25,14));
  clip(d,()=>{
    if(bump){
      const x=side?10:0;
      oval(x,60,10+bump*3,10+bump,glow(c,.13));
      line(side?'M5 68 q16 5 25 -6':'M-12 65 q12 8 24 0',shade(c,.21),1.6);
    }
    const style=L.topStyle||'jumper';
    if(!L.coat) {
      if(L.pattern==='stripe')for(let i=47;i<70;i+=5)line('M-16 '+i+' q16 2 32 0',glow(c,.56),2.25);
      if(L.pattern==='check'){
        for(let i=46;i<70;i+=7)line('M-16 '+i+' h32',edge,2.12);
        for(let x=-12;x<15;x+=7)line('M'+x+' 42 v30',glow(c,.48),1.55);
      }
      if(L.pattern==='sprig')for(let x=-10;x<=10;x+=7)for(let j=0;j<3;j++){
        const y=49+j*7+(x&1)*3;
        line('M'+x+' '+y+' l2 -1 M'+x+' '+y+' l-1 -2','#fff0cd',.88);
        oval(x,y,.8,.8,'#e7b751');
      }
      if((L.outfit==='scrubs'||L.outfit==='vetscrubs') && !back&&!side){
        path('M-7 39 L0 48 L7 39Z',glow(c,.8),edge,1.4);
        both(()=>path('M5 59 H13 V66 H5Z',c,edge,.95));
        line('M-10 59 v-3','#f0dfbb',1.45);
      }else if(style==='jumper'){
        line('M-16 67 Q0 70 16 67',edge,4);
        for(let i=-14;i<=14;i+=2)line('M'+i+' 67 v2',hi,.7);
        if(!back && L.pattern==='plain')for(let j=0;j<4;j++)line('M-3 '+(47+4*j)+' l3 2 3 -2',hi,1.18);
      }
      if(style==='hoodie'){
        path('M-13 39 Q-15 56 0 55 Q15 54 13 39Z',shade(c,.15),edge);
        if(!back&&!side){
          path('M-7 58 L-11 65 Q0 68 11 65 L7 58Z',c,edge,.88);
          both(()=>line('M3 44 l.5 11','#f5e3c1',1.18));
        }
      }
      if((style==='shirt'||style==='blouse'||L.tie) && !back&&!side){
        line('M0 42 V71',edge,1);
        both(()=>path('M0 44 L5 49 L10 40 L6 38Z',glow(c,.42),edge,.9));
        for(let j=51;j<71;j+=6)oval(0,j,.93,.93,'#ffedc9',edge,.45);
      }
    }else{
      line('M-16 '+(end-4)+' Q0 '+(end-1)+' 16 '+(end-4),edge,.9);
      if(!back&&!side){
        path('M-8 37 L0 56 L8 37Z',L.top,edge,1);
        if(L.coatStyle==='parka')path('M-16 44 Q0 53 16 44 L13 38 H-13Z','#c0a183',edge);
        else both(()=>path('M9 38 L13 45 L8 46 L11 49 L0 57Z',glow(c,.12),edge,1));
        line('M0 55 V'+end,edge,1.1);
        line('M1 56 V'+end,hi,.62);
        for(let j=57;j<end-4;j+=7) {
          oval(3,j,1.55,1.55,'#dcae66',shade(c,.55),.88);
          oval(2.7,j-.5,.65,.58,'#ffedb1');
        }
        both(()=>{line('M8 68 l6 -4',edge,2.6);line('M8 67 l6 -4',hi,.92);});
      }else line('M0 43 V'+end,edge,.92);
    }
    if(!back&&!side && ['doctor','scrubs','vetscrubs'].includes(L.outfit)){
      if(L.outfit==='doctor'){
        line('M-7 40 Q-16 59 0 58 Q15 57 8 40 M0 58 Q2 65 -6 66','#293944',1.6);
        oval(-6,66,2.55,2.55,'#b7c5c6','#303849',1.1);
      }
      path('M4 50 H12 V55 H4Z','#edf3e4','#27394b',.82);
      line('M5.4 52.5 h1','#277777',2);line('M8.4 52.5 h2','#506784',.9);
    }
    if(L.tie&&!back&&!side)path('M-2 44 h4 L3 58 0 62 -3 58Z',L.tie,ink,.85);
    if(L.apron && !back) {
      const a=L.apron;
      both(()=>line('M9 39 l-3 10',a,2.5));
      path('M-8 47 H8 L11 58 L16 61 V72 H-16 V61 L-11 58Z',cloth(a,0,45,0,28),shade(a),1);
      path('M-5 60 H5 V65 Q0 69 -5 65Z',a,shade(a),.95);
    }
    if(L.vest){
      const v=L.vest;
      both(()=>{line('M9 38 L9 70',v.color,11);line('M9 38 L9 70',v.band,3.2);});
      for(const j of [54,63]){line('M-15 '+j+' h30',v.color,7);line('M-15 '+j+' h30',v.band,3.3);}
      if(L.outfit==='police')path('M-9 48 h18 v5 h-18Z','#233653',null);
    }
    if(L.dirty & (L.coat?4:1)){
      for(const [x,y,r] of [[-11,62,2],[10,64,2.1],[6,66,1],[-9,65,1.3],[-11,58,.8],[11,60,1.2]])
        oval(x,y,r,r*.72,'#61391cc9','#ffd6996b',.55);
    }
  });
  if(L.bag){
    const bag=L.bagColor;
    if(L.bag==='backpack' && !back)both(()=>line('M12 42 L13 60',shade(bag),2.6));
    else{
      if(!side)line('M-12 41 L14 66',shade(bag,.5),3.9);
      if(!side)line('M-12 41 L14 66',glow(bag,.12),2);
      g.save();g.translate(side?-14:back&&L.bag==='backpack'?0:14,back?55:66);
      if(back&&L.bag==='backpack')g.scale(1.56,1.86);
      path('M-7 -5 Q0 -7 7 -5 L8 6 Q0 8 -8 6Z',cloth(bag,-4,-4,11,11));
      path('M-7 -5 H7 L7 0 Q0 4 -7 0Z',glow(bag,.1),ink,.98);
      path('M-1 -1 h2 v4 h-2Z','#e8c077',ink,.65);
      g.restore();
    }
  }
  if(P.mode==='shelter'&&!side&&!back){
    // Both forearms tucked across the chest, over the satchel strap.
    for(const [dx,y] of [[1,62],[-1,65]]){
      g.save();g.scale(dx,1);
      const arm='M18 54 Q19 '+y+' 14 '+y+' L-7 '+(y-4);
      line(arm,ink,10);line(arm,!L.coat&&L.sleeves==='short'?L.skin:cloth(c,0,y-7,0,11),7.8);
      oval(-9,y-4,4.2,3.6,L.skin,ink,1);
      g.restore();
    }
  }
  if(L.scarf){
    const s=L.scarf;
    if(!side&&!back){
      path('M2 42 L9 42 L12 58 L6 60Z',cloth(s,2,44,7,14),ink,1.2);
      for(const i of [53,56])line('M6 '+i+' l5 -1.4',shade(s,.32),1.4);
    }
    path('M-14 38 Q0 40 14 37 L15 43 Q3 49 -15 43Z',cloth(s,-2,38,2,8),ink,1.25);
    line('M-10 42 Q-3 45 7 43',shade(s,.22),1);
  }
  g.restore();
}
