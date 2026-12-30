import { hash, DAY } from './util.js';
import { isFree } from '../lives/ambitions-plan.js';
import { GOODS } from './heirloom-goods.js';

const charities=['hospiceshop','lifeboatshop'];
const shops=['market',...charities];
const tripName='second-hand shopping';
const interests={reading:'read',baking:'cook',birds:'watch',knitting:'mend',gaming:'play',stories:'read'};
const matches=(n,f)=>n.life?.hobbies?.some(h=>interests[h]===f);
const priority=['sell','donate','repair'];

export class Shopping {
  constructor(C){this.C=C;this.O=C.O;}
  load(data){this.visits=new Map(data||[]);}
  serialize(){return [...this.visits];}
  available(n,until=this.O.U.hour()+.01){
    const O=this.O, {ctx,U}=O, h=U.hour();
    if(!O.live()||n.role!=='townsfolk'||U.npc(n.id)!==n||!n.home||n.despawned||n.departed||
      n.life?.dead||n.life?.collapsed||n.override||n.onPhone||n.carried||n.driving||n.onBus||
      n.chatWith||n.talkingToPlayer||n.tableRun||n.needs?.energy<.22||n.needs?.hunger>.7||
      U.asleep(n)||U.busy(n,h,until)||ctx.justice?.isHeld?.(n.id)||ctx.town?.society?.reserved?.(n.id,h,until)||
      ctx.town?.gatherings?.free?.(n.id,h,until)===false)return false;
    if(n.life?.acts?.some(b=>b.e>h&&b.s<until&&!b.leisure))return false;
    return !n.plan?.some(b=>b.e>h&&b.s<until&&b.act!==tripName&&!isFree(b));
  }
  // A visit can be planned from home. No browsing, reservations or purchases until arrival.
  plan(n,items,home=true){
    const {O,C}=this, {ctx,U}=O, day=U.day(), h=U.hour(), key=n.id+'/'+day;
    const offer=items.filter(i=>home||i.place==='carried').map(i=>({i,action:O.preference(n,i)}))
      .find(t=>priority.includes(t.action));
    const appraisal=home&&!offer&&hash(key+'/bid')%14===0&&items.find(i=>!O.locked(i)&&!i.bequest&&
      GOODS[i.kind].category==='Keepsakes'&&O.value(i,n)>=32);
    const action=offer?.action||(appraisal?'appraise':'buy'), item=offer?.i||appraisal;
    const b=U.blockAt(n,h),browsing=b?.kind==='browse'&&b.place==='@highstreet';
    if(action==='buy'&&(items.length>=3||hash(key+'/shop')%100>=(browsing?33:12)||U.balance(n.id)<66))return;
    if(item&&!O.fits(n,'carried',item))return;
    const choices=action==='sell'||action==='appraise'?['market']:action==='donate'?charities:shops;
    const open=choices.filter(p=>ctx.econ?.isOpen?.(p)&&!ctx.econ.ceased?.(p)&&!ctx.npcs.fireClosed?.(p));
    if(!open.length)return;
    // Allow a door crossing and a ten-minute attendance sample after the
    // walk. No purchase, stock knowledge or reservation until they get there.
    const minutes=p=>{
      const pos=ctx.layout?.placePos?.(p);
      if(!pos||!n.position)return 60;
      const walk=Math.hypot(pos.x-n.position.x,pos.z-n.position.z)*1.55*(ctx.time.timeScale||20)/(60*(n.walkSpeed||1.25));
      // Ordinary walkers may set out for their next appointment 27 minutes early.
      return 40+Math.ceil(walk/10)*10;
    };
    const reach=open.filter(p=>minutes(p)<=135&&h+minutes(p)/60<17&&this.available(n,h+minutes(p)/60));
    if(!reach.length)return;
    const place=reach[hash(key+'/where')%reach.length];
    if(action==='repair'&&U.balance(n.id)<65+C.price(item,place,'repair'))return;
    const until=h+minutes(place)/60;
    if(!this.available(n,until)||!ctx.lives?.divert?.(n.id,{kind:'leisure',place,reason:tripName,from:h+.02,until}))return;
    if(item&&!O.relocate(item,'carried'))return;
    this.visits.set(n.id,{person:O.identity(n),day,action,place,itemId:item?.id,until});
  }
  choose(n,place){
    const {O,C}=this, mine=O.list(n), stock=C.stock(place);
    if(mine.length>=3)return;
    // With little variety left, the usual outcome of browsing is to leave empty-handed.
    if(hash(n.id+O.U.day()+'range')%24>=stock.length)return;
    const family=n.kin?.children?.some(id=>O.U.npc(id)?.age<15&&O.U.npc(id).home===n.home);
    const rank=i=>{
      const f=GOODS[i.kind].effect;
      return (matches(n,f)?30:0)+(family&&f==='play'?25:0)+
        (f==='clean'&&this.C.house.dirt(n)>.3?20:0)+
        (f==='wash'&&n.dirtyClothes?18:0)+hash(n.id+i.id+O.U.day())%13+i.condition/10-C.price(i,place)*.35;
    };
    const options=stock.filter(i=>i.condition>=35&&!mine.some(x=>GOODS[x.kind].effect===GOODS[i.kind].effect)&&
      !i.history.some(e=>e.from===n.id&&O.U.now()-e.t<14*DAY));
    options.sort((a,b)=>rank(b)-rank(a));
    return options.find(i=>C.quote(n,place,i.id,'buy').ok);
  }
  arrive(n,v){
    const {C,O}=this, {U}=O, b=U.blockAt(n,U.hour());
    if(v.day!==U.day()||v.until<=U.hour()){v.done=true;return;}
    const present=v.here?b?.kind==='shop'&&isFree(b):b?.act===tripName;
    if(!n.inside||!n.settled||n.at!==v.place||!present||b.place!==v.place||!this.available(n))return;
    if(!O.ctx.staffing?.present?.(v.place)?.some(m=>m!==n))return;
    v.done=true;
    const item=v.action==='buy'?this.choose(n,v.place):O.get(v.itemId);
    if(!item)return;
    if(v.action==='appraise'){
      C.bid(n,item.id);
      return;
    }
    const result=C.commit(C.quote(n,v.place,item.id,v.action));
    if(result.ok){
      v.success=true;
      O.remember(n,item.id,v.action,result.msg+(result.price?' · £'+result.price:''));
    }
  }
  home(n,items){
    const {O,C}=this, {U}=O;
    for(const i of items){
      if(i.equipped&&U.now()-(i.lastUsed||0)>12*3600)C.use(n,i.id);
      if(!i.equipped&&i.place==='carried')O.relocate(i,n.home);
    }
    if(hash(n.id+'/'+U.day()+'/use')%3!==0)return;
    for(const i of items){
      const f=GOODS[i.kind].effect;
      if(i.equipped||U.now()-(i.lastUsed??-DAY)<DAY||n.age>=18&&O.preference(n,i)!=='use'||
        n.age<18&&!['play','read','remember','rest','watch'].includes(f))continue;
      if(f==='wear'&&!O.relocate(i,'carried'))continue;
      if(C.use(n,i.id).ok)return;
      if(i.place==='carried')O.relocate(i,n.home);
    }
  }
  tick(all){
    const {O}=this, {U}=O, h=U.hour(), day=U.day();
    if(h<7||h>=22)return;
    for(const n of all){
      if(!n.home||n.age<5||n.role!=='townsfolk'||n.life?.dead||n.departed||n.despawned)continue;
      let v=this.visits.get(n.id);
      if(v&&v.person!==O.identity(n)){this.visits.delete(n.id);v=null;}
      if(v&&!v.done){this.arrive(n,v);if(!v.done)continue;}
      const b=U.blockAt(n,h);
      if(!isFree(b))continue;
      const home=b.kind==='home'&&n.inside&&n.at===n.home&&O.atHome(n);
      const browsing=b.kind==='browse'&&b.place==='@highstreet'&&!n.inside&&!n.hidden&&!n.extHidden;
      const here=b.kind==='shop'&&shops.includes(b.place)&&n.inside&&!n.hidden&&n.settled&&n.at===b.place;
      if(!home&&!browsing&&!here&&(b.kind!=='leisure'||n.hidden||!n.settled||n.at!==b.place))continue;
      if(!this.available(n))continue;
      const items=O.list(n);
      if(h>=9&&h<16&&n.age>=18&&(!v||day-v.day>=(v.success?5:1))){
        // A resident already shopping here can look around without leaving
        // and re-entering or displacing their next appointment.
        if(here){
          if(items.length<3&&hash(n.id+'/'+day+'/browse')%100<55&&U.balance(n.id)>=66){
            const visit={person:O.identity(n),day,place:b.place,action:'buy',until:b.e,here:true};
            this.visits.set(n.id,visit);this.arrive(n,visit);
          }
        }else this.plan(n,items,home);
      }
      if(home&&(!this.visits.has(n.id)||this.visits.get(n.id).done))this.home(n,items);
    }
  }
}
