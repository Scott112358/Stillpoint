import { makeU } from './util.js';
import { MarketTrade } from './market-trade.js';
import { pitch, actorId, leaseMethods } from './market-leases.js';
import { marketDays } from './market-days.js';
import { suggest } from './market-ideas.js';
import { MarketExpansion } from './market-expansion.js';
import { MarketCulture } from './market-culture.js';
import { MarketVoice } from './market-voice.js';

const fields=['rows','forms','history','sequence','stores','visits','calls','callDay','checkDay'];
export class CoveredMarket {
  constructor(ctx){
    this.ctx=ctx; this.U=makeU(ctx); this.load();
    ctx.bus?.on?.('npc:chat',({a,b,lines})=>{
      if(lines?.length>=2&&a&&b)this.culture.meet(a,b);
    });
  }
  serialize(){
    return structuredClone({...Object.fromEntries(fields.map(k=>[k,this[k]])),
      culture:this.culture.serialize(),voice:this.voice.serialize()});
  }
  load(d){
    const data=structuredClone(d||{});
    this.rows=Array.from({length:17},(_,i)=>({...pitch(i),...data.rows?.[i]}));
    this.history=data.history||[];this.forms=data.forms||{};this.sequence=data.sequence||0;
    this.stores=data.stores||{};this.visits=data.visits||{};
    this.calls=data.calls||0;this.callDay=data.callDay||0;this.checkDay=data.checkDay||0;
    this.pending=new Map();this.last=-1;this.trade=new MarketTrade(this);
    this.expansion=new MarketExpansion(this);
    this.culture=new MarketCulture(this,data.culture);
    this.voice=new MarketVoice(this);
    this.voice.load(data.voice);
  }
  identity(a){
    const id=actorId(a);
    return id==='player'?id:id+'/'+(this.ctx.generations?.s?.people?.[id]?.born??this.U.name(id));
  }
  adult(a){
    return a==='player'||!!(a&&a.age>=18&&this.U.npc(a.id)===a&&a.role==='townsfolk'&&!a.life?.dead&&!a.despawned&&!a.departed);
  }
  get(id){ return Number.isInteger(id)?this.rows[id]:undefined; }
  list(){ return this.rows; }
  of(actor){ return this.rows.find(r=>r.owner&&r.owner===actorId(actor)&&r.person===this.identity(actor)); }
  log(r,text){
    this.history.unshift({id:r.id,t:this.U.now(),text,serial:r.serial});
    this.history.length=Math.min(this.history.length,60);
  }
  inHall(a,r){
    const place=r?.premises||'market';
    const w=this.ctx.world,p=(a==='player'?this.ctx.player:a)?.position;
    if(!p||w?.isIndoors?.(p.x,p.z,p.y)!==place)return false;
    return a==='player'?w.playerIndoors===place:!!(a.inside&&a.at===place&&!a.hidden&&!a.nav?.gaveUp);
  }
  spot(r,kind='stand'){
    const spots=this.ctx.world?.interiors?.[r?.premises||'market']?.spots;
    return spots?.filter(s=>s.kind===kind&&s.tag===(kind==='stand'?'customer':'stallholder'))[r?.premises?0:r?.id];
  }
  at(a,r,kind='stand'){
    const s=this.spot(r,kind);
    if(!s||!this.inHall(a,r)||a!=='player'&&!a.settled)return false;
    const p=(a==='player'?this.ctx.player:a).position;
    return Math.hypot(s.x-p.x,s.z-p.z)<=2.1;
  }
  hall(){
    const {econ,npcs,town}=this.ctx;
    return !!(econ?.isOpen?.('market')&&!econ.ceased?.('market')&&!npcs?.fireClosed?.('market')&&!town?.society?.isClosed?.('market'));
  }
  isOpen(r){
    const h=this.U.hour();
    const available=r?.premises?!this.ctx.npcs?.fireClosed?.(r.premises)&&!this.ctx.town?.society?.isClosed?.(r.premises):this.hall();
    return !!(r&&!r.trust&&r===this.get(r.id)&&available&&h>=r.open&&h<r.close&&
      (r.type==='established'||r.type==='keepsake'||r.owner&&r.due>this.U.now()));
  }
  seller(r){
    if(!this.isOpen(r))return null;
    if(!r.owner)return this.ctx.staffing?.present?.('market')?.find(n=>!n.despawned&&!n.life?.dead&&this.inHall(n))||null;
    const holder=r.owner==='player'?'player':this.U.npc(r.owner);
    for(const a of [holder,this.expansion?.worker(r)]){
      if(!this.adult(a)||a===holder&&r.person!==this.identity(a)||!this.at(a,r,'counter'))continue;
      if(a==='player'||!a.life?.collapsed&&!a.override&&!a.carried&&!a.driving&&!a.onBus&&!this.U.sick(a))return a;
    }
    return null;
  }
  suggest(actor,business){return suggest(this,actor,business);}
  bequeath(n,heir){
    const r=this.of(n);
    if(r&&!this.expansion?.bequeath(n,heir))this.release(r,'returned to the market');
  }
  tick(){
    const c=this.ctx,minute=Math.floor(this.U.now()/60);
    if(this.last===minute||c.time.paused||c.time.hold||c.catchingUp||c.time.travelRun||c.lives?.inFastForward?.())return;
    if(this.checkDay!==this.U.day()){this.visits={};this.checkDay=this.U.day();}
    this.last=minute;this.renew();this.expansion?.tick();
    this.businessDay(minute);
    this.culture.tick(minute);
    this.voice.tick(minute);
  }
}
Object.assign(CoveredMarket.prototype,leaseMethods,marketDays);
