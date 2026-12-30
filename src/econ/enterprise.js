import { TRADES, kinds, active, available, fit, canWork, round } from './trades.js';
import { researchTrade } from '../town/research-goals.js';
import { hashString } from '../core/rng.js';
import { ventureDecision as decide } from './decisions.js';

const fresh=()=>({known:{},next:0});
const isBusy=n=>n.onBus||n.life?.today?.holiday||n.life?.holiday?.away;
export class Enterprise {
  constructor(V){
    this.V=V;this.E=V.E;
    const bus=this.E.ctx.bus;
    const read=e=>{
      const n=this.E.npc(e.reader),source='reading '+e.title;
      if(e.trade)return this.learn(n,e.trade,source);
      if(e.book==='seed_venture')this.study(n,source,kinds);
    };
    bus.on('library:read',e=>{if(!e.studying)read(e);});
    bus.on('library:studied',read);
    bus.on('library:published',e=>this.learn(this.E.npc(e.author),'author','publishing a library book'));
    bus.on('library:discovered',e=>this.study(this.E.npc(e.npc),'the library computer notice',['developer','artist','author']));
    bus.on('npc:chat',e=>this.chat(e.a,e.b));
    bus.on('econ:trade',e=>{
      if(!e.sim&&['jobLoss','refusal','hours'].includes(e.kind))
        for(const id of e.ids)this.study(this.E.npc(id),'looking into other work after '+e.text);
    });
  }
  get day(){return this.V.day;}
  get ideas(){return this.V.state.ideas;}
  owns(id){return this.V.firms().filter(f=>f.owner===id);}
  roll(n,key){return hashString(n.id+'|'+n.rngSeed+'|'+key+'|'+this.day)%1000/1000;}
  memory(n,text,tell){
    this.E.ctx.minds?.add?.(n.id,{kind:'career',priority:'low',text,tell,valence:.25});
  }
  learn(n,kind,via){
    if(!active(n)||!TRADES[kind]||this.E.simulating)return false;
    const s=this.ideas[n.id]??=fresh();
    if(s.known[kind])return false;
    s.known[kind]={day:this.day,via};
    this.memory(n,'I picked up a business idea from '+via+'. '+TRADES[kind].label+' would need £'+TRADES[kind].capital+' to get started.');
    return true;
  }
  study(n,via,pool=kinds){
    if(!active(n))return;
    const firms=this.V.firms();
    const score=k=>this.roll(n,'learn'+k)+Number(fit(n,k))*.47+Number(researchTrade(this.E.ctx,n,k))*.38-
      firms.filter(f=>f.kind===k&&!f.recent.length).length*.34;
    const choice=pool.filter(k=>!this.ideas[n.id]?.known[k]).sort((a,b)=>score(b)-score(a))[0];
    if(choice)this.learn(n,choice,via);
  }
  atLibrary(n){
    if(!active(n)||this.ideas[n.id]?.visit===this.day)return;
    this.study(n,'the start-up display in the library');
    if(this.ideas[n.id])this.ideas[n.id].visit=this.day;
  }
  paper(n){
    if(!active(n)||this.ideas[n.id]?.paper===this.day)return;
    this.study(n,'the business column in the local paper');
    if(this.ideas[n.id])this.ideas[n.id].paper=this.day;
  }
  chat(a,b){
    if(!active(a)||!active(b)||this.E.simulating)return;
    for(const [student,mentor] of [[a,b],[b,a]]){
      if(this.ideas[student.id]?.heard===this.day)continue;
      const work=this.V.firms().filter(f=>f.owner===mentor.id||f.staff.includes(mentor.id));
      const topics=work.length?work.map(f=>f.kind):Object.keys(this.ideas[mentor.id]?.known||{});
      if(!topics.length)continue;
      const friendly=(mentor.rel?.get?.(student.id)?.aff||0)>10;
      if(this.roll(student,'chat'+mentor.id)>(work.length ? 0.35:friendly ? 0.22:.10))continue;
      this.study(student,'talking to '+mentor.name,topics);
      if(this.ideas[student.id])this.ideas[student.id].heard=this.day;
    }
  }
  fact(n){
    if(!active(n))return '';
    const own=this.owns(n.id).map(f=>'I run '+f.name+' with '+f.staff.length+' helpers. '+f.sales+' sales. The business has £'+this.E.ledger.balance(f.id).toFixed(2)+'.');
    const work=this.V.firms().filter(f=>f.staff.includes(n.id)).map(f=>'I do paid work for '+f.name+'.');
    const latest=Object.entries(this.ideas[n.id]?.known||{}).at(-1);
    if(latest&&!own.length&&!work.length)own.push('I learnt about '+TRADES[latest[0]].label.toLowerCase()+' from '+latest[1].via+'.');
    return [...own,...work].join(' ');
  }
  // Preserve the option of doing nothing. The business guide and book
  // sections give ideas, including on saves made before the guide appeared.
  consider(){
    const V=this.V,E=this.E,day=this.day,state=V.state;
    const options=[];
    for(const n of E.npcList()){
      if(!available(E,n)||isBusy(n))continue;
      const s=this.ideas[n.id];
      if(!s||s.next>day)continue;
      const owned=this.owns(n.id);
      if(owned.length&&!owned.some(f=>f.sales>=4&&f.started<=day-7))continue;
      const offers=[];
      for(const [kind,info] of Object.entries(s.known)){
        if(info.day>=day||!V.capital.eligible(n,kind))continue;
        const q=V.capital.quote(n,kind);
        if(!q)continue;
        const competing=V.firms().filter(f=>f.kind===kind);
        const quiet=competing.filter(f=>f.recent.length<2).length;
        const score=this.roll(n,kind)+Number(fit(n,kind))*.28+Number(researchTrade(this.E.ctx,n,kind))*.21-competing.length*.25-quiet*.24;
        offers.push({kind,q,score,info,competitors:competing.length,quiet});
      }
      if(!offers.length)continue;
      offers.sort((a,b)=>b.score-a.score);
      options.push({n,s,offers:offers.slice(0,3),rank:offers[0].score+(n.jobKey==='jobless' ? 0.4:0)-owned.length*.5});
    }
    const pool=options.sort((a,b)=>b.rank-a.rank).slice(0,3);
    return decide(E,pool.map(({n,s,offers})=>{
      s.next=day+5;
      const {kind,competitors,quiet}=offers[0];
      const chance=.24+(fit(n,kind) ? 0.15:0)+(n.jobKey==='jobless' ? 0.24:0)-competitors*.05-quiet*.13-(E.market.afford(n).tight ? 0.14:0);
      const choices={wait:'Keep my savings and wait'};
      for(const {kind:k,q} of offers)choices[k]=TRADES[k].label+' for £'+q.cash+' from savings'+
        (q.backer?' plus £'+q.backer.amount+(q.backer.stake?' for 30% equity':' loan at 5% total over 21 days'):'');
      return {n,question:'Start a local venture in your spare time? Setup and running costs can be lost and customers are not guaranteed. You can wait.',
        options:choices,details:{experience:offers.map(x=>({idea:x.kind,how:x.info.via,competitors:x.competitors,quietRivals:x.quiet})),
          existing:this.fact(n),householdBuffer:E.market.afford(n).buffer},
        reasons:['risk','income','interest','family','savings'],reason:'interest',
        fallback:this.roll(n,'start')<chance?kind:'wait',
        apply:pick=>{
          const offer=offers.find(x=>x.kind===pick);
          if(offer&&V.state===state&&day===this.day&&V.capital.eligible(n,pick))V.capital.request(n,pick,offer.q);
        }};
    }));
  }
  recruit(f){
    const V=this.V,day=this.day;
    const people=this.E.npcList().filter(n=>canWork(this.E,n,f.kind)&&!isBusy(n)&&
      !V.firms().some(x=>x.owner===n.id||x.staff.includes(n.id)));
    const score=n=>this.roll(n,f.id)+Number(fit(n,f.kind))*.4+Number(n.jobKey==='jobless');
    const n=people.sort((a,b)=>score(b)-score(a))[0];if(!n)return;
    return decide(this.E,[{n,question:'Accept flexible work for '+f.name+'? Earn 60% of your completed sales around existing commitments.',
      options:{accept:'Join',pass:'Decline'},details:{recentSales:f.recent.length,price:f.price},
      fallback:this.roll(n,'join')<(n.jobKey==='jobless' ? 0.8:.5)?'accept':'pass',reasons:['income','time','family'],reason:'income',
      apply:pick=>{
        if(pick!=='accept'||day!==this.day||!V.current(f)||!canWork(this.E,n,f.kind)||
          V.firms().some(x=>x.staff.includes(n.id)||x.owner===n.id))return;
        f.staff.push(n.id);this.learn(n,f.kind,'working at '+f.name);
        V.news(f,n.name+' joined '+f.name+(f.kind==='taxi'?' as a driver.':' for flexible work.'),'newJob');
      }}]);
  }
  manage(){
    const V=this.V,E=this.E,day=this.day;
    const firms=V.firms().filter(f=>TRADES[f.kind].group!=='finance'&&
      day>f.started&&day>=(f.next||0)&&available(E,E.npc(f.owner))).sort((a,b)=>(a.next||0)-(b.next||0));
    return decide(E,firms.slice(0,4).map(f=>{
      const n=E.npc(f.owner),cash=E.ledger.balance(f.id),options={wait:'Carry on'};
      f.next=day+3;
      if(cash>=5&&day>=f.adUntil)options.ad='Pay £3 to promote the firm on the Exchange for 3 days';
      if(cash>=5&&f.staff.length<2&&f.recent.length>=2+3*f.staff.length&&
        (TRADES[f.kind].group==='service'||f.kind==='paper'||V.editions.ready(f)))options.hire='Offer paid flexible work';
      if(f.price>TRADES[f.kind].price*.8)options.cut='Reduce new prices by 10%';
      if(f.recent.length>=4&&f.price<TRADES[f.kind].price*1.25)options.raise='Raise new prices by 5%';
      if(day-f.last>10)options.close='Close and return remaining funds';
      const fallback=options.close&&cash<6?'close':options.hire?'hire':options.raise?'raise':
        options.ad&&this.roll(n,'advert')<.45?'ad':options.cut&&!f.recent.length?'cut':'wait';
      return {n,question:'How will you run '+f.name+' this week?',options,fallback,
        details:{price:f.price,salesThisWeek:f.recent.length,funds:cash,revenue:f.revenue,costs:f.costs,helpers:f.staff.length},
        reasons:['risk','growth','income','costs'],reason:'growth',apply:pick=>{
          if(day!==this.day||!V.current(f)||f.owner!==n.id||!available(E,n))return;
          if(pick==='hire')this.recruit(f);
          if(pick==='ad'&&V.cost(f,'newsagent',3,'local advertising')){
            f.adUntil=day+3;V.news(f,f.name+' is advertising on the Village Exchange.');
          }
          if(pick==='close'&&day-f.last>10)V.capital.close(f);
          if(pick==='cut'||pick==='raise')f.price=round(f.price*(pick==='cut' ? 0.9:1.05));
        }};
    }));
  }
  customers(hour){
    const V=this.V,E=this.E,day=this.day,state=V.state,slot=V.slot;
    const taxis=hour===8||hour===17;
    const firms=V.firms().filter(f=>taxis?f.kind==='taxi':TRADES[f.kind].group!=='finance');
    if(!firms.length)return;
    const rows=[];
    for(const n of E.npcList()){
      if(!active(n)||n.life?.hospital||isBusy(n)||state.purchases[n.id]===day||E.ctx.justice?.isHeld?.(n.id))continue;
      const budget=E.market.afford(n),spare=budget.cash-budget.buffer;
      if(spare<1||this.roll(n,'look'+hour)>(taxis ? 0.75:.45))continue;
      const items=[];
      const add=(f,x,score)=>{
        if(x.price>spare||f.owner===n.id||f.staff.includes(n.id))return;
        const relative=x.price/TRADES[f.kind].price;
        const affinity=n.rel?.get?.(f.owner)?.aff||0;
        const interest=score+Number(f.adUntil>day)*.17+this.roll(n,'item'+f.id+x.id)*.22+
          Math.max(-.2,Math.min(.2,affinity/200))+(1-relative)*(budget.tight ? .7 : .3);
        items.push({f,x,score:interest});
      };
      for(const f of firms)if(TRADES[f.kind].group==='service'){
        for(const o of V.services.options(f,n.id))add(f,o,o.need);
      }
      if(!taxis)for(const x of V.editions.view(n.id,true)){
        const f=state.firms[x.firm];
        if(!x.owned&&f){
          const relevance=V.editions.interest(n,x.id);
          if(relevance>0)add(f,x,relevance+(fit(n,f.kind) ? .19 : 0));
        }
      }
      if(!items.length)continue;
      const {f,x,score}=items.sort((a,b)=>b.score-a.score)[0];
      const options={buy:x.label||x.title,skip:'Go without'};
      rows.push({n,score,options,question:'Spend your own money on this offer from '+f.name+'?',
        details:{price:x.price,renewsEveryDays:x.period||0,advert:f.adUntil>day,description:x.description,
          buffer:budget.buffer,provider:E.npc(f.owner)?.name},reasons:['need','taste','bills','risk'],reason:'need',
        fallback:this.roll(n,'buy'+hour)<Math.min(.88,score*.62)?'buy':'skip',
        apply:pick=>{
          if(pick!=='buy'||state!==V.state||slot!==V.slot||!V.current(f)||!active(n)||state.purchases[n.id]===day||
            E.ledger.balance(n.id)<x.price+E.market.afford(n).buffer||f.price!==x.price)return;
          const result=TRADES[f.kind].group==='creative'?V.editions.buy(n.id,x.id):V.services.order(f,n.id,x.id);
          if(result?.ok&&!result.pending){
            state.purchases[n.id]=day;
            this.memory(n,'I bought '+(x.label||x.title)+' from '+f.name+' for £'+x.price.toFixed(2)+'.');
          }
        }});
    }
    return decide(E,rows.sort((a,b)=>b.score-a.score).slice(0,6));
  }
}
