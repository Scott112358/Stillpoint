'use strict';
const {status,survey,approach,seated,offered}=require('./explore.cjs');
const {buy}=require('./purchases.cjs');

async function setup(t){
  await t.until(()=>!!g.player.seats?.length);
  const venues=await t.read(survey);
  const start=venues.find(v=>v.id==='cafe')?.start;
  t.venue=venues.find(v=>v.id==='bakery');
  if(!start||!t.venue?.start)t.defer('Pavement occupied before setting out',venues);
  t.departure=start;
  await t.read(p=>g.player.teleport(p.x,p.z,Math.PI/2),start);
  await t.wait(480);
  return 'On the pavement outside Kettle & Crumb in rain';
}

function checkTill(){
  const E=g.debug.econ.E,L=E.ledger;
  return {open:E.supply.isOpen('bakery',E.clock.hour,E.clock.wd),shop:!!g.ui.shopOpen,
    wallet:L.bal('player'),total:L.townTotal()+L.outside,grand:L.grand,
    items:g.player.inventory.count('bread'),room:g.world.playerIndoors};
}
function refused(a,b){
  return !a.open&&!b.open&&!b.shop&&a.wallet===b.wallet&&a.items===b.items&&a.total===b.total&&b.total===b.grand;
}
async function returnOutside(t,p){
  await t.nav.walk(p,{radius:.7,label:'Return to the pavement'});
  const v=await t.read(status);
  t.check(v.clear&&!v.seat&&!v.room&&v.enabled&&!v.road,'Back on a clear pavement',v,'egress');
}
async function bakery(t){
  await t.step('Walk along the High Street in rain to Rise Bakery',async()=>{
    await returnOutside(t,t.venue.start);
    const weather=await t.read(()=>g.world.weatherState.rain);
    t.check(weather>0,'Rain throughout the errand',weather,'weather');
  });
  if((await t.read(checkTill)).open){
    await t.step('Buy a loaf or a pastry',()=>buy(t,'bakery',['bread','pastry']));
    const seat=await t.step('Leave the queue and find a free chair',()=>approach(t));
    await t.step('Sit and stand again without landing in the furniture',async()=>{
      const now=await t.read(status);
      if(now.target!==seat.id||!offered(now,'Sit'))t.defer('Focus changed before sitting',now);
      await t.press('e');await t.wait(580);
      const v=await t.read(status);
      t.check(seated(v,seat)&&offered(v,'Stand up'),'Sit on the chosen chair and see Stand up',v,'seat');
      t.note('Seated posture and action',{seat,v});
      await t.press('e');await t.wait(450);
      const feet=await t.read(status);
      t.check(!feet.seat&&feet.room==='bakery'&&feet.clear&&feet.enabled&&
        Math.hypot(feet.x-seat.x,feet.z-seat.z)<2,'Stand clear on the same floor',feet,'egress');
    });
  }else{
    await t.step('Check the closed counter keeps the shopper’s money safe',async()=>{
      const till=await t.read(()=>g.world.interiors.bakery.till);
      await t.nav.walk(till,{radius:.48,label:'Closed bakery counter'});
      await t.nav.face({x:till.x,z:till.z-1});
      await t.wait(250);
      const v=await t.read(status),a=await t.read(checkTill);
      if(a.open)t.defer('Opening time reached during the walk',a);
      t.check(v.room==='bakery'&&v.target==='shop_bakery'&&v.shown.some(([key,label])=>key==='E'&&/^Closed/.test(label)),
        'See Closed at the bakery till',v,'prompt');
      await t.press('e');await t.wait(350);
      const b=await t.read(checkTill);
      if(b.open)t.defer('Opening time reached at the counter',b);
      t.check(refused(a,b),'No sale or purchase menu after hours',{a,b},'receipt');
    });
  }
  await t.step('Walk out through the front door',()=>returnOutside(t,t.venue.start));
  await t.step('Return on foot to Kettle & Crumb',()=>returnOutside(t,t.departure));
}
module.exports={setup,bakery,refused};
