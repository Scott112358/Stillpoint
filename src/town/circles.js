import { JOBS, worksToday } from '../npc/jobs.js';
import { hash } from './util.js';
import { causes } from './reflection-evidence.js';

export const adult = n => !!n && n.age >= 18 && n.role !== 'story' && !n.despawned && !n.life?.dead;
export function roomTitle(input) {
  const t = typeof input === 'string' ? input.trim().replace(/\s+/g, ' ') : '';
  return /^[\p{L}\p{N}][\p{L}\p{M}\p{N} '&’()+.,!?-]{1,47}$/u.test(t) ? t : '';
}

// Keep a contact list, never a register of religion. No group is inferred
// from a name, family, job, personality, passing remark or room attendance.
export class Circles {
  constructor(hall) { this.hall = hall; this.U = hall.U; this.reset(); }
  reset() { this.calls = new Set(); }
  // Remember the last few actual reads. A shared book supplies a subject
  // for a conversation, never evidence that a reader agrees with its author.
  read({reader,book,title}) {
    if (!adult(this.U.npc(reader))) return;
    const books = this.hall.data.books ??= {};
    books[reader] = [{book,title,day:this.U.day()},...(books[reader] || [])].slice(0,4);
  }
  bookInCommon(a,b) {
    const books = this.hall.data.books;
    const recent = id => (books?.[id] || []).filter(r => this.U.day()-r.day <= 10);
    return recent(a.id).find(r => recent(b.id).some(q=>q.book===r.book));
  }
  chat({a,b,lines,source,meeting}) {
    if (source !== 'ai') return this.meet(a,b);
    const title = roomTitle(meeting);
    if (!title || !adult(a) || !adult(b) || a.name === b.name) return;
    // Require a spoken proposal and a subsequent, affirmative reply. Generated
    // but interrupted lines never reach the transcript.
    for (const [i,l] of lines.entries()) {
      if (!/\b(?:village )?hall\b/i.test(l.text) || !l.text.toLowerCase().includes(title.toLowerCase())) continue;
      if (!/\b(shall|could|let['’]s|fancy|want|how about|meet|book)\b/i.test(l.text)) continue;
      if (/\b(?:not|never|won['’]t|don['’]t|shouldn['’]t|can['’]t|cannot)\b/i.test(l.text)) continue;
      const host = l.who === a.name ? a : b, peer = host === a ? b : a;
      const reply = lines.slice(i+1).find(r => r.who === peer.name)?.text || '';
      if (/^(yes|yeah|aye|absolutely|count me in|i['’]m in|i['’]d love to|let['’]s|sounds good)\b/i.test(reply)
        && !/\b(no|not|but|maybe|if|cannot|unless|never|can['’]t|won['’]t|don['’]t)\b/i.test(reply)) this.agree(host,peer,title);
      return;
    }
  }
  // Offline, two neighbours may want a conversation about a practical
  // question they have both already chosen to share with one another.
  meet(a,b) {
    const U = this.U, thoughts = this.hall.s.thoughts;
    if (!adult(a) || !adult(b) || U.aff(a.id,b.id)<12 || U.aff(b.id,a.id)<12) return;
    const draw = hash([this.hall.s.state.variant,...[a.id,b.id].sort(),U.day()]);
    if (draw%8 || [a,b].some(n=>U.sick(n) || n.needs?.stress>=.75)) return;
    const read = this.bookInCommon(a,b);
    if (read && [a,b].every(n=>U.has(n,'bookish') || U.social(n)===1)) {
      const short = read.title.split(/[:–—]/)[0].trim().slice(0,32);
      const title = short && roomTitle('Reading group - '+short);
      if (title) return this.agree(a,b,title,null,true);
    }
    const links = thoughts.data.links;
    const link = links.find(l => l.ids.includes(a.id) && l.ids.includes(b.id) && U.day()-l.day <= 3);
    if (!link || !causes[link.topic]) return;
    const keen = n => thoughts.data.people[n.id]?.views[link.topic]?.approach === 'share' &&
      thoughts.strength(n.id,link.topic) >= .55;
    if (!keen(a) || !keen(b)) return;
    const subject = causes[link.topic].idea;
    this.agree(a,b,subject[0].toUpperCase()+subject.slice(1),link.topic);
  }
  agree(a,b,title,topic,reading=false) {
    const U = this.U, D = this.hall.data;
    let c = D.circles.find(c => c.title.toLowerCase() === title.toLowerCase() &&
      (c.ids.includes(a.id) || c.ids.includes(b.id)) && !c.done);
    if (c) {
      if (c.ids.includes(a.id) && c.ids.includes(b.id)) return;
      if (c.ids.length >= 10) return;
      const id = c.ids.includes(a.id) ? b.id : a.id;
      c.ids.push(id);
      const booked = this.hall.calendar().find(b => b.circle === c.id);
      if (booked && U.now()<U.at(booked.day,booked.start) && this.hall.spaces(booked) &&
          !booked.guests.some(g=>g.id===id)) {
        const g = {id,reply:'waiting'};
        booked.guests.push(g);
        this.hall.invite(booked,g);
      }
    } else {
      if (D.circles.some(c => c.ids.some(id => id===a.id || id===b.id) && U.day()-c.day < 4)) return;
      c = {id:'circle-'+ ++D.seq, ids:[a.id,b.id], title, topic, reading, day:U.day(), next:U.day(), retry:0};
      D.circles.push(c);
    }
    for (const [n,p] of [[a,b],[b,a]]) U.remember(n.id,'I agreed with '+p.first+' to find a time for “'+title+'” at the Village Hall.',
      {kind:'meeting',key:'plan:'+c.id,about:[p.id]});
  }
  finish(b) {
    const c = this.hall.data.circles.find(c => c.id === b.circle);
    if (!c) return;
    const met = b.guests.filter(g => g.met && !g.visitor && c.ids.includes(g.id)).map(g => g.id);
    // Only people who actually met can arrange a follow-up. A fresh decision
    // is needed next time, and a circle can quietly lapse.
    c.done = true;
    const keen = met.filter(id => {
      const n = this.U.npc(id);
      if (!adult(n) || this.U.sick(n) || n.needs?.stress > .7) return false;
      if (c.topic && this.hall.s.thoughts.strength(id,c.topic) < .45) return false;
      return met.some(p => p!==id && this.U.aff(id,p)>15) && hash([id,b.id,'again'])%4 !== 0;
    });
    if (keen.length < 2) return;
    c.done = false; c.ids = keen; c.hour = b.start; c.next = b.day+4; c.day = b.day; c.retry = 0;
  }
  free(id,day,start,except) {
    const U=this.U, H=this.hall, n=U.npc(id);
    if (day===U.day()) return H.s.T.gatherings.free(id,start,start+1,except);
    // Future diaries are built at midnight. Check the usual rota now and
    // the actual plan again on the day, in case work or illness intervenes.
    const job=JOBS[n?.jobKey];
    if (worksToday(job,U.wd(day),n) && job.shift[0]<start+1 && job.shift[1]>start-.55) return false;
    return !H.calendar().some(b=>b.day===day && b.start===start && b.id!==except &&
      b.guests.some(g=>g.id===id && g.reply==='yes'));
  }
  slot(c,host,members) {
    const U=this.U, H=this.hall;
    // Prefer the last successful time. If the whole group is busy, try
    // another day, including weekends when the booking desk is closed.
    const preferred=c.hour ?? [11,15,18,19,20][hash([c.id,c.title,H.s.state.variant])%5];
    for (let day=U.day();day<=U.day()+7;day++) {
      if (H.organised(host,day)) continue;
      const hours=H.slots(day).sort((a,b)=>Math.abs(a-preferred)-Math.abs(b-preferred));
      const free=(id,h)=>this.free(id,day,h) && (day!==U.day() || H.s.T.gatherings.free(id,h-.55,h+1));
      const start=hours.find(h=>free(host,h) && members.some(id=>id!==host && free(id,h)));
      if (start!=null) return {day,start};
    }
  }
  tick() {
    const H = this.hall, D = H.data, U = this.U, calls = this.calls;
    if (!D.circles.length) return;
    D.circles = D.circles.filter(c => c.next+7 >= U.day() || H.calendar().some(b => b.circle === c.id));
    if (!H.clerk() || calls.size) return;
    for (const c of D.circles) {
      if (c.done || c.next>U.day() || c.retry>U.now() || H.calendar().some(b => b.circle === c.id)) continue;
      c.retry = U.now()+1200;
      const members = c.ids.filter(id => adult(U.npc(id)));
      const host = members.find(id => {
        const n = U.npc(id);
        return !U.sick(n) && !U.asleep(n) && !n.onBus && !n.hidden && !n.override && !n.talkingToPlayer &&
          !H.ctx.justice?.isHeld?.(id) && !U.busy(n,U.hour(),U.hour()+.03);
      });
      if (!host || members.length < 2) continue;
      const slot = this.slot(c,host,members);
      if (!slot) continue;
      calls.add(c.id);
      // Only advertise a reading group if each organiser opts in this time.
      const welcome = c.reading && members.every(id => hash([c.id,id,c.next,'welcome'])%4 !== 0);
      H.request(host,c.title,slot.day,slot.start,members,c.id,welcome).then(r => {
        calls.delete(c.id);
        if (calls !== this.calls || !r.ok) return;
        H.s.record('booking',U.name(host)+' booked the Village Hall for “'+c.title+'”. '+H.when(r.booking),[host],'townhall',true);
      });
      break;
    }
  }
}
