import { hash } from './util.js';

const topics = ['safety','care','solidarity','company'];
const adult = n => n?.age >= 18 && !n.despawned && !n.life?.dead && n.role !== 'story';

// An institution keeps the practice, not the incident or the original accusation.
// The normal initiative scheduler still checks travel, work, weather and turnout.
export class Traditions {
  constructor(culture) { this.culture=culture; this.s=culture.s; this.U=this.s.U; }
  get all() { return this.culture.data.traditions; }
  active(t) { return t && !t.lapsed && this.U.day()-t.last<=14; }
  willing(id,topic) {
    const n=this.U.npc(id), view=this.s.thoughts.data.people[id]?.views[topic];
    return adult(n) && !(view?.approach==='doubt' && this.U.day()-view.day<5);
  }
  members(t) {
    if(!this.active(t))return [];
    return t.volunteers.filter(v=>this.U.day()-v.day<=14 && this.willing(v.id,t.topic)).map(v=>v.id);
  }
  // Only a participant can introduce an adult they actually encounter.
  // A recruit can't sign others up until they've done a shift themselves.
  meet(a,b) {
    if(!adult(a)||!adult(b))return;
    const U=this.U, day=U.day();
    for(const t of Object.values(this.all)) {
      if(!this.active(t) || t.invited===day || t.volunteers.length>=9)continue;
      for(const [from,to] of [[a,b],[b,a]]) {
        const host=t.volunteers.find(v=>v.id===from.id && v.attended);
        if(!host || day-host.day>14 || U.sick(from) || !this.willing(from.id,t.topic))continue;
        if(t.volunteers.some(v=>v.id===to.id) || !this.willing(to.id,t.topic))continue;
        const trust=U.aff(to.id,from.id);
        if(trust<10 || U.aff(from.id,to.id)<0 || U.sick(to) || to.needs?.stress>.7)continue;
        const interest=.10+trust/120+.27*this.s.thoughts.strength(to.id,t.topic)+
          (U.has(to,['kind','generous','cheerful'])?.17:0);
        if(hash([this.s.state.variant,day,t.topic,from.id,to.id])%100 >= interest*100)continue;
        t.invited=day;
        t.volunteers.push({id:to.id,via:from.id,day});
        U.remember(to.id,from.first+' asked about helping with '+t.title+'. I’d like to give it a go.',
          {kind:'initiative',key:'volunteer:'+t.topic+day,about:[from.id]});
        return;
      }
    }
  }
  credit(m,people) {
    if(!topics.includes(m.topic) || people.length<2)return;
    const U=this.U, day=m.day, prior=this.all[m.topic];
    if(prior?.last===day)return;
    let t=prior;
    if(this.active(t) && !people.some(id=>t.volunteers.some(v=>v.id===id)))return;
    if(!this.active(t)) {
      // Two distinct successes with continuity, never just a plan or a sign.
      if(!m.last || m.last.day>=day || day-m.last.day>7 || !people.some(id=>m.last.ids.includes(id)))return;
      const founders=[...new Set([...m.last.ids,...people])];
      const lead=people.find(id=>m.last.ids.includes(id));
      t=this.all[m.topic]={topic:m.topic,title:m.title,place:m.place,first:prior?.first??m.last.day,
        formed:day,founders:prior?.founders??founders,lead,meetings:(prior?.meetings||0)+1,
        last:day,handovers:prior?.handovers||0,volunteers:founders.map(id=>({id,day:m.last.day,attended:true}))};
      this.note(t,U.name(lead)+(prior?' brought back ':' and neighbours started a regular rota for ')+t.title+'.',founders);
    }
    t.last=day; t.next=day+4; t.misses=0; t.meetings++;
    for(const id of people) {
      const v=t.volunteers.find(v=>v.id===id);
      if(v) {v.attended=true;v.day=day;}
      else t.volunteers.push({id,day,attended:true});
    }
    t.volunteers.sort((a,b)=>b.day-a.day).splice(9);
    // Hand the keys to somebody who actually turned up. Prefer a new
    // volunteer when an organiser is missing or the rota changes hands.
    if(!people.includes(t.lead) || (t.meetings%3===0 && people.some(id=>!t.founders.includes(id)))) {
      const next=people.find(id=>id!==t.lead && !t.founders.includes(id)) || people.find(id=>id!==t.lead);
      if(!next)return;
      const old=t.lead;
      t.lead=next; t.handovers++;
      this.note(t,U.name(next)+' took over '+t.title+' from '+U.name(old)+'.',[next,old]);
      U.remember(next,'I took over organising '+t.title+'.',{kind:'initiative',priority:'high',about:[old]});
    }
  }
  note(t,text,ids) {
    this.culture.note(text,ids,t.place);
    this.s.record('tradition',text,ids,t.place);
  }
  lapse(t) {
    t.lapsed=this.U.day();
    this.note(t,t.title+' fell quiet after its last gathering on day '+t.last+'.',[]);
  }
  fail(m) {
    const t=this.all[m.topic];
    if(!m.rota || !this.active(t))return;
    t.next=this.U.day()+2;
    if(++t.misses>=3)this.lapse(t);
  }
  // The short-lived graph of shared opinions stays separate. There is no
  // automatic agreement, protection, payment or attendance from this list.
  groups() {
    const result=[], U=this.U;
    for(const t of Object.values(this.all)) {
      if(t.lapsed)continue;
      if(!this.active(t)){this.lapse(t);continue;}
      t.volunteers=t.volunteers.filter(v=>U.day()-v.day<=14);
      if(U.day()<t.next)continue;
      const ids=this.members(t);
      if(ids.length<2)continue;
      // Give first-timers a chance on a crowded rota.
      ids.sort((a,b)=>Number(!!t.volunteers.find(v=>v.id===a).attended)-Number(!!t.volunteers.find(v=>v.id===b).attended));
      result.push({topic:t.topic,ids,rota:true});
    }
    return result;
  }
  fact(id) {
    const t=Object.values(this.all).find(t=>this.members(t).includes(id));
    if(!t)return '';
    const role=t.lead===id?'organise':t.volunteers.find(v=>v.id===id).attended?'help with':'volunteered to try';
    return 'You '+role+' '+t.title+' at '+this.U.placeName(t.place)+'.';
  }
}
