import { cap, clamp, hash } from './util.js';

// Each local has one voice. More experience changes their opinion, not
// their vote count. Hearsay never goes back into the public assessment.
const places=new Set(['library','townhall','police','hospital','cafe','pub','bakery','market',
  'supermarket','cornershop','chippy','gym','bank','vet','newsagent','outfitters','boutique']);
const label=score=>score>=.24?'Well regarded':score<=-.24?'Losing trust':'Mixed experiences';
const active=n=>n && n.role!=='story' && !n.life?.dead && !n.despawned;

export class Reputation {
  constructor(c) {
    this.c=c;this.U=c.s.U;
    const on=(event,f)=>c.s.ctx.bus.on(event,e=>{
      if(!e || e.sim || e.paused || c.s.ctx.time.paused)return;
      f(e);
    });
    on('lives:turnedAway',e=>this.visit(e.npc,e.placeId,-.8,'I was turned away when there was nobody to serve me.'));
    on('econ:soldOut',e=>this.visit(e.npc,e.placeId,-.55,'They had run out of what I wanted.'));
    on('econ:sale',e=>this.visit(e.buyer,e.placeId,.32,'I found what I needed.'));
    on('library:read',e=>this.visit(e.reader,'library',.45,'I found a book to read.'));
    on('library:borrowed',e=>this.visit(e.borrower,'library',.55,'I took a book home.'));
    on('library:published',e=>this.visit(e.author,'library',.85,'They put my book on the shelves.'));
    on('lives:discharged',e=>this.visit(e.npc,'hospital',.65,'The ward looked after me until I could go home.'));
    on('justice:help',e=>this.visit(e.npc,'police',.8,'An officer came to help me.'));
  }
  get places(){return this.c.data.places;}
  get hearsay(){return this.c.data.heard;}
  visit(id,place,score,detail) {
    const U=this.U, day=U.day();
    if(!places.has(place) || !active(U.npc(id)))return;
    const p=this.places[place]??={voices:{},standing:null}, last=p.voices[id];
    // Several till lines count once. A more significant event on the same
    // day replaces the first and retains the opinion from before the visit.
    if(last?.day===day && Math.abs(last.event)>=Math.abs(score))return;
    const prior=last?.day===day ? last.prior : last && day-last.day<=28 ? last.score : null;
    const value=prior==null ? score : clamp(.55*score+.45*prior,-1,1);
    p.voices[id]={score:value,day,event:score,prior,detail};
    const sample=this.summary(place);
    if(sample && sample.label!==p.standing) {
      if(p.standing || sample.label!=='Mixed experiences') {
        // Keep at most one change per place and day in the village archive.
        const last=this.c.data.annals.find(e=>e.place===place && e.day===day && !e.ids.length);
        const text=cap(U.placeName(place))+' · '+sample.label.toLowerCase()+' among '+sample.count+' recent visitors.';
        if(last)last.text=text;
        else this.c.note(text,[],place);
      }
      p.standing=sample.label;
    }
  }
  summary(place) {
    const p=this.places[place];
    if(!p)return null;
    const U=this.U, rows=Object.entries(p.voices).filter(([id,v])=>U.day()-v.day<=28 && active(U.npc(id)));
    if(rows.length<3)return null;
    let sum=0,total=0;
    for(const [,v] of rows){
      const weight=Math.pow(.94,U.day()-v.day);
      sum+=v.score*weight;total+=weight;
    }
    const score=sum/total;
    const [id,latest]=rows.sort((a,b)=>b[1].day-a[1].day)[0];
    return {place,label:label(score),count:rows.length,score,id,latest};
  }
  list() {
    return Object.keys(this.places).map(place=>this.summary(place)).filter(Boolean)
      .sort((a,b)=>b.latest.day-a.latest.day || b.count-a.count);
  }
  experience(id,place) {
    const U=this.U, v=this.places[place]?.voices[id];
    if(v && U.day()-v.day<=28)return {...v,weight:v.score*Math.pow(.94,U.day()-v.day)};
    const heard=this.hearsay[id]?.find(r=>r.place===place && U.day()-r.day<=7);
    if(heard)return {...heard,weight:heard.score*.42*Math.pow(.85,U.day()-heard.day)};
  }
  // There is no village-wide telepathy. A resident can talk about their
  // own recent visit to a friend, not relay somebody else's judgement.
  meet(a,b) {
    const U=this.U;
    for(const [from,to] of [[a,b],[b,a]]){
      if(U.aff(to.id,from.id)<15 || this.hearsay[to.id]?.[0]?.day===U.day())continue;
      const choices=Object.keys(this.places).filter(key=>{
        const v=this.places[key].voices[from.id];
        return v && U.day()-v.day<=4 && !this.experience(to.id,key);
      });
      if(!choices.length)continue;
      const roll=hash([this.c.s.state.variant,U.day(),from.id,to.id,'review']);
      if(roll%3)continue;
      const place=choices[Math.floor(roll/3)%choices.length], v=this.places[place].voices[from.id];
      const row={place,day:U.day(),from:from.id,detail:v.detail,score:v.event};
      this.hearsay[to.id]=[row,...(this.hearsay[to.id]||[])].slice(0,5);
      U.remember(to.id,from.first+' told me about '+U.placeName(place)+'. “'+v.detail+'”',
        {kind:'opinion',about:[from.id],key:'visit:'+place+U.day()});
      return;
    }
  }
  views(id) {
    return Object.keys(this.places).map(place=>({place,...this.experience(id,place)}))
      .filter(v=>v.day).sort((a,b)=>b.day-a.day||Math.abs(b.weight)-Math.abs(a.weight));
  }
  fact(id,cue='') {
    const views=this.views(id);
    const v=views.find(v=>String(cue).toLowerCase().includes(v.place)) || views[0];
    if(!v)return '';
    return (v.from ? this.U.first(v.from)+' told me about ' : 'My experience of ')+
      this.U.placeName(v.place)+' · “'+v.detail+'”';
  }
  prune() {
    const day=this.U.day();
    for(const p of Object.values(this.places)) {
      for(const [id,row] of Object.entries(p.voices))if(day-row.day>28)delete p.voices[id];
      if(Object.keys(p.voices).length<3)p.standing=null;
    }
    for(const id of Object.keys(this.hearsay)){
      this.hearsay[id]=this.hearsay[id].filter(v=>day-v.day<=7);
      if(!this.hearsay[id].length)delete this.hearsay[id];
    }
  }
}
