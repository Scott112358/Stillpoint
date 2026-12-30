import { ink, glow, shade } from './ink.js';

export function hair(B,L,side,back,under,sway) {
  const {g,path,line,oval,grad,cloth,both,clip}=B;
  const extra=L.growth||0,h=L.hair,c=L.hairColor,low=shade(c,.46),glint=glow(c,.28);
  if(!h || h==='bald')return;
  const fill=grad(-10,-5,1,31,glow(c,.19),c,shade(c,.1),low);
  const wave=h==='wavy',long=wave||h==='long',bob=h==='bob',tie=h==='pony'||h==='braid';
  const curl=h==='curly'||h==='afro';
  if(under) {
    if(bob||long) {
      const d=bob?'M-22 36 Q-26 17 -16 6 H16 Q26 17 22 36 Q16 43 0 39 Q-16 43 -22 36Z':
        'M-17 6 Q-24 12 -22 28 Q-25 42 -27 51 Q-20 56 0 54 Q20 56 27 51 Q21 41 22 28 Q24 12 17 6Z';
      path(d,low);
    }
    if(h==='bun') {
      const x=side?-13:0;
      oval(x,-3,10+extra,8.3+extra*.6,cloth(c,x-6,-10,6,10),ink,1.4);
      line('M'+(x-7)+' -3 q3 -7 10 -5 M'+(x-4)+' -3 q4 -4 9 -3',glint,1.12);
    }
    if(tie&&side) {
      g.save();g.translate(-16,10);g.scale(1,1+extra*.14);g.rotate(-.15+sway*.07);
      path('M0 -1 Q-14 -5 -13 15 Q-14 30 -17 34 Q-9 35 -7 29 L-8 33 Q1 26 -1 7Z',fill);
      line('M-3 2 Q-10 2 -10 17 Q-10 25 -13 28',glint,1);
      g.restore();
    }
    return;
  }
  if(h==='balding'){
    if(back)path('M-20 14 Q0 22 20 14 L19 27 Q10 37 -11 36 L-19 30Z',fill);
    else if(side)path('M-19 13 Q-11 19 0 14 L-3 30 L-13 34 Q-22 29 -19 13Z',fill);
    else both(()=>path('M15 10 Q22 11 19 26 L16 23Z',fill,low,1));
    return;
  }
  if(curl) {
    const afro=h==='afro', n=afro?10:9;
    const r=(afro?7.4:5.7)+extra*.66;
    const puff=(x,y,i)=>{
      oval(x,y,r,r-.5,cloth(c,x-4,y-6,7,11),low,.62);
      line('M'+(x+3)+' '+(y+2)+' q-2 2 -4 1.4 q-2 -.6 -1 -2.3',low,.84);
      if(i%2===0)line('M'+(x-3.5)+' '+y+' q1 -4.5 5 -3.5',glint,1.1);
    };
    if(back)oval(0,18,21,20,fill,ink);
    else path('M-20 17 Q0 1 18 15 L17 3 Q-5 -8 -20 4Z',fill,null);
    for(let i=0;i<=n;i++){
      const a=i/n*Math.PI;
      puff(Math.cos(a)*18.2,13-Math.sin(a)*(afro?15:12)+Math.cos(i*5)*1.2,i);
    }
    for(let i=0;i<5;i++)puff(-13+i*6.5,7.6+Math.sin(i*1.6)*1.7,i);
    for(const x of [-18,18])if(back||x<0||!side){
      puff(x,17,1);
      if(afro||back||side)puff(x,24,3);
    }
    if(back)for(let j=0;j<3;j++)for(let i=-2;i<=2;i++)puff(i*7+(j%2)*2,16+j*7+Math.cos(i*4+j)*2,i+j);
    return;
  }
  const buzz=h==='buzz',crop=h==='crop',spiky=h==='spiky',quiff=h==='swept'||h==='quiff';
  let d;
  if(back){
    const end=(long?54:bob?40:buzz||crop?26:34)+extra*(long?4:2);
    d='M-19 20 Q-22 -2 0 -2 Q22 -2 19 20 L'+(long?24:20)+' '+(end-6)+' Q9 '+(end+3)+' 4 '+(end-1)+' L2 '+(end+1)+' L-1 '+(end-1)+' Q-13 '+(end+2)+' -'+(long?24:20)+' '+(end-5)+'Z';
  }else if(buzz||crop) {
    d=side?'M-19 28 Q-25 -1 0 -1 Q15 -1 18 12 Q5 5 1 14 L-5 23 -9 31Z':
      'M-19 22 Q-24 -1 0 -1 Q24 -1 19 22 L15 12 Q4 9 0 11 Q-8 8 -15 12Z';
    if(crop)d=d.replace('Q4 9 0 11','Q12 14 7 12 L8 15 L-3 12').replace('Q5 5','Q7 13');
  }else if(side){
    d='M-18 30 Q-28 2 -3 -3 Q18 -6 22 15 Q10 15 6 10 Q8 17 3 21 L1 25 -4 22 L-6 31 -12 35Z';
  }else if(long||tie||h==='bun'){
    d='M-19 25 C-26 5 -13 -4 0 -3 C16 -5 25 8 19 25 Q17 16 8 12 L5 7 Q0 14 -14 16Z';
  }else if(bob) {
    d='M-20 29 Q-27 -3 0 -3 Q27 -3 20 29 L15 17 L8 17 L6 13 L6 17 Q-3 18 -15 16 L-16 28Z';
  }else if(spiky){
    d='M-19 24 L-23 9 L-19 10 -21 2 -14 4 -12 -4 -6 0 2 -8 3 -3 13 -6 11 -1 22 0 19 6 24 7 18 23 14 12 9 15 6 10 2 16 -5 11 -12 14Z';
  }else if(h==='side'||h==='pixie'){
    d='M-19 24 Q-26 -2 -3 -3 Q9 -5 12 0 Q22 -1 19 23 L14 17 11 7 Q5 17 -12 18 L-9 15 Q-16 16 -19 24Z';
  }else {
    d='M-19 25 Q-27 5 -12 2 Q-15 -.5 -14 -3 Q-6 1 4 -3 Q14 -6 20 2 L17 3 Q24 9 19 24 L15 20 L13 11 Q6 16 -6 15 L-3 12 Q-9 14 -14 13Z';
  }
  path(d,fill);
  clip(d,()=>{
    if(buzz){
      for(let i=0;i<120;i++)oval(20*Math.sin(i*23),i%26,.37,.44,'#fff6d542');
    }else{
      for(let i=-3;i<=3;i++) {
        const x=i*6;
        const p=back?'M'+x+' 4 q'+(i*1.5)+' 13 '+(i*.45)+' 29 t0 23':
          'M'+(x+5)+' 0 q-3 8 -11 11';
        line(p,i%2?glow(c,.14):shade(c,.24),1.15);
      }
      line('M-17 8 Q-13 1 -5 1 M-14 9 Q-12 6 -8 5',glint,1.34);
    }
  });
  if(!back && quiff && !L.hat){
    path('M-16 11 Q-17 3 -5 -3 Q8 -10 21 -4 Q20 2 15 4 L20 4 Q13 15 -4 12 L-1 9 Q-11 13 -16 11Z',grad(-5,-6,-3,14,glint,c,low),low,1.3);
    line('M-11 6 Q-1 -5 13 -3 M-6 6 Q3 1 12 0',glint,1.38);
  }
  if(long || bob) {
    const lock=()=>{
      const y=bob?38:52;
      g.save();g.translate(18,0);g.scale(1,1+extra*.085);g.rotate(sway*.023);
      const ends=wave?'C6 25 -1 28 5 36 Q13 48 3 53 L4 49 Q2 54 -3 54 Q4 48 -3 39 Q-8 34 -3 25Z':
        'Q5 25 5 '+y+' L1 '+(y-3)+' L0 '+(y+1)+' Q-5 '+(y-6)+' -2 20Z';
      path('M2 12 '+ends,grad(-4,12,5,21,low,c,glow(c,.14)),low,1.12);
      line('M1 16 Q-1 26 2 36',glint,.85);g.restore();
    };
    if(side){g.save();g.scale(-1,1);lock();g.restore();}else both(lock);
  }
  if((back && tie)||(h==='braid'&&!side&&!back)) {
    g.save();g.translate(back?0:-17,back?14:32);g.scale(1,1+extra*.13);g.rotate(sway*.07);
    if(h==='braid')for(let i=0;i<6;i++)oval((i%2?1:-1),i*4.5,4.5-i*.34,4.4,cloth(c,-2,i*4.5-3,4,6),low,.88);
    else path('M-4 0 Q-11 13 -7 35 L-4 32 L-3 37 Q12 30 5 0Z',fill);
    line('M-4 0 h8','#b15a40',3);g.restore();
  }
}

export function hat(B,L,back,side) {
  const {path,line,oval,cloth}=B, h=L.hat;
  if(!h)return;
  const c=L.hatColor||'#31465b', rim=shade(c), light=glow(c);
  if(h==='bobble')oval(0,-7,5,5,cloth(c,-4,-10,4,4),ink,1.3);
  if(h==='bakers'){
    for(let x=-15;x<=15;x+=10)oval(x,x*x/39-4,9,8,cloth(c,x,-10,2,12),rim,1);
  }else path(h==='flatcap'?'M-23 10 Q-22 -1 -5 -2 Q11 -5 23 10Z':
    'M-22 13 Q-21 -7 0 -7 Q21 -7 22 13Z',cloth(c,-14,-6,23,24));
  path('M-22 8 Q0 3 22 8 L22 15 Q0 10 -22 15Z',cloth(c,-12,6,3,10),ink,1.08);
  if(['beanie','bobble'].includes(h)) {
    for(let i=-19;i<=19;i+=3)line('M'+i+' '+(7.2+i*i*.005)+' l.5 4',light,.9);
    path('M6 7 h7 v5 h-7Z','#c28d58',rim,.6);
  }else if(h!=='bakers'){
    if(!back)path(side?'M2 12 Q26 10 28 15 L21 16Z':'M-21 13 Q0 8 21 13 Q11 19 0 16 Q-11 19 -21 13Z',rim,ink,.95);
    if(['peaked','bowler','custodian'].includes(h)){
      for(let i=-18;i<20;i+=4)line('M'+i+' '+(9+i*i*.005)+' h2','#d9e1ed',2);
      if(!back&&!side)oval(0,5,3,4,'#f1dc99',ink);
    }
  }
}
