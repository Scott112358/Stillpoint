const {buy}=require('./purchases.cjs');

// The only fixture is the starting situation. No plan, acceptance, follow
// task, meal, reserved chair, inventory, shop staff or funds are injected.
async function setup(t){
  const fixture=await t.read(({scenario,seed})=>{
    const {door}=g.world.interiors.cafe;
    if(scenario==='lunch')g.player.teleport(door.x,door.z+1.2,Math.PI);
    else{
      const [x,,z]=g.world.home.house.F.p(1,0,-3.55);
      g.player.teleport(x,z,Math.PI);
    }
    if(scenario==='groceries')return {};
    const now=g.time.hour;
    const eligible=g.npcs.list.filter(n=>n.role==='townsfolk'&&n.age>=20&&!n.hidden&&!n.inside&&
      !n.override&&!n.noInteract&&!n.onBus&&!n.driving&&!n.carried&&!n.life?.collapsed&&!n.life?.hospital&&
      !n.life?.dead&&!n.life?.today?.sick&&!n.despawned&&!n._hzHold&&
      !['work','school','away','sleep'].includes(n.goalBlock?.kind)&&
      !n.plan?.some(b=>b.e>now&&b.s<now+1&&['work','school','away','sleep'].includes(b.kind)));
    if(!eligible.length)return {unavailable:true};
    const hungry=eligible.filter(n=>n.needs?.hunger>.25);
    const pool=hungry.length?hungry:eligible;
    const n=pool[Math.abs(seed)%pool.length];
    const meet=[-2,2,-3,3].map(dx=>({x:door.x+dx,z:door.z+.9}))
      .find(p=>!g.world.blocked(p.x,p.z,.45)&&!g.world.isIndoors(p.x,p.z,.15));
    if(!meet)return {blocked:door};
    n.metPlayer=true;n.relationshipWithPlayer=35;
    n.setOverride({type:'idle',at:meet,face:0});
    // Waiting in this starting fixture must not count as a commitment.
    // Release only this exact wait when the two actually begin talking.
    const wait=n.override;
    const off=g.bus.on('ui:dialogueOpen',({npc})=>{
      if(npc!==n)return;
      off();
      if(wait?.type==='idle'&&n.override===wait&&wait.at===meet)n.setOverride(null);
    });
    return {id:n.id,name:n.name,first:n.first,meet,eligible:eligible.length,hunger:n.needs?.hunger};
  },{scenario:t.scenario,seed:t.seed});
  t.note('fixture',fixture);
  if(fixture.unavailable)t.defer('No free adult for lunch',fixture);
  t.check(!fixture.blocked,'Room for a friend outside Kettle & Crumb',fixture,'obstructed');
  t.friend=fixture;
  await t.wait(400);
  return (t.scenario==='lunch'?'Café pavement':'Alma kitchen')+
    (fixture.name?', known friend '+fixture.name+' waiting outside the café until greeted (relationship 35)':'');
}
async function exit(t,place){
  const p=await t.read(place=>{
    const {door,bounds}=g.world.interiors[place];
    return {x:door.x,z:door.z+(door.z<bounds.minZ?-1:1)};
  },place);
  await t.nav.walk(p,{label:place+' exit',radius:.55});
  const state=await t.read(()=>({room:g.world.playerIndoors,enabled:g.player.controlsEnabled,sat:!!g.player.sitting}));
  t.check(!state.room&&state.enabled&&!state.sat,'Walk outside and regain control',state,'exit');
}
async function groceries(t){
  await t.step('Leave the kitchen and walk outside',async()=>{
    const start=await t.read(()=>({room:g.world.playerIndoors,action:g.player.promptTarget?.id}));
    t.check(start.room==='home'&&start.action==='home_kitchen','Begin at the kitchen counter',start,'prompt');
    await exit(t,'home');
  });
  await t.step('Buy groceries at Patel’s',async()=>{
    const order=t.seed%2?['bread','apple','milk']:['apple','bread','milk'];
    const item=await buy(t,'cornershop',order);
    t.grocery={id:item.id,count:await t.read(id=>g.player.inventory.count(id),item.id)};
  });
  await t.step('Leave the corner shop',()=>exit(t,'cornershop'));
}
async function lunch(t){
  const open=await t.read(()=>{const E=g.debug.econ.E;return E.supply.isOpen('cafe',E.clock.hour,E.clock.wd)});
  if(!open)t.defer('Café closed or unstaffed at planned lunch time');
  const {invite,share}=require('./outing.cjs');
  await t.step('Meet a friend and invite them in for lunch',()=>invite(t));
  let meal;
  await t.step('Buy two lunches at Kettle & Crumb',async()=>{
    meal=await buy(t,'cafe',['sandwich','cake'],2);
  });
  await share(t,meal);
  await t.step('Walk out of the café',()=>exit(t,'cafe'));
}
async function day(t){
  await groceries(t);
  await lunch(t);
  await t.bus();
  await t.step('Check that the groceries made it home',async()=>{
    const current=await t.read(id=>g.player.inventory.count(id),t.grocery.id);
    t.check(current===t.grocery.count,'Carry the same groceries home',{bought:t.grocery,current},'inventory');
  });
}
module.exports={setup,day,groceries,lunch};
