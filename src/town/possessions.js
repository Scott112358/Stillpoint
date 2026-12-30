import { DAY, makeU, clamp } from './util.js';
import { Commerce } from './heirloom-commerce.js';
import { GOODS } from './heirloom-goods.js';
import { initialiseHomes, decision, inherit, atLeisure } from './personal-estates.js';
import { readObject, inscribe, erase, offerGift, becomeTreasured } from './object-stories.js';

const id=n=>typeof n==='string'?n:n?.id;
const shops=new Set(['market','hospiceshop','lifeboatshop']);
const fail=msg=>({ok:false,msg});
const success=msg=>({ok:true,msg});
const cap=1800;

// Title, custody and a person's feelings are deliberately separate. The
// registry owns movable possessions only. Boats remain with JointProjects.
export class Possessions {
  constructor(ctx,initial=true){
    this.ctx=ctx;this.U=makeU(ctx);
    this.commerce=new Commerce(this);
    if(initial)this.load();
  }
  load(data){
    this.items=new Map();this.byOwner=new Map();
    this.next=data?.next||1;
    this.seeded=!!data?.seeded;
    this.log=new Map(structuredClone(data?.log||[]));
    this.commerce.load?.(data?.commerce);
    if(data){
      for(const item of structuredClone(data.items||[])){
        if(!Object.hasOwn(GOODS,item?.kind)||!item.owner||!item.id||this.items.has(item.id))continue;
        this.items.set(item.id,item);this.add(item);
      }
    }else{
      this.commerce.seed();
      this.create({kind:'album',owner:'player',place:'home',condition:78});
      this.create({kind:'teddy',owner:'player',place:'home',condition:84});
      this.create({kind:'brush',owner:'player',place:'home',condition:72});
    }
  }
  serialize(){
    return structuredClone({v:1,next:this.next,seeded:this.seeded,items:this.all(),
      log:[...this.log],commerce:this.commerce.serialize?.()});
  }
  live(){
    const c=this.ctx;
    return !c.time.paused&&!c.time.hold&&!c.time.travelRun&&!c.catchingUp&&!c.lives?.inFastForward?.()&&
      (!c.brain?.fastForward||c.observer?.rate>1);
  }
  get(key){return this.items.get(id(key));}
  all(){return [...this.items.values()];}
  list(who){return [...(this.byOwner.get(id(who))||[])].filter(item=>this.owns(item,who));}
  isShop(key){return shops.has(key);}
  add(item){
    if(!this.byOwner.has(item.owner))this.byOwner.set(item.owner,new Set());
    this.byOwner.get(item.owner).add(item);
  }
  young(who){return this.ctx.generations?.s?.young?.find(n=>n.id===id(who));}
  home(who){return id(who)==='player'?'home':(this.U.npc(id(who))||this.young(who))?.home;}
  identity(who){
    const key=id(who);
    const birth=this.ctx.generations?.s?.people?.[key]?.born??this.young(who)?.born;
    return key==='player'||this.isShop(key)?key:key+'/'+(birth??this.U.name(key));
  }
  current(item){return !!item&&this.items.get(item.id)===item;}
  owns(item,who){
    return this.current(item)&&item.owner===id(who)&&item.holder===this.identity(who)&&
      (typeof who==='string'||this.U.npc(id(who))===who||this.young(who)===who);
  }
  atHome(who){
    const p=id(who)==='player'?this.ctx.player:this.U.npc(id(who));
    const home=this.home(who),pos=p?.position,w=this.ctx.world;
    if(!home||!p||p.life?.dead||p.despawned)return false;
    if(id(who)!=='player'&&(!p.inside||p.at!==home))return false;
    // Routine.arrive puts a resident out of sight at the door of a home
    // with no interior. This counts for solo use only, never for a handover.
    if(id(who)!=='player'&&p.hidden&&p.settled&&p.goal?.place===home&&!w?.interiors?.[home])return true;
    if(w?.isIndoors)return !!pos&&w.isIndoors(pos.x,pos.z,pos.y)===home;
    return id(who)!=='player'||w?.playerIndoors===home;
  }
  accessible(item,who){
    if(!this.owns(item,who)||this.isShop(item.owner)||this.young(who)||this.U.npc(item.owner)?.life?.dead)return false;
    return item.place==='carried'||item.place===this.home(who)&&this.atHome(who);
  }
  fits(owner,place,item){
    const key=id(owner);
    if(!key||!place||!Object.hasOwn(GOODS,item?.kind))return false;
    if(this.isShop(key))return key===place;
    const rows=this.list(key).filter(x=>x!==item);
    if(rows.length>=24&&item.owner!==key)return false;
    if(place!=='carried')return place===this.home(key);
    const hands=rows.filter(x=>x.place==='carried');
    return !hands.length||hands.length<4&&!GOODS[item.kind].heavy&&!hands.some(x=>GOODS[x.kind].heavy);
  }
  create(spec){
    const owner=id(spec.owner),place=spec.place||(this.isShop(owner)?owner:this.home(owner));
    if(this.items.size>=cap||!this.fits(owner,place,{kind:spec.kind}))return;
    const actor=this.U.npc(owner);
    if(actor)this.ctx.generations?.person?.(actor);
    while(this.items.has('obj'+this.next))this.next++;
    const item={id:'obj'+this.next++,kind:spec.kind,owner,place,holder:this.identity(owner),created:this.U.now(),
      notes:[],history:[],equipped:false,heirloom:!!spec.heirloom,locked:false,condition:clamp(spec.condition??85,0,100),
      revision:0,uses:0,meaning:[],owners:this.isShop(owner)?0:1};
    this.items.set(item.id,item);this.add(item);
    this.note(item,'origin',spec.text||(this.isShop(owner)?'Second-hand stock.':'Already in the household.'));
    return item;
  }
  locked(item){return !!(item?.locked||item?.equipped||this.U.npc(item?.owner)?.age<18||this.young(item?.owner));}
  relocate(item,place){
    if(!this.owns(item,item?.owner)||item.equipped||!this.fits(item.owner,place,item))return false;
    item.place=place;item.revision++;return true;
  }
  move(item,to,{kind,place,text,price}={}){
    const key=id(to),estate=kind==='inherited'||kind==='estate';
    if(!this.owns(item,item?.owner)||!key||key===item.owner||!kind||!estate&&this.locked(item))return false;
    if(typeof to!=='string'&&this.U.npc(key)!==to&&this.young(key)!==to)return false;
    if(!this.isShop(key)&&key!=='player'&&!(estate&&this.young(key))&&
        (!this.U.npc(key)||this.U.npc(key).life?.dead))return false;
    place??=this.isShop(key)?key:this.home(key);
    if(!this.fits(key,place,item))return false;
    const from=item.owner;
    this.byOwner.get(from)?.delete(item);
    if(!this.byOwner.get(from)?.size)this.byOwner.delete(from);
    item.owner=key;item.place=place;item.holder=this.identity(key);
    item.equipped=false;item.locked=false;
    delete item.bequest;delete item.considered;
    this.add(item);
    if(!this.isShop(key))item.owners++;
    const entry=this.note(item,kind,text||'Changed hands.');
    Object.assign(entry,{from,to:key,price});
    item.acquired=entry.t;
    return true;
  }
  note(item,kind,text){
    if(!this.current(item))return;
    const entry={kind,t:this.U.now(),text:String(text).slice(0,200)};
    item.revision++;
    item.history.unshift(entry);
    // Preserve the first entry and changes of title ahead of recent use.
    if(item.history.length>24){
      const at=item.history.findLastIndex(e=>!e.from&&e.kind!=='origin');
      item.history.splice(at>=0?at:item.history.length-2,1);
    }
    return entry;
  }
  remember(who,key,kind,text){
    const owner=id(who);
    if(!owner||this.isShop(owner))return;
    const identity=this.identity(owner);
    if(this.log.get(owner)?.identity!==identity)this.log.set(owner,{identity,entries:[]});
    const rows=this.log.get(owner).entries;
    rows.unshift({t:this.U.now(),id:key,kind,text:String(text).slice(0,200)});
    if(rows.length>10)rows.pop();
  }
  prior(who){
    const book=this.log.get(id(who));
    return book?.identity===this.identity(who)?book.entries:[];
  }
  value(item,who){return item?.meaning.find(m=>m.person===this.identity(who))?.value||0;}
  touch(item,who,reason,amount=6){
    if(!this.owns(item,who)||this.isShop(item.owner)||!Number.isFinite(amount))return;
    const t=this.U.now(),person=item.holder;
    let m=item.meaning.find(m=>m.person===person);
    if(!m){
      item.meaning.unshift(m={person,value:0,days:0});
      if(item.meaning.length>8)item.meaning.pop();
    }
    if(m.reason===reason&&t-m.t<3600)return;
    if(m.day!==this.U.day()){m.days++;m.day=this.U.day();}
    m.reason=String(reason).slice(0,120);m.t=t;m.value=clamp(m.value+amount,0,100);
    if(!item.heirloom&&m.days>=4&&m.value>=32)becomeTreasured(this,item,who);
    return m.value;
  }
  preview(item,who){return readObject(this,item,who,false);}
  inspect(item,who){return readObject(this,item,who,true);}
  peek(item){
    const age=Math.max(0,Math.floor((this.U.now()-item.created)/DAY));
    const story=item.heirloom?'A treasured piece.':item.owners?'Previously owned.':'Second-hand stock.';
    return {age,owners:item.owners,story};
  }
  write(item,text){return inscribe(this,item,'player',text);}
  removeNote(item,index){return erase(this,item,index);}
  gift(item,n){return offerGift(this,item,n);}
  treasure(item){
    if(!this.accessible(item,'player')||item.heirloom)return fail('Choose an ordinary piece you have with you.');
    item.heirloom=true;
    this.note(item,'treasured','Chosen by the player as a family treasure.');
    this.touch(item,'player','Chosen as a family treasure',35);
    this.remember('player',item.id,'treasured','I chose the '+GOODS[item.kind].name.toLowerCase()+' as a family treasure.');
    return success('Marked as a family treasure.');
  }
  keep(item,yes){
    if(!this.accessible(item,'player'))return fail('Pick it up or visit it at home first.');
    item.locked=!!yes;item.revision++;
    return success(yes?'Set aside to keep.':'No longer set aside.');
  }
  put(item,place){
    if(!this.owns(item,'player')||!this.atHome('player'))return fail('Do this inside your own home.');
    if(item.equipped)return fail('Take it off first.');
    if(!this.relocate(item,place))return fail('A bulky item needs the whole trolley. Put something down first.');
    return success(place==='home'?'Left at home.':'Ready to carry.');
  }
  preference(n,item){return decision(this,n,item);}
  facts(n,cue=null){
    if(n?.age<18||n?.life?.dead||!n?.id)return '';
    const items=this.list(n).filter(i=>this.owns(i,n));
    const words=String(cue||'').toLowerCase().split(/[^a-z]+/).filter(x=>x.length>3);
    const mentioned=i=>words.some(x=>GOODS[i.kind].name.toLowerCase().includes(x));
    if(cue!==null&&!/\b(possessions?|belongings?|own|heirlooms?|keepsakes?|wearing|carrying|treasure|holding)\b/i.test(cue)&&
      !items.some(mentioned))return '';
    const score=i=>Number(mentioned(i))*4+Number(i.equipped)*2+Number(i.place==='carried');
    return items.sort((a,b)=>score(b)-score(a)).slice(0,4).map(i=>
      GOODS[i.kind].name+' ('+(i.equipped?'wearing':i.place==='carried'?'carrying':'at home')+
      (i.condition<10?', needs repair':'')+')').join(', ');
  }
  bequeath(n,heir){inherit(this,n,heir);}
  ensure(all=this.U.list().filter(n=>n.role==='townsfolk'&&!n.life?.dead)){
    if(!this.seeded&&all.length){
      // The town can tick before the generation clock on a fresh game.
      for(const n of all)this.ctx.generations?.person?.(n);
      initialiseHomes(this,all);this.seeded=true;
    }
  }
  tick(all){
    if(!this.live())return;
    this.ensure(all);
    // Infants retain title under their birth identity, at the guardian's
    // home. Enrolment keeps that identity, irrespective of a house move.
    for(const b of this.ctx.generations?.s?.young||[])if(b.home){
      for(const item of this.list(b))if(item.place!==b.home)this.relocate(item,b.home);
    }
    for(const n of all){
      const own=this.byOwner.get(n.id);
      if(!own)continue;
      for(const item of own)if(n.home&&item.place!=='carried'&&item.place!==n.home)this.relocate(item,n.home);
      if(n.inside&&n.at===n.home)atLeisure(this,n,own);
    }
    this.commerce.tick(all);
  }
}
