import { villageName, villageText } from '../core/village-name.js';
import { country, spine, farmPaths, fields, walls, structures, hives, barn } from '../core/countryside.js';

const plots=Object.keys(country).filter(k=>k.startsWith('plot'));
const landmarks=new Set(['woodland','workshop','depot','mill','farmshop','farm','pasture','coop','plot1','plot3']);
export function countryKey(ctx){
  const sites=ctx.town?.rural?.s?.plots;
  return JSON.stringify(villageName())+'|'+(ctx.town?.land?.revision||0)+'|'+plots.map(id=>sites?.[id]?.stage+(sites?.[id]?.type||'')).join('|');
}
export function countryPlaces(ctx){
  const R=ctx.town?.rural;
  return (ctx.layout.OUTDOOR_PLACES||[]).filter(p=>p.type==='countryside').map(p=>{
    const {id,center:door}=p;
    const name=id==='mill' ? villageText(p.name) : R?.name?.(id)||p.name;
    return {id,name,door,x:door.x,z:door.z,cat:'country',kind:'place',major:landmarks.has(id)};
  });
}
export function visiblePin(it,s,selected){
  if(selected)return true;
  if(it.cat==='woods')return s>=2||it.major;
  if(it.cat!=='country')return true;
  if(s<.78)return ['woodland','depot','mill','pasture','plot1'].includes(it.id);
  if(s<1.5)return it.major;
  return true;
}
export function countryInfo(ctx,id){
  if(id==='farmshop'){
    const open=ctx.time.hour>=7&&ctx.time.hour<19&&!ctx.town?.society?.isClosed?.(id);
    return {state:open?'open':'closed',text:open?'Open':'Closed',hours:'07:00 to 19:00'};
  }
  if(plots.includes(id)){
    const site=ctx.town?.rural?.s?.plots?.[id];
    return {state:site?.stage==='open'?'open':'maybe',text:({planned:'In planning',building:'Under construction',open:'In use'})[site?.stage]||'Open land'};
  }
  return null;
}

// The same gates, buildings and drystone walls as the walkable West Lane.
export function paintCountry(g,ctx,left,right){
  if(-186<left||-253>right)return;
  const rect=(x,z,w,d,col,r=.45)=>{g.fillStyle=col;g.beginPath();g.roundRect(x,z,w,d,r);g.fill();};
  // Route the bridleway into the pavement instead of leaving a gap at the road.
  g.beginPath();
  for(const [a,...ends] of farmPaths){g.moveTo(a.x,a.z);for(const p of ends)g.lineTo(p.x,p.z);}
  g.moveTo(spine,-143);g.lineTo(spine,126.5);
  g.strokeStyle='#756843';g.lineWidth=4.8;g.stroke();
  g.strokeStyle='#c7ad78';g.lineWidth=3.45;g.stroke();
  for(const {x0,x1,z0,z1,crop} of fields){
    rect(x0,z0,x1-x0,z1-z0,({wheat:'#ab8643',potatoes:'#926540',veg:'#517948'})[crop]||'#608344',1);
    if(crop)for(let x=x0+1.5;x<x1-1;x+=3)rect(x,z0+1,1.2,z1-z0-2,crop==='wheat'?'#dfbb66':'#89a953');
  }
  g.beginPath();
  for(const [x,z,u,v] of walls){g.moveTo(x,z);g.lineTo(u,v);}
  g.strokeStyle='#575947';g.lineWidth=1.55;g.stroke();
  g.strokeStyle='#c3baa0';g.lineWidth=.82;g.stroke();
  // Set the hives on their shared grass plot, clear of the bridleway.
  rect(-215,-136,14.5,8,'#72804c',2);
  for(const [x,z] of hives){
    rect(x-1.45,z-1.35,2.9,2.4,'#996337');
    rect(x-1.45,z-1.35,2.9,1.15,'#ebc374');
  }
  rect(barn.x-5,barn.z-6,10,6,'#b67351');
  rect(barn.x-5,barn.z-6,10,3,'#db9b68');
  for(const [id,[w,d]] of Object.entries(structures)){
    const {x,z}=country[id],plot=plots.includes(id),stage=ctx?.town?.rural?.s?.plots?.[id]?.stage;
    const built=!plot||stage==='open';
    rect(x-w/2-1,z-d-2.7,w+2,d+4,'#87734d',1.5);
    rect(x-w/2,z-d-1.7,w,d,built?'#995a43':stage==='building'?'#90765b':'#485f40');
    if(built)rect(x-w/2,z-d-1.7,w,d/2,'#d39966');
    if(id==='mill'){
      g.strokeStyle='#f4e7c6';g.lineWidth=1.2;
      g.beginPath();
      for(const v of [-1,1]){g.moveTo(x-5,z-6+v*5);g.lineTo(x+5,z-6-v*5);}g.stroke();
    }
  }
}
