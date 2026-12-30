import { mix,shade,glow,ink } from './ink.js';

// Apply time to a drawing copy only. A cut always reveals the chosen style.
export function livedIn(l,f){
  if(!f)return l;
  const {grey,lines,hair,beard,height,age,marks}=f;
  const silver=mix(l.hairColor,'#d6d7d3',grey*.106);
  const width=1+(f.build||0)*.022;
  l.build={w:l.build.w*width,d:l.build.d*width};
  if(hair>=2&&l.hair==='buzz')l.hair='crop';
  if(hair===3&&['crop','pixie'].includes(l.hair))l.hair='short';
  if(hair===3&&l.hair==='bob')l.hair='long';
  if(beard>=2)l.beard='beard';
  else if(beard===1&&!l.beard)l.beard='stubble';
  if(height>0){
    const adult=l.sex==='f'?1.64:1.76;
    l.H=Math.max(l.H,Math.min(adult,l.H+height*(l.kid?.059:.031)));
    l.kid=age<13;
  }
  return {...l,bump:f.bump||0,hairColor:silver,grey,lines,growth:hair,beardLength:beard,marks,old:age>=66,
    stoop:Math.max(l.stoop,(lines-2)*.085)};
}

export function wearOfTime(B,L,side) {
  const {line,oval,path,g}=B;
  if(L.lines){
    const c=mix(L.skin,'#643834',.23+L.lines*.045);
    const crease=()=>{
      line('M5 27 Q9 30 12 27.5',c,.54);
      if(L.lines>=2)line('M14 23 l2 -1.6 M14.7 24.3 l2 .45',c,.65);
      if(L.lines>=3)line('M6.5 32 Q9 33 8 35.5',c,.8);
      if(L.lines>=4)line('M3.3 37.6 Q5 37.9 6.5 37',c,.59);
    };
    if(side)crease();else B.both(crease);
  }
  // The mark stays put as the dressing comes off and the pink line fades.
  for(const m of L.marks||[]){
    const cheek=m.site==='cheek',brow=m.site==='brow';
    const x=cheek?-11:brow?9:14,y=cheek?31:brow?18.1:30.5;
    if(side&&cheek)continue;
    g.save();g.translate(side?(brow?13:8):x,y);g.rotate(cheek?.67:brow?-1.18:-.74);
    if(m.stage==='dressed'){
      line('M-3.1 0 H3.1','#784038',4.6);
      line('M-3.1 0 H3.1','#edc094',3.75);
      path('M-1.8 -1.65 H1.8 V1.65 H-1.8Z','#fff3da',null);
      for(const i of [-3,3])oval(i,0,.42,.42,'#ab694a');
    }else{
      const healed=m.stage==='faded';
      line('M-4 .25 L-.9 -.2 L0 .52 L3.6 -.16',healed?shade(L.skin,.44):'#9c4a46',healed?1.1:1.38);
      line('M-3.1 -.45 L-.7 -.78 M.25 -.1 L3 -.69',glow(L.skin,.56),.58);
    }
    g.restore();
  }
}

export function untidyHair(B,L,side,back){
  const {path,line,both}=B,k=L.growth,c=L.hairColor;
  if(!L.hair||L.hair==='bald')return;
  const curly=['afro','curly'].includes(L.hair),long=['bob','long','wavy','braid','pony','bun'].includes(L.hair);
  if(k&&!curly&&!long){
    const lock=()=>{
      const end=(back?33:24)+k*3;
      path('M16 12 Q23 15 20 '+end+' L18 '+(end-5)+' L16 '+(end-1)+' Q17 22 14 16',c,shade(c,.66),.86);
      line('M18 16 Q20 18 18 '+(end-6),glow(c,.26),.85);
    };
    if(side){B.g.save();B.g.scale(-1,1);lock();B.g.restore();}else both(lock);
    if(!back&&!side&&L.hair!=='balding'){
      const y=13+k*2;
      path('M-11 9 Q-5 12 5 7 Q3 14 -8 '+y+' L-5 '+(y-5)+' L-13 '+(y-1)+' Q-9 12 -11 9',c,null);
      line('M-6 16 Q-1 12 1 9',glow(c,.24),.9);
    }
  }else if(k&&long&&!back){
    const end=28+4*k;
    line('M-16 13 Q-11 20 -17 27 Q-20 31 -15 '+end,shade(c,.53),1.7);
    line('M-16 13 Q-11 20 -17 27 Q-20 31 -15 '+end,c,.83);
  }
  if(!L.grey||L.hat)return;
  const streaks=()=>{
    for(let i=0;i<Math.min(4,L.grey);i++){
      const x=12+i*1.6;
      const d=curly?['M14 16 q-3 -3 1 -5','M18 14 q-3 -3 -1 -5','M11 8 q2 -3 4 -1','M19 17 q3 2 1 4'][i]:
        'M'+x+' '+(8+i*.66)+' Q'+(x+4)+' 14 '+(x+2)+' '+(17+i);
      line(d,mix(c,'#fffaee',.38+i*.048),.58);
    }
  };
  if(side){B.g.save();B.g.scale(-1,1);streaks();B.g.restore();}
  else both(streaks);
}

export function longBeard(B,L,side){
  if(L.beardLength!==3)return;
  const c=L.hairColor;
  B.path(side?'M0 28 Q8 35 19 31 Q21 40 14 49 L12 46 Q6 46 1 37Z':
    'M-18 27 Q0 38 18 27 Q18 42 4 48 L3 46 0 50 -4 47 -6 48 Q-17 41 -18 27Z',
    B.cloth(c,0,28,2,19),ink,1.05);
  for(let i=-3;i<=3;i++){
    const x=(side?11:0)+i*(side?1.65:3.5);
    B.line('M'+x+' '+(39-Math.abs(i)*1.3)+' l'+(-i*.5)+' '+(6-Math.abs(i)*.77),glow(c,.26),.83);
  }
}
