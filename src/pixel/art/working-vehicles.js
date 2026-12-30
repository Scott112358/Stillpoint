import { box, rr, renderHeading } from './vehicles-raster.js';
import { GLASS, TYRE, DARKC, CHROME } from './vehicles-cars.js';
import { Px, C, outline, ramp } from './people-px.js';
import { drawHead } from './people-head.js';

const cream='#f9eac0', pine='#286447', gold='#e5a637', red='#ba4734', blue='#21757a';
const part=(p,y0,y1,c,extra)=>({p,y0,y1,c,...extra});
const block=(x,z,w,l,y0,y1,c,extra)=>part(box(x,z,w,l),y0,y1,c,extra);
const lit=glow=>({glow,emit:true});
const sides=[-1,1];

// The rasteriser paints in list order. Draw outward-facing fittings only,
// otherwise tail lamps shine through the bonnet on the southbound frame.
function lamps(parts,front,z,x,y){
  for(const s of sides){
    const c=front?'#fff0bd':'#ee4239';
    parts.push(block(s*x,z,.23,.12,y,y+.21,c,lit(c)));
  }
  parts.push(block(0,z,.48,.07,.42,.54,front?cream:gold));
}

function tyre(x,z,r,w,s,phase){
  const parts=[];
  // Stack short circular chords for rounded shoulders and a flat contact patch.
  for(const [a,b,l] of [[0,.13,1.03],[.13,.35,1.61],[.35,.59,1.89],[.59,1.31,2],[1.31,1.6,1.81],[1.6,1.84,1.37]]){
    parts.push(part(rr(x,z,w,r*l,.08,1),a*r,b*r,TYRE,{top:'sh'}));
  }
  for(let i=-2;i<2;i++){
    const dz=(i+.22+phase*.48)*r*.39;
    parts.push(block(x,z+dz,w*.93,.075,1.84*r,1.87*r,'#3b393d',{top:'b'}));
  }
  // Staggered hub and axle cap, with a revolving bolt head.
  const edge=x+s*w*.5;
  for(const [half,width] of [[.29,1],[.46,.66]]){
    parts.push(block(edge,z,.08,r*width,r*(.9-half),r*(.9+half),r>.6?gold:CHROME));
  }
  parts.push(block(edge+s*.06,z,.07,r*.38,.72*r,1.09*r,DARKC),
    block(edge+s*.09,z+(phase?.32:-.32)*r,.07,.085,.93*r,1.04*r,cream));
  return parts;
}

function tractor(front,side,phase){
  const parts=[];
  for(const s of sides){
    if(s===side)continue;
    parts.push(...tyre(s*.91,-.99,.87,.53,s,phase),...tyre(s*.81,1.26,.52,.37,s,phase));
  }
  parts.push(
    block(0,0,1.14,3.73,.4,.8,DARKC),
    block(0,-.88,1.36,1.98,.77,1.14,pine),
    block(0,-.51,1.18,1.05,1.14,1.17,'#765137'),
    part(rr(0,.94,1.28,1.94,.18),.76,1.57,pine,{tp:.91}),
    block(0,.94,.59,1.83,1.57,1.59,'#58934d'),
    block(0,1.96,1.47,.22,.31,.58,DARKC),
  );
  if(side){
    parts.push(block(side*.62,.97,.06,1.73,1.27,1.38,gold));
    for(let j=0;j<5;j++)parts.push(block(side*.64,1.05+j*.14,.05,.07,.95,1.25,DARKC));
    parts.push(...tyre(side*.91,-.99,.87,.53,side,phase),...tyre(side*.81,1.26,.52,.37,side,phase));
    for(const h of [.38,.66])parts.push(block(side*.72,.19,.44,.41,h,h+.06,CHROME));
  }
  for(const s of sides){
    parts.push(part(rr(s*.91,-1,.58,1.54,.09),1.59,1.71,pine),
      block(s*.91,-1,.55,.11,1.71,1.73,gold));
  }
  if(front){
    parts.push(block(0,1.91,1.01,.07,.73,1.42,DARKC));
    for(let j=-2;j<=2;j++)parts.push(block(j*.13,1.96,.05,.05,.79,1.27,CHROME));
  }
  if(!side||front)lamps(parts,front,front?1.97:-1.9,.5,front?1.27:1.02);
  parts.push(
    block(.43,.68,.14,.18,1.57,2.55,DARKC),block(.43,.68,.21,.24,2.42,2.6,TYRE),
    block(0,-.99,1.06,.24,1.14,1.72,'#573f33'),
    block(0,-.05,.52,.13,1.52,1.64,DARKC),
    block(-.85,-1.38,.1,.11,1.71,2.42,DARKC),
    block(-.85,-1.38,.24,.23,2.42,2.65,gold,lit(phase?'#ffb02d':'#ffe39a')),
  );
  return parts;
}

// Two-tone farm van with a glazed cab and a low, strapped roof rack.
function delivery(front,side,phase,loaded){
  const parts=[];
  for(const s of sides)for(const z of [-1.4,1.44]){
    if(s!==side)parts.push(...tyre(.91*s,z,.41,.31,s,phase));
  }
  parts.push(
    part(rr(0,0,1.94,4.55,.22),.32,1.12,blue),
    part(rr(0,-.71,1.92,3.05,.2),1.12,2.15,cream,{tp:.96}),
    part(rr(0,1.31,1.79,1.25,.18),1.12,1.68,GLASS,{tp:.91}),
    block(0,1.4,1.59,.78,1.68,1.7,'#498091'),
    block(0,.79,1.79,.17,1.75,1.97,cream),
    block(0,1.85,1.7,.08,1.66,1.72,CHROME),
  );
  if(side){
    parts.push(block(side*.97,0,.04,4.09,.97,1.11,gold),
      block(side*.97,.75,.06,.26,.82,.89,DARKC),
      block(side*1.03,1.69,.17,.29,1.31,1.58,DARKC));
    for(const z of [-1.4,1.44])parts.push(...tyre(.91*side,z,.41,.31,side,phase));
    // Paired leaves on the cream side panel.
    for(const s of sides)parts.push(block(side*.96,-.72+s*.21,.05,.35,1.45+s*.08,1.67+s*.08,pine));
    parts.push(block(side*.96,-.72,.06,.07,1.27,1.56,pine));
  }
  const z=front?2.27:-2.27;
  parts.push(block(0,z,1.91,.19,.33,.51,DARKC));
  if(front){
    parts.push(block(0,z,.89,.08,.61,.92,DARKC),block(0,z+.05,.76,.04,.74,.81,CHROME));
  }else{
    parts.push(block(0,z,.06,.06,.52,2.11,DARKC));
    for(const s of sides)parts.push(block(s*.41,z,.67,.08,1.33,1.9,GLASS));
  }
  lamps(parts,front,z,.77,.73);
  for(const s of sides)parts.push(block(0,-.69+s*.78,1.68,.11,2.15,2.23,DARKC));
  for(const s of sides){
    parts.push(block(.73*s,-.69,.08,1.88,2.23,2.31,blue));
    if(!loaded)continue;
    for(const row of sides){
      const x=s*.34, a=-.69+row*.42;
      parts.push(block(x,a,.63,.78,2.23,2.62,'#b57742'),
        block(x,a,.12,.78,2.62,2.64,cream),
        block(x+.16,a+.16,.17,.21,2.62,2.64,'#efe2c3'));
    }
    parts.push(block(0,-.69+s*.6,1.48,.08,2.64,2.68,blue));
  }
  return parts;
}

function flatbed(front,side,phase,loaded){
  const parts=delivery(front,side,phase,false).filter(p=>p.y0<1.12);
  parts.push(block(0,1.32,1.79,1.25,1.12,1.68,GLASS),
    block(0,1.32,1.89,1.28,1.68,1.78,gold),block(0,-.77,2,2.96,1.1,1.19,DARKC));
  if(loaded)for(let i=-2;i<=2;i++){
    for(let row=0;row<2;row++){
      const y=1.2+row*.36,x=i*.36;
      parts.push(block(x,-.76,.34,2.99,y,y+.34,row?'#865035':'#5b3928'));
      if(!front)parts.push(block(x,-2.27,.27,.04,y+.03,y+.3,'#f3c47b'));
    }
  }
  for(const z of [-1.61,.11]){
    for(const s of sides)parts.push(block(.98*s,z,.1,.13,1.18,2.03,gold));
    if(loaded)parts.push(block(0,z,1.96,.11,1.92,1.95,gold));
  }
  return parts;
}
export function workingVehicle(kind,d,loaded){
  const front=d>=3&&d<=5, side=[0,-1,-1,-1,0,1,1,1][d];
  const parts=phase=>kind==='tractor'?tractor(front,side,phase):
    kind==='flatbed'?flatbed(front,side,phase,loaded):delivery(front,side,phase,loaded);
  return renderHeading({parts,len:4.9,wid:2.5,h:2.8,phases:2},d,8);
}

export function implement(d,harvest){
  const parts=[block(0,.52,.2,1.18,.37,.5,DARKC)];
  for(let i=-5;i<=5;i++)parts.push(block(i*.26,-.22,.1,.67,.05,.37,harvest?gold:CHROME));
  parts.push(block(0,0,3,.32,.33,.57,red));
  if(!harvest){
    parts.push(block(0,0,2.49,.56,.57,.97,'#b26836'),block(0,0,2.25,.4,.97,1,gold));
  }
  return renderHeading({parts:()=>parts,len:2.3,wid:3.1,h:1},d,8);
}

function sprite(px,ax,ay){
  return {canvas:px.toCanvas(),w:px.w,h:px.h,ax,ay};
}

export function driver(look,view){
  const px=new Px(24,26), L={skin:'#e8b896',...look};
  px.box(6,17,13,6,ramp(L.top||blue));
  if(view!=='up'){
    const side=view==='left'?-1:view==='right'?1:0;
    px.box(9+side*5,21,7,2,ramp(TYRE));
    for(const s of sides)px.box(11+side*5+s*3,20,3,2,ramp(L.skin));
  }
  drawHead(px,{cx:12,ty:8,hw:11,hh:10,view,L,drop:3});
  return sprite(outline(px),12,23);
}

export function chaff(frame){
  const px=new Px(36,18);
  for(let j=0;j<12;j++){
    const t=(j+frame)%4;
    px.rect(1+(j*13+frame)%32,14-t*3-(j%3),t===3?1:2,2,C(j%2?gold:'#ffe8a8'));
  }
  return sprite(px,18,16);
}

export function loadBox(){
  const p=new Px(16,14);
  p.rect(1,1,14,12,C('#865035'));p.rect(2,2,12,9,C('#d99452'));
  p.rect(2,2,12,2,C('#f2c980'));p.rect(7,2,3,9,C('#ffdf9f'));
  p.rect(3,7,3,2,C('#fbebcf'));
  return sprite(outline(p),8,8);
}

export function repairSign(){
  const px=new Px(19,18);
  for(let i=0;i<8;i++){
    px.row(9,1+i*2,i*2+1,C(red));
    px.row(9,2+i*2,i*2+1,C(red));
    if(i>1&&i<7)px.rect(11-i,1+i*2,i*2-3,2,C(cream));
  }
  px.rect(9,6,2,5,C(TYRE));px.rect(9,12,2,2,C(TYRE));
  return sprite(outline(px),9,18);
}
