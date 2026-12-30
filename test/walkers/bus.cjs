'use strict';

// Used only for the isolated bus scenario. Full days start in the kitchen.
async function setup(t){
  await t.read(()=>{
    const door=g.world.doorOf('cafe');
    g.player.teleport(door.x,door.z+1,Math.PI);
  });
  await t.wait(350);
  return 'Start outside Kettle & Crumb. Normal traffic, fleet and timetables.';
}

function observe(id){
  const p=g.player,bus=g.life.bus,h=p.riding,b=h?.vehicle;
  const {x,y,z}=p.position;
  const here=g.life.traffic.vehicles.find(v=>bus.canBoard(v)&&v.dwellStop.id===id);
  return {x,z,seconds:g.time.worldSeconds/g.time.timeScale,eta:bus.eta(id),
    status:bus.etaText(id),here:here?.id,waved:bus.waved,paused:g.time.paused,
    prompt:p.promptTarget?.id,actions:p.acts.map(a=>a.key+' '+a.label),
    riding:h?.kind,from:h?.from,to:h?.to,paid:h?.paid,vehicle:b?.id,
    dwell:b?.dwellT>0?b.dwellStop?.id:null,blocked:h?.blockedStop,
    next:b&&bus.nextStop()?.id,enabled:p.controlsEnabled,
    safe:!h&&!g.layout.isOnRoad(x,z)&&!g.world.blocked(x,z,.399)&&
      !g.life.solid.overlaps(x,z,.399)&&!g.world.isIndoors(x,z,y)};
}
// Read both accounts in the same JS turn as the transfer. While Playwright
// clicks the map, the council can also pay wages or collect another payment.
function watchFare(){
  const L=g.debug.econ.E.ledger;
  const read=()=>({player:L.bal('player'),council:L.bal('council'),outside:L.bal('outside'),
    grand:L.townTotal()+L.outside,expected:L.grand,
    fares:L.pnl.get('council')?.get('bus fares')||0,last:L.playerTx.at(-1)});
  const receipt={};
  g.bus.once('life:busDestination',()=>{receipt.before=read()});
  g.bus.once('life:busBoarded',()=>{receipt.after=read()});
  return receipt;
}
function paidOnce({before:a,after:b}){
  return !!a&&!!b&&b.player===a.player-180&&b.council===a.council+180&&
    b.outside===a.outside&&b.fares===a.fares+180&&b.last?.other==='council'&&
    b.last.amount===-1.8&&b.last.reason==='bus fares'&&
    b.grand===a.grand&&b.grand===b.expected&&a.grand===a.expected;
}
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
async function waitForService(t,id,riding){
  // Advance the whole village through short frames. Never dispatch a vehicle,
  // change dwell times or move a passenger. Pixel runs always use normal time.
  const rate=await t.rate(8),start=Date.now(),visits=[];
  let last,first,anchor;
  const read=()=>t.read(observe,id);
  try{
    for(;;){
      const p=await read();first??=p;
      const elapsed=Math.round(p.seconds-first.seconds);
      if(riding?!p.riding:p.here){
        t.note(riding?'Alighted':'Service arrived',{rate,elapsed,realMs:Date.now()-start,visits,position:p});
        return p;
      }
      if(!riding&&p.eta===null)t.defer('No bus taking passengers',p);
      if(riding&&p.dwell&&p.dwell!==visits.at(-1))visits.push(p.dwell);
      if(!anchor||distance(anchor,p)>1)anchor=p;
      const evidence={rate,elapsed,visits,first,last,position:p};
      if(p.blocked&&p.seconds-anchor.seconds>12)t.check(false,'Pavement clear at destination',evidence,'obstructed');
      if(riding&&p.seconds-anchor.seconds>95)t.check(false,'Bus moving between stops',evidence,'stuck');
      if(elapsed>540||Date.now()-start>Math.max(210000,560000/rate))
        t.defer('Service exceeded the journey observation window',evidence);
      t.check(!p.paused,'Clock running during bus journey',evidence,'controls');
      last=p;await t.wait(200);
    }
  }finally{await t.rate(1)}
}
async function bus(t){
  const {from,to,home,fare}=await t.read(()=>{
    const home=g.world.doorOf('home');
    const nearest=p=>g.layout.BUS_STOPS.reduce((a,b)=>
      Math.hypot(a.x-p.x,a.z-p.z)<Math.hypot(b.x-p.x,b.z-p.z)?a:b);
    return {home,from:nearest(g.player.position),to:nearest(home),fare:g.life.bus.fare};
  });
  const read=()=>t.read(observe,from.id);
  t.check(from.id!==to.id,'Different boarding and home stops',{from,to},'route');
  await t.step('Reach '+from.name+' and request the No 7',async()=>{
    const stopId='life_busstop_'+from.id;
    const horizontal=from.road.startsWith('Rx');
    let p;
    for(const along of [-2.85,2.85]){
      const kerb={x:from.x+(horizontal?along:0),z:from.z+(horizontal?0:along)};
      await t.nav.walk(kerb,{radius:.48,label:from.name+' shelter'});
      await t.nav.face(from);await t.wait(170);p=await read();
      if(p.prompt===stopId||p.here&&p.prompt==='life_'+p.here)break;
    }
    t.check(distance(from,p)<3.61&&(p.prompt===stopId||p.here&&p.prompt==='life_'+p.here),
      'Interact with the marked bus stop or its bus',p,'prompt');
    if(p.eta===null)t.defer('No service available',p);
    if(!p.here){
      t.check(p.actions.includes('E Wave the bus down'),'Offer to wave at the bus stop',p,'prompt');
      await t.press('e');await t.wait(150);p=await read();
      t.check(p.waved===from.id||p.here,'Requested service at this stop',p,'outcome');
      t.note('Waiting at shelter',p);
    }
  });
  let vehicle;
  await t.step('Board the No 7 at '+from.name,async()=>{
    await waitForService(t,from.id,false);
    await t.wait(200);
    const p=await read();vehicle=p.here;
    t.check(vehicle&&['life_busstop_'+from.id,'life_'+vehicle].includes(p.prompt)&&
      p.actions.some(s=>/^E Get on the (relief )?bus$/.test(s)),'Board the bus stopped here',p,'prompt');
    await t.press('e');
    await t.until(()=>g.ui.pickOpen&&!!document.querySelector('.mp-scrim.on .mp-sub'));
    const picked=await read();
    t.check(picked.vehicle===vehicle&&picked.from===from.id&&!picked.to,'Inside the selected bus before payment',picked,'boarding');
  });
  await t.step('Choose '+to.name+' and verify the fare',async()=>{
    const picker=t.page.locator('.mp-scrim.on');
    const text=await picker.locator('.mp-sub').innerText();
    t.check(fare===1.8&&text.includes('£'+fare.toFixed(2)),'Displayed single fare £1.80',text,'price');
    const row=picker.locator('.sp-mapitem').filter({hasText:to.name});
    t.check(await row.count()===1,'One destination named '+to.name,await picker.innerText(),'prompt');
    const cash=await t.read(()=>g.debug.econ.E.ledger.bal('player'));
    if(cash<180)t.defer('Insufficient cash to verify paid ride',cash);
    const handle=await t.page.evaluateHandle(watchFare);
    let receipt;
    try{
      await row.click();await t.wait(150);
      receipt=await handle.jsonValue();
    }finally{await handle.dispose()}
    const p=await read(),{before,after}=receipt;
    t.check(before&&after,'Destination and boarding events around fare',receipt,'boarding');
    t.note('Fare in pence',{before,after});
    t.check(p.vehicle===vehicle&&p.to===to.id&&p.paid&&!await t.read(()=>g.ui.pickOpen),
      'Selected stop and paid ticket on the same bus',p,'boarding');
    t.check(paidOnce(receipt),'One £1.80 council receipt and balanced ledger',receipt,'money');
  });
  await t.step('Ride to '+to.name+' and step clear of the bus',async()=>{
    const p=await waitForService(t,to.id,true);
    t.check(distance(p,to)<8.1&&p.enabled&&p.safe&&p.here===vehicle,
      'Safe pavement at the chosen stop next to the same bus',{p,to,vehicle},'landing');
  });
  await t.step('Walk home to the front door',async()=>{
    await t.nav.walk(home,{radius:.75,label:'Alma Terrace front door'});
    const p=await read();
    t.check(!p.riding&&p.enabled&&distance(home,p)<.8&&p.safe,'On foot outside home',{home,p},'landing');
  });
}
module.exports={bus,setup,watchFare,paidOnce};
