import { parcels, wooded } from '../core/woodland.js';
import { hash, money } from './util.js';
import { adult, account, terms, uses, usable, shortlist, productive, landFacts, priorities } from './land-use.js';
import { dayWork, present, tend } from './land-work.js';
import { ETUNE } from './election.js';
import { pathMemory } from '../minds/rural-choices.js';
import { habitatRisk } from './research-wildlife.js';
import { objections } from './heritage-fieldwork.js';

const byId=new Map(parcels.map(p=>[p.id,p]));
const initial=p=>({id:p.id,owner:'council',use:p.protected?'reserve':'woodland',stage:'wild',work:0,cuts:{}});
const reasons=['cost','jobs','heritage','housing','demand','wildlife','access','education','risk','family'];

export class Land {
  constructor(T){
    this.T=T;this.U=T.U;this.revision=0;this.load();
    for(const {id,gate} of parcels)this.U.ctx.interact?.register?.({
      id:'walk_'+id,kind:'task',radius:3.5,height:1.2,priority:1,
      getPosition:o=>o.set(gate.x,.2,gate.z),
      actions:()=>T.rural.type(id)?[]:this.actions(id)
    });
  }
  load(data){
    this.s=data?structuredClone(data):{lots:{},history:[],next:2,seed:0};
    for(const p of parcels)this.s.lots[p.id]??=initial(p);
    this.revision++;
  }
  get(id){return byId.has(id)?this.s.lots[id]:undefined;}
  homes(){return parcels.filter(p=>this.home(p.id)).map(p=>p.id);}
  home(id){
    const a=this.get(id);
    return a?.stage==='open'&&a.use==='house'?a.tenure:null;
  }
  occupants(id){
    const a=this.get(id),R=this.T.rural;
    if(!a)return [];
    const worker=R.forestWork?.(id)?.id;
    return [worker,a.shift?.id,a.shift?.guest].filter(Boolean).map(i=>this.U.npc(i))
      .filter(n=>n&&present(this,n,id));
  }
  actions(id){
    const p=byId.get(id);
    if(!p)return [];
    return [{key:'E',label:p.name+' · Land register',run:()=>{
      const a=this.get(id);
      const m=this.s.pending;
      const notice=m?.id===id?' · Proposed '+uses[m.use].toLowerCase()+' (awaiting a vote)':'';
      this.U.ctx.ui?.toast?.(p.name+' · '+this.describe(a)+notice+' · '+this.U.name(this.owner(a))+
        (p.protected?' · Permanent sanctuary':' · Public right of way'),{secs:6});
    }}];
  }
  owner(a){
    return this.home(a.id)&&a.tenure.kind!=='social'?this.U.ctx.econ.mortgages.quote(a.id).owner:a.owner;
  }
  describe(a){
    const count=Object.keys(a.cuts).length;
    return uses[a.use]+(a.stage==='building'?' · '+a.work+'/'+a.shifts+' shifts':
      a.use==='forestry'?' · '+count+' trees in recovery'+(a.resting?' · Rewilding':''):a.output?' · '+a.output:'');
  }
  record(text,id,source='local',who){
    this.s.history.unshift({day:this.U.day(),text,id,source});
    this.s.history.length=Math.min(50,this.s.history.length);
    if(who)this.U.remember(who,text,{kind:'project',key:'land/'+id+'/'+this.U.day()+'/'+text.slice(0,32)});
  }
  inherit(id,to){
    for(const a of Object.values(this.s.lots))if(a.owner===id&&!this.home(a.id)){
      a.owner=to||'council';
      this.record(this.U.name(a.owner)+' took over '+byId.get(a.id).name+'.',a.id);
    }
  }
  propose(id,n,use,source='local',reason='demand'){
    const a=this.get(id),p=byId.get(id),U=this.U;
    if(!a||this.s.pending||!adult(n)||U.npc(n.id)!==n||a.stage!=='wild'||a.use!=='woodland'||!usable(p,use))return false;
    const owner=productive(use)||use==='house'?n.id:'council';
    const {capital,fee}=terms(p,use),price=owner==='council'?0:fee;
    if(U.balance(owner)<price+capital)return false;
    const text=n.name+' proposed '+uses[use].toLowerCase()+' at '+p.name+' ('+reason+').';
    this.s.pending={id,use,owner,by:n.id,day:U.day(),source,price,capital};
    this.record(text,id,source,n.id);
    this.T.chat?.post?.({from:n.id,text,kind:'news'});
    return true;
  }
  solicit(){
    const {U,s}=this,day=U.day();
    if(s.pending||day<s.next||Object.values(s.lots).filter(a=>a.stage==='building').length>=2)return;
    const vacant=parcels.filter(p=>!p.protected&&this.get(p.id).use==='woodland');
    const people=U.list().filter(n=>adult(n)&&!U.sick(n)&&!n.life?.holiday?.away);
    if(!people.length||!vacant.length)return;
    s.next=day+3;
    const seed=s.seed||=hash([this.T.society?.state?.variant,people[0].name,people.at(-1).name]);
    const p=vacant[hash([seed,day])%vacant.length];
    const applicants=people.filter(n=>U.balance(n.id)>320&&
      !Object.values(s.lots).some(a=>a.owner===n.id&&a.stage==='building'));
    const pool=applicants.length&&day%4!==0?applicants:people;
    const n=pool[hash([seed,p.name,day])%pool.length];
    const {choices,notes}=shortlist(this,n,p);
    if(!choices.length)return;
    const options={wait:'Keep it as open woodland for now'};
    for(const c of choices)options[c.k]=uses[c.k]+' · '+(c.publicUse?'council funding ':'buy for '+money(c.fee)+' and invest ')+money(c.capital);
    const pass=hash([n.id,day,p.name])%6===0;
    return U.ctx.econ.decide([{n,question:'Approach the council about a use for this land? Choose one or leave it wild.',
      details:{site:p.name,trees:p.trees.length,publicPaths:'must stay open',books:notes,
        applicant:priorities(n),...landFacts(this,p,choices.map(c=>c.k))},
      options,reasons,fallback:pass?'wait':choices[0].k,reason:pass?'risk':'demand',apply:(pick,source,why)=>{
        if(s!==this.s||day!==U.day()||U.npc(n.id)!==n)return;
        if(pick==='wait')this.record(n.name+' left '+p.name+' wild ('+why+').',p.id,source);
        else if(Object.hasOwn(options,pick))this.propose(p.id,n,pick,source,why);
      }}]);
  }
  deadline(m,board=this.T.election?.seats){
    // The first poll closes after the planning desk shuts. Keep early
    // applications through its next working day, even across a save.
    const firstPoll=ETUNE.firstDay+ETUNE.nomDays+ETUNE.campaignDays;
    return !board?.term||board.since>m.day?Math.max(m.day+7,firstPoll+1):m.day+7;
  }
  vote(){
    const {U,s,T}=this,m=s.pending;
    if(!m||U.day()<=m.day||m.asked===U.day())return;
    const p=byId.get(m.id);
    if(!p||!usable(p,m.use)||!adult(U.npc(m.by))){delete s.pending;return;}
    const board=T.election.board(), applicant=U.npc(m.by);
    const voters=b=>[...new Set(b.members.map(x=>U.npc(x.id)).filter(n=>adult(n)&&n.id!==m.by))];
    const members=voters(board),day=U.day();
    if(day>this.deadline(m,board)){
      delete s.pending;this.record('Application at '+p.name+' expired without a quorum.',m.id);
      U.ctx.bus?.emit('land:decision',{people:[m.by],result:'expired',use:m.use});
      return;
    }
    if(!board.term||members.length<2)return;
    m.asked=day;
    const votes=[];
    const concerns=objections(m,day);
    const facts=landFacts(this,p,[m.use]);
    return U.ctx.econ.decide(members.map(n=>{
      const protect=m.use==='reserve'||m.use==='forestry';
      const worry=!protect&&U.has(n,['gentle','nature-loving','cautious']);
      const walk=pathMemory(U.ctx,n,p.id);
      // Only an elector's own sighting and the matching gate notice count.
      // Several research projects never multiply the effect on one vote.
      const watch=T.agency?.of?.(n.id)?.research?.find(a=>a.place===p.id&&habitatRisk(U.ctx,a));
      const sway=(!walk?0:m.use==='reserve'?8:worry?-16:-6)-(watch?10:concerns?6:0);
      const support=hash([day,p.id,n.id,s.seed])%100<(protect?88:worry?40:70)+sway;
      const seat=board.members.find(x=>x.id===n.id);
      return {n,question:'Vote on a woodland application. Weigh the benefit and the loss for your own constituents. Public paths and permanent reserves remain protected.',
        details:{site:p.name,trees:p.trees.length,proposal:uses[m.use],applicant:U.name(m.by),sale:m.price,
          councilCost:m.owner==='council'?m.capital:0,available:U.balance('council'),ownWalk:walk,
          ...(watch?{ownHabitatStudy:{topic:watch.topic,observedDay:watch.origin.day,noticeDay:watch.risk.day}}:{}),
          ...(concerns?{residentsRequestingHabitatProtection:concerns}:{}),
          voter:priorities(n),pledges:seat.platform?.map(k=>T.policy?.label?.(k)||k),...facts},
        options:{yes:'Grant permission',no:'Retain public woodland'},reasons,
        fallback:support?'yes':'no',reason:support?'jobs':'wildlife',apply:(pick,source,reason)=>{
          if(this.s!==s||s.pending!==m||day!==U.day()||votes.some(v=>v.id===n.id))return;
          votes.push({id:n.id,pick,source,reason});
          if(votes.length!==members.length)return;
          const current=T.election.board(), active=voters(current);
          if(current.term!==board.term||U.npc(m.by)!==applicant||
            active.length!==members.length||!members.every(n=>active.includes(n)))return;
          const yes=votes.filter(v=>v.pick==='yes').length;
          const allowed=yes>votes.length/2;
          const success=allowed&&this.grant(m);
          delete s.pending;
          const result=success?'Approved':allowed?'Lapsed before payment':'Declined';
          this.record(result+' '+yes+'–'+(votes.length-yes)+' · '+uses[m.use]+' at '+p.name+
            (success&&m.price?' · '+money(m.price)+' to council':'')+'.',p.id,votes.some(v=>v.source==='ai')?'ai':'local',m.by);
          s.history[0].votes=votes;
          if(concerns)s.history[0].objections=concerns;
          U.ctx.bus?.emit('land:decision',{people:[m.by,...votes.map(v=>v.id)],
            result:success?'approved':allowed?'lapsed':'declined',use:m.use});
        }};
    }));
  }
  grant(m){
    const {U,T,s}=this,p=byId.get(m.id),a=this.get(m.id);
    if(!p||s.pending!==m||!usable(p,m.use)||a.use!=='woodland'||a.stage!=='wild'||!adult(U.npc(m.by)))return false;
    const {shifts,materials,capital,fee}=terms(p,m.use),owner=productive(m.use)||m.use==='house'?m.by:'council';
    const price=owner==='council'?0:fee,site=account(p.id);
    if(owner!==m.owner||price!==m.price||capital!==m.capital||U.balance(owner)<price+capital)return false;
    if(capital)U.ctx.econ.landAccount?.(p.id);
    if(capital&&U.pay(owner,site,capital,'site investment')!==capital)return false;
    if(price&&U.pay(owner,'council',price,'woodland purchase')!==price){
      U.pay(site,owner,capital,'investment returned');return false;
    }
    // A walk arranged before the vote can never count as paid construction.
    delete a.shift;delete a.asked;delete a.last;delete a.output;
    Object.assign(a,{use:m.use,stage:shifts?'building':'wild',shifts,owner,materials,day:U.day(),by:m.by,price,capital});
    for(const [k,v] of Object.entries(materials))T.rural.need(a.id,k,v);
    this.revision++;T.rural.refresh();
    if(!wooded(a)&&p.trees.length)U.ctx.bus?.emit('land:cleared',{site:p.id,point:p.gate});
    return true;
  }
  powerFactor(){
    const day=this.U.day();
    return 1-Math.min(.15,Object.values(this.s.lots).reduce((n,a)=>n+
      (a.supplied>=day-1?(a.use==='wind'?.03:a.use==='power'?.05:0):0),0));
  }
  tick(){
    const h=Math.floor(this.U.hour()),key=this.U.day()*24+h;
    if(key===this.s.last||!this.U.ctx.econ?.decide||!this.T.rural.s.started)return;
    this.s.last=key;
    if(h>=8&&h<20){
      this.vote();this.solicit();
      dayWork(this,h);
      tend(this,h);
    }
  }
}
