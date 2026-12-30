import { ITEMS } from '../player/needs.js';

// Food for a school day, a shift through lunch or a late turn is put aside at
// home. A shop restocking the cupboard afterwards can't fill an empty lunchbox.
const shift = new Set(['school', 'work', 'rounds']);
const breaks = { l:12.2, d:18.5 };
export function packForShift(S, n, h) {
  const L=n.life, E=S.econ();
  if (!E?.consume || h>18.5 || L.dead || L.collapsed || L.hospital) return;
  const packed=L.packed ||= {};
  for (const key of ['l','d']) {
    const at=breaks[key];
    if (h>at || L.ate?.[key] || packed[key]) continue;
    const lunch=key==='l' && n.plan?.find(b=>b.act==='lunch' && b.s>=11.5 && b.s<15);
    if (lunch && lunch.kind==='eat' && lunch.place!=='park') continue;
    if (key==='d' && n.plan?.some(b=>b.act==='dinner' && b.s>=17)) continue;
    const block=lunch || n.plan?.find(b=>b.s<=at && b.e>at);
    if (!shift.has(block?.kind) && !(lunch && (lunch.place==='park' || lunch.kind==='browse'))) continue;
    // Pack at the last stretch at home before leaving, after breakfast.
    if (block.s>h+1.5 && !n.plan.some(b=>b.s>h && b.s<=h+1.5 && shift.has(b.kind))) continue;
    if (n.plan.some(b=>b.s>h && b.e<at && b.kind==='home')) continue;
    if (E.consume(n.home,{food:1})) packed[key]={drink:E.consume(n.home,{drink:1})};
  }
}

export function eatPacked(food, n, key) {
  const L=n.life, meal=L.packed?.[key];
  if (!meal) return false;
  delete L.packed[key];
  L.ate[key]=true;
  const fill=key==='d' ? .5 : .35;
  food.S.ctx.wellbeing?.meal?.(n,fill,meal.drink);
  n.needs.hunger=Math.max(0,n.needs.hunger-fill-(meal.drink ? .03 : 0));
  L.wentWithout=0;
  food.stats.meals++;
  return true;
}

// Called only by the counter that actually sold the food. A balance, a
// cancelled trip or a plan to visit a café cannot stand in for a receipt.
export function consumedAtCounter(E,n,id,drink) {
  if (E.simulating || !n.life || n.life.dead || n.life.hospital || n.life.collapsed || !n.needs) return;
  if(n.goal?.kind==='checkout' && !E.ctx.lives?.inFastForward?.()) {
    const tray=n.life.counterMeal ||= {place:n.at,h:E.clock.hour,items:[]};
    tray.items.push({id,drink});
    return;
  }
  eatServed(E.ctx,n,id,drink,E.clock.hour);
}

export function finishCounterMeal(ctx,n) {
  const tray=n.life?.counterMeal;
  if(!tray)return;
  delete n.life.counterMeal;
  if(n.life.dead||n.life.hospital||n.life.collapsed||!n.needs)return;
  for(const item of tray.items)eatServed(ctx,n,item.id,item.drink,tray.h);
}

function eatServed(ctx,n,id,drink,h) {
  const fill=(ITEMS[id]?.food || 0)/100;
  ctx.wellbeing?.meal?.(n,fill,drink);
  n.needs.hunger=Math.max(0,n.needs.hunger-fill);
  if (drink || !fill) return;
  const key=h<11.5?'b':h<15?'l':h>=17.5?'d':null;
  if (key) {
    (n.life.ate ||= {})[key]=true;
    if (n.life.served?.hold) delete n.life.served.hold[key];
  }
  n.life.wentWithout=0;
  ctx.bus?.emit('lives:ateOut',{npc:n.id,item:id});
}

export function serveCooked(home,n,meal,place,sv,ate) {
  const S=home.S, key=meal==='sunday' ? 'l' : 'd';
  if (ate[key] && !sv.hold[key]) return;
  const tray=home.st(place).portions?.[meal];
  if (tray && S.hour()<tray.ready) {
    ate[key]=sv.hold[key]=true;
    return;
  }
  if (!tray?.left) {
    if (sv.hold[key]) { ate[key]=false; delete sv.hold[key]; }
    return;
  }
  tray.left--;
  const fill=(key==='l' ? .55 : .5)*tray.scale;
  const drink=S.econ()?.consume?.(place,{drink:1}) || false;
  S.ctx.wellbeing?.meal?.(n,fill,drink);
  n.life.wentWithout=0;
  n.needs.hunger=Math.max(0,n.needs.hunger-fill);
  sv.m[meal]=ate[key]=true;
  delete sv.hold[key];
  home.day.served++;
  if(!S.ff&&tray.recipe)S.ctx.town?.heritage?.served(n,meal,tray);
  if(!S.ff&&tray.cook&&tray.scale===1)S.ctx.town?.memories?.dinner(n,meal,place,tray);
  if(tray.cook&&n.home!==place&&!S.ff&&n.inside&&n.at===place){
    const cook=S.byId.get(tray.cook),visit=S.blockNow(n);
    if(cook?.home===place&&cook.at===place&&cook.inside&&visit?.host===cook.id&&visit.act==='guest'&&
      n.age>=18&&cook.age>=18&&!n.override&&!cook.override&&!cook.life?.hospital&&!cook.life?.collapsed)
      S.ctx.town?.support?.give({id:['meal',S.day(),cook.id,n.id].join('/'),from:cook,to:n,place,
        kind:'food',text:'Made and shared a meal at home.'});
  }
  if (key==='d' && n.home===place) S.food.together(n);
}

// Merrowby's outside reserve receives the price of food bought on a day
// trip or holiday. A child eats on the bill of an adult on that trip.
export function feedAway(S,n,h,ate) {
  const key=h>=8 && h<11 ? 'b' : h>=12.4 && h<15 ? 'l' : h>=18.2 && h<21.5 ? 'd' : null;
  if (!key || ate[key] || eatPacked(S.food,n,key)) return;
  const E=S.econ(), price=key==='d'?12:7;
  const what={b:'breakfast',l:'lunch',d:'dinner'}[key];
  const payers=n.age>=18 ? [n] : (S.homes.get(n.home)||[]).filter(m=>
    m.age>=18 && !m.life.dead && !m.life.hospital && !m.life.collapsed && S.blockNow(m)?.kind==='away');
  ate[key]=true;
  if (E?.pay && !payers.some(m=>E.pay(m.id,'outside',price,what+' out')===price)) {
    n.life.wentWithout=(n.life.wentWithout||0)+1;
    S.food.stats.wentWithout++;
    S.emit('lives:wentWithout',{npc:n.id,meal:what,householdId:n.home});
    S.remember(n,'Couldn’t afford '+what+' while away.',{kind:'money',priority:'low',valence:-.4});
    return;
  }
  const fill=key==='d' ? .5 : key==='l' ? .4 : .3;
  S.ctx.wellbeing?.meal?.(n,fill,true);
  n.needs.hunger=Math.max(0,n.needs.hunger-fill);
  n.life.wentWithout=0;
  S.food.stats.eatOut++;
}

// Bounded to one day. Restore after plan creation, which normally clears
// breakfast, lunch and dinner at midnight. Older saves lack these fields.
export function saveMeals(n) {
  const {ate,packed,served,wentWithout,counterMeal}=n.life;
  return structuredClone({ate,packed,served,wentWithout,counterMeal,visit:n._econVisit});
}
export function restoreMeals(n,data) {
  const L=n.life;
  L.ate={...data?.ate};
  L.packed=structuredClone(data?.packed || {});
  L.counterMeal=structuredClone(data?.counterMeal || null);
  L.served=structuredClone(data?.served || null);
  L.wentWithout=data?.wentWithout || 0;
  n._econVisit=data?.visit || null;
}
