import { clamp, hash } from './util.js';
import { StreetResidents } from './street-residents.js';
import { StreetWorks } from './street-works.js';
import { isPainting, material, streetGroup, streetLimits, streetTitle } from './street-catalogue.js';
import { StreetWeather, presentation } from './street-weather.js';
import { noticeStreet, scanStreets } from './street-observations.js';

const fresh=()=>({day:0,hour:-1,seq:0,items:[],history:{},decisions:[],orders:[],calls:0});
const living=n=>n&&n.role==='townsfolk'&&n.age>=18&&!n.despawned&&!n.departed&&!n.life?.dead;

export class Streets {
  constructor(T){
    this.T=T;this.U=T.U;
    this.residents=new StreetResidents(this);
    this.works=new StreetWorks(this);
    this.weather=new StreetWeather(this);
    this.load();
  }
  load(saved){
    this.s=saved?structuredClone(saved):fresh();
    this.pending=[];this.dirty=true;this.renderer=null;this.nextLook=0;
    this.reindex();
  }
  serialize(){return structuredClone(this.s);}
  reindex(){
    this.homes=new Map();
    this.index=new Map();
    for(const i of this.s.items){
      this.index.set(i.id,i);
      if(!this.homes.has(i.home))this.homes.set(i.home,[]);
      this.homes.get(i.home).push(i);
    }
  }
  areas(){return this.T.districts.list();}
  area(home){return this.T.districts.forHome(home);}
  items(home){return this.homes.get(home)||[];}
  get(id){return this.index.get(id);}
  all(d){return d.homes.flatMap(home=>this.items(home));}
  condition(d){return presentation(d,this.all(d));}
  people(d){
    return d.residents.map(id=>this.U.npc(id)).filter(n=>living(n)&&d.homes.includes(n.home));
  }
  valid(n,home){
    return !!(living(n)&&this.U.npc(n.id)===n&&home&&n.home===home&&this.area(home));
  }
  available(n){
    return this.valid(n,n?.home)&&!this.U.sick(n)&&!this.U.asleep(n)&&!n.life?.collapsed&&
      !n.life?.holiday?.away&&!n.onBus&&!n.driving&&!n.carried&&!this.U.ctx.justice?.isHeld?.(n.id);
  }
  mount(home,kind,boardOnly=false){
    return this.U.ctx.pixel?.streetLife?.mount?.(home,kind,boardOnly);
  }
  canPlace(home,kind){
    const group=streetGroup(kind),items=this.items(home);
    if(!group||!this.area(home)||items.some(i=>i.kind===kind)||
      items.filter(i=>i.group===group).length>=streetLimits[group])return false;
    // Reserve the display space for one painting. A second one could
    // otherwise displace a work that neighbours voted to keep on its site.
    return !isPainting(kind)||(!items.some(i=>isPainting(i.kind))&&this.mount(home,kind)!==null);
  }
  add(home,kind,n,style,source,extra={}){
    if(!this.canPlace(home,kind))return null;
    const day=this.U.day(),i={condition:100,protected:false,tended:day,...extra,
      id:'street'+(++this.s.seq),day,home,kind,group:streetGroup(kind),source,
      style:Number.isInteger(style)?clamp(style,0,5):0,by:n?.id,name:n?.name};
    if(isPainting(kind)&&!i.mount)i.mount=this.mount(home,kind);
    this.s.items.push(i);
    if(!this.homes.has(home))this.homes.set(home,[]);
    this.homes.get(home).push(i);this.index.set(i.id,i);
    if(i.group!=='decor')noticeStreet(this,i);
    this.dirty=true;
    return i;
  }
  moveBoard(i,to){
    const old=this.items(i.home);
    old.splice(old.indexOf(i),1);
    if(!this.homes.has(to))this.homes.set(to,[]);
    this.items(to).push(i);
    this.change(i,{home:to});
  }
  change(i,fields){
    if(!i||this.get(i.id)!==i)return false;
    Object.assign(i,fields);
    i.condition=clamp(Math.round(i.condition),0,100);
    this.dirty=true;return true;
  }
  remove(i){
    if(!i||this.get(i.id)!==i)return false;
    this.s.items.splice(this.s.items.indexOf(i),1);
    this.items(i.home).splice(this.items(i.home).indexOf(i),1);
    this.index.delete(i.id);this.dirty=true;
    if(i.group!=='decor'&&this.U.ctx.minds?.knowledge){
      const {id,home,kind,style,painted}=i;
      const cleared=this.s.cleared??=[];
      cleared.unshift({id,home,kind,style,painted,removed:this.U.ctx.time.worldSeconds});
      if(cleared.length>48)cleared.pop();
      noticeStreet(this,i,true);
    }
    return true;
  }
  pay(n,amount,reason,kind=reason){
    if(!this.valid(n,n?.home)||!Number.isFinite(amount)||amount<0)return false;
    if(!amount)return true;
    const cost=Math.round(amount*100)/100;
    if(!cost||cost>this.U.balance(n.id))return false;
    const E=this.U.ctx.econ;
    const local=E.ventures?.streetOrder?.(n.id,material(kind),cost);
    // Without an available local maker, buy supplies from the same finite
    // reserve used by the village's other imports. No money is escrowed here.
    if(!local&&E.pay(n.id,'outside',cost,'street materials')!==cost)return false;
    const rows=this.s.orders;
    rows.unshift({day:this.U.day(),payer:n.id,recipient:local?.id||'outside',shop:local?.name,cost,reason});
    rows.length=Math.min(rows.length,48);
    return true;
  }
  record(home,n,source,text,item,witnessIds=[]){
    const area=this.area(home);if(!area||!text)return;
    const day=this.U.day(),rows=this.s.history[area.id]??=[];
    const entry={day,home,source,text,actor:n?.id,item:item?.id,kind:item?.kind};
    if(item?.group==='issue'&&item.kind!=='graffiti'&&!this.get(item.id)&&n)
      this.T.districts.signal?.(area.id,'help');
    rows.unshift(entry);rows.length=Math.min(32,rows.length);
    const shared=item?.group==='public'||item?.protected;
    const seen=new Set([n?.id,...witnessIds]);
    for(const id of seen){
      const witness=this.U.npc(id);
      if(!witness||witness.life?.dead||witness.departed)continue;
      this.U.remember(id,text,{kind:'town',about:[n?.id,item?.by].filter(x=>x&&x!==id),
        priority:shared?'high':'low',key:'street/'+day+'/'+(item?.id||home)+'/'+hash(text)});
    }
    this.U.ctx.bus.emit('street:change',{...entry,area:area.id});
  }
  choose(n,kind,question,options,fallback,details,apply){
    const {U,s}=this,day=U.day(),home=n?.home;
    if(!this.available(n)||!Object.hasOwn(options,fallback))return;
    let answered=false;
    const finish=(key,src)=>{
      if(answered||this.s!==s||U.day()!==day||!this.valid(n,home)||!Object.hasOwn(options,key))return;
      if(U.ctx.time.paused||U.ctx.time.hold){this.pending.push(()=>finish(key,src));return;}
      if(!this.available(n))return;
      answered=true;
      const source=src==='jev'?'model':'local';
      const topic=details.proposed||details.work||details.subject?.kind;
      const context=kind==='streetDecor'?[details.invitedBy?'Invited by '+details.invitedBy:'',
        (details.hobbies||[]).slice(0,2).join(', '),details.weather].filter(Boolean).join(' · '):topic;
      const decision={day,home,kind,source,actor:n.id,name:n.name,context,choice:options[key],key};
      s.decisions.unshift(decision);
      s.decisions.length=Math.min(48,s.decisions.length);
      if(apply(key,source)===false)decision.lapsed=true;
    };
    if(s.calls>=12)return finish(fallback,'fallback');
    s.calls++;
    // The usual council channel already respects the provider cap, offline
    // catch-up, fast forward and local-only settings.
    this.T.council.choose(n,kind,question,options,fallback,details,finish);
  }
  fact(n){
    const d=this.area(n.home);if(!d)return;
    const K=this.U.ctx.minds?.knowledge;
    if(K)return K.list(n.id,{limit:24}).filter(m=>m.kind==='street'&&!m.corrected&&!m.private)
      .slice(0,3).map(m=>'Day '+m.day+(m.mode==='seen'?' I noticed':' I heard')+' · '+m.text).join(' ');
    const here=this.items(n.home),works=this.all(d).filter(i=>i.group==='public'||i.protected);
    const home=here.map(i=>streetTitle(i)+(i.condition<30?' (worn)':''));
    const nearby=works.filter(i=>i.home!==n.home).slice(-3).map(i=>streetTitle(i)+' at '+this.U.placeName(i.home));
    return [home.length?'Outside my home: '+home.join(', '):'',nearby.length?'Nearby: '+nearby.join(', '):''].filter(Boolean).join('. ');
  }
  tick(){
    const {s,U}=this,ctx=U.ctx,time=ctx.time;
    const renderer=ctx.pixel?.streetLife;
    if(renderer&&renderer!==this.renderer){
      // Migrate existing work even when its street has never been on screen.
      for(const i of s.items)if(isPainting(i.kind)&&!i.mount)i.mount=this.mount(i.home,i.kind);
      for(const st of Object.values(s.works||{})){
        const p=st.plan;
        if(p&&!p.mount&&isPainting(p.kind))p.mount=this.get(p.target)?.mount||this.mount(p.home,p.kind);
      }
    }
    if(!time.paused&&!time.hold){
      scanStreets(this);
      if(this.pending.length)for(const fn of this.pending.splice(0))fn();
      const day=U.day(),h=Math.floor(U.hour()),slot=24*day+h;
      if(s.hour!==slot&&this.areas().length){
        const daily=day!==s.day;
        s.hour=slot;
        if(daily){
          s.calls=0;
          if(s.day)this.weather.dawn(day);
          s.day=day;
        }
        this.weather.hour(day,h);
        this.residents.tick(day,h);
        this.works.tick(day,h);
      }
    }
    if(renderer&&(this.dirty||renderer!==this.renderer)){
      renderer.sync(this.s.items);
      this.renderer=renderer;this.dirty=false;
    }
  }
}
