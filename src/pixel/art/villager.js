import { livedIn,untidyHair } from './age.js';
import { visibleOutfit } from '../../econ/laundry.js';
import { brushes, ink } from './ink.js';
import { drawUmbrella } from './umbrella.js';
import { face } from './expressions.js';
import { hair, hat } from './locks.js';
import { lower, torso, arm } from './tailoring.js';
import { playerToLook, normLook } from './people.js';
import { hashString } from '../../core/rng.js';

export function characterLook(a,player=false,physical) {
  const l=normLook(player?playerToLook(a):a);
  const seed=hashString([l.skin,l.hair,l.hairColor,a.age,a.H].join('|'))>>>0;
  const pick=(arr,shift)=>arr[(seed>>>shift)%arr.length];
  const scrubs=a.outfit==='scrubs'||a.outfit==='vetscrubs';
  return livedIn({...l,old:a.old||a.age>=66,outfit:a.outfit,face:a.face||pick(['square','oval','round','oval'],0),
    detail:a.detail||pick(['none','freckles','none','mole','none'],4),
    brows:a.brows||pick(['straight','arched','fine','bold'],8),
    topStyle:player?a.top:a.topStyle||(scrubs?'scrubs':l.tie?'shirt':a.teen?'hoodie':pick(['shirt','jumper','jumper'],12)),
    pattern:a.pattern||(a.outfit?'plain':pick(['plain','plain','stripe','sprig','check'],16)),
    legStyle:player?a.legs:a.legStyle,footStyle:player?a.shoes:a.footStyle,coatStyle:player?a.coat:a.coatStyle,
    dirty:!!a.dirty},physical);
}

export function animation(mode,time,seed=0,cycles) {
  const cycling=['walk','run','carry','wave','talk'].includes(mode);
  const walking=mode==='walk'||mode==='run'||mode==='carry';
  const frame=walking&&Number.isFinite(cycles)?Math.floor((cycles%1)*16)*.5:cycling?Math.floor(time*(mode==='run'?16:mode==='talk'?6:10))%8:Math.floor(time*1.6)%4;
  const blink=(time+seed)%4.3<.135;
  return {frame,blink,speaking:mode==='talk' && frame%2===0};
}

// Centred on the soles, about 108 drawing units tall. The same drawing can be
// rendered as a portrait, a tiny world sprite or a full-size fitting-room view.
export function drawVillager(g,L,state={}) {
  const {mode='idle',dir='down',frame=0,headOnly=false,umbrella}=state;
  const diagonal=dir.endsWith('Right')||dir.endsWith('Left');
  const side=dir==='right'||dir==='left',back=dir.startsWith('up'),run=mode==='run',sit=mode==='sit';
  const phase=frame*Math.PI/4, moving=run||mode==='walk'||(mode==='carry'&&!state.planted);
  const step=moving?Math.cos(phase):0, swing=Math.sin(phase);
  const lift=moving?Math.abs(swing)*(run?5:2):mode==='idle'?Math.sin(phase*2)*.9:0;
  const P={mode,side,back,diagonal,run,sit,umbrella,step,moving,cycle:frame/8,swing:moving||mode==='wave'||mode==='talk'?swing:0};
  P.contact=state.contact;
  g.save();
  if(mode==='lie'||mode==='recline'){
    g.translate(0,-7);g.rotate(dir==='right'?Math.PI/2:-Math.PI/2);
    g.translate(0,52);if(mode==='lie')state={...state,mood:'asleep'};
  } else if(dir==='left'||dir.endsWith('Left'))g.scale(-1,1);
  g.translate(0,-108);
  const B=brushes(g);
  const size=L.kid?1.14:1;
  if(!headOnly){
    g.save();g.scale(L.build.w,1);lower(B,L,P,true);lower(B,L,P,false);g.restore();
  }
  g.translate(0,(mode==='kneel'?24:sit?10:0)-lift);
  if(state.contact){
    const lean=state.contact.reach;
    g.translate((side?6:diagonal?4:0)*lean,4*lean);
    if(side)g.transform(1,0,-.11*lean,1,6*lean,0);
  }
  if(side)g.transform(1,0,-(run?.115:0)-L.stoop*.26,1,(run?7:0)+L.stoop*17,0);
  const head=(under)=>{
    g.save();g.translate(diagonal?2.8:0,40);
    g.scale(size*(L.face==='round'?1.05:L.face==='square'?1.02:.97),size);
    g.rotate(step*.025+(side&&state.contact ? .12*state.contact.reach : 0));g.translate(0,-40);
    const locks=under=>{
      g.save();
      if(diagonal)g.translate(back?-3:1.7,0);
      hair(B,L,side,back,under,swing);g.restore();
    };
    if(under)locks(true);
    else{
      face(B,L,side,back,diagonal?{...state,diagonal}:state);
      if(L.hat)B.clip('M-37 12 H37 V65 H-37Z',()=>locks(false));
      else locks(false);
      untidyHair(B,L,side,back);
      if(diagonal){
        // The visible ear and the exposed cheek distinguish a rear three-quarter turn.
        const ear=back?12:-15;
        B.oval(ear,26.4,3.7,4.5,L.skin,ink,1);
        B.line('M'+(ear-1.6)+' 26 q2 -3 3 0 l-1 1.5','#8e4b3c',.85);
      }else if(side){
        B.oval(-2.5,26,3.8,4.55,L.skin,ink,1.05);
        B.line('M-4 25 Q-2 23 -1 26 L-3 27','#8e4b3c',.85);
      }
      hat(B,L,back,side);
    }
    g.restore();
  };
  head(true);
  g.save();g.scale(side?L.build.d:L.build.w,1);
  if(!umbrella||side||(diagonal&&back))arm(B,L,P,true);
  if(!side&&!diagonal)arm(B,L,P,false);
  g.save();
  if(diagonal){g.translate(back?-1:1.7,0);g.scale(.91,1);}
  torso(B,L,P);
  g.restore();
  if((side&&!umbrella)||(diagonal&&(!umbrella||!back)))arm(B,L,P,false);
  if(mode==='carry'){
    g.translate(side?15:diagonal?10:0,59);
    B.path('M-11 -8 H11 V8 H-11Z',B.cloth('#ba8350',-8,-7,16,15));
    B.line('M0 -8 V-2','#f5d59c',4);B.line('M-11 -4 H11','#96603d',1);
    if(!back)B.both(()=>B.oval(10,3,3.3,3.8,L.skin,ink,1));
  }
  g.restore();head(false);
  if(umbrella)drawUmbrella(B,L,P,umbrella);
  g.restore();
}

export function portrait(el,n,mood) {
  if(!n?.look?.skin)return;
  const cv=document.createElement('canvas');cv.width=cv.height=192;
  cv.style.cssText='width:100%;height:100%;display:block;border-radius:inherit';
  const g=cv.getContext('2d'),l=characterLook(visibleOutfit(n),false,n.physical),s=l.kid?2.58:2.86;
  l.dirty=n.dirtyFabric||0;
  g.translate(96,l.kid?344:350);g.scale(s,s);
  drawVillager(g,l,{mood,headOnly:true});
  el.replaceChildren(cv);
}
