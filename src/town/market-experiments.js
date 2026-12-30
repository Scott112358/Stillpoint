import { recipes } from './market-goods.js';
import { hash,DAY,money } from './util.js';
import { learning } from './market-learning.js';
import { fail,books,round } from './market-production.js';

const match=(t,p)=>p?.id===t.sku&&p.price===t.price&&p.name===t.name;
function evidence(C,n,r){
  const rows=C.list(n).filter(x=>x.business===r.business&&x.serial!==r.serial&&x.recipe&&
    ['heard','seen'].includes(x.kind)&&C.M.U.now()-x.t<=4*DAY);
  const counts=new Map();
  for(const x of rows){
    if(!counts.has(x.recipe))counts.set(x.recipe,new Set());
    counts.get(x.recipe).add(x.source);
  }
  return [...counts].find(([,buyers])=>buyers.size>=2)?.[0];
}
function free(M,n){
  return M.adult(n)&&!n.override&&!n.chatWith&&!n.onBus&&!n.carried&&!n.driving&&!n.talkingToPlayer&&
    !M.U.sick(n)&&!M.U.asleep(n)&&!n.life?.collapsed&&!n.onPhone&&!M.ctx.justice?.isHeld?.(n.id)&&
    (M.seller(M.of(n))===n||!M.U.busy(n,M.U.hour(),M.U.hour()+.02));
}
function current(M,r){
  return [r.serial,r.trade?.revision,r.trade?.discovery?.turnouts,r.trade?.discovery?.heard[0]?.t].join('/');
}
function alternatives(C,n,r){
  const {M}=C,d=C.review(r),t=books(r),s=learning(M.ctx,n);
  const lines=M.trade.offers(r),trial=t.trial,seen=d.heard.find(x=>x.t>M.U.now()-4*DAY);
  const choices=[],add=(key,label,detail,score)=>choices.push({key,label,detail,score});
  if(d.test){
    const b=d.test,p=lines.find(o=>o.id===b.sku);
    if(match(b,p)){
      add('restore','Restore '+money(b.old),'End the price test on '+b.name+'.',b.visits&&!b.sold?11:3);
      add('retain','Keep '+money(b.price),'Leave the new price on '+b.name+'.',b.sold?12:2);
    }else add('end','File the price test','A different price or product is on display.',20);
  }else if(trial?.ending){
    // Remaining jars still need their original label and price.
  }else if(trial&&!trial.adopted){
    const p=lines.find(x=>x.id==='trial');
    if(trial.made){
      add('adopt','Keep making '+p.name,trial.sold+' sold of '+trial.made+' made. Materials '+money(trial.cost)+'.',
        trial.sold&&trial.revenue>=trial.cost?15:2);
    }
    add('retire','End this trial',p.home+p.stock?'Stop production and sell the remaining stock.':'Make room for another recipe.',
      !trial.sold&&trial.made&&d.turnouts>trial.start+1?12:2);
  }else{
    const pattern=evidence(C,n,r);
    const current=lines.find(p=>p.id==='trial');
    if(!current||current.stock+current.home===0){
      for(const p of recipes(r.business)){
        if(p.key===trial?.key||d.retired===p.key&&M.U.now()-d.until<DAY)continue;
        const requested=p.key===seen?.code,copy=p.key===pattern;
        const reason=copy?'Two independent leads on a rival’s line. ':requested?'A visitor suggested this. ':'';
        add(p.key,(copy?'Try a rival’s idea · ':'Trial · ')+p.name,
          reason+p.qty+' made at home from '+p.source+'. List price '+money(p.price)+' each.',
          (copy?15:requested?13:4)+(s.experiment?4:0)+hash([r.serial,p.key])%3);
      }
    }
    const available=lines.filter(p=>p.stock+p.home&&p.price>p.min&&!p.used);
    const p=available.find(o=>o.id===seen?.sku)||available[0];
    if(p){
      const price=Math.max(p.min,round(p.price*.85));
      add('discount','Price test · '+p.name,money(p.price)+' to '+money(price)+' each.',
        (seen?.code==='price'?14:4)+(s.pricing?5:0));
      Object.assign(choices.at(-1),{item:p,price});
    }
    if(current?.stock+current?.home>0)add('retire','Wind down '+current.name,'Sell the remaining stock without making more.',1);
  }
  add('wait','Wait for more feedback','Keep the current range and prices.',seen?.code==='satisfied'?14:5);
  choices.sort((a,b)=>b.score-a.score);
  choices[0].recommended=true;
  return choices;
}
export const experiment={
  options(n,r){
    if(this.M.culture!==this||!this.M.trade.authorised(n,r))return [];
    return alternatives(this,n,r);
  },
  choose(n,r,key,src=n==='player'?'player':'local'){
    const choice=this.options(n,r).find(x=>x.key===key);
    if(!choice)return fail('Check the current range and try again.');
    const {M}=this,t=books(r),d=this.record(r);
    const trial=recipes(r.business).find(x=>x.key===key),now=M.U.now();
    if(trial){
      delete t.prices.trial;delete t.labels.trial;
      t.trial={key,base:trial.base,name:trial.name,made:0,sold:0,revenue:0,cost:0,start:d.turnouts,
        t:now,adopted:false,imitated:evidence(this,n,r)===key};
      r.nextBatch=0;
    }else if(key==='discount'){
      const p=choice.item;
      const result=M.trade.setPrice(n,r.id,p.id,choice.price);
      if(!result.ok)return result;
      d.test={t:now,price:choice.price,name:p.name,old:p.price,sku:p.id,visits:0,sold:0,revenue:0};
    }else if(['restore','retain','end'].includes(key)){
      const b=d.test;
      if(key==='restore'){
        const result=M.trade.setPrice(n,r.id,b.sku,b.old);
        if(!result.ok)return result;
      }
      this.log(r,b.name+' price test · '+b.visits+' visits, '+b.sold+' sold for '+money(b.revenue)+'.');
      delete d.test;
    }else if(key==='adopt')t.trial.adopted=true;
    else if(key==='retire'){
      const p=M.trade.offers(r).find(x=>x.id==='trial');
      d.retired=t.trial.key;d.until=now;
      this.log(r,p.name+' · '+t.trial.sold+' sold for '+money(t.trial.revenue)+' against '+money(t.trial.cost)+' of materials.');
      if(p.stock+p.home){t.trial.ending=true;t.trial.adopted=false;}
      else delete t.trial;
    }
    if(key!=='wait')t.revision++;
    d.next=now+12*3600;d.last=now;d.src=src;d.choice=key;d.reviewed=d.turnouts;
    this.log(r,choice.label+'. '+choice.detail,src);
    return {ok:true,key,src,msg:choice.label};
  },
  async suggest(n,r){
    const actions=this.options(n,r);
    if(!actions.length)return fail('The trader is unavailable.');
    const {M}=this,{ctx,U}=M,jev=ctx.life?.jev,day=U.day(),now=U.now(),token=current(M,r);
    const report=M.trade.report(r),d=this.review(r);
    const criteria=Object.fromEntries(actions.map(v=>[v.key,v.label+'. '+v.detail]));
    const state={trade:r.business,units_on_offer:report.stock,at_home:report.home,
      outlay:report.costs,revenue:report.revenue,sales:report.sales,visitors:d.turnouts,
      no_sale:d.misses,heard:d.heard.slice(0,4).map(x=>x.text),lessons:learning(ctx,n),
      most_recent_test:d.test?{visits:d.test.visits,sold:d.test.sold}:undefined};
    let answer;
    if(M.callDay!==day){M.calls=0;M.callDay=day;}
    if(M.calls<6&&jev?.available&&!ctx.brain?.fastForward&&ctx.qp?.('marketai','1')!=='0'){
      M.calls++;
      try{
        answer=await jev.ask('market_design','review'+M.calls,state,{act:{type:'choice',criteria,
          instructions:'Choose one feasible market experiment. Weigh what customers said, cost and actual sales. You may wait.'}});
      }catch{}
    }
    if(this.M.culture!==this||current(M,r)!==token||!M.trade.authorised(n,r)||day!==U.day()||
       now>U.now()||U.now()-now>1800)return fail('The trading opportunity has changed.');
    const live=actions.find(x=>x.key===answer?.act?.choice);
    return {ok:true,key:(live||actions[0]).key,src:live?'jev':'local',token,t:now};
  },
  tick(minute){
    const {M}=this,now=M.U.now();
    if(minute%60===0)for(const k in this.people)if(now-this.people[k][0]?.t>14*DAY)delete this.people[k];
    for(const r of M.rows){
      if(!r.owner||r.trust||!r.trade)continue;
      const t=r.trade,d=this.review(r);
      if(t.trial?.ending&&!t.lots.some(b=>b.id==='trial'&&b.qty&&(!b.expires||b.expires>now)))delete t.trial;
      if(r.owner==='player')continue;
      const n=M.U.npc(r.owner),p=this.pending.get(r);
      if(!n||M.identity(n)!==r.person){this.pending.delete(r);continue;}
      if(p){
        if(!p.answer&&now-p.t<1800)continue;
        this.pending.delete(r);
        const v=p.answer;
        if(v?.ok&&now-v.t<1800&&current(M,r)===v.token&&free(M,n))this.choose(n,r,v.key,v.src);
        continue;
      }
      if(minute%5||M.U.hour()<7||M.U.hour()>20||d.next>now||!free(M,n))continue;
      const check=d.turnouts>(d.reviewed||0)&&(d.misses||d.test||t.trial&&!t.trial.adopted);
      if(!check&&!evidence(this,n,r))continue;
      if(t.trial&&(!t.trial.made||t.trial.ending))continue;
      const entry={t:now};
      this.pending.set(r,entry);
      this.suggest(n,r).then(v=>entry.answer=v).catch(()=>entry.answer={ok:false});
    }
    for(const r of this.pending.keys())if(!M.rows.includes(r))this.pending.delete(r);
  }
};
