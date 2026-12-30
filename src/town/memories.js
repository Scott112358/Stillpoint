import { DAY, makeU, hash, clamp } from './util.js';
import { sampleCompany, canShare, impression, missedCue, sharedChat, sharedWork, dinner } from './reminiscence.js';
import { consider, progress, startRitual, validSession, finishRitual } from './rituals.js';

const id = n => typeof n==='string'?n:n?.id;
const clean=(v,k=180)=>typeof v==='string'?v.trim().slice(0,k):'';
const alive=n=>n?.role==='townsfolk'&&!n.life?.dead&&!n.despawned&&!n.departed;
const fixed=e=>e?.tradition&&['proposed','agreed','kept','wish'].includes(e.tradition.state);
const lineage=e=>e.kind==='recipe'||e.kind==='place';
const everyday=e=>e.kind==='work'||e.kind==='table';
const weight=e=>e.meaning+(e.tradition?.count?25:0)+(['wedding','date'].includes(e.kind)?20:0)+(lineage(e)?55:0);
const cap=18;

// An event key links two personal accounts. There is no shared narrative
// to overwrite and no implicit access to the other person's account.
export class Memories {
  constructor(ctx){
    this.ctx=ctx;this.U=makeU(ctx);this.load();
    ctx.bus?.on?.('npc:chat',e=>sharedChat(this,e));
    ctx.bus?.on?.('town:support',e=>sharedWork(this,e));
    ctx.bus?.on?.('town:outingEncounter',({a,b,place})=>this.meeting(this.U.npc(a),this.U.npc(b),'outing',place));
    ctx.bus?.on?.('generations:farewell',({ids})=>{
      this.people.delete(ids?.[0]);
      for(const who of ids?.slice(1)||[])for(const e of this.list(who))
        if(e.person===ids[0]&&e.tradition)this.retire(e);
    });
  }
  live(){
    const c=this.ctx;
    return !c.time.paused&&!c.time.hold&&!c.time.travelRun&&!c.catchingUp&&!c.lives?.inFastForward?.()&&
      (!c.brain?.fastForward||c.observer?.rate>1);
  }
  load(data){
    this.people=new Map(structuredClone(data?.people||[]));
    this.pending=structuredClone(data?.pending||[]);
    this.day=data?.day;this.calls=data?.calls||0;
    this.queued=new Map();this.seen=new Map();this.plates=new WeakMap();
  }
  serialize(){return structuredClone({people:[...this.people],pending:this.pending,day:this.day,calls:this.calls});}
  identity(n){
    return this.ctx.generations?.s?.people?.[id(n)]?.born??this.U.npc(id(n))?.name;
  }
  list(n){
    const f=this.people.get(id(n));
    return f&&f.owner===this.identity(n)?f.entries:[];
  }
  get(n,key){return this.list(n).find(e=>e.id===key);}
  note(e,kind,text,source){
    if(!e)return;
    e.history.unshift({t:this.U.now(),kind,text:clean(text),...(source?{source}:{})});
    e.history.length=Math.min(10,e.history.length);
  }
  retire(e){
    if(e.tradition.state==='ended')return;
    e.tradition.state='ended';
    this.note(e,'ended','I’ll keep the memory.');
  }
  share(a,b,event,views=[],{preview=false}={}){
    const key=clean(event?.id,130),kind=clean(event?.kind,32),place=clean(event?.place,64);
    const visitor=id(b)==='player';
    if(!this.live()||!key||!kind||event.sim||id(a)===id(b))return;
    const pair=visitor?[a]:[a,b];
    if(!pair.every(n=>alive(n)&&this.U.npc(n.id)===n&&(n.age>=18||event.private===true&&!visitor)))return;
    const saved=[];
    for(const [i,n] of pair.entries()){
      const peer=i?a:b, f=this.people.get(n.id);
      const book=f?.owner===this.identity(n)&&f?f:{owner:this.identity(n),entries:[],recent:[]};
      if(book.recent.includes(key)||this.get(n,key))return;
      const v=views[i]||impression(this,n,peer,kind,place,i,event);
      if(!clean(v.text))return;
      const e={id:key,kind,place,person:id(peer),name:visitor?'the visitor':peer.first||peer.name,
        identity:this.identity(peer),day:this.U.day(),year:this.ctx.generations?.s?.years,t:this.U.now(),hour:this.U.hour(),
        detail:clean(event.detail,100),private:!!event.private,text:clean(v.text),feeling:clean(v.feeling,32),
        meaning:clamp(Math.round(Number(v.meaning)||45),1,100),recalls:0,lastRecall:null,history:[]};
      const entries=book.entries;
      if(everyday(e)&&entries.filter(everyday).length>=4){
        const out=entries.filter(everyday).at(-1);
        if(this.U.day()-out.day<28)return;
        saved.push({n,book,e,out});
        continue;
      }
      if(entries.length>=cap){
        const protect=entries.filter(lineage).sort((a,b)=>a.t-b.t).slice(0,10);
        const out=entries.filter(x=>!protect.includes(x)&&!fixed(x)&&!fixed(this.get(x.person,x.id)))
          .sort((x,y)=>weight(x)-weight(y)||x.t-y.t)[0];
        if(!out||weight(e)<weight(out)&&(everyday(e)||this.U.day()-out.day<30))return;
        saved.push({n,book,e,out});
      }else saved.push({n,book,e});
    }
    if(!preview)for(const {n,book,e,out} of saved){
      if(out){
        const other=this.get(out.person,out.id);
        if(other?.tradition)other.tradition.state='ended';
        book.entries.splice(book.entries.indexOf(out),1);
      }
      book.entries.unshift(e);book.recent.unshift(key);book.recent.length=Math.min(48,book.recent.length);
      this.people.set(n.id,book);
    }
    return saved.map(x=>x.e);
  }
  recall(n,key,{cue,text}={}){
    const e=this.get(n,key),t=this.U.now();
    if(!e||!this.live()||!alive(this.U.npc(id(n)))||e.t>t||
      e.lastRecall!=null&&t-e.lastRecall<3600)return;
    e.lastRecall=t;e.recalls=Math.min(9999,e.recalls+1);e.cue=clean(cue,40);
    this.note(e,'recall',text||e.text);return e;
  }
  together(a,b,place){return this.live()&&canShare(this.ctx,a,b,place);}
  dinner(n,meal,place,tray){dinner(this,n,meal,place,tray);}
  meeting(a,b,kind,place,firstDate=false){
    if(!this.live()||!canShare(this.ctx,a,b,place))return;
    const d=this.U.day(),pair=[a.id,b.id].sort().join('/');
    const key=kind+'/'+pair+'/'+d;
    const first=firstDate&&kind==='date'&&!this.list(a).some(e=>e.person===b.id&&e.kind==='date')&&
      !this.list(b).some(e=>e.person===a.id&&e.kind==='date');
    const detail=({date:first?'A first date':'A date',wedding:'Their wedding',reunion:'A reunion',
      company:'Time spent together',evening:'An evening together',outing:'An outing'})[kind];
    const out=this.share(a,b,{id:key,kind,place,private:true,detail,first});
    if(!out)return;
    if(first)for(const e of out)e.first=true;
    for(const [i,n] of [a,b].entries()){
      const p=i?a:b;
      this.ctx.town?.attachment?.contact(n,p,{kind:'visit',id:'shared/'+key,place,quality:2,text:'We made time for each other.'});
    }
    if(!['date','wedding','reunion'].includes(kind))startRitual(this,a,b,out);
    return out;
  }
  observe(all){
    const d=this.U.day();
    if(this.day!==d){
      this.day=d;this.calls=0;this.queued.clear();
      for(const who of this.people.keys())if(!this.U.npc(who)||!this.list(who).length)this.people.delete(who);
    }
    if(!this.live()){this.seen.clear();this.queued.clear();return;}
    progress(this);
    sampleCompany(this,all);
    for(const n of all){
      if(!alive(n)||n.age<18)continue;
      const f=this.people.get(n.id);
      if(!f||f.lastCue===d)continue;
      const candidates=f.entries.filter(e=>e.day<d&&e.person!=='player'&&e.meaning>=40&&
        (e.lastRecall==null||this.U.now()-e.lastRecall>3*DAY));
      for(const e of candidates.sort((a,b)=>b.meaning-a.meaning)){
        const cue=missedCue(this,n,e);
        if(!cue||!this.recall(n,e.id,cue))continue;
        f.lastCue=d;
        if(e.tradition?.host===n.id&&e.tradition.state==='dormant'&&d-e.tradition.lastDay>=28&&
          f.entries.filter(x=>x.tradition&&!['dormant','ended'].includes(x.tradition.state)).length<2&&
          hash([n.id,e.id,d])%100<e.meaning){
          e.tradition.state='wish';e.tradition.misses=0;
          e.tradition.nextDay=d+((e.tradition.weekday-this.U.wd()+7)%7||7);
          this.note(e,'wish','Perhaps we could make time for that again.');
        }
        break;
      }
    }
  }
  tick(n){return consider(this,n);}
  allowed(m){return validSession(this,m);}
  finish(m,met){finishRitual(this,m,met);}
}
