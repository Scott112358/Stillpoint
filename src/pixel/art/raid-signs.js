import { Pix } from './buildings-kit.js';

const dark='#362e2a',oak='#965637',light='#d88b52',cream='#ffeeb3',sage='#457065';
function sign(mode,coop){
  const p=new Pix(47,28);
  const box=(...args)=>p.rect(...args);
  if(mode==='tipped'||mode==='bin'||mode==='lid'){
    const open=mode==='tipped';
    box(15,18,17,3,'#796f52');
    box(16,open?11:6,14,open?9:14,dark);
    box(17,open?12:7,12,open?7:12,sage);
    box(17,open?12:7,3,open?7:12,'#81aa86');
    if(open){
      box(31,12,2,9,dark);box(12,17,3,2,light);box(9,21,3,1,cream);
    }else{
      box(15,5,16,3,dark);box(16,5,14,1,'#a5c3a5');
      if(mode==='lid')box(17,7,12,2,cream);
    }
  }else if(mode==='tracks'){
    for(const [x,y] of [[3,23],[13,19],[20,11],[31,8]]){
      box(x,y,3,2,'#674631');
      for(const [u,v] of [[-1,-1],[1,-3],[3,-2]])p.set(x+u,y+v,'#674631');
    }
    for(const [x,y] of [[26,19],[31,20],[39,15]]){
      box(x,y,4,3,coop?'#ab754b':sage);
      box(x,y,3,2,coop?cream:'#dd9a40');p.set(x+3,y-1,coop?cream:sage);
    }
  }else{
    for(const x of [4,37]){
      box(x,2,6,22,dark);box(x+1,3,4,20,oak);box(x+1,3,1,18,light);box(x,2,6,2,cream);
    }
    for(let x=11;x<37;x+=3)box(x,7,1,13,'#737668');
    for(let y=7;y<19;y+=3)box(10,y,27,1,'#858a7c');
    for(const y of [5,18]){
      box(4,y,39,5,dark);box(5,y+1,37,3,oak);box(5,y+1,37,1,light);
      for(const x of [7,39])p.set(x,y+2,cream);
    }
    if(mode==='brace'){
      for(let i=0;i<31;i++){
        const y=17-Math.floor(i/2.5);
        box(8+i,y,1,5,dark);box(8+i,y+1,1,3,light);p.set(8+i,y+1,cream);
      }
    }
    if(mode==='job'){
      box(16,4,14,15,dark);box(17,5,12,13,cream);box(19,7,8,2,oak);
      box(19,11,8,1,dark);box(19,14,6,1,dark);
    }else{
      box(32,10,9,5,dark);box(33,11,7,3,'#69b39d');box(37,11,2,3,cream);
    }
  }
  return {canvas:p.toCanvas(),w:47,h:28,ax:23,ay:23};
}
export function drawRaidSigns(ctx,S,near){
  const A=ctx.raids;
  if(!A?.R?.s.started)return;
  const {sites,bins}=A.state;
  function draw(mode,x,z,coop=false){
    const a=S.asset('wildsign:'+mode+coop,()=>sign(mode,coop));
    S.draw(a,0,x,0,z,{bias:mode==='tracks'?-.85:.01});
  }
  for(const p of ctx.world?.W?.patios||[]){
    if(!bins[p.home]||!near(p.x,p.z))continue;
    const s=sites[p.home];
    draw(s?.until>A.now?'lid':bins[p.home].until>A.now?'bin':'tipped',p.x+1.35,p.z+.65);
  }
  for(const [id,s] of Object.entries(sites)){
    if(bins[id])continue;
    const p=A.R.location(id);
    if(!p||!near(p.x,p.z)||!A.site(id))continue;
    const x=p.x-(id==='coop'?.5:1.5),z=p.z-1.6;
    if(s.until>A.now)draw(s.fitted==='brace'?'brace':'latch',x,z);
    else if(s.job)draw('job',x,z);
    if(A.now-s.at<86400)draw('tracks',p.x-2.1,p.z+.8,A.R.type(id)==='coop');
  }
}
