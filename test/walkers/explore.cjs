'use strict';
// Read the actual furniture, separately from whether it offers an action.
// Otherwise a missing prompt would also remove a chair from the test.
function survey(place){
  const {world,player,npcs,layout,life}=g,E=g.debug.econ.E;
  const open=id=>E.supply.shop(id)?E.supply.isOpen(id,E.clock.hour,E.clock.wd):
    !g.town?.society?.isClosed(id)&&g.lives?.service?.(id)?.open!==false;
  const crowd=npcs.list.filter(n=>n.position&&!n.despawned&&!n.life?.dead);
  const seats=player.seats.flatMap((s,i)=>{
    if(!s.place||(place&&s.place!==place)||world.isIndoors(s.x,s.z,s.y)!==s.place)return [];
    const near=q=>q&&Math.abs(q.x-s.x)<.45&&Math.abs(q.z-s.z)<.45;
    const claimant=crowd.find(n=>near(n.spot||n.bench)||
      (!n.hidden&&['sit','sitGround'].includes(n.animMode)&&near(n.position)));
    const {x,y,z,place:venue,kind,rotY}=s;
    return [{id:'player_bench_'+i,x,y,z,venue,kind,rotY,claimed:claimant?.id}];
  });
  const {x,y,z}=player.position;
  if(place)return {seats,open:open(place),x,y,z};
  const venues=[];
  for(const {id,name,type,door,center} of world.enterables){
    if(!['cafe','pub','library','church','takeaway','bakery'].includes(type))continue;
    const chairs=seats.filter(s=>s.venue===id);
    if(!chairs.length)continue;
    const dx=door.x-center.x,dz=door.z-center.z;
    const ax=Math.abs(dx)>Math.abs(dz)?Math.sign(dx):0,az=ax?0:Math.sign(dz);
    let start;
    for(const distance of [3,2.5,2,1.5]){
      const x=door.x+distance*ax,z=door.z+distance*az;
      if(!world.isIndoors(x,z,world.groundHeight(x,z))&&!layout.isOnRoad(x,z)&&
        !world.blocked(x,z,.47)&&!life.solid.overlaps(x,z,.47)&&
        !crowd.some(n=>!n.hidden&&Math.hypot(n.position.x-x,n.position.z-z)<.9)){
        start={x,z};break;
      }
    }
    venues.push({id,name,door,start,open:open(id),count:chairs.length,free:chairs.filter(s=>!s.claimed).length});
  }
  return venues;
}
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
function choose(venues,seed){
  const ready=venues.filter(v=>v.open&&v.start&&v.free).sort((a,b)=>a.id.localeCompare(b.id));
  if(ready.length)return ready[Math.abs(seed)%ready.length];
}
function shortlist(view,seed){
  const near=view.seats.filter(s=>!s.claimed&&Math.abs(s.y-view.y)<1.2)
    .sort((a,b)=>distance(a,view)-distance(b,view)).slice(0,4);
  if(!near.length)return [];
  const offset=Math.floor(Math.abs(seed)/7)%near.length;
  return near.slice(offset).concat(near.slice(0,offset));
}
async function setup(t){
  await t.until(()=>!!g.player.seats?.length);
  const venues=await t.read(survey);
  t.note('Public seating and exterior starts',venues);
  const venue=t.venue=choose(venues,t.seed);
  if(!venue)t.defer('No open venue with a free seat and clear exterior start',venues);
  await t.read(({x,z})=>{g.player.teleport(x,z,0)},venue.start);
  await t.wait(580);
  return 'On foot outside '+venue.name+', looking for a seat';
}
function status(){
  const p=g.player,{x,y,z}=p.position;
  const point=g.world.collide(x,z,.4,undefined,y);
  const shown=Array.from(document.querySelectorAll('.sp-prompt.on .sp-act')).filter(row=>{
    const r=row.getBoundingClientRect();
    return row.checkVisibility({opacityProperty:true,visibilityProperty:true})&&
      r.left>=0&&r.top>=0&&r.right<=innerWidth&&r.bottom<=innerHeight;
  }).map(row=>[row.querySelector('kbd')?.textContent,row.querySelector('span')?.textContent]);
  return {x,y,z,room:g.world.isIndoors(x,z,y),clear:Math.hypot(point.x-x,point.z-z)<.001,
    road:g.layout.isOnRoad(x,z),enabled:p.controlsEnabled&&!g.ui.modalOpen,
    state:p.state,rotY:p.rotY,seat:p.sitting?'player_bench_'+p.seats.indexOf(p.sitting):null,
    target:p.promptTarget?.id,npc:p.promptTarget?.npc?.id,actions:p.acts.map(a=>[a.key,a.label]),shown};
}
function offered(view,label){
  return [view.actions,view.shown].every(rows=>rows.some(([k,l])=>k==='E'&&l===label));
}
function seated(view,s){
  return view.seat===s.id&&view.state==='sit'&&view.room===s.venue&&distance(view,s)<.1&&
    Math.abs(view.y-s.y)<1&&Math.cos(view.rotY-s.rotY)>.99;
}
async function approach(t){
  const {id}=t.venue;
  for(let attempt=0;attempt<3;attempt++){
    const live=await t.read(survey,id),options=shortlist(live,t.seed);
    t.note('Nearby free seats',options);
    if(!live.open)t.defer('Venue closed during visit',{id});
    if(!options.length)t.defer('No free seats on this floor',{id,count:live.seats.length});
    const s=options[0];
    try{
      await t.nav.walk(s,{radius:1.06,label:'Approach '+s.kind});
      await t.nav.face(s);
      await t.wait(290);
      let view=await t.read(status);
      // A counter or another chair can win focus at the edge of reach.
      if(view.target!==s.id&&distance(view,s)>.81){
        await t.nav.walk(s,{radius:.81,label:'Step closer to '+s.kind});
        await t.nav.face(s);
        await t.wait(290);
        view=await t.read(status);
      }
      const now=await t.read(survey,id),chair=now.seats.find(q=>q.id===s.id);
      if(!now.open)t.defer('Venue closed on arrival',{id});
      t.check(chair,'Chair still present on arrival',s,'seat');
      if(chair.claimed){
        t.note('Resident claimed chair on approach',chair);
        continue;
      }
      if(view.npc){
        t.note('Wait for another customer',view);await t.wait(800);view=await t.read(status);
        if(view.npc)t.defer('Resident in front of chair',{s,view});
      }
      if(distance(view,s)>1.15)t.defer('Could not settle in range',{s,view});
      t.check(view.room===id&&view.clear&&view.enabled,'Reach chair inside venue',{s,view},'movement');
      t.check(view.target===s.id&&offered(view,'Sit'),'E Sit on selected chair',{s,view},'prompt');
      t.note('Ready to sit',{s,view});
      return s;
    }catch(e){
      if(!['obstructed','stuck'].includes(e.code))throw e;
      const now=await t.read(survey,id);
      if(!now.open)t.defer('Closed venue',e.actual);
      if(!now.seats.find(q=>q.id===s.id)?.claimed)throw e;
      t.note('Replan around new claim',{id:s.id,reason:e.message});
    }
  }
  t.defer('Repeated changes of seat occupancy',{id});
}
async function explore(t){
  const {name,id,start}=t.venue;
  const outside=async()=>{
    const v=await t.read(status);
    t.check(!v.room&&!v.road&&v.clear&&v.enabled&&!v.seat&&distance(start,v)<.8,
      'Standing clear outside '+name,v,'movement');
  };
  const seat=await t.step('Walk into '+name+' and find a free seat',async()=>{
    await outside();
    return approach(t);
  });
  await t.step('Sit on the selected '+seat.kind+' and check facing',async()=>{
    // A rendered screenshot between steps can take long enough for a
    // resident to move into focus. Never press E on a different action.
    const before=await t.read(status);
    if(before.target!==seat.id||!offered(before,'Sit')){
      const now=await t.read(survey,id);
      if(!now.open||before.npc||now.seats.some(s=>s.id===seat.id&&s.claimed))
        t.defer('Chair became unavailable before sitting',{seat,before});
      t.check(false,'Sit prompt stable until E',{seat,before},'prompt');
    }
    await t.press('e');await t.wait(550);
    const v=await t.read(status),live=await t.read(survey,id);
    const claimant=live.seats.find(s=>s.id===seat.id)?.claimed;
    if(!v.seat&&claimant)t.defer('Chair claimed as E was pressed',{v,claimant});
    t.note('Seated posture and action',{seat,v,claimant});
    t.check(seated(v,seat)&&!claimant,'Sit alone on the chosen seat facing its direction',{seat,v,claimant},'seat');
    t.check(offered(v,'Stand up'),'E Stand up visible while seated',v,'prompt');
  });
  await t.step('Stand clear of furniture',async()=>{
    await t.press('e');await t.wait(440);
    const v=await t.read(status);
    t.check(!v.seat&&v.state!=='sit'&&v.clear&&v.room===id&&v.enabled&&distance(v,seat)<2,
      'Stand beside seat with movement available',{seat,v},'egress');
  });
  await t.step('Walk back outside '+name,async()=>{
    await t.nav.walk(start,{radius:.64,label:'Return to street'});
    await outside();
  });
}
module.exports={setup,explore,shortlist,choose,offered,seated,survey,status,approach};
