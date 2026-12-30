import { causes } from './reflection-evidence.js';
import { clamp, hash } from './util.js';
import { Reputation } from './reputation.js';
import { Traditions } from './traditions.js';

const live=n=>n && n.role!=='story' && !n.despawned && !n.life?.dead && !n.life?.collapsed &&
  !n.life?.hospital && !n.carried && !n.onBus && !n.driving && !n.override && n.goalBlock?.kind!=='sleep';
const squash=n=>Math.round(n*100)/100;
const relatives=n=>[...(n.kin?.parents||[]),...(n.kin?.grandparents||[])];
const practices={
  safety:'walk home with someone', company:'make time for people on their own',
  solidarity:'share what I can spare', care:'check on someone having a hard day'
};

export class Culture {
  constructor(s) {
    this.s=s; this.U=s.U;
    this.traditions=new Traditions(this);
    this.reputation=new Reputation(this);
    this.reset();
  }
  reset() {this.together=new Map();this.sample=0;this.reviewed=0;this.recheck=false;}
  get data() {
    return this.s.state.culture??={family:{},places:{},heard:{},traditions:{},annals:[]};
  }
  note(text,ids,place) {
    const D=this.data;
    D.annals.unshift({text,ids:[...ids],place,day:this.U.day()});
    D.annals.length=Math.min(32,D.annals.length);
  }
  // A family conversation carries the suggestion, never details of the
  // underlying crime, illness, debt or another person's private memories.
  teach(parent,child) {
    const U=this.U, day=U.day(), D=this.data, thoughts=this.s.thoughts;
    if(!live(parent)||!live(child)||parent.age<18||child.age<5||!relatives(child).includes(parent.id))return;
    const tie=child.rel?.get(parent.id)?.aff??15;
    if(tie<0 || child.needs?.stress>.85 || D.family[child.id]?.last===day)return;
    const journal=thoughts.data.people[parent.id];
    const views=Object.values(journal?.views||{}).filter(v=>v.approach==='share' && v.strength>=.45 && v.evidence?.length)
      .sort((a,b)=>b.strength-a.strength);
    const pupil=thoughts.person(child.id);
    const options=views.map(v=>({topic:v.topic,root:v.evidence[0].root,strength:v.strength,
      chain:v.evidence[0].family||[parent.id],hops:v.evidence[0].hops||0}));
    // Children can learn a habit from seeing a parent volunteer, even
    // when the reason for the first watch is no longer in living memory.
    for(const t of Object.values(D.traditions)) {
      const turn=t.volunteers.find(v=>v.id===parent.id && v.attended);
      if(turn && this.traditions.active(t) && day-turn.day<=4)
        options.push({topic:t.topic,root:'rota:'+t.topic+turn.day,strength:.72,chain:[parent.id],hops:0});
    }
    const choice=options.find(v=>v.root && v.hops<2 && !v.chain.includes(child.id) &&
      !pupil.known.some(e=>e.root===v.root) && !pupil.inbox.some(e=>e.root===v.root) &&
      !D.family[child.id]?.roots.includes(v.root));
    if(!choice)return;
    const {topic,root,strength,chain,hops}=choice;
    const odds=(child.age<13?.74:child.age<18?.56:.43)+Math.min(.2,tie/220)-
      (U.temper(child)==='cynical'?.19:0);
    if(hash([this.s.state.variant,day,parent.id,child.id,root])%100>=100*odds)return;
    const row=D.family[child.id]??={roots:[],lessons:{}};
    row.last=day;
    row.roots=[root,...row.roots].slice(0,16);
    const weight=clamp(.25+.23*strength+tie/440+(child.age<13?.06:0),.2,.65);
    const text=parent.first+' talked to me about '+causes[topic].idea+'.';
    const family=[...new Set([...chain,parent.id,child.id])];
    // A conversation exactly on the 22:00 boundary belongs to the next
    // review only if tonight's review has already run.
    const review=U.hour()>22 || thoughts.data.through>=day ? day+1 : day;
    const t=review>day ? Math.max(U.now(),U.at(day,22)+.001) : U.now();
    pupil.inbox.push({id:'family:'+parent.id+':'+day,day,t,topic,root,
      via:parent.id,hops:hops+1,weight:squash(weight),text,family});
    row.lessons[topic]={day,topic,from:parent.id,family,text,root,review};
    U.remember(child.id,text,{key:'learn:'+day,about:[parent.id],kind:'opinion'});
  }
  // A shared address or a jump across supper does not establish contact.
  // Sample only settled, awake residents who are actually in the same home.
  home(n) {
    if(!live(n)||!n.at||!n.inside||!n.settled||n.talkingToPlayer||n.doorScene)return false;
    const hour=this.U.hour(), b=this.U.blockAt(n,hour);
    if(!b || !['home','visit'].includes(b.kind) || b.place!==n.at)return false;
    const act=n.life?.acts?.find(a=>a.s<=hour && a.e>hour)?.act||'';
    return !/loo\b|shower|bath|asleep|bed\b|nap\b|working|studying/i.test(act);
  }
  tick() {
    const U=this.U, now=U.now(), D=this.data;
    if(D.day!==U.day()) { D.day=U.day(); this.reputation.prune(); }
    this.consolidate();
    if(now<this.sample)return;
    this.sample=now+120;
    const pairs=new Map();
    for(const n of U.list()) {
      if(!this.home(n))continue;
      for(const id of relatives(n)) {
        const p=U.npc(id);
        if(!this.home(p)||n.at!==p.at||![n.home,p.home].includes(n.at))continue;
        const key=id+'/'+n.id, prev=this.together.get(key);
        const since=prev && prev.place===n.at && now-prev.t<=210 ? prev.since : now;
        pairs.set(key,{t:now,since,place:n.at});
        if(now-since>=600 && !prev?.talked) {
          this.meet(p,n);
          pairs.get(key).talked=true;
        } else if(prev?.talked && prev.since===since)pairs.get(key).talked=true;
      }
    }
    this.together=pairs;
  }
  meet(a,b) {
    const time=this.s.ctx.time;
    if(time.paused || time.hold || !live(a) || !live(b) || a===b)return;
    this.teach(a,b);this.teach(b,a);
    this.reputation.meet(a,b);
    this.traditions.meet(a,b);
    this.practise(a,b);this.practise(b,a);
  }
  // An accepted lesson decays more slowly than the evening's mood. The
  // latest reflection can still overturn it, including a later AI revision.
  consolidate() {
    const through=this.s.thoughts.data.through;
    if(!through || through===this.reviewed && this.s.thoughts.pending)return;
    if(this.reviewed===through && !this.recheck)return;
    this.reviewed=through;
    this.recheck=!!this.s.thoughts.pending;
    for(const [id,r] of Object.entries(this.data.family)) {
      const views=this.s.thoughts.data.people[id]?.views;
      for(const l of Object.values(r.lessons)) {
        const v=views?.[l.topic];
        if(!v || v.day<l.review || v.day!==through)continue;
        if(v.evidence?.some(e=>e.root===l.root))l.considered=true;
        if(!l.considered)continue;
        l.kept=v.approach==='doubt'?0:v.strength;
        l.judged=through;
      }
    }
  }
  // The child's own evening judgement controls what sticks. Direct
  // counterevidence or reconsideration can displace an inherited habit.
  lessons(id) {
    const r=this.data.family[id], day=this.U.day(), p=this.s.thoughts.data.people[id];
    if(!r)return [];
    return Object.values(r.lessons).filter(l=>day-l.day<=28).map(l=>{
      const v=p?.views[l.topic], pending=l.review>this.s.thoughts.data.through;
      const habit=l.kept ? l.kept*Math.pow(.978,day-l.judged) : 0;
      const confidence=pending || !l.considered || v?.approach==='doubt' ? 0 :
        Math.max(habit,this.s.thoughts.strength(id,l.topic));
      return {...l,confidence,status:pending?'Thinking it over':confidence>=.42?'Taken to heart':
        v?.approach==='doubt'||l.kept===0?'Unconvinced':'Fading'};
    }).sort((a,b)=>b.day-a.day);
  }
  practise(n,other) {
    const D=this.data, r=D.family[n.id], U=this.U;
    if(!r || r.acted===U.day() || !other.needs || U.aff(n.id,other.id)<0)return;
    const l=this.lessons(n.id).find(l=>l.confidence>=.42 && (
      (l.topic==='care' && other.needs.stress>.55) || (l.topic==='company' && other.needs.social<.4) ||
      (l.topic==='safety' && U.hour()>=17 && !other.inside && other.needs.stress>.4)));
    if(!l)return;
    r.acted=U.day();
    const action=l.topic==='company'?'kept me company':l.topic==='safety'?'checked I had a way home':'asked how I was getting on';
    other.needs.social=clamp((other.needs.social??.5)+.12);
    other.needs.stress=clamp((other.needs.stress||0)-.08);
    U.bond(n.id,other.id,2);
    const text=n.first+' '+action+'.';
    U.remember(other.id,text,{kind:'kindness',about:[n.id],key:'habit:'+n.id+U.day(),valence:.35});
    this.example(n,other,l,'made time for');
  }
  example(n,other,l,action) {
    const U=this.U, lesson=this.data.family[n.id].lessons[l.topic];
    if(!lesson.action && l.family.length>2)
      this.note(U.name(n.id)+' '+action+' '+U.name(other.id)+', following the example of '+
        l.family.slice(0,-1).map(U.name).join(' and ')+'.',[...l.family,other.id]);
    lesson.action={day:U.day(),who:other.id};
    U.remember(n.id,'I remembered what '+U.first(l.from)+' said and '+action+' '+other.first+'.',
      {kind:'opinion',key:'example:'+U.day(),about:[l.from,other.id]});
  }
  fact(id) {
    const l=this.lessons(id).find(v=>v.confidence>=.42);
    const family=l ? this.U.first(l.from)+' encouraged me to '+practices[l.topic]+'.' : '';
    return [this.traditions.fact(id),family].filter(Boolean).join(' ');
  }
  // A preference only changes weights among lawful free-time choices.
  // Never reroute a shift, school day, medical appointment or emergency.
  preferences(id) {
    const weights={};
    for(const v of this.reputation.views(id))weights[v.place]=clamp(1+v.weight,.35,1.85);
    for(const l of this.lessons(id)) {
      if(l.confidence<.42)continue;
      const place={care:'@friend',company:'park',solidarity:'market',safety:'square'}[l.topic];
      weights[place]=(weights[place]||1)*(1+l.confidence*.65);
    }
    return weights;
  }
}
