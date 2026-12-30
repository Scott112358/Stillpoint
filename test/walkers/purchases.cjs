// Pick from the current menu, then check both sides of each transaction while
// the real shop modal holds the village still. Prices and balances in pence.
function choose(lines, preference, qty, money) {
  return preference.map(id=>lines.find(i=>i.id===id))
    .find(i=>i&&!i.soldOut&&i.stock>=qty&&i.price>0&&i.price*qty<=money);
}
function matches(a,b,price) {
  return b.wallet===a.wallet-price&&b.till===a.till+price&&b.stock===a.stock-1&&
    b.count===a.count+1&&b.total===a.total&&b.total===b.expected;
}
async function buy(t,place,options,qty=1) {
  const service=await t.read(id=>{
    const E=g.debug.econ.E;
    return {place:id,open:E.supply.isOpen(id,E.clock.hour,E.clock.wd),hour:E.clock.hour};
  },place);
  if(!service.open)t.defer('No service at '+place,service);
  const point=await t.read(id=>{
    const it=g.world.interiors[id],{x,z}=it.till;
    const q=it.spots.find(s=>s.tag==='queue'&&Math.hypot(s.x-x,s.z-z)<.05);
    return {x,z,front:{x:x+Math.sin(q.rotY),z:z+Math.cos(q.rotY)}};
  },place);
  const target='shop_'+place;
  await t.nav.walk(point,{radius:.46,label:place+' queue'});
  await t.nav.face(point.front);
  const prompt=()=>t.read(()=>({target:g.player.promptTarget?.id,labels:g.player.acts.map(a=>a.label),inside:g.world.playerIndoors}));
  let row=await prompt();
  t.check(row.target===target&&row.inside===place,'Service at '+place,row,'counter');
  if(/ring the bell/i.test(row.labels[0])){
    await t.press('e');
    await t.until(()=>g.player.acts.some(a=>a.label.startsWith('Buy something')),null,5000)
      .catch(e=>{if(e.code!=='timeout')throw e});
    row=await prompt();
  }
  if(/closed|no one|coming to the till/i.test(row.labels[0]))t.defer('No service at '+place,row);
  t.check(row.target===target&&/^Buy something/.test(row.labels[0]),'E offers a purchase',row,'prompt');
  await t.press('e');
  await t.until(()=>g.ui.shopOpen&&!!document.querySelector('.sh-item'));
  const menu=await t.read(place=>({
    money:Math.round(g.econ.account('player').balance*100),
    lines:g.econ.shopItems(place).map(i=>({id:i.id,name:i.name,stock:g.econ.stock(place,i.id),
      soldOut:i.soldOut,price:Math.round(i.price*100)}))
  }),place);
  const item=choose(menu.lines,options,qty,menu.money);
  if(!item)t.defer('No affordable stock for this errand',{place,qty,options,...menu});
  const snapshot=()=>t.read(({place,id})=>{
    const L=g.debug.econ.E.ledger;
    return {wallet:L.bal('player'),till:L.bal(place),stock:g.econ.stock(place,id),
      count:g.player.inventory.count(id),total:L.townTotal()+L.outside,expected:L.grand};
  },{place,id:item.id});
  for(let i=0;i<qty;i++){
    const before=await snapshot();
    const button=t.page.locator('.sh-item').filter({has:t.page.getByText(item.name,{exact:true})}).locator('.sh-buy');
    t.check(await button.count()===1,'One shop row for '+item.name,await button.count(),'stock');
    const label=await button.innerText(),shown=Number(label.match(/£([\d.]+)/)?.[1]);
    t.check(Math.round(shown*100)===item.price&&await button.isEnabled(),'Offer at '+item.price+'p',label,'price');
    await button.click();
    await t.wait(120);
    const after=await snapshot();
    t.note('purchase',{place,item,before,after});
    t.check(matches(before,after,item.price),'One item, exact payment to merchant, fixed total',
      {before,after,item},'receipt');
  }
  await t.press('Escape');
  await t.until(()=>!g.ui.shopOpen&&g.player.controlsEnabled);
  return item;
}
module.exports={choose,matches,buy};
