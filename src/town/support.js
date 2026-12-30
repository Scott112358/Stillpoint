import { makeU, DAY, hash, clamp } from './util.js';
import { consider, rememberNeed, closeNeed } from './reciprocity.js';

const idOf=n=>typeof n==='string'?n:n?.id;
const clean=(s,len=160)=>typeof s==='string'?s.trim().slice(0,len):'';
const active=n=>n?.role==='townsfolk'&&!n.despawned&&!n.departed&&!n.life?.dead;
const recent=(now,r,days)=>r.t<=now&&now-r.t<days*DAY;
const essential=new Set(['health','care','aftercare','school','groceries','food','safety','rescue','medicine']);

// Each side keeps its own record. In particular, the helper cannot see the
// beneficiary's intention, later choices or any help passed on to a third party.
export class Support {
  constructor(ctx){
    this.ctx=ctx;
    this.U=makeU(ctx);
    this.load();
  }
  load(data){
    this.people=new Map(structuredClone(data?.people||[]));
    this.queued=new Map();
    this.day=data?.day;
    this.calls=data?.calls||0;
  }
  serialize(){return {people:structuredClone([...this.people]),day:this.day,calls:this.calls};}
  alive(actor){
    if(actor==='player')return true;
    const n=this.U.npc(idOf(actor));
    return active(n)&&(typeof actor==='string'||n===actor);
  }
  adult(id){return id==='player'||this.U.npc(id)?.age>=18;}
  book(actor){
    const id=idOf(actor);
    if(!this.people.has(id))this.people.set(id,{rows:[],asks:[],needs:[],seen:[]});
    return this.people.get(id);
  }
  list(n){return this.people.get(idOf(n))?.rows||[];}
  needs(n){return this.people.get(idOf(n))?.needs||[];}
  need(event){return rememberNeed(this,event);}
  close(n,id,state,text){return closeNeed(this,idOf(n),id,state,clean(text));}
  tick(n){return consider(this,n);}
  daily(){
    const day=this.ctx.time.day,now=this.U.now();
    if(this.day===day)return;
    this.day=day;this.calls=0;
    for(const [id,b] of this.people){
      if(!this.alive(id)){this.queued.delete(id);this.people.delete(id);continue;}
      b.asks=b.asks.filter(r=>recent(now,r,5));
      for(const r of b.rows)if(r.status==='open'&&(r.until<=now||!this.alive(r.from))){
        r.status='released';r.closed=now;
      }
      for(const v of b.needs)if(v.closed==null&&(now>=v.until||!this.alive(v.person)))
        this.close(id,v.id,'expired','The opportunity has passed.');
    }
  }
  request(event){
    const {from,to,kind}=event,who=idOf(from),helper=idOf(to),id=clean(event.id);
    if(!id||who===helper||!this.alive(from)||!this.alive(to)||event.sim||this.ctx.catchingUp)return;
    const b=this.book(helper),t=this.U.now();
    if(b.asks.some(x=>x.id===id))return;
    const safe=event.essential||essential.has(kind)||!this.adult(who)||!this.adult(helper);
    b.asks.unshift({id,from:who,t,kind:clean(kind,32),essential:!!safe});
    if(b.asks.length>16)b.asks.pop();
    return true;
  }
  pressure(n,person){
    const id=idOf(n),other=idOf(person),t=this.U.now(),b=this.people.get(id);
    if(!b||!this.adult(other)||!this.adult(id))return 0;
    const asks=b.asks.filter(r=>r.from===other&&!r.essential&&recent(t,r,4));
    if(asks.length<3)return 0;
    const returned=b.rows.filter(r=>r.from===other&&r.to===id&&recent(t,r,4)).length;
    return clamp((asks.length-2-returned)*2,0,8);
  }
  trust(n,person){
    const helper=idOf(person),id=idOf(n),t=this.U.now();
    let value=0;
    for(const r of this.list(id)){
      if(r.from!==helper||r.child)continue;
      if(r.to===id)value+=recent(t,r,14)?4:recent(t,r,r.thanks!=null||r.followup?180:45)?1:0;
      else if(r.status==='witnessed'&&recent(t,r,7))value++;
    }
    return Math.min(value,12);
  }
  grateful(n,id){
    const who=idOf(n),r=this.list(n).find(x=>x.id===id);
    return !!r?.grateful&&r.to===who&&this.alive(r.from)&&this.U.aff(who,r.from)>-15&&
      this.pressure(who,r.from)<4;
  }
  open(n,person){
    const id=idOf(n),t=this.U.now();
    return this.list(id).find(x=>x.status==='open'&&x.until>t&&x.to===id&&
      (!person||x.from===idOf(person))&&this.alive(x.from)&&this.grateful(id,x.id));
  }
  bias(n,person,kind){
    const a=idOf(n),b=idOf(person);
    if(!this.adult(a)||!this.adult(b)||a===b)return 0;
    const pressure=essential.has(kind)?0:this.pressure(a,b);
    const trust=this.trust(a,b),prior=this.open(a,b);
    const appreciated=this.list(a).some(r=>r.to===b&&r.thanks!=null&&recent(this.U.now(),r,7));
    return clamp(Math.ceil(trust/3)+(prior?7:0)+(appreciated?2:0)-pressure,-8,12);
  }
  thank(recipient,id){
    const who=idOf(recipient),r=this.list(who).find(x=>x.id===id&&x.to===who);
    if(!r||!this.alive(recipient)||r.thanks!=null||!this.alive(r.from))return false;
    r.thanks=this.U.now();
    const other=this.list(r.from).find(x=>x.id===id&&x.to===who);
    if(other)other.thanks=r.thanks;
    return true;
  }
  keep(id,row){
    const b=this.book(id);
    if(row.status==='witnessed'&&b.rows.filter(x=>x.status==='witnessed').length>=4)
      b.rows.splice(b.rows.findLastIndex(x=>x.status==='witnessed'),1);
    if(b.rows.length>=20){
      let i=b.rows.findLastIndex(x=>x.status==='witnessed');
      if(i<0&&row.status==='witnessed')return;
      if(i<0)i=b.rows.findLastIndex(x=>x.status!=='open');
      b.rows.splice(i,1);
    }
    b.rows.unshift(row);
  }
  witness(event,from,to){
    if(!Array.isArray(event.witnesses)||essential.has(event.kind))return;
    const ctx=this.ctx,actor=id=>id==='player'?ctx.player:this.U.npc(id);
    const a=actor(from),b=actor(to);
    for(const other of new Set(event.witnesses.map(idOf))){
      if(!this.alive(other)||!this.adult(other)||[from,to,'player'].includes(other))continue;
      const n=actor(other);
      // Both participants must be visible at the instant of help. Witnesses
      // only recognise people they already know. No names in the sighting text.
      if(from!=='player'&&!n.rel?.has(from)||from==='player'&&!n.relationshipWithPlayer)continue;
      if(ctx.awareness?.sense?.(n,a)!=='seen'||ctx.awareness.sense(n,b)!=='seen')continue;
      const t=this.U.now(),id='saw/'+from+'/'+Math.floor(t/3600);
      if(this.list(other).some(r=>r.id===id))continue;
      this.keep(other,{id,from,to:null,kind:'public',text:'I saw them lend a hand.',status:'witnessed',t});
    }
  }
  give(event){
    const from=idOf(event.from),to=idOf(event.to),id=clean(event.id),kind=clean(event.kind,32);
    if(!id||!kind||from===to||event.sim||this.ctx.catchingUp||
      !this.alive(event.from)||!this.alive(event.to))return;
    const giver=this.book(from),receiver=this.book(to);
    if(giver.seen.includes(id)||receiver.seen.includes(id))return;
    for(const b of [giver,receiver]){
      b.seen.unshift(id);if(b.seen.length>64)b.seen.pop();
    }
    const t=this.U.now(),child=!this.adult(from)||!this.adult(to);
    const base={id,t,from,to,kind,text:clean(event.text),status:'appreciated'};
    if(kind==='gift'&&from==='player'&&typeof event.item==='string')base.item=clean(event.item,32);
    if(event.place)base.place=clean(event.place,64);
    if(Number.isFinite(event.amount)&&event.amount>0)base.amount=event.amount;
    if(child)base.child=true;
    const need=event.needId&&giver.needs.find(x=>x.id===event.needId&&x.person===to&&x.kind===kind&&
      x.closed==null&&x.until>t&&(x.state==='started'||x.decided===t));
    const prior=!child&&this.open(from,to);
    const paidForward=!prior&&!child&&need?.inspired&&giver.rows.find(x=>
      x.id===need.inspired&&x.status==='open'&&x.until>t&&x.from!==to&&this.alive(x.from));
    const ref=prior||paidForward;
    const outgoing={...base};
    if(ref){
      ref.status=prior?'returned':'forward';ref.followup=id;ref.closed=t;
      outgoing.origin=ref.id;
      if(need?.inspired===ref.id)outgoing.considered=true;
    }
    const grateful=!child&&this.U.aff(to,from)>-15&&this.pressure(to,from)<4;
    const incoming={...base,grateful};
    // No circular exchange of obligations. A favour returned, or an act
    // of ordinary care, can simply be appreciated.
    if(grateful&&!prior&&to!=='player'&&!event.noObligation&&!this.open(to,from)){
      const kindhearted=this.U.has(to,['generous','loyal','kind','friendly']);
      const draw=hash([id,to,'appreciation']);
      if(draw%100<clamp(67+(kindhearted?15:0)+this.U.aff(to,from)/4,35,95)){
        incoming.status='open';incoming.until=t+(10+draw%19)*DAY;
      }
    }
    this.keep(from,outgoing);this.keep(to,incoming);
    if(need){
      need.followup=id;
      this.close(from,need.id,'done','The help reached them.');
    }
    if(!child)this.witness(event,from,to);
    this.ctx.bus?.emit?.('town:support',{from,to,kind,id});
    return incoming;
  }
}
