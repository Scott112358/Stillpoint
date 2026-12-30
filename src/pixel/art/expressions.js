import { wearOfTime,longBeard } from './age.js';
import { ink, shade, glow, mix } from './ink.js';

// Front and profile share the same eye line. The far eye is hidden in profile.
export function expression(n,mood=n?.mood,health) {
  const m=String(mood||'').toLowerCase();
  if(health?.dead || n?.life?.dead || n?.life?.collapsed || n?.goalBlock?.kind==='sleep')return 'asleep';
  if(health?.health<40 || (health?.condition && !['Well','Needs a wash'].includes(health.condition)) || n?.life?.ill || n?.life?.hospital || n?.needs?.energy<.15 || n?.stats?.energy<18 ||
     /tired|poorly|exhausted|\bill\b/.test(m))return 'tired';
  if(/angry|annoyed|irritat|cold|furious|cross/.test(m))return 'cross';
  if(n?.stats?.mood<24 || n?.needs?.stress>.68 || /anxious|guarded|low|worr|nervous|sad|stress|upset/.test(m))return 'worried';
  if(/excited|surpris|amazed|startled/.test(m))return 'surprised';
  if(n?.stats?.mood>=70 || /cheer|bright|warm|happy|delight|pleased|friendly/.test(m))return 'happy';
  return 'calm';
}

function eye(B,L,m,side,blink,sign) {
  const {g,path,line,oval,grad}=B;
  const tired=m==='tired', cross=m==='cross', happy=m==='happy', sad=m==='worried', wide=m==='surprised';
  const iris=L.eyeColor, hair=L.hairColor, brow=shade(hair,.44);
  const x=side?13:8.55, y=L.kid?24.6:24;
  g.save();g.translate(x,y);
  if(side)g.scale(.78,1);
  const lift=wide?-2:happy?-.5:0;
  const slant=cross?2:sad?-1.9:L.brows==='arched'?-.9:0;
  g.save();g.translate(0,lift);
  line('M-4 '+(-5.15+slant)+' Q-.4 '+(L.brows==='straight'?-5:-7.4)+' 3.7 '+(-5-slant*.8),
    brow,L.brows==='bold'?2.3:L.brows==='fine'?1:1.55);
  g.restore();
  if(blink || m==='asleep')line('M-3 0 Q0 2 3 -.2',ink,1.2);
  else {
    const sy=wide?1.18:happy?.8:tired?.55:cross?.7:1;
    g.scale(1,sy);
    const d='M-3.65 .45 Q-3.35 -3.55 .2 -3.55 Q3.7 -3.55 3.65 .2 Q3.45 3.5 -.1 3.55 Q-3.55 3.3 -3.65 .45Z';
    path(d,'#fff6e2',shade(L.skin,.37),.45);
    const dx=side?.95:-.3;
    B.clip(d,()=>{
      oval(dx,0,2.95,3.7,grad(0,-2,0,3,ink,iris,glow(iris,.3)),ink,.52);
      oval(dx,-.38,1.8,2.65,'#201821');
      oval(dx-sign*.97,-1.63,.88,1.1,'#fffdf2');
      oval(dx+sign*.94,.93,.38,.48,'#ffffffd9');
    });
    line('M-3.7 0 Q-3 -4.25 .7 -3.6 Q3.25 -3.5 3.7 -.3',ink,1.05);
    if(L.lashes || L.sex==='f')line('M3.2 -1.5 Q4.4 -1.4 4.8 -2.7',ink,.9);
  }
  if(tired || L.old)line('M.8 4.5 Q3.4 4.5 4.3 2.8',shade(L.skin,.29),.64);
  g.restore();
}

export function face(B,L,side,back,{mood:m,blink,speaking,diagonal}) {
  const {g,path,line,oval,grad,both,clip}=B, skin=L.skin;
  const dark=shade(skin,.42),warm=mix(skin,'#bc5238',.29);
  const jaw=L.face==='square'?'Q19 37 13 38 L7 40 Q0 41 -7 40 L-13 38 Q-19 37 -19 27':
    L.face==='round'?'C19 46 -19 46 -19 27':'C18 36 5 41 0 41 C-5 41 -18 36 -19 27';
  const head=side?'M-19 23 Q-21 -1 0 0 Q20 0 19 23 L21 27 Q21 28 18.8 29 Q19 42 6 40 Q-17 39 -19 23Z':
    'M-19 27 Q-22 -1 0 0 Q22 -1 19 27 '+jaw+'Z';
  if(!side&&!diagonal)both(()=>{oval(18.5,26.6,3.8,4.6,warm,ink,1.1);line('M19 25 q3 -.8 1 3',dark,.92);});
  path(head,grad(-7,5,6,42,glow(skin,.22),skin,skin,warm),ink,1.45);
  if(back)return;
  longBeard(B,L,side);
  clip(head,()=>{
    path('M-24 5 Q-11 24 16 13 Q23 40 -5 39 L2 45 24 40 25 -6 -25 -7Z','#5d213329',null);
    if(L.hair && !['balding','buzz'].includes(L.hair))
      path('M-20 27 Q-17 25 -13 17 Q-7 21 8 14 Q16 15 19 23 L22 -6 -22 -7Z','#782e242a',null);
    if(L.beard==='beard'||L.beard==='stubble'){
      const d=side?'M-2 25 Q3 33 20 30 L21 45 -6 45Z':'M-21 22 Q-11 36 0 31 Q11 36 21 22 L22 44 -22 44Z';
      path(d,L.beard==='beard'?shade(L.hairColor,.12):mix(skin,shade(L.hairColor,.3),.35),null);
      for(let i=-15;i<=15;i+=2.2)if(!side||i>1)line('M'+i+' '+(38-Math.abs(i)*.28)+' l.5 -1.1','#ffdfac42',.65);
    }
    g.save();
    if(diagonal){g.translate(7,0);g.scale(.79,1);}
    const cheek=()=>{
      const x=side?9.2:12,y=29;
      const bl=g.createRadialGradient(x,y,0,x,y,5.3);
      bl.addColorStop(0,'#e362527d');bl.addColorStop(1,'#e3625200');
      oval(x,y,5.3,4.1,bl);
      if(L.detail==='freckles')for(const [a,b] of [[0,1],[-2,-.4],[2,-1],[-4,1],[3,1.2]])oval(x+a,y+b,.48,.48,shade(skin,.43));
      if(L.detail==='lines'||L.old)line('M14 24 l2 -1 M14 25 l2 1 M7 33 l1.6 2.4',shade(skin,.32),.65);
    };
    if(side)cheek();else both(cheek);
    wearOfTime(B,L,side);
    if(L.detail==='mole')oval(side?9:10,32,.83,.83,shade(skin,.7));
    if(side)eye(B,L,m,true,blink,1);else both(sign=>{
      if(diagonal&&sign>0){g.translate(2.2,0);g.scale(.78,1);}
      eye(B,L,m,false,blink,sign);
    });
    if(!side){
      path('M-.35 26 Q-1.2 28 -1.6 29.2 Q0 30.8 1.55 29.1',warm,shade(skin,.22),.65);
      line('M-1 28.4 L-.5 27.7',glow(skin,.42),.85);
    }
    g.save();g.translate(side?17:0,34);if(side)g.scale(.67,1);
    const lips=mix('#632937',skin,.2), frown=m==='cross'||m==='worried';
    if(L.beard==='beard')oval(0,.65,4.6,1.94,mix(skin,warm,.46));
    if(speaking || (m==='happy' && !blink)){
      path('M-4 -1 Q0 .3 4 -1 Q3 3.4 0 3.4 Q-3.1 3.3 -4 -1Z','#582235',ink,.8);
      path('M-3.55 -.6 Q0 .4 3.55 -.6 L2.8 .6 Q0 1.25 -2.8 .6Z','#fff5da',null);
      line('M-1.55 2.3 q1.5 -.8 3 0','#ef8e8b',1);
    } else if(m==='surprised')oval(0,0,1.8,2.1,lips,ink,.7);
    else line(frown?'M-3 1 Q-.6 -1.5 3 1':m==='tired'||m==='asleep'?'M-2 0 L2 0':'M-3.3 -.6 Q0 2.25 3.3 -.6',lips,1.15);
    if(L.beard==='tache'||L.beard==='beard')
      path('M0 -3 Q-3 -4 -6 -.4 Q-2 -.2 0 -1.55 Q2 -.2 6 -.4 Q3 -4 0 -3Z',L.hairColor,shade(L.hairColor),.64);
    g.restore();g.restore();
  });
  if(L.glasses){
    g.save();
    if(diagonal){line('M-15 24 L-5 23',shade(L.glasses,.26),1.3);g.translate(7,0);g.scale(.79,1);}
    const rims=shade(L.glasses,.26);
    if(side)line('M-4 23 L9 24',rims,1.36);
    else line('M-18 23 L-15 23 M-2.7 24 Q0 22.2 2.7 24 M15 23 L18 23',rims,1.52);
    const rim=()=>{
      const x=side?13.8:8.8;
      oval(x,24.1,side?4.4:6.1,5.55,'#bbdeff18',rims,1.38);
      line('M'+(x-2.8)+' 21 l2.4 -1.2','#fff8ddac',.92);
    };
    if(side)rim();else both(rim);
    g.restore();
  }
}
