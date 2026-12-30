import { Pix } from './buildings-kit.js';

// Tiny pixel cues tied to the game clock. Show only steam or the door latch
// for a bathroom in use. All other poses use the resident's own sprite sheet.
function cue(kind,frame) {
  const p=new Pix(19,19), ink='#453444', paper='#fff3ce', water='#9fdde2';
  const box=(...args)=>p.rect(...args);
  if(kind==='tv') {
    box(1,3,17,10,'#70b7cc');
    box(1,10,17,3,'#4d746e');
    box(4+frame,5,4,4,paper);
    box(11-frame,8,4,3,'#e48e68');
  } else if(kind==='tea') {
    box(4,8,10,7,ink);box(5,8,8,6,paper);box(6,8,6,1,'#a26538');
    box(13,9,3,4,paper);box(13,10,2,2,ink);
    box(7+frame,4,1,3,paper);
  } else if(kind==='sleep') {
    for(let i=0;i<2;i++){
      const x=3+i*7, y=10-i*6-(frame+i)%3;
      for(let j=1;j>=0;j--) {
        const c=j?ink:paper;
        box(x,y+j,5,1,c); box(x,y+4+j,5,1,c);
        for(let k=1;k<4;k++) box(x+4-k,y+k+j,1,1,c);
      }
    }
  } else if(kind==='book') {
    box(4,10,11,6,ink);box(5,9,4,6,paper);box(10,9,4,6,paper);
    for(const x of [6,11])for(const y of [10,12])box(x,y,2,1,'#ae8759');
    box(8+frame,9,1,5,'#efd399');
  } else if(kind==='pan') {
    box(3,12,12,5,ink);box(4,13,10,3,'#687180');box(14,12,5,2,ink);
    box(4,11,10,2,'#e6b772');box(5+frame,11,2,1,'#be623e');box(11,11,1,1,'#638343');
    for(const x of [6,10])for(let i=0;i<6;i++)box(x+Math.round(Math.sin(i+frame)),9-i,1,1,paper);
  } else if(kind==='reading'||kind==='working') {
    box(2,7,15,9,ink); box(3,6,6,8,paper); box(10,6,6,8,paper);
    for(const x of [4,11]) for(let y=8;y<14;y+=2) box(x,y,3+(frame+y)%2,1,'#a07c59');
    box(11+frame,6,1,6,'#dfc492');
  } else if(kind==='eating') {
    box(3,9,13,4,ink);box(4,8,11,4,paper);box(6,9,7,2,'#bb6036');box(10,9,2,1,'#7f903d');
    box(15,6-frame,1,5,'#dddfe1');
  } else if(kind==='socialising') {
    box(1,4,16,10,ink);box(2,5,14,8,paper);box(5,13,3,2,paper);
    for(let i=0;i<3;i++)box(4+i*4,8-(i===frame?1:0),2,2,ink);
  } else if(kind==='toilet') {
    box(6,6,7,9,ink);box(7,7,5,7,paper);box(8,8,3,6,ink);box(4,10,11,6,'#aa453d');box(6,12,7,1,paper);
  } else {
    for(let i=0;i<3;i++){
      const x=4+i*5, y=11-(frame+i)%4*2;
      if(kind==='washingUp'||kind==='chores'){
        box(x,y,4,4,water); box(x+1,y+1,2,2,'#579ab1'); box(x,y,2,1,'#ffffff');
      } else {
        for(let h=0;h<6;h++)box(x+Math.round(Math.sin(h+frame)),y-h,2,1,paper);
        if(kind!=='cooking')box(x,14+((i+frame)%3),1,3,water);
      }
    }
  }
  return { canvas:p.toCanvas(),w:19,h:19,ax:9,ay:16 };
}
export function activityCue(S,v,t) {
  if(v.unit?.tv && /telly|cartoons|TV|watching a film/.test(v.label)) {
    const tv=v.unit.tv, frame=Math.floor(t*2)%4;
    S.draw(S.asset('telly:'+frame,()=>cue('tv',frame)),0,tv.x,1.28,tv.z,{bias:0.04});
  }
  const k=v.tea?'tea':v.activity;
  if(!['tea','washingUp','cooking','sleep','toilet','bath','shower','socialising','working','reading','eating','chores'].includes(k)) return;
  const frame=Math.floor(t*(k==='sleep'?1.4:3))%4;
  if(v.unit?.loft&&k==='cooking'&&v.spot.kind==='cook'){
    S.draw(S.asset('pan:'+frame,()=>cue('pan',frame)),0,v.x,.96,v.z-.96,{bias:.15});
    return;
  }
  if(k==='reading'&&v.pose==='sit'){
    S.draw(S.asset('book:'+frame,()=>cue('book',frame)),0,v.x+Math.sin(v.yaw)*.57,v.y+.44,v.z,{bias:1.3});
    return;
  }
  const a=S.asset('task:'+k+frame,()=>cue(k,frame));
  const hand=['tea','working','reading','eating'].includes(k);
  if(k==='eating' && v.spot.kind==='table'){
    S.draw(a,0,v.x+Math.sin(v.yaw)*0.72,0.6,v.z,{bias:2.2});
    return;
  }
  const height=hand?0.7:k==='sleep'?1.1:1.95;
  S.draw(a,0,v.x+(hand?Math.sin(v.yaw)*0.32:0),height+v.y,v.z,{bias:hand?1.3:0.14});
}
