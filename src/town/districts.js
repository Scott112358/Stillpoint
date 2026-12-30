import { clamp, money } from './util.js';
import { attraction, character, interestsAcrossVillage, mapHomes, median, themes } from './district-profile.js';

const round=x=>Math.round(x*1000)/1000;
const active=n=>n.role==='townsfolk'&&!n.despawned&&!n.departed&&!n.life?.dead;
const role={promenade:'arts',square:'books',pier:'coast',marina:'coast',park:'sport'};
const empty=()=>({areas:[],signals:[],moves:[],history:{},day:0,slot:-1});
const shortfall=(people,deposit,U)=>people.filter(n=>U.balance(n.id)<deposit).length;
const step=(old,target,limit)=>round(old+clamp((target-old)*.23,-limit,limit));

export class Districts {
  constructor(T){
    this.T=T; this.U=T.U;
    const {layout,bus}=T.U.ctx;
    this.plots=mapHomes(layout||{});
    this.load();
    bus.on('society:event',event=>this.event(event));
    bus.on('justice:report',e=>{
      if(!Number.isFinite(e.at?.x)||!Number.isFinite(e.at?.z))return;
      let near,range=38;
      for(const p of this.plots.values()){
        const dist=Math.hypot(e.at.x-p.x,e.at.z-p.z);
        if(dist<range){range=dist;near=p;}
      }
      if(near)this.signal(near.id,'report');
    });
    bus.on('generations:roster',()=>{this.s.slot=-1;});
  }
  load(data){
    this.s=data?structuredClone(data):empty();
    this.index();
  }
  serialize(){return structuredClone(this.s);}
  index(){
    this.byHome=new Map();
    for(const d of this.s.areas){
      for(const id of d.homes)this.byHome.set(id,d);
      // A vote takes effect straight away. Never store a discount in a deed.
      Object.defineProperty(d,'bankRentFactor',{get:()=>d.rentFactor*(this.campaign(d.id)?.stage==='relief'?.85:1)});
    }
  }
  campaign(id){return this.T.council?.affordable?.view(id);}
  forHome(id){return this.byHome.get(id);}
  list(){return this.s.areas;}
  preference(n,id){return attraction(this.forHome(id),n,this.U);}
  describe(id){
    const d=this.forHome(id);
    if(!d)return;
    const c=this.campaign(d.id);
    return d.name+' · '+d.identity+'. Typical deposit '+money(d.deposit)+'.'+
      (d.short?' '+d.short+' of '+d.renters+' adult tenants below that deposit.':'')+
      (c?.stage==='relief'?' Bank rent relief until 09:00 on day '+c.until+'.':c?' A local rent petition is under way.':'');
  }
  signal(id,kind){
    const a=this.s.signals;
    a.push({day:this.U.day(),id,kind});
    if(a.length>384)a.shift();
  }
  event(e){
    if(e.kind==='home')this.s.slot=-1;
    if(!['outing','meeting','help','support','room'].includes(e.kind))return;
    // Count actual participation once per street. Neither private plans nor
    // their participants' names are broadcast to other residents.
    const kind=e.kind==='outing'?role[e.place]:e.kind;
    if(!kind)return;
    const ids=new Set((e.npcs||[]).map(id=>this.plots.get(this.U.npc(id)?.home)?.id));
    for(const id of ids)if(id)this.signal(id,kind);
  }
  trackMoves(day,people){
    const s=this.s,ctx=this.U.ctx;
    const rows=ctx.generations?.moves?.view?.().history||[];
    const typical=median(people.filter(n=>n.age>=18).map(n=>this.U.balance(n.id)));
    s.moves=s.moves.filter(m=>day-m.day<14);
    for(const e of rows){
      if(e.day<day-1||e.day<s.start||['stay','return'].includes(e.kind))continue;
      const from=this.plots.get(e.from)?.id,to=this.plots.get(e.to)?.id;
      if(!from||!to||from===to)continue;
      const key=[e.day,e.ids[0],e.from,e.to].join('/');
      if(s.moves.some(x=>x.key===key))continue;
      const adults=e.ids.filter(id=>this.U.npc(id)?.age>=18);
      const cash=median(adults.map(id=>this.U.balance(id)));
      s.moves.unshift({key,day:e.day,from,to,above:cash>typical,cost:e.reason==='bills'&&(e.cheaperShare??(e.rentAfter<e.previousRent))});
    }
    s.moves.length=Math.min(48,s.moves.length);
  }
  tick(){
    const {U,s}=this,ctx=U.ctx,day=U.day(),slot=day*24+Math.floor(U.hour());
    if(s.slot===slot||!ctx.econ?.mortgages)return;
    const daily=day!==s.day;
    s.start??=day;
    const people=U.list().filter(active);
    const village=interestsAcrossVillage(people);
    const areas=new Map();
    for(const [home,p] of this.plots){
      if(p.site&&this.T.council?.office?.planning?.stage(p.site)!==4)continue;
      if(!areas.has(p.id))areas.set(p.id,{id:p.id,name:p.name,homes:[],quiet:0});
      const d=areas.get(p.id);
      d.homes.push(home);d.quiet+=p.quiet;
    }
    const firms=ctx.econ.ventures?.localFirms?.()||[];
    s.signals=s.signals.filter(e=>day-e.day<7);
    this.trackMoves(day,people);
    for(const d of areas.values()){
      const old=s.areas.find(a=>a.id===d.id),locals=people.filter(n=>d.homes.includes(n.home));
      d.residents=locals.map(n=>n.id);
      const businesses=firms.filter(f=>d.residents.includes(f.owner));
      const signals=s.signals.filter(e=>e.id===d.id);
      d.quiet/=d.homes.length;
      // Smooth once per calendar day, regardless of simulation step or UI reads.
      const archive=s.history[d.id]??=[];
      const baseline=archive.at(archive.at(-1)?.day===day?-2:-1);
      Object.assign(d,character(d,locals,businesses,baseline,signals,village));
      if(this.T.streets)d.frontage=this.T.streets.condition(d);
      d.firms=businesses.length;
      const occupied=new Set(locals.map(n=>n.home)).size;
      const fill=occupied/d.homes.length;
      d.vacant=d.homes.length-occupied;
      const moves=s.moves.filter(m=>m.to===d.id);
      d.incoming=moves.length;d.above=moves.filter(m=>m.above).length;
      d.leaving=s.moves.filter(m=>m.from===d.id&&m.cost).length;
      // A normal mix of households and businesses is neutral. Quiet lanes
      // can compete with lively streets, and vacancies pull in the other direction.
      const intensity=d.leader?Math.max(...Object.values(d.profiles).map(v=>v.intensity)):.5;
      const appeal=(d.quiet-.59)*.42+.24*(intensity-.50)+.095*(d.solidarity-.24)+
        .08*(clamp(d.firms/(locals.length||1)*3)-.60)+.19*(fill-.9)+.07*clamp(d.incoming/2)+
        .045*clamp(d.above/2)-.03*clamp(d.incidents/3)+(d.frontage?.appeal||0);
      const target=clamp(1+appeal,.76,1.42);
      const before=old?.priceFactor??1;
      d.priceFactor=daily&&old?step(before,target,.015):before;
      const rent=old?.rentFactor??1;
      d.rentFactor=daily&&old?step(rent,1+(d.priceFactor-1)*.64,.008):rent;
    }
    s.areas=[...areas.values()];this.index();
    for(const d of s.areas)this.measure(d,day,daily);
    s.day=day;s.slot=slot;
  }
  measure(d,day,daily){
    const {U,s}=this,E=U.ctx.econ,M=E.mortgages;
    const quotes=d.homes.map(id=>{M.register?.(id);return M.quote(id);});
    d.deposit=median(quotes.map(q=>q.deposit));
    d.value=median(quotes.map(q=>q.price));
    const locals=d.residents.map(id=>U.npc(id)).filter(n=>n?.age>=18);
    const renters=locals.filter(n=>!quotes[d.homes.indexOf(n.home)].owned);
    const young=renters.filter(n=>n.age<30);
    d.young=young.length; d.renters=renters.length;
    d.short=shortfall(renters,d.deposit,U); d.youngShort=shortfall(young,d.deposit,U);
    d.affordability=round(1-d.short/Math.max(1,d.renters));
    const history=s.history[d.id];
    if(daily||!history.length){
      history.push({day,price:d.priceFactor,rent:d.rentFactor,deposit:d.deposit,identity:d.identity,leader:d.leader,
        profiles:Object.fromEntries(Object.entries(d.profiles).map(([k,p])=>[k,{intensity:round(p.intensity)}]))});
      while(history[0].day<day-27)history.shift();
    }
    const initial=history[0];
    d.since=initial.day;
    d.growth=Math.round(1000*(d.priceFactor/initial.price-1))/10;
    const late=d.homes.filter(id=>E.householdInfo?.(id)?.arrears>0).length;
    d.pressure=round(clamp(.50*(1-d.affordability)+.14*d.youngShort/Math.max(1,d.young)+
      .4*late/d.homes.length+Math.max(0,d.rentFactor-1)*1.6+.17*Math.min(1,d.leaving)));
    d.changing=d.growth>=5&&d.above>0&&(d.leaving>0||d.short>0);
    if(!daily||history.length<2)return;
    const prior=history.at(-2);
    // A deposit that has moved out of reach is personal evidence. Don't
    // infer that an unrelated marriage or a move was a forced displacement.
    if(d.deposit>prior.deposit&&d.priceFactor>prior.price)for(const n of renters){
      const balance=U.balance(n.id);
      if(balance>=prior.deposit&&balance<d.deposit)
        U.remember(n.id,'With my savings I could have covered yesterday’s typical deposit in '+d.name+
          '. Today it is '+money(d.deposit)+' and out of reach.',{priority:'high',key:'deposit/'+day});
    }
  }
  view(){
    return this.list().map(d=>{
      const h=this.s.history[d.id],r=this.U.ctx.econ.mortgages.rents(d.homes[0],1);
      const previous=h.slice().reverse().find(p=>p.identity!==d.identity);
      return {...d,bank:r.bank,private:r.private,campaign:this.campaign(d.id),
        trend:h.map(p=>p.price),previous:previous&&{day:previous.day,identity:previous.identity},
        interests:Object.entries(d.profiles).map(([key,v])=>({label:themes[key].label,...v,lead:key===d.leader}))
          .sort((a,b)=>Number(b.lead)-Number(a.lead)||b.distinction-a.distinction)};
    });
  }
}
