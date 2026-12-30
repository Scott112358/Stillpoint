import { hospitalAisles, hospitalStations, clinicalDesks } from '../../core/hospital-plan.js';
import { text, textW } from './buildings-kit.js';

const teal='#176963',blue='#18517d',burgundy='#97344a',cream='#fcf9e9';
function panel(P,cx,cy,s,col,scale=2){
  const w=textW(s,scale),h=5*scale;
  const x=Math.round(cx-w/2),y=Math.round(cy-h/2);
  P.rect(x-6,y-4,w+12,h+9,'#324659');
  P.rect(x-5,y-3,w+10,h+6,col);
  P.hline(x-4,y-3,w+8,'#80a8ae');
  text(P,x,y,s,cream,{scale});
}
function arrow(P,x,y,dir,col){
  for(let i=0;i<6;i++)for(let j=0;j<3;j++){
    if(dir===0)P.hline(x-i,y+i+j,2*i+1,col);
    else P.vline(x-dir*(i+j),y-i,2*i+1,col);
  }
}
export function hospitalSigns(id,P,W,G,h){
  const cx=P.w/2,cy=P.h/2;
  if(id==='ward'||id==='physio'){
    panel(P,cx,P.h-h-11,id==='ward'?'WEST WARD':'PHYSIOTHERAPY',id==='ward'?blue:teal);
    return;
  }
  if(id!=='hospital')return;
  // Twin wall openings onto the furnished north wings, matching the
  // three-metre openings through the shell and each wing's front wall.
  for(const aisle of hospitalAisles){
    const x=cx+16*aisle,col=aisle<0?blue:teal;
    W.rect(x-24,0,48,h,0);
    G.rect(x-24,0,48,h,0);
    for(const side of [-1,1]){
      W.rect(x+side*26-2,0,4,h,'#2a4149');
      W.rect(x+side*26-1,0,2,h,col);
      P.vline(x+side*16,0,cy-34,col);
      P.vline(x+side*16+1,0,cy-34,cream);
    }
    for(let y=9;y<cy-54;y+=61)arrow(P,x,y,0,col);
    panel(P,x,cy-42,aisle<0?'WARD A':'WARD B',col);
    const u=x<cx?-1:1;
    panel(P,cx+u*154,cy-24,u<0?'WEST WARD':'PHYSIO',col);
    arrow(P,cx+u*213,cy-24,u,col);
  }
  for(const key of clinicalDesks){
    const s=hospitalStations[key],x=cx+Math.round((s.x-135)*16),y=cy+Math.round((s.z+73)*16);
    panel(P,x,y,key==='ward'?'WARD DESK':key.toUpperCase(),key==='triage'?teal:key==='reception'?burgundy:blue,key==='ward'?1:2);
  }
  panel(P,cx-154,cy+156,'WAITING',blue,1);
  panel(P,cx+171,cy+149,'WAITING',blue,1);
  panel(P,cx,cy+61,'WARDS',blue,1);
  for(const v of [78,118,158,197])arrow(P,cx,cy+v,0,blue);
  arrow(P,cx-24,cy+215,-1,burgundy);
  arrow(P,cx+40,cy+151,1,teal);
  panel(P,cx-302,cy+85,'EXAM',teal,1);
  panel(P,cx+302,cy+85,'THEATRE',teal,1);
}
