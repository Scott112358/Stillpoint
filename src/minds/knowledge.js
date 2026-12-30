import { HIGH_WATER } from './store.js';
import { decodeAccounts, encodeAccounts, retain } from './accounts.js';

const cap=(x,hi=1)=>Math.max(0,Math.min(hi,x));
const round=x=>Math.round(x*1000)/1000;
const clean=(s,n=80)=>typeof s==='string'?s.trim().slice(0,n):'';
const ids=(v,n=5)=>Array.isArray(v)?[...new Set(v.map(s=>clean(s)).filter(Boolean))].slice(0,n):[];
const root=(a,id)=>a.chain.at(-1)||id;
const detail=v=>v==='involved'?'identified':v;
const changing=(a,b)=>a.corrects===b.version || b.corrects===a.version ||
  a.kind==='street' && [a.version,b.version].includes('resolved');
const contrary=(a,b)=>a.event===b.event && detail(a.version)!==detail(b.version) &&
  !a.partial && !b.partial && !changing(a,b);
const direct=a=>a.mode==='seen'&&!a.partial;
const current=(a,t)=>a.confidence*Math.pow(.5,Math.max(0,t-a.t)/86400/(direct(a)?32:a.mode==='heard'?7:5));

// A view of one MindFile, never a lookup against the case, story or town.
// Sent messages are the resident's best evidence of what someone else knows.
export class Knowledge {
  constructor(M){
    this.M=M;
    this.reset();
    this.api=Object.fromEntries(['record','list','tell','told','doubts'].map(k=>[k,this[k].bind(this)]));
  }
  reset(saved){
    this.player={};
    decodeAccounts(this.player,saved);
  }
  save(){return encodeAccounts(this.player);}
  file(id){return id==='player'?this.player:this.M.file(id);}
  active(id){
    const n=this.M.npc(id);
    return id==='player' || !!n && !n.life?.dead && !n.departed && !n.despawned;
  }
  store(id,k,row){
    const f=this.file(id);
    retain(f,k,row);
    if (id!=='player' && f.lineCount(this.M.relCount(id))>HIGH_WATER) this.M.compactFile(f);
  }
  told(id,other,event){
    return (this.file(id)?.told||[]).filter(a=>(!other||a.to===other)&&(!event||a.event===event))
      .reverse().map(a=>({...a}));
  }
  // Existing gossip and rumours already have one memory per story. Record
  // only what left this person's lips. Never copy the listener's judgement.
  rememberShare(from,to,m,tell,channel){
    const r=this.M.rumours?.bySid(m.sid);
    const event=r?'rumour/'+r.id:m.sid;
    const version=r?(r.truthSid===m.sid?'correction':'claim'):'story';
    if(!event||!tell||this.file(from).told.some(x=>x.event===event&&x.to===to&&x.version===version))return;
    const {t,day}=this.M.now();
    this.store(from,'told',{to,event,version,t,day,topic:m.kind,text:clean(tell,280),quote:clean(tell,280),
      channel:channel||'gossip',legacy:true,lie:false,withheld:false,challenged:false});
  }
  doubts(id,source,event){
    return !!this.file(id)?.accounts.some(a=>a.source===source && (!event||a.event===event) && a.doubted);
  }
  list(id,{topic,event,limit}={}){
    const all=this.file(id)?.accounts;
    if(!all?.length)return [];
    const t=this.M.now().t;
    const out=[];
    for(let i=all.length-1;i>=0;i--){
      const a=all[i];
      if((topic&&a.topic!==topic)||(event&&a.event!==event))continue;
      let confidence=current(a,t), conflict=false, support=0;
      for(const b of all){
        if(b===a||a.event!==b.event||b.corrected||a.corrected)continue;
        if(contrary(a,b))conflict=true;
        // One row per independent origin. Another route from the same
        // source never counts twice, nor does seeing an unrelated detail.
        if(a.version===b.version && !b.partial && !b.doubted && root(a,id)!==root(b,id)){
          support+=current(b,t);
        }
      }
      if(!direct(a))confidence+=Math.min(.14,support*.12)*(1-confidence);
      if(conflict&&!direct(a))confidence*=.74;
      if(a.doubted||a.corrected)confidence*=.25;
      out.push({...a,chain:[...a.chain],about:[...a.about],sharedAbout:a.sharedAbout?.slice(),confidence:round(confidence),
        conflict,corrected:!!a.corrected,corroborated:support>=.35});
    }
    out.sort((a,b)=>a.corrected-b.corrected || b.confidence-a.confidence || b.t-a.t);
    return limit==null?out:out.slice(0,Math.max(0,limit));
  }
  initial(id,a,given){
    const explicit=Number.isFinite(given);
    if(a.mode==='seen')return cap(explicit?given:a.partial?.55:.96,a.partial?.68:1);
    if(a.source==='self')return cap(explicit?given:.46,.68);
    const n=this.M.npc(id), rel=n?.rel?.get(a.source);
    const close=this.M.closeness(id,a.source)||0;
    const affinity=(a.source==='player'?n?.relationshipWithPlayer:rel?.aff)||0;
    const sceptical=['logical','conspiracy'].includes(n?.persona?.outlook);
    const trust=.51+.26*close+Math.min(0,affinity/250)-(sceptical?.06:0)-(this.doubts(id,a.source)?.15:0);
    const decay=.89**Math.max(0,a.chain.length-1);
    return cap(Math.min(explicit?given:1,cap(trust,.8)*decay),a.mode==='inferred'?.58:.8);
  }
  challenge(f,a){
    if(a.mode!=='heard'||a.source==='self'||a.partial)return;
    for(const sent of f.told){
      if(sent.to===a.source&&!sent.withheld&&contrary(a,sent)){
        sent.challenged=true;
        f.dirty=true;
      }
    }
  }
  weigh(id,f,a){
    for(const b of f.accounts){
      if(b.event!==a.event||b.corrected||a.version===b.version)continue;
      // A new break gets a new event id. An older account of this same
      // pane cannot undo a repair the listener already saw for themselves.
      if(direct(b)&&(b.corrects===a.version ||
        a.kind==='street' && b.version==='resolved' && a.version==='present')){
        a.corrected=true;
        return;
      }
      if(a.corrects===b.version && (!direct(b)||direct(a)) &&
        (a.source===b.source||direct(a)||a.confidence>current(b,a.t))){
        b.corrected=true;
        continue;
      }
      if(!contrary(a,b))continue;
      const [eye,report]=direct(a)?[a,b]:[b,a];
      if(!direct(eye)||current(eye,a.t)<.75||report.mode!=='heard'||report.source==='self')continue;
      const penalised=this.doubts(id,report.source,a.event);
      report.doubted=true;
      if(penalised||id==='player')continue;
      // Only the listener revises their trust. A speaker can't sense discovery.
      const n=this.M.npc(id), rel=n?.rel?.get(report.source);
      if(report.source==='player')n.relationshipWithPlayer=Math.max(-100,(n.relationshipWithPlayer||0)-3);
      else if(rel)rel.aff=Math.max(-100,rel.aff-3);
    }
  }
  record(id,input={}){
    if(!this.active(id))return null;
    const f=this.file(id), {t,day}=this.M.now();
    const event=clean(input.event), version=clean(input.version), text=clean(input.text,280);
    const mode=input.mode;
    if(!f||!event||!version||!text||!['seen','heard','inferred'].includes(mode))return null;
    const source=mode==='seen'?'self':clean(input.source)||'self';
    const chain=source==='self'?[]:ids([source,...(Array.isArray(input.chain)?input.chain:[])],9);
    const a={event,topic:clean(input.topic)||'event',version,text,mode,source,chain,t,day,
      kind:clean(input.kind)||'event',about:ids(input.about),valence:Math.max(-1,Math.min(1,Number(input.valence)||0))};
    for(const k of ['place','reaction','intent','corrects','channel','quote']){
      const s=clean(input[k],k==='quote'?600:k==='reaction'?180:80);
      if(s)a[k]=s;
    }
    if(input.private)a.private=true;
    if(a.private&&mode==='seen'&&!input.partial&&clean(input.summary))a.summary=clean(input.summary,140);
    if(input.everyday)a.everyday=true;
    if(input.investigated)a.investigated=true;
    if(clean(input.bucket))a.bucket=clean(input.bucket);
    if(input.uncertain||mode==='inferred')a.uncertain=true;
    if(input.partial)a.partial=true;
    if(input.sharedAbout)a.sharedAbout=ids(input.sharedAbout).filter(k=>a.about.includes(k));
    if(mode==='seen' && a.kind==='stock'){
      if(input.role==='counter'||input.role==='customer')a.role=input.role;
      if(input.buyer)a.buyer=clean(input.buyer);
    }
    // Only a personal inspection supplies a usable local price comparison.
    if(a.kind==='inspection'&&mode==='seen'&&a.topic==='shop'&&clean(input.item)&&
       typeof input.available==='boolean'&&Number.isFinite(input.price)&&input.price>0){
      a.item=clean(input.item);
      a.price=input.price;
      a.available=input.available;
      if(Number.isFinite(input.previousPrice)&&input.previousPrice>0)a.previousPrice=input.previousPrice;
    }
    this.challenge(f,a);
    if(chain.includes(id)||chain.length>8)return null;
    const prior=f.accounts.find(b=>b.event===event&&b.version===version&&root(a,id)===root(b,id));
    if(prior){
      if(!direct(a)||direct(prior))return null;
      f.accounts.splice(f.accounts.indexOf(prior),1); // seeing replaces one's own inference
    }
    a.confidence=round(this.initial(id,a,input.confidence));
    this.weigh(id,f,a);
    this.store(id,'accounts',a);
    return this.list(id,{event}).find(b=>b.version===version&&root(a,id)===root(b,id));
  }
  tell(from,to,account,o={}){
    if(!account?.event||from===to||!this.active(from)||!this.active(to))return null;
    // Reject stale prepared lines from a previous life or a corrected account.
    const a=this.list(from,{event:account.event}).find(b=>!b.corrected&&b.version===account.version&&
      b.text===account.text&&b.t===account.t&&b.source===account.source);
    if(!a)return null;
    const withheld=!!o.withheld, lie=!!o.lie;
    const summary=!!(a.summary&&a.private&&o.choice==='summary'&&to==='player'&&!withheld);
    const version=summary?'summary':clean(o.version)||a.version;
    const text=summary?a.summary:clean(o.text,280)||a.text;
    const altered=lie||version!==a.version;
    if(a.private&&a.version==='summary')return null;
    if(!withheld && altered && !summary && (version===a.version||text===a.text))return null;
    const retract=version==='withdrawn' && !!o.corrects && o.partial;
    if(a.private&&!withheld&&!summary&&!o.disclose&&!lie&&!retract)return null;
    if(a.summary&&!withheld&&!summary)return null;
    if(a.chain.length>=8&&!altered&&!withheld)return null;
    const quote=summary?a.summary:clean(o.quote,600);
    const {t,day}=this.M.now();
    const f=this.file(from),previous=f.told.findLast(s=>s.to===to&&s.event===a.event);
    if(previous?.version===version && previous.withheld===withheld && previous.quote===quote &&
      previous.corrects===(o.corrects||(!altered?a.corrects:undefined))){
      // Follow-ups refer to the most recent utterance even on a repeated
      // question. Do not refresh the listener's belief or lose a challenge.
      f.told.splice(f.told.indexOf(previous),1);
      f.told.push({...previous,t,day,channel:clean(o.channel)||'talk'});
      f.dirty=true;
      return null;
    }
    const sent={to,event:a.event,topic:a.topic,kind:a.kind,version,text,quote,lie,withheld,t,day,
      channel:clean(o.channel)||'talk',reason:clean(o.reason,180),challenged:false};
    if(o.corrects)sent.corrects=clean(o.corrects);
    if(!altered&&a.corrects)sent.corrects=a.corrects;
    if(a.everyday)sent.everyday=true;
    if(o.partial||(!altered&&a.partial))sent.partial=true;
    this.store(from,'told',sent);
    if(withheld)return null;
    if(summary)return this.record(to,{event:'confidence/'+this.M.newSid(),version,text,quote,
      topic:'conversation',kind:'conversation',channel:sent.channel,source:from,mode:'heard',
      private:true,partial:true});
    // Never copy the speaker's private judgement, intent, reasons, or any
    // identifying detail or source trail behind a substituted story.
    const heard=this.record(to,{event:a.event,version,text,topic:altered?'event':a.topic,kind:altered?'event':a.kind,quote,
      channel:sent.channel,source:from,mode:'heard',corrects:sent.corrects,partial:sent.partial,
      ...(!altered?{about:a.sharedAbout||a.about,place:a.place,chain:a.chain,confidence:a.confidence,
        private:a.private,everyday:a.everyday,uncertain:a.uncertain}:{})});
    return heard;
  }
}
