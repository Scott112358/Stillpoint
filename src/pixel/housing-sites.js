import { loftFocus, paintLoft } from './art/lofts.js';
import { Pix, text, textW } from './art/buildings-kit.js';

// Static handles belong to the same streaming chunk as the permanent building.
// A conversion leaves the public ground floor and its cutaway in service.
export function updateSites(sites, S, cut) {
  for (const entry of sites) {
    const {site,r}=entry, {stage}=r.b;
    if(!r.h){entry.handle=null;continue;}
    if(entry.last===stage && entry.handle===r.h)continue;
    entry.handle=r.h;
    entry.last=stage;
    r.siteArt?.remove();
    r.siteArt=null;
    if(!site.over){
      cut.drop(r);
      r.mode='full';
      r.alpha=stage===4 ? 1 : 0;
      r.h.set({alpha:r.alpha});
      if(stage===4)continue;
    }else{
      if(stage!==4 && r.int?.floor===2)cut.drop(r);
      if(!stage)continue;
      const key='works:'+r.chunk.key+':'+site.id+':'+stage;
      const asset=S.asset(key,()=>paintLoft(r.b,stage),r.chunk.key);
      const {x}=loftFocus(r.b);
      r.siteArt=S.add(asset,{x,z:r.z,bias:.005,alpha:r.alpha,glow:0});
      continue;
    }
    const key='works:'+r.chunk.key+':house:'+stage;
    const asset=S.asset(key,()=>paintSite(stage),r.chunk.key);
    r.siteArt=S.add(asset,{x:r.x,z:r.z,bias:.002});
  }
}

const dark='#483936', oak='#ad7650', sun='#ecc17b', white='#fff2ce', green='#265850';
function board(p,x,y,title) {
  const w=textW(title)+12;
  p.rect(x-2,y-23,4,23,dark);
  p.rect(x-1,y-22,2,21,oak);
  p.rect(x-w/2-2,y-25,w+4,16,dark);
  p.rect(x-w/2-1,y-24,w+2,14,white);
  p.rect(x-w/2,y-23,w,12,green);
  text(p,Math.round(x-w/2)+6,y-20,title,white);
}
function beam(p,x,y,w,h) {
  p.rect(x,y,w,h,dark);
  p.rect(x+1,y+1,Math.max(1,w-2),Math.max(1,h-2),oak);
  p.rect(x+1,y+1,w>h ? w-2 : 1,w>h ? 1 : h-2,sun);
}
function scaffold(p,x,y,width,height) {
  for(let i=0;i<=width;i+=width/2){
    p.rect(x+i,y-height,4,height,'#4b4a4d');
    p.rect(x+i+1,y-height,1,height,'#ddd6bc');
  }
  for(let i=10;i<height;i+=23){
    beam(p,x-3,y-i,width+10,5);
    for(let j=0;j<width;j+=width/2)for(let k=0;k<width/2;k++){
      p.rect(x+j+k,y-i-19+k*20/(width/2),2,2,'#767679');
    }
  }
}
export function updateAlterations(entries,S,reload) {
  for(const a of entries){
    const {site,r,stage}=a;
    if(!r.h)continue;
    const split=site.kind==='split';
    if(split&&r.split!==!!r.b.split)reload(r);
    if(a.handle===r.h&&a.last===stage)continue;
    a.handle=r.h;
    a.last=stage;
    r.alterationArt?.remove();
    r.alterationArt=null;
    if(!stage||split&&stage===4)continue;
    const asset=S.asset('alter:'+site.kind+':'+stage,()=>paintAlteration(split,stage),r.chunk.key);
    const u=r.b.units.find(u=>u.id===site.parent);
    const x=split?site.address.entrance.x:r.b.minX+(u.x0+u.x1)/2;
    r.alterationArt=S.add(asset,{x,z:r.z,bias:.006,alpha:r.alpha});
  }
}

function paintAlteration(split,stage){
  const w=80,h=104,p=new Pix(w,h);
  if(!split&&stage>=2){
    // A lead-clad dormer on the street side of the terrace roof.
    p.rect(5,11,70,41,dark);
    p.rect(7,13,66,36,'#bc8567');
    for(let x=10;x<=56;x+=23){
      p.rect(x,18,16,26,white);
      p.rect(x+2,20,12,22,stage===4?'#416278':dark);
      p.hline(x,30,16,white);
      p.vline(x+7,19,24,white);
      p.rect(x-1,43,18,3,'#eddab6');
    }
    p.rect(2,4,76,13,dark);
    p.rect(3,5,74,9,'#586074');
    for(let x=6;x<78;x+=9)p.vline(x,5,8,'#8898aa');
    p.hline(3,15,74,white);
  }
  if(stage<4){
    scaffold(p,6,101,64,stage*21+18);
    board(p,40,104,['','SURVEY','FRAME',split?'FIT OUT':'ROOF'][stage]);
  }
  return {canvas:p.toCanvas(),w,h,ax:40,ay:split?h:149};
}

export function paintSite(stage) {
  const w=192,h=192,p=new Pix(w,h);
  // A low fence marks the collision boundary even before a contract is let.
  p.frect(0,0,w,h,(x,y)=> (x*41+y*17)%53<3?'#a1aa60':'#889452');
  for(const x of [0,187])beam(p,x,0,5,192);
  beam(p,0,0,192,5);
  if(stage){
    p.frect(9,11,174,151,(x,y)=> (x*43+y*7)%47<5?'#ad9270':'#93765b');
    for(const x of [19,162,88])p.rect(x,37,10,114,'#cdc1a6');
    for(const y of [34,87,146])p.rect(19,y,153,9,'#cdc1a6');
    for(let i=0;i<6;i++)beam(p,117,104+6*i,51,6);
  }
  if(stage>=2){
    for(const y of [57,158]){
      for(let i=0;i<7;i++)beam(p,20+i*24,y-45,6,45);
      beam(p,16,y-47,158,7);
    }
    for(let i=0;i<7;i++)beam(p,20+i*24,14,6,99);
    if(stage===3){
      p.frect(15,11,159,99,(x,y)=>x>135 && y<53?null:
        (y%6===0 || (x+Math.floor(y/6)*5)%11===0)?'#503940':y%6===1?'#cd8762':'#a85d4a');
      beam(p,12,108,164,6);
      scaffold(p,19,163,148,69);
    }
  }
  for(const x of [1,107]){
    for(const y of [177,185])beam(p,x,y,84,5);
    for(let i=0;i<=80;i+=20)beam(p,x+i,172,5,20);
  }
  board(p,45,190,['GORSE CLOSE','FOOTINGS','FRAME','ROOFING'][stage]);
  return {canvas:p.toCanvas(),w,h,ax:w/2,ay:h};
}
