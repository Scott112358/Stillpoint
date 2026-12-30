// Current observations only. A claimed seat, timetable or work assignment
// says nothing about who is physically in a chair when the player asks.
const labels={desk:'desk',workstation:'desk',counter:'counter',table:'table',copier:'printer',
  checkout:'till',piano:'piano',altar:'altar',organ:'organ',books:'bookcase',shelf:'shelves',
  fridge:'fridge',stall:'stall',treadmill:'treadmill',weights:'weights',rope:'queue barrier',
  cooler:'water cooler',plant:'plant',noticeboard:'noticeboard'};
const seats={parkbench:'bench',bench:'bench',busstop:'bus stop bench',chair:'chair',sofa:'sofa',
  armchair:'armchair',pew:'pew',stool:'stool'};
const bearing=['south','south-east','east','north-east','north','north-west','west','south-west'];
const point=(dx,dz)=>bearing[Math.round(Math.atan2(dx,dz)*4/Math.PI)&7];
const dist=(p,q)=>Math.hypot(q.x-p.x,q.z-p.z);
const seated=m=>m.animMode==='sit'||m.animMode==='sitGround'||m.sitting;
const sameFloor=(a,b)=>Math.abs((a.y??0)-(b.y??0))<1.25;
const whereabouts=(ctx,n)=>{
  const p=n.position;
  if(ctx.world?.isIndoors)return ctx.world.isIndoors(p.x,p.z,p.y)||null;
  return ctx.awareness.room?.(n)||null;
};
const absent=(ctx,n)=>!n?.position||n.departed||n.hidden||n.extHidden||n.object3D?.visible===false||
  n.life?.hospital||n.life?.holiday?.away||n.riding||ctx.rooms?.position?.(n);

// The far end and left/right are measured from the person giving
// directions, looking across the room towards the desks.
function deskPosition(d,fixtures,clear,origin){
  const desks=fixtures.filter(f=>['workstation','desk'].includes(f.kind)&&sameFloor(f,d)&&clear(f));
  if(desks.length<2)return '';
  const centre=axis=>desks.reduce((s,f)=>s+f[axis],0)/desks.length-origin[axis];
  const x=centre('x'),z=centre('z'),east=Math.abs(x)>Math.abs(z);
  const along=east?'x':'z',side=east?'z':'x',sign=(east?x:z)>0?1:-1;
  const others=desks.filter(f=>Math.abs(f[side]-d[side])<.55);
  const far=others.length>1&&others.every(f=>sign*(f[along]-d[along])<=0);
  const near=others.length>1&&others.every(f=>sign*(f[along]-d[along])>=0);
  const position=f=>(east?sign:-sign)*(f[side]-d[side]);
  const row=others.length===desks.length?'':desks.every(f=>position(f)>-.55)?' on the left':
    desks.every(f=>position(f)<.55)?' on the right':' in the middle row';
  const books=fixtures.some(f=>f.kind==='books'&&dist(f,d)<2.35&&sameFloor(f,d)&&clear(f));
  return row+(books?' by the bookcase':far?' at the far end':near?' nearest us':'');
}

// Caller supplies an occlusion check for nearby fixtures. A desk in the
// next room mustn't become a landmark just because it's near a wall.
function landmark(ctx,m,room,fixtures,clear,origin) {
  const p=m.position,sit=seated(m);
  let best=1.31,label='',chair='',object;
  for(const f of fixtures) {
    if(!sameFloor(p,f))continue;
    if(sit&&seats[f.kind]&&dist(p,f)<.73)chair=seats[f.kind];
    if(!labels[f.kind])continue;
    const dx=Math.max(f.minX-p.x,0,p.x-f.maxX),dz=Math.max(f.minZ-p.z,0,p.z-f.maxZ);
    const d=Math.hypot(dx,dz);
    if(d>=best||sit&&d>.89||!clear(f))continue;
    if(sit&&['copier','cooler','plant','books','shelf'].includes(f.kind))continue;
    best=d;label=labels[f.kind];object=f;
  }
  if(!room) {
    if(sit&&ctx.world?.W?.benchSeats?.some(b=>sameFloor(p,b)&&dist(p,b)<.96))chair='bench';
    const fountain=ctx.world?.W?.water?.find(w=>w.kind==='disc'&&w.r===3.9&&dist(p,w)<12);
    if(fountain&&clear(fountain))return (chair?' on the '+chair:'')+' '+point(p.x-fountain.x,p.z-fountain.z)+' of the fountain';
    const stop=ctx.layout?.BUS_STOPS?.find(s=>dist(p,s)<3&&clear(s));
    if(stop)return ' at the bus stop';
  }
  if(label==='desk')return (m.speed>.15&&!sit?' past the desk':' at the desk')+deskPosition(object,fixtures,clear,origin);
  if(label)return (/^(counter|till|table|piano|organ|stall|treadmill)$/.test(label)?' at the ':' by the ')+label;
  return chair?' on the '+chair:'';
}

export function observation(ctx,n,m,room,fixtures,clear) {
  const p=n.position,q=m.position,d=dist(p,q);
  const pose=m.life?.collapsed||m.animMode==='lie'?'lying down':seated(m)?'sitting':
    m.speed>2.6?'running':m.speed>.15?'walking':m.animMode==='read'?'reading':'standing';
  const activity=m.onPhone?' on the phone':m.chatWith||m.talkingToPlayer?' talking':'';
  const place=landmark(ctx,m,room,fixtures,clear,p);
  const relative=d<1.45?'right beside me':'about '+Math.round(d)+' metres '+point(q.x-p.x,q.z-p.z)+' of me';
  return {pose:pose+activity,place,relative};
}

export function inView(ctx,n,cue='') {
  const A=ctx.awareness;
  if(!A?.canSee||absent(ctx,n))return [];
  const p=n.position,room=whereabouts(ctx,n);
  // In a conversation they can turn to look across the room. Outdoors,
  // shorten the view in bad weather and after dark. Never use X-ray.
  const range=room?15:['fog','storm'].includes(ctx.world?.weather)?6:ctx.time?.daylight<.15?8:12;
  const boxes=ctx.world?.nearColliders?.(p.x,p.z,range+2);
  const picked=[],words=cue.toLowerCase();
  for(const m of ctx.npcs?.list||[]){
    if(n===m||absent(ctx,m)||dist(p,m.position)>range||!sameFloor(p,m.position)||
       !A.canSee(n,m,boxes,range)||whereabouts(ctx,m)!==room)continue;
    const known=n.rel?.has?.(m.id)||m.chatWith===n;
    const name=known?m.name:'another resident';
    const mentioned=known&&words.includes((m.first||name.split(' ')[0]).toLowerCase());
    picked.push({m,name,known,d:dist(p,m.position),rank:mentioned?0:known?1:2});
  }
  const fixtures=room?ctx.furniture?.inPlace?.(room)||[]:[];
  return picked.sort((a,b)=>a.rank-b.rank||a.d-b.d).slice(0,6).map(row=>{
    const clear=f=>A.clearFixture?.(n,row.m,f,boxes)??false;
    return {...row,...observation(ctx,n,row.m,room,fixtures,clear)};
  });
}

export function sightPrompt(rows,relationship){
  const details=rows.map(r=>{
    const label=r.known&&relationship?.(r.m);
    return r.name+' '+r.pose+r.place+(r.place?', '+Math.round(r.d)+'m away':', '+r.relative)+(label?' ('+label+')':'');
  }).join('. ');
  return 'In sight now, relative to you. '+(details||'No other residents visible')+
    '. For directions use only this view. Never invent positions, landmarks or actions. If you cannot see them say so. Earlier sightings may be stale.';
}
