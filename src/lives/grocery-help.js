// When nobody can get to a shop, a nearby relative or friend can offer a
// share of their own groceries. Both households have to be in for the visit.
export function present(S,n,home) {
  if (!n?.life || n.life.dead || n.life.hospital || n.life.collapsed ||
    n.departed || n.despawned || S.ctx.justice?.isHeld?.(n.id)) return false;
  const b=S.blockNow(n);
  return b?.place===home && ['home','visit'].includes(b.kind) &&
    (S.ff || n.inside && n.at===home && !n.onBus && !n.driving && !n.override && !n.carried);
}

function willing(S,who,host,kin) {
  const aff=who.rel?.get(host.id)?.aff || 0;
  if (aff<0 || (host.rel?.get(who.id)?.aff || 0)<0) return false;
  const close=kin.has(who.id);
  if (!close && aff<12 && !host.friends?.some(m=>m.id===who.id)) return false;
  const kind=who.traits?.some(k=>k==='kind'||k==='generous');
  const bias=S.ctx.town?.support?.bias(who,host,'groceries')||0;
  const chance=(close ? .65 : .35)+(kind ? .2 : 0)+aff/200+Math.max(0,bias)/100;
  return S.hash(who.id+':groceries:'+host.id+':'+S.day())%100<chance*100;
}

// One urgent shortage per household. A resident has to be at home to see it.
function shortage(S,n){
  const P=S.ctx.town.agency.persistence,k=S.home.st(n.home),id='groceries/'+S.day();
  if(S.ff||S.ctx.catchingUp||n.onPhone||n.talkingToPlayer||n.chatWith||
    S.ctx.phones?.people?.asleep?.(n.id)||k.requestDay===S.day())return false;
  const household=S.homes.get(n.home);
  if(!household?.includes(n)||household.some(m=>m.life?.foodRequest&&P.pending(m,m.life.foodRequest)))return false;
  const care=n.life.today.caring||n.life.today.youngCare;
  P.setback(n,{domain:'groceries',id,goal:'Get enough food in for the household',importance:5,code:'shortage',
    reason:care?'I can’t leave someone in my care to go shopping.':
      n.life.today.sick?'I’m too ill for a shopping trip.':'There wasn’t enough food at home and the shopping fell through.',
    next:S.now()+600,until:S.now()+86400,data:{home:n.home}});
  if(!P.pending(n,id))return false;
  k.requestDay=S.day();
  n.life.foodRequest=id;
  return true;
}

export function askForGroceries(S,home,members,h,asked) {
  const E=S.econ(), stock=E?.pantry?.(home);
  if (!stock || stock.food>=members.length || h<8 || h>19) return false;
  const log=S.home.st(home);
  if (log.helpDay===S.day()) return false;
  const hosts=members.filter(n=>n.home===home&&n.age>=18 && (!asked||asked.host===n) && present(S,n,home));
  if (!hosts.length || !asked?.needId&&!members.some(n=>n.life.today.sick || n.life.today.caring ||
      n.life.today.youngCare || n.life.wentWithout>0)) return false;
  if(!asked&&S.ctx.town?.agency?.persistence)return hosts.some(host=>shortage(S,host));
  const door=S.door(home);
  if (!door) return false;
  for (const host of hosts) {
    const k=host.kin || {};
    const kin=new Set([k.partner,...['parents','siblings','children','grandparents','grandchildren'].flatMap(key=>k[key]||[])]);
    for (const n of asked?[asked.donor]:S.list) {
      const t=n.life.today;
      if (n.home===home || n.age<18 || n.life.health<.55 || n.life.ill || n.life.foodDrop ||
        t.sick || t.caring || t.youngCare || t.patient || t.holiday || t.dayTrip || t.hosting ||
        n.life.collecting || n.needs.hunger>.6 || n.needs.energy<.2 ||
        !asked?.needId&&!willing(S,n,host,kin) || !present(S,n,n.home)) continue;
      const block=S.blockNow(n);
      if (block.escort || block.act && !['home','relax','chores'].includes(block.act) ||
          block.amb||block.nudged||block.errand||n._promise||n.tableRun||
          S.ctx.commitments?.active?.(n)||S.ctx.phones?.plans?.openFor?.(n.id)?.length) continue;
      const donor=S.home.st(n.home);
      if (donor.gaveDay===S.day()) continue;
      const q=E.pantry(n.home), count=S.homes.get(n.home)?.length || 1;
      const qty=Math.floor(Math.min((q?.food||0)-count*3,members.length*2));
      if (qty<1) continue;
      const start=S.door(n.home);
      if (!start) continue;
      const distance=Math.hypot(start.x-door.x,start.z-door.z);
      if (distance>220) continue;
      // Nearby front doors may face different streets. Budget for the
      // actual footpath plus the knock, indoor routine and next life tick.
      const path=S.ctx.layout?.findPath?.(start.x,start.z,door.x,door.z)||[];
      let length=0,point=start;
      for(const next of [...path,door]){
        length+=Math.hypot(next.x-point.x,next.z-point.z);point=next;
      }
      const walk=Math.max(distance*1.45,length*1.2)*(S.ctx.time.timeScale||20)/3600/(n.walkSpeed||1.2);
      const end=h+.5+walk;
      if (end>block.e || end>S.blockNow(host).e || S.now()+(end-h)*3600>asked?.until ||
        S.ctx.town?.society?.reserved?.(n.id,h,end) ||
        n.life.acts?.some(a=>a.s<end && a.e>h && (a.cook || a.eat || /sleep|bath|shower|using the loo/.test(a.act))) ||
        t.pickup?.some(p=>p.s-.45<end && p.s+1.5>h)) continue;
      if (!E.consume(n.home,{food:qty})) continue;
      n.life.foodDrop={home,who:host.id,qty,until:S.now()+(end-h)*3600};
      if(asked?.needId)n.life.foodDrop.needId=asked.needId;
      else if(asked)n.life.foodDrop.request=asked.id;
      donor.gaveDay=log.helpDay=S.day();
      S.replan(n,h,end,'visit',home,{act:'bringing groceries',host:host.id,arrive:h+walk,text:'bringing groceries to '+host.first});
      S.text(n,host,'I’ve enough here. I’ll bring some groceries round.',{kind:'family'});
      S.log('help',n.name+' set off with groceries for '+host.name,{npc:n.id,hh:home});
      return true;
    }
  }
  return false;
}

export function deliverGroceries(S,n) {
  const L=n.life, bag=L.foodDrop;
  if (!bag) return;
  if((bag.request||bag.needId)&&(S.ff||S.ctx.catchingUp||S.ctx.time.paused||S.ctx.time.hold))return;
  const E=S.econ(), host=S.byId.get(bag.who);
  const P=S.ctx.town?.agency?.persistence;
  const row=bag.request&&host&&P?.pending(host,bag.request);
  const support=S.ctx.town?.support;
  const offer=bag.needId&&support?.needs(n).find(x=>x.id===bag.needId&&x.person===bag.who&&x.state==='started');
  const active=bag.until>S.now() && S.blockNow(n)?.act==='bringing groceries'&&
    (!bag.needId||offer?.until>S.now()&&host?.life?.today?.invite===bag.needId)&&
    (!bag.request||row?.data.to===n.id&&row.data.stage==='delivery'&&row.until>S.now());
  if (!active || !host || host.home!==bag.home) {
    if(bag.needId&&host?.life?.today?.invite===bag.needId)delete host.life.today.invite;
    if(offer)support.close(n,offer.id,'missed','I couldn’t make the delivery.');
    // The visit fell through. The food stays with its owner on the way back.
    if (present(S,n,n.home) || S.blockNow(n)?.kind==='sleep' && (S.ff || n.at===n.home && n.inside)) {
      const pantry=E.pantry(n.home);
      if (pantry) { pantry.food+=bag.qty; delete L.foodDrop; }
    }
    return;
  }
  if (!present(S,n,bag.home) || !present(S,host,bag.home)) return;
  const pantry=E.pantry(bag.home);
  if (!pantry) return;
  const members=S.homes.get(bag.home)?.length;
  if((row||offer)&&pantry.food>=members)return;
  pantry.food+=bag.qty;
  delete L.foodDrop;
  if(offer)delete host.life.today.invite;
  if(row){
    const receipt='A visitor brought '+bag.qty+(bag.qty===1?' portion':' portions')+' of food to my door.';
    if(pantry.food<members){
      P.setback(host,{domain:'groceries',id:row.id,goal:row.goal,code:'shortage',importance:5,
        reason:receipt+' We’re still short.',until:row.until,data:{home:bag.home}});
    }else{
      delete host.life.foodRequest;
      P.resolve(host,bag.request,receipt);
    }
  }
  const neighbours=S.ctx.town?.society?.neighbours;
  if(!S.ff)support?.give({id:'delivery/'+S.day()+'/'+n.id+'/'+host.id,needId:bag.needId,
    from:n,to:host,kind:'groceries',place:bag.home,
    text:'Brought '+bag.qty+(bag.qty===1?' portion':' portions')+' of food round.'});
  if (neighbours?.received) neighbours.received(host,n.id,bag.qty);
  else S.remember(host,n.first+' brought us groceries.',{kind:'family',about:[n.id],valence:.6});
  S.remember(n,'I took groceries to '+host.first+' when they were running low.',{kind:'family',about:[host.id],valence:.5});
  S.log('help',n.name+' brought '+bag.qty+' portions of food to '+host.name,{npc:n.id,hh:bag.home});
}
