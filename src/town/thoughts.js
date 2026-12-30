import { causes, disposition, observations } from './reflection-evidence.js';
import { reconsider } from './reflection-ai.js';
import { hash, clamp, DAY } from './util.js';

const live=n=>n && !n.despawned && !n.life?.dead && n.role!=='story';
const topics=Object.keys(causes);
const threshold=.42;
const order=(a,b)=>b.day-a.day||b.strength-a.strength;
const round=x=>Math.round(x*100)/100;
const cues={
  safety:/\b(safe\w*|watch|walking home|police|stole\w*|theft|assault\w*|crime)\b/i,
  care:/\b(care|caring|check\w* (in|on)|ill\w*|poorly|sick\w*|doctor|ward|hospital)\b/i,
  solidarity:/\b(share|sharing|afford\w*|hungry|food|wage\w*|money|lend|bill\w*|debt)\b/i,
  company:/\b(company|friends?|tea|cuppa|lonely|alone|social\w*)\b/i,
};

function intend(v) {
  const idea=causes[v.topic];
  if(v.approach==='doubt')return 'Wait and see before taking this any further.';
  if(v.approach==='share')return {
    safety:'Ask a neighbour about walking home together.',
    care:'See who else could check in on someone.',
    company:'Suggest getting together for a cuppa.',
    solidarity:'Ask around about sharing spare food.',
  }[v.topic];
  return idea.quiet;
}

// Beliefs, who discussed them and the short journal travel with the save.
// Diary excerpts preserve the context even after ordinary notes fade.
export class Thoughts {
  constructor(s){this.s=s;this.U=s.U;this.reset();}
  reset(){this.ready=[];this.pending=null;this.generation=(this.generation||0)+1;}
  get data(){return this.s.state.thoughts??={people:{},links:[],through:0};}
  person(id){return this.data.people[id]??={views:{},notes:[],inbox:[],known:[]};}
  of(id){return this.data.people[id]?.notes||[];}
  strength(id,topic){
    const v=this.data.people[id]?.views[topic];
    return !v || v.approach==='doubt' ? 0 : v.strength;
  }
  fact(id,cue=''){
    const views=Object.values(this.data.people[id]?.views||{}).sort(order);
    const v=views.find(v=>cues[v.topic].test(cue))||views.find(v=>v.strength>=.22);
    if(!v)return '';
    const heard=v.via?'I heard an idea from '+this.U.first(v.via)+'. ':'';
    return heard+v.text+' '+v.intent;
  }
  motive(id,goal){
    const v=Object.values(this.data.people[id]?.views||{}).find(v=>causes[v.topic].goal===goal && this.strength(id,v.topic)>=threshold);
    return v?.text||'';
  }
  tick(){
    const day=this.U.day(), night=this.U.hour()>=22?day:day-1;
    // A jump over 22:00 still reviews the real memories of the last night.
    // At most one review, no invented intervening days and no clock on pause.
    if(night>0 && this.data.through<night)this.review(night);
    for(const {n,note,text,approach} of this.ready.splice(0)){
      const p=this.data.people[n.id];
      if(p?.views[note.topic]!==note || !live(n) || note.day!==this.data.through)continue;
      note.text=text;
      note.approach=approach;
      if(approach==='share'){
        const before=note.strength-note.change;
        note.strength=round(clamp(note.strength+.09));
        note.change=round(note.strength-before);
        if(note.strength<threshold)note.approach='quiet';
      }
      if(approach==='doubt'){
        const before=note.strength-note.change;
        note.strength=round(Math.min(.37,note.strength*.52));note.change=round(note.strength-before);
      }
      note.intent=intend(note);
      note.ai=true;
    }
  }
  review(day){
    const D=this.data, U=this.U, until=U.at(day,22), since=D.through?Math.max(U.at(D.through,22),until-DAY):until-DAY;
    if(day<=D.through)return;
    const gap=Math.max(1,day-D.through);
    D.through=day;
    D.links=D.links.filter(l=>day-l.day<6);
    const batch=[];
    for(const n of U.list()){
      if(!live(n))continue;
      const rows=observations(this.s,n,since,until), p=this.person(n.id);
      for(const e of p.inbox)if(e.t>since && e.t<=until)(rows[e.topic]??=[]).push(e);
      p.inbox=p.inbox.filter(e=>e.t>until);
      p.known=p.known.filter(e=>day-e.day<12);
      const fresh=[];
      for(const topic of topics){
        const old=p.views[topic], before=old?.strength||0;
        const base=before*Math.pow(.91,gap);
        const ranked=(rows[topic]||[]).sort((a,b)=>Math.abs(b.weight)-Math.abs(a.weight));
        const seen=new Set(p.known.map(e=>e.root)), evidence=[];
        for(const r of ranked){
          if(seen.has(r.root))continue;
          evidence.push(r);seen.add(r.root);
          if(evidence.length===3)break;
        }
        const delta=evidence.reduce((v,e,i)=>v+e.weight*(i && e.weight>0?.5:1),0);
        const bias=disposition(this.s,n,topic);
        const strength=round(clamp(base+delta*(delta>0 ? 1-base*.8 : 1)*(1+bias)));
        if(!evidence.length||(!old && strength<.13)){
          if(old){
            if(base<.12)delete p.views[topic];
            else p.views[topic]={...old,strength:round(base)};
          }
          continue;
        }
        for(const e of evidence)p.known.push({root:e.root,day});
        const change=round(strength-before), via=evidence[0].via, idea=causes[topic];
        const approach=strength<threshold || change<-.1 ? 'doubt' :
          (strength+bias>=.57 || U.social(n)===1 ? 'share':'quiet');
        const stance=approach==='doubt'?idea.doubt:approach==='quiet'?idea.private:idea.thought;
        const text=change<-.1?idea.less:
          (via && before && change>.2 ? U.first(via)+' gave me something to think about. ':
            before>=threshold ? 'I keep coming back to this. ':'')+stance;
        const note={topic,day,text,approach,strength,change,via,evidence,previous:old?.text,ai:false};
        note.intent=intend(note);
        p.views[topic]=note;
        fresh.push(note);
      }
      p.known=p.known.slice(-36);
      p.notes=[...fresh.sort(order),...p.notes].slice(0,6);
      if(fresh.length && n.age>=13){
        const note=fresh[0], priority=note.strength+.3*!!note.previous+.35*!!note.evidence[0].via+
          (note.topic==='safety' && !note.via ? .35:0)+(hash([day,n.id])%100)*.001;
        batch.push({n,note,priority});
      }
    }
    const ctx=this.s.ctx;
    if(!batch.length||!ctx.brain?.online||ctx.brain.fastForward||this.pending||ctx.qp?.('reflectai','1')==='0')return;
    const generation=this.generation;
    this.pending=reconsider(ctx,batch.sort((a,b)=>b.priority-a.priority).slice(0,4))
      .then(rows=>{if(generation===this.generation && D===this.data && D.through===day)this.ready=rows;})
      .catch(()=>{}).finally(()=>{if(generation===this.generation)this.pending=null;});
  }

  // Queue only a generic personal suggestion. Neither an accusation nor a
  // private medical or financial detail is repeated along with it.
  offer(a,b){
    if(!live(a)||!live(b)||a===b||a.age<18||b.age<18)return;
    const U=this.U, day=U.day(), D=this.data;
    if(U.aff(a.id,b.id)<0||U.aff(b.id,a.id)<0 || D.links.some(l=>l.day===day && l.ids.includes(a.id)&&l.ids.includes(b.id)))return;
    for(const [speaker,other] of [[a,b],[b,a]]){
      const p=D.people[speaker.id];
      if(!p || D.links.filter(l=>l.day===day && l.ids[0]===speaker.id).length>=2)continue;
      const views=Object.values(p.views).filter(v=>v.approach==='share'&&v.strength>=threshold).sort(order);
      for(const v of views){
        const origin=v.evidence[0], topic=v.topic;
        if(origin.hops>=2 || day-v.day>4 || D.links.some(l=>l.topic===topic&&l.ids.includes(a.id)&&l.ids.includes(b.id)))continue;
        if(origin.via===other.id)continue;
        return [speaker,causes[topic].line,{opinion:true,topic,root:origin.root}];
      }
    }
  }
  spoken(a,b,offer){
    const D=this.data, U=this.U, topic=offer.topic;
    const v=D.people[a.id]?.views[topic], origin=v?.evidence[0];
    if(!live(a)||!live(b)||a===b||!origin||origin.root!==offer.root||v.approach!=='share'||
      this.strength(a.id,topic)<threshold || D.links.some(l=>l.topic===topic&&l.ids.includes(a.id)&&l.ids.includes(b.id)))return false;
    const day=U.day(),p=this.person(b.id);
    D.links.push({ids:[a.id,b.id],topic,day});
    const id='opinion:'+day+':'+topic+':'+a.id;
    const text=a.first+' suggested '+causes[topic].idea+'.';
    this.s.ctx.minds?.add?.(b.id,{kind:'opinion',key:id,source:a.name,heardFrom:[a.id],text,about:[a.id]});
    const bond=this.s.ctx.minds?.closeness?.(b.id,a.id)??clamp(U.aff(b.id,a.id)/60);
    const weight=round((.23+.43*bond+.12*v.strength)*(origin.hops?.8:1));
    if(!p.known.some(e=>e.root===origin.root) && !p.inbox.some(e=>e.root===origin.root))
      p.inbox.push({id,topic,day,t:U.now(),text,via:a.id,root:origin.root,hops:origin.hops+1,weight});
    return true;
  }
  meet(a,b){
    const line=this.offer(a,b);
    if(line)this.spoken(line[0],line[0]===a?b:a,line[2]);
  }
  // Count connected supporters, not all residents who independently agree.
  groups(){
    const out=[];
    for(const topic of topics){
      const peers=new Map();
      for(const l of this.data.links){
        if(l.topic!==topic||l.ids.some(id=>this.strength(id,topic)<threshold||!live(this.U.npc(id))))continue;
        for(const id of l.ids){
          if(!peers.has(id))peers.set(id,new Set());
          for(const other of l.ids)peers.get(id).add(other);
        }
      }
      for(const start of peers.keys()){
        const group=new Set([start]);
        for(const id of group){
          for(const other of peers.get(id)||[])group.add(other);
          peers.delete(id);
        }
        out.push({topic,ids:[...group]});
      }
    }
    return out.sort((a,b)=>b.ids.length-a.ids.length);
  }
}
