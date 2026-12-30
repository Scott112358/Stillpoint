import { DAY } from './util.js';
import { basket, list, complete, market, quote, stock, selectGoods, intact, release, canMeet, handOver } from './commitment-goods.js';
import { clearTrip, shopStep } from './commitment-route.js';
import { shared } from './support-actions.js';

const terminal=new Set(['done','expired','cancelled','failed','declined']);
const live=n=>!!n&&!n.life?.dead&&!n.departed&&!n.despawned;
const result=(ok,reason,record)=>({ok,reason,record});
const key=n=>typeof n==='string'?n:n?.id;
const unavailable='That arrangement is no longer open.';

// The physical inventory lives in trade's save. This journal contains
// references, requested counts and receipts only. Reload never issues stock.
export class Commitments {
  constructor(ctx){
    this.ctx=ctx;
    this.load();
  }
  load(data){
    this.s=data?structuredClone(data):{seq:0,records:[],last:{}};
    this.pending=new Map();
    this.lock=new Set();
    for(const r of this.s.records)if(!terminal.has(r.status))this.pending.set(r.npc,r);
  }
  serialize(){return structuredClone(this.s);}
  market(){return market(this.ctx);}
  active(n){return this.pending.get(key(n))||null;}
  history(n){
    const id=key(n);
    return this.s.records.filter(r=>r.npc===id||r.requester===id).sort((a,b)=>b.updated-a.updated);
  }
  busy(n){return !!this.active(n)?.trip||!!(n?.override?.returningErrand&&!n.override.done&&n.override.returningErrand>this.now());}
  now(){return this.ctx.time.worldSeconds;}
  change(r,status,reason){
    if(r.status===status&&r.reason===reason)return;
    r.status=status;r.reason=reason;r.updated=this.now();
    r.events.push({at:r.updated,status,reason});
    if(r.events.length>48)r.events.splice(1,1);
    if(terminal.has(status)){
      const n=this.ctx.npcs.get(r.npc);
      clearTrip(this.ctx,n,r);
      release(n,r);
      if(this.pending.get(r.npc)===r)this.pending.delete(r.npc);
      if(status==='done'||r.spent>0)this.s.last[r.npc+'/'+r.requester]=r.updated;
      r.finished=r.updated;
      const P=this.ctx.town?.agency?.persistence;
      if(P?.pending(r.npc,r.id)?.domain==='promise'){
        if(status==='done')P.resolve(r.npc,r.id,'I handed over the promised shopping in person.');
        else P.drop(r.npc,r.id,reason);
      }
    }
    if(['accepted','done','cancelled','expired','failed','declined','collected'].includes(status)){
      this.ctx.npcs.remember?.(r.npc,r.summary+' · '+reason,{kind:'commitment',about:r.requester});
      if(r.requester!=='player')this.ctx.npcs.remember?.(r.requester,r.summary+' · '+reason,{kind:'commitment',about:r.npc});
    }
    this.ctx.bus?.emit('commitment:changed',{record:r});
    if(r.requester==='player'&&r.kind==='shop'&&['collected','expired','failed'].includes(status))
      this.notify(r);
  }
  notify(r){
    const ctx=this.ctx,n=ctx.npcs.get(r.npc);
    if(!live(n)||n.life?.collapsed||n.driving||n.talkingToPlayer)return;
    const ready=r.status==='collected';
    const what=list(r.items);
    const text=ready?'I’ve got '+what+' for you. Let’s meet so I can hand it over.':
      'I couldn’t finish the errand for '+what+'.'+(r.spent?' I paid £'+r.spent.toFixed(2)+' from my own money.':'');
    // A nearby handover already has its own confirmation. At a distance
    // use an existing phone contact, never a new contact or a global alert.
    if(canMeet(ctx,n,null)){
      if(!ready)ctx.npcs.say?.(n.id,text,5);
      return;
    }
    const phone=ctx.phones;
    if(!phone?.has?.(n.id)||phone.people?.asleep?.(n.id)||
        !phone.contacts?.('player')?.some(c=>c.id===n.id))return;
    phone.text(n.id,'player',text,{kind:'errand',data:{id:r.id,status:r.status}});
  }
  offer(n,spec={}){
    const {ctx}=this,{kind,when='soon',requester='player',place=spec.shop}=spec,now=this.now();
    const items=basket(spec.items),deadline=spec.deadline??now+2*DAY;
    if(!live(n)||ctx.npcs.get(n.id)!==n||!['shop','give'].includes(kind)||!items||
      !['soon','home'].includes(when)||!Number.isFinite(deadline)||deadline<=now)
      return result(false,'I can’t make that arrangement.');
    if(requester===n.id||typeof requester!=='string'||requester!=='player'&&!live(ctx.npcs.get(requester)))
      return result(false,'I can’t find the person asking.');
    const r={npc:n.id,kind,requester,items,when,created:now,updated:now,deadline,events:[],receipts:[],
      summary:(kind==='shop'?'Buy ':'Give ')+list(items)+(when==='home'?' on the way home':''),
      spent:0,estimate:0,place:place||null,shop:place||null};
    const fail=why=>result(false,why,r);
    if(ctx.time.paused||requester==='player'&&ctx.observer?.active)return fail('Let’s arrange that when time is running.');
    const prior=this.active(n);
    if(spec.replace&&prior?.id!==spec.replace)return fail(unavailable);
    if(prior&&prior.id!==spec.replace)return fail('I already have a promise to keep.');
    if(prior&&(prior.requester!==requester||prior.spent>0))return fail('I can’t replace that arrangement now.');
    const last=this.s.last[n.id+'/'+requester];
    if(last!=null&&now-last<DAY)return fail('I’ve already helped today. Give me a day before asking again.');
    if(!stock(ctx,n))return fail('I can’t carry that.');
    if(kind==='shop'){
      if((n.role==='story'||!n.plan)&&!(n.id==='nell'&&n.setOverride))
        return fail('I can’t leave to do the shopping. I can only share what I’m carrying.');
      if(n.age<16)return fail('I can’t do that shopping on my own.');
      const problem=quote(ctx,n,r);
      if(problem)return fail(problem);
      if(spec.limit!=null){
        if(!Number.isFinite(spec.limit)||spec.limit<r.estimate)return fail('That would take me over budget.');
        r.limit=spec.limit;
      }
    }else if(!selectGoods(n,r,prior?.id))return fail('I don’t have those items to spare.');
    return result(true,kind==='shop'?'I’ll pay from my own money.':'I have that to spare.',r);
  }
  store(r,status,reason){
    r.id='promise_'+(++this.s.seq);
    this.s.records.unshift(r);
    if(!terminal.has(status))this.pending.set(r.npc,r);
    let count=0;
    this.s.records=this.s.records.filter(x=>x.npc!==r.npc||!terminal.has(x.status)||++count<16);
    this.change(r,status,reason);
    return result(status!=='declined',reason,r);
  }
  decline(n,spec,reason){
    const preview=this.offer(n,spec);
    if(!preview.record)return preview;
    return this.store(preview.record,'declined',String(reason||preview.reason).slice(0,240));
  }
  agree(n,spec){
    const preview=this.offer(n,spec);
    if(!preview.ok)return preview;
    const r=preview.record;
    if(spec.replace)this.cancel(n,spec.replace);
    if(r.kind==='give'){
      const held=selectGoods(n,r);
      if(!held)return result(false,'I no longer have that.');
      for(const it of held){it.owner=n.id;it.commitment='promise_'+(this.s.seq+1);}
      for(const item of r.items)item.collected=item.qty;
      return this.store(r,'collected','Set aside for handover in person.');
    }
    return this.store(r,'accepted',preview.reason);
  }
  finish(r,status,why){
    if(r.spent)why+=' The buyer keeps the shopping already paid for.';
    this.change(r,status,why);
    return result(status==='cancelled',why,r);
  }
  cancel(n,id){
    const r=this.active(n);
    if(!r||r.id!==id||this.lock.has(id))return result(false,unavailable);
    return this.finish(r,'cancelled','Cancelled.');
  }
  valid(n,r){
    if(!live(n)||this.ctx.npcs.get(r.npc)!==n||r.requester!=='player'&&!live(this.ctx.npcs.get(r.requester)))
      return this.finish(r,'failed','One of us is no longer in the village.');
    if(this.now()>=r.deadline)return this.finish(r,'expired','Time ran out. '+r.reason);
    if(!intact(n,r))return this.finish(r,'failed','The promised goods are missing. I won’t charge for them twice.');
  }
  deliver(n,id){
    const r=this.active(n),{ctx}=this;
    if(!r||r.id!==id||this.lock.has(id)||ctx.time.paused)return result(false,unavailable);
    const problem=this.valid(n,r);
    if(problem)return problem;
    if(!complete(r))return result(false,'There’s still shopping to collect.',r);
    const peer=r.requester==='player'?null:ctx.npcs.get(r.requester);
    if(!canMeet(ctx,n,peer))return result(false,'We need to meet in person.',r);
    this.lock.add(id);
    try{
      const issue=handOver(ctx,n,peer,r);
      if(issue){this.change(r,'blocked',issue);return result(false,issue,r);}
      const message=n.name+' handed '+(peer?.name||'you')+' '+list(r.items)+'.';
      this.change(r,'done',message);
      shared(ctx,n,peer||'player',(r.kind==='shop'?'Bought and brought ':'Shared ')+list(r.items)+'.',
        r.kind==='shop'?'errand':'gift',false,r.items.length===1?r.items[0].id:undefined);
      if(!peer)ctx.ui?.toast?.(message,{secs:5,kind:'good'});
      return result(true,message,r);
    }finally{this.lock.delete(id);}
  }
  tick(){
    const {ctx}=this;
    if(ctx.time.paused||ctx.time.hold)return;
    for(const r of [...this.pending.values()]){
      const n=ctx.npcs.get(r.npc);
      if(this.lock.has(r.id)||this.valid(n,r))continue;
      if(complete(r)){
        if(!ctx.catchingUp)this.deliver(n,r.id);
        continue;
      }
      if(r.retry>this.now())continue;
      if(ctx.town?.agency?.persistence?.pending(n,r.id)?.state==='waiting')continue;
      this.lock.add(r.id);
      try{shopStep(this,n,r);}finally{this.lock.delete(r.id);}
    }
  }
}
