import { GOODS } from './catalog.js';
import { hashString } from '../core/rng.js';
import { decide } from './decisions.js';
import { Livings } from './livings.js';

const blank=()=>({people:{},crowds:{},log:[],calls:0,day:0,wet:0});
const wet=E=>['rain','storm'].includes(E.weather);
const hot=E=>E.shockActive('heatwave')||(!E.simulating&&E.ctx.glass?.temperature>=22);
const rand=(n,what)=>hashString(n.id+'|'+(n.rngSeed||0)+'|'+what)%1000/1000;
const likes=(n,item)=>rand(n,'taste'+item);
const owns=(n,item)=>n.pocket?.some(x=>x.id===item);
const clean=x=>Math.round(x*100)/100;

export class Market {
  constructor(E){
    this.E=E;this.state=blank();this.queue=[];
    this.living=new Livings(E);
  }
  save(){return structuredClone({...this.state,living:this.living.state});}
  load(data){
    clearTimeout(this.timer);this.timer=null;this.queue=[];
    const {living,...s}=structuredClone(data||{});
    this.state={...blank(),...s};
    this.living.load(living);
    for(const n of this.E.npcList()){
      delete n.pubDrink;
      const umbrella=this.state.people[n.id]?.umbrella;
      if(umbrella&&n.look){n.look.umbrella=umbrella;n.lookV=(n.lookV||0)+1;}
    }
  }
  profile(n){
    return this.state.people[n.id]??={experience:{},heard:{},last:null};
  }
  hour(h,sim){
    const E=this.E,s=this.state;
    s.wet=Math.min(24,Math.max(0,s.wet+(wet(E)?1:-.5)));
    if(h===0){
      for(const [item,people] of Object.entries(s.crowds)){
        for(const id of Object.keys(people))if(E.clock.day-people[id]>2)delete people[id];
        if(!Object.keys(people).length)delete s.crowds[item];
      }
    }
    if(!sim)this.living.walkouts.hour(h);
    if(!sim&&h===17)this.living.review();
    if(!sim&&h===10&&E.clock.wd===5)this.living.listing();
  }
  // Day trippers respond to the same sky and actual interest in the village.
  // Shoppers themselves learn about a purchase through personal contact.
  pull(id){
    const E=this.E;
    if(id==='umbrella')return wet(E)?4+this.state.wet*.24:.32+this.state.wet*.035;
    if(id==='bbq')return wet(E) ? 0.15:hot(E)?3.5:.7;
    if(hot(E))return ({water:2.6,pint:1.28,strawberries:1.65,tea:.75,coffee:.8})[id]||1;
    return 1;
  }
  buzz(id){return Math.min(1,Math.max(0,(Object.keys(this.state.crowds[id]||{}).length-2)/7));}
  sold(id,buyer){
    if(buyer==='visitor'||!buyer||id.startsWith('cl.'))return;
    (this.state.crowds[id]??={})[buyer]=this.E.clock.day;
  }
  // A target premium, not a recurring markup. Weak trade unwinds it.
  pressure(shop,it){
    const E=this.E,weather=this.pull(it.id),buzz=this.buzz(it.id);
    const surge=Math.max(0,Math.min(1,(it.sold+it.unmet-it.ema)/Math.max(3,it.ema)));
    const ad=Math.min(1,Math.max(0,(E.api?.appeal?.(shop,it.id)||1)-1));
    const sell=it.sold+it.unmet>0;
    const premium=sell?Math.min(.22,.10*surge+.07*buzz+.04*ad+Math.min(.1,Math.max(0,weather-1)*.04)):0;
    const reasons=[];
    if(it.soldOutAt!=null||it.unmet)reasons.push('short supply');
    if(E.supply.costMult(GOODS[it.id].cat,it.id)>1)reasons.push('higher wholesale cost');
    if(sell&&weather>1)reasons.push(it.id==='umbrella'?'wet weather':'hot weather');
    if(sell&&buzz)reasons.push('local interest');
    if(sell&&ad)reasons.push('advertising');
    if(surge>.35)reasons.push('brisk sales');
    if(it.wasted>it.cap*.35)reasons.push('unsold stock');
    it.marketNote=reasons.join(', ');
    return premium;
  }
  chat(a,b){
    if(!a||!b)return;
    for(const [n,other] of [[a,b],[b,a]]){
      const last=this.state.people[other.id]?.last;
      if(!last||last.pick==='skip'||this.E.clock.day-last.day>2||n.role!=='townsfolk')continue;
      if((n.rel?.get?.(other.id)?.aff??0)<10)continue;
      this.profile(n).heard[last.pick]={who:other.first,day:this.E.clock.day};
    }
  }
  afford(n){
    const E=this.E,h=E.households.of(n.id),cash=E.ledger.balance(n.id);
    const bills=h?E.households.bill(h).total/Math.max(1,h.adults):0;
    const saving=E.ctx?.generations?.moves?.saving?.(n.id)||0;
    return {cash,saving,buffer:clean(bills+(h?.arrears||0)+saving),tight:cash<saving+2*bills||h?.arrears>.01||n.traits?.includes('frugal')};
  }
  unitValue(n,it,portion){
    const cost=it.price/portion;
    if(this.afford(n).tight)return cost;
    const p=this.state.people[n.id],plan=this.plan(n);
    if(plan==='economise')return cost;
    const friend=this.E.clock.day-(p?.heard[it.id]?.day??-10)<=2;
    const taste=likes(n,it.id);
    const familiar=plan==='favourites'&&p?.basket?.includes(it.id);
    const explore=plan==='try new'&&!p?.basket?.includes(it.id);
    return cost/(.82+taste*(plan==='favourites' ? 0.6:.38)+(friend ? 0.22:0)+(familiar||explore ? 0.28:0));
  }
  plan(n){
    const p=this.state.people[n.id];
    return p?.plan&&this.E.clock.day<=p.until?p.plan:null;
  }
  remember(n,id){
    const p=this.profile(n);
    p.basket=[id,...(p.basket||[]).filter(x=>x!==id)].slice(0,5);
  }
  beer(n){
    if(n.age<18||n.life?.ill||this.E.ctx.generations?.s?.expecting?.some(p=>p.mother===n.id))return 'avoid';
    const taste=likes(n,'pint');
    return taste<.29?'avoid':taste>.6?'favourite':'occasional';
  }
  // At a real visit, offer a discretionary purchase after the household shop.
  visit(n,place){
    const E=this.E,c=E.clock,pub=place==='pub';
    if(pub)delete n.pubDrink;
    if(n.life?.dead||n.age<16||!E.supply.isOpen(place,c.hour,c.wd))return;
    // Don't overwrite a still-unopened pocket with a newly bought bottle.
    if(!pub&&!n.pocket&&E.supply.item(place,'water'))E.ctx.trade?.contents?.(n);
    const s=this.state,p=this.profile(n),budget=this.afford(n),beer=this.beer(n);
    const water=E.ctx.wellbeing?.status?.(n)?.water??65;
    const items={},scores={},details={weather:E.weather,hot:hot(E),recentRain:Math.round(s.wet)+'/24',
      hydration:water,householdBuffer:budget.buffer,depositGoal:budget.saving||undefined,beer:pub?beer:undefined,
      carryingWater:!!owns(n,'water'),previous:p.last,experience:{},friends:{},
      lastGroceries:p.basket,previousPlan:this.plan(n),plans:['economise','favourites','try new']};
    const consider=(id,chance,why)=>{
      const it=E.supply.item(place,id);
      if(!it||it.stock<1||it.price>budget.cash)return;
      if(budget.saving&&id!=='water'&&budget.cash-it.price<budget.buffer)return;
      const before=p.experience[id],heard=p.heard[id];
      if(before)details.experience[id]=before;
      const tipped=heard&&c.day-heard.day<=2;
      if(tipped)details.friends[id]=heard.who;
      const dear=it.price/(before?.unit||it.base);
      const willing=chance+(likes(n,id)-.5)*.32+(tipped ? 0.18:0)+(before?.count>1 ? 0.06:0)
        -Math.max(0,dear-1)*(budget.tight?1.4:.55)-(budget.tight ? 0.23:0);
      items[id]={price:it.price,taste:Math.round(100*likes(n,id)),name:E.itemName(id)};
      scores[id]={v:willing-rand(n,place+id+c.day),why:tipped?'friend':why};
    };
    if(pub){
      if(beer!=='avoid')consider('pint',(beer==='favourite' ? 0.78:.35)+(hot(E) ? 0.16:0),'taste');
    }else{
      if(!n.look?.umbrella&&(wet(E)||s.wet>4))consider('umbrella',(wet(E) ? 0.68:.25)+(E.ventures?.editions.used(n.id,'weather') ? .14 : 0),'weather');
      if(!wet(E)&&(hot(E)||c.wd>=5))consider('bbq',hot(E) ? 0.56:.25,'weather');
    }
    if(pub||!owns(n,'water'))consider('water',(water<40 ? 0.82:hot(E) ? 0.58:pub ? 0.32:.24),'thirst');
    if(!Object.keys(items).length)return;
    const best=Object.keys(scores).sort((a,b)=>scores[b].v-scores[a].v)[0];
    const fallback=scores[best].v>0?best:'skip';
    const options={...items,skip:'Buy none of these'};
    if(pub&&beer==='favourite'&&items.pint&&E.supply.item(place,'pint').stock>=2&&
      budget.cash>=2*items.pint.price+budget.buffer)
      options.pair={name:'Two pints over this visit',price:clean(items.pint.price*2)};
    const pair=fallback==='pint'&&options.pair&&rand(n,'second'+c.day)<(hot(E) ? 0.48:.15);
    const scheduled=E.ctx.lives?.inFastForward?.();
    const walkIn=!scheduled && n.goal?.kind==='checkout' && n.goal;
    const day=c.day,visit=(n.marketVisit||0)+1;n.marketVisit=visit;
    const task={n,options,details,question:'At '+E.orgName(place)+', choose one optional purchase now. Taste and hydration run 0 to 100.',
      reasons:['weather','taste','thirst','friend','budget','habit','no need'],
      fallback:pair?'pair':fallback,reason:fallback==='skip'?(budget.tight?'budget':'no need'):scores[best].why,
      apply:(pick,via,reason,plan)=>{
        if(n.marketVisit!==visit||E.clock.day!==day||n.life?.dead||E.npc(n.id)!==n||(!scheduled&&!E.simulating&&n.at!==place))return;
        // A late decision must never take money after the customer has left the counter.
        if(walkIn && (n.goal!==walkIn||n._hzHold||n.hidden||n.override?.hazard||
          !E.ctx.staffing?.present?.(place)?.length))return;
        const id=pick==='pair'?'pint':pick,qty=pick==='pair'?2:1;
        if(id!=='skip'){
          const it=E.supply.item(place,id);
          if(!it||it.price!==items[id].price||(id==='pint'&&this.beer(n)==='avoid')||
            (id==='umbrella'&&n.look?.umbrella)||(!pub&&id==='water'&&owns(n,id)))return;
          const r=E.buy(n.id,place,id,qty,{quiet:true});
          if(!r.ok)return;
          p.experience[id]={day,count:(p.experience[id]?.count||0)+qty,unit:r.unit};
          if(id==='umbrella'&&n.look){n.look.umbrella=p.umbrella='#234760';n.lookV=(n.lookV||0)+1;}
          if(pub){n.pubDrink=id;if(id==='water')E.ctx.wellbeing?.meal?.(n,0,true);}
          else if(id==='water')(n.pocket??=[]).push({id,name:E.itemName(id),owner:n.id});
          else if(id==='bbq'){
            const home=E.households.of(n.id);
            if(home)E.households.stockUp(home,{food:4},1);
          }
        }
        if(plan){p.plan=plan;p.until=day+3;}
        p.last={day,place,pick:id,qty:id==='skip'?0:qty,reason,via,cost:options[pick]?.price||0};
        this.log({...p.last,name:n.name,plan,item:id==='skip'?'':E.itemLower(id)});
        E.emit('econ:choice',{...p.last,name:n.name,age:n.age,npc:n.id});
      }};
    if(s.day!==day){s.day=day;s.calls=0;}
    if(scheduled||!E.ctx.brain?.online||E.ctx.brain.fastForward||E.simulating||s.calls>=12||E.ctx.qp?.('marketai','1')==='0')return task.apply(task.fallback,'local',task.reason);
    this.queue.push(task);
    if(!this.timer)this.timer=setTimeout(()=>this.flush(),600);
  }
  flush(){
    clearTimeout(this.timer);this.timer=null;
    const batch=this.queue.splice(0,8);
    if(this.queue.length)this.timer=setTimeout(()=>this.flush(),600);
    if(batch.length){
      if(this.state.calls>=12){for(const t of batch)t.apply(t.fallback,'local',t.reason);return;}
      this.state.calls++;return decide(this.E,batch);
    }
  }
  log(entry){
    this.state.log.unshift(entry);
    this.state.log.length=Math.min(30,this.state.log.length);
  }
  fact(n){
    const p=this.state.people[n.id],last=p?.last;
    const facts=[this.living.fact(n)];
    const plan=this.plan(n);if(plan)facts.push('Your shopping plan is to '+({economise:'economise',favourites:'stick to favourites','try new':'try different foods'})[plan]+'.');
    if(n.age>=18)facts.push({avoid:'You avoid beer.',favourite:'You particularly enjoy bitter.',occasional:'You sometimes fancy a pint.'}[this.beer(n)]);
    if(last)facts.push('Day '+last.day+' at '+this.E.orgName(last.place)+
      (last.pick==='skip'?' you passed on an extra purchase':' you bought '+last.qty+' × '+this.E.itemName(last.pick)+' for £'+last.cost.toFixed(2))+' ('+last.reason+').');
    return facts.filter(Boolean).join(' ');
  }
}
