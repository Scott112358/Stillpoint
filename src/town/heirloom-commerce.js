import { GOODS } from './heirloom-goods.js';
import { hash } from './util.js';
import { Household } from './heirloom-effects.js';
import { Shopping } from './heirloom-shopping.js';

const outlets=['market','hospiceshop','lifeboatshop'];
const blocked=msg=>({ok:false,msg});
const verb={buy:'Bought',sell:'Sold',donate:'Donated',repair:'Repaired'};
const actorId=a=>a==='player'?a:a?.id;

function amount(item,action,place){
  const guide=GOODS[item.kind].price, value=guide*(.3+.007*item.condition);
  // A dealer's bid always fits inside the cheapest retail price.
  if(action==='sell'){
    const offer=GOODS[item.kind].category==='Keepsakes'?.8:.5;
    return Math.max(.25,Math.min(Math.round(value*.85)-.25,Math.floor(value*offer*4)/4));
  }
  if(action==='repair')return Math.max(1,Math.ceil(guide*(100-item.condition)*.007));
  if(action==='donate')return 0;
  return Math.max(1,Math.round(value*(place==='market'?1:.85)));
}

function local(O,a,place){
  const {ctx}=O, w=ctx.world, p=a==='player'?ctx.player:a, pos=p?.position;
  if(!pos||w?.isIndoors?.(pos.x,pos.z,pos.y)!==place)return false;
  const room=w.interiors?.[place], spot=place==='market'?
    room?.spots?.find(s=>s.kind==='stand'&&s.trade==='junk'):room?.till;
  if(a!=='player')return !!(a.inside&&a.at===place&&a.settled&&!a.hidden&&!a.nav?.gaveUp&&
    spot&&Math.hypot(pos.x-spot.x,pos.z-spot.z)<=3);
  return w.playerIndoors===place&&spot&&Math.hypot(pos.x-spot.x,pos.z-spot.z)<=3;
}

export class Commerce {
  constructor(O){
    this.O=O;
    this.house=new Household(O);
    this.trips=new Shopping(this);
    this.offers=new WeakMap();
  }
  load(data){
    this.offers=new WeakMap();
    this.house.load(data?.house);
    this.trips.load(data?.trips);
  }
  serialize(){return {house:this.house.serialize(),trips:this.trips.serialize()};}
  seed(){
    if(outlets.some(p=>this.O.list(p).length))return;
    const common=['vacuum','washer','scarf','teddy','recipebook','toolbox','binoculars','quilt','teapot','album',
      'apron','jigsaw','novel','brush','drivers','cards','baking','trainset','jumper','flask','deckchair','mug'];
    for(const [i,kind] of Object.keys(GOODS).entries()){
      const g=GOODS[kind];
      if(g.marketOnly)continue;
      const venues=common.includes(kind)?outlets:[g.category==='Keepsakes'||g.price>=15?'market':outlets[1+i%2]];
      for(const place of venues){
        const condition=52+hash(kind+place)%45;
        this.O.create({kind,owner:place,place,condition});
      }
    }
  }
  tick(all){if(this.O.live())this.trips.tick(all);}
  stock(place){return outlets.includes(place)?this.O.list(place).filter(i=>i.place===place):[];}
  price(item,place,action='buy'){return amount(item,action,place);}
  bid(n,id){
    const offer=this.quote(n,'market',id,'sell');
    if(offer.refused)this.O.remember(n,id,'refused',offer.msg);
    return offer;
  }
  canUse(a,id,target){return this.house.use(a,id,target,false);}
  use(a,id,target){return this.house.use(a,id,target,true);}
  quote(a,place,itemId,action){
    const {O}=this, {ctx}=O, E=ctx.econ, who=actorId(a), item=O.get(itemId);
    if(!outlets.includes(place)||!Object.hasOwn(verb,action)||!item)return blocked('That offer is no longer available.');
    const buying=action==='buy', selling=action==='sell';
    if(a!=='player'&&(!a||who==='player'||a.age<18||O.U.npc(who)!==a||!this.trips.available(a)))
      return blocked('The shopper is unavailable.');
    if(!local(O,a,place))return blocked('Come to the counter in person.');
    if(a==='player'&&place!=='market'&&ctx.ui?.tillAt?.(place)?.ready()===false)
      return blocked('Please wait at a staffed till.');
    if(E?.ceased?.(place)||ctx.npcs?.fireClosed?.(place)||ctx.town?.society?.isClosed?.(place)||!E?.isOpen?.(place))
      return blocked('This shop is closed.');
    const staff=ctx.staffing?.present?.(place)?.find(s=>s.id!==who&&!s.life?.dead&&!s.despawned);
    if(!staff)return blocked('Please wait for someone to staff the counter.');
    if(selling&&place!=='market')return blocked('The antiques stall buys pieces for cash.');
    if(action==='donate'&&place==='market')return blocked('Take donations to a charity shop.');
    if(!O.owns(item,buying?place:a)||item.place!==(buying?place:'carried'))
      return blocked(buying?'That piece is no longer here.':'Bring this piece to the counter.');
    if(item.equipped)return blocked('Take it off at home first.');
    if(!buying&&action!=='repair'&&O.locked(item))return blocked('This keepsake is protected.');
    if(action==='repair'&&item.condition>=100)return blocked('Already in perfect condition.');
    if(buying&&!O.fits(who,'carried',item))return blocked('No room. A bulky piece needs the trolley to itself.');
    const price=amount(item,action,place);
    const cash=E.account(who), shop=E.account(place);
    if(!cash?.kind||!shop?.kind)return blocked('An account is unavailable.');
    if(selling?shop.balance<price:cash.balance<price)
      return blocked(selling?'The dealer cannot afford it.':'There is not enough money.');
    if(a!=='player'&&!buying&&O.preference(a,item)!==action){
      if(selling&&O.value(item,a)>=32)return {ok:false,price,refused:true,
        msg:'I turned down £'+price+' for my '+GOODS[item.kind].name.toLowerCase()+'. It means too much to me.'};
      return blocked('The owner wants to keep it.');
    }
    if(a!=='player'&&price>0&&!selling&&(cash.balance-price<65||price>cash.balance*.2))
      return blocked('Keeping enough for bills.');
    const offer=Object.freeze({ok:true,msg:GOODS[item.kind].name,place,itemId,action,price});
    this.offers.set(offer,{a,item,staff,revision:item.revision,condition:item.condition,now:O.U.now()});
    return offer;
  }
  commit(offer){
    const proof=this.offers.get(offer), stale=blocked('This offer has changed. Please check again.');
    if(!proof||this.busy)return stale;
    this.offers.delete(offer);
    const {O}=this, {a,item,staff,condition,revision,now}=proof;
    const {place,itemId,action,price}=offer, who=actorId(a), E=O.ctx.econ;
    if(O.U.now()<now||O.U.now()-now>600||item!==O.get(itemId)||item.condition!==condition||item.revision!==revision)return stale;
    const fresh=this.quote(a,place,itemId,action);
    if(!fresh.ok)return fresh;
    if(fresh.price!==price||this.offers.get(fresh).staff!==staff)return stale;
    const buying=action==='buy', selling=action==='sell';
    const [from,to]=selling?[place,who]:[who,place];
    const name=GOODS[item.kind].name, msg=verb[action]+' · '+name;
    this.busy=true;
    try{
      if(price&&E.pay(from,to,price,'Second-hand · '+msg)!==price)return blocked('Payment refused.');
      if(action==='repair'){
        item.condition=100;
        item.revision++;
        O.note(item,'repair','Restored at '+E.account(place).name+' for £'+price+'.');
        O.touch(item,who,'repair',5);
      } else {
        const moved=O.move(item,buying?who:place,{kind:verb[action].toLowerCase(),place:buying?'carried':place,text:msg,price});
        if(!moved){
          if(price)E.pay(to,from,price,'Reversed · '+msg);
          return stale;
        }
      }
      return {ok:true,msg,itemId,price};
    }finally{this.busy=false;}
  }
}
