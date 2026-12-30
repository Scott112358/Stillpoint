// Passive record of selected public changes. No tick, simulation RNG, prompts
// or direct file access. Saved by the journal alongside the player's notes.
import { observeChanges } from './chronicle-events.js';

const LIMIT = 1000;
const dailyLimit=30, kindLimit=6, accountLimit=3;
const selection = 'Selected public changes and shared accounts. Accounts are reports, not proof. Links refer to the same recorded subject.';
const clean = (s,n=330) => typeof s==='string' && !/(?:https?:\/\/|@|sk-(?:or-)?[\w-]{10,}|bearer\s|[<>]|[A-Za-z]:\\)/i.test(s)
  ? s.replace(/[\p{Cc}\p{Cf}]/gu,' ').replace(/\s+/g,' ').trim().slice(0,n) : '';
const dayNumber = n => Number.isSafeInteger(n) && n>0;
const strings = (xs,n) => Array.isArray(xs) ? [...new Set(xs.slice(0,20).map(s=>clean(s,n)).filter(Boolean))] : [];
const validId = s => typeof s==='string' && /^v[1-9]\d{0,12}$/.test(s);
const clock = s => typeof s==='string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(s) ? s : null;

function rowOf(x) {
  if (!validId(x?.id) || !dayNumber(x.day) || !clean(x.text)) return;
  const row = {id:x.id,day:x.day,clock:clock(x.clock),kind:clean(x.kind,32),text:clean(x.text),
    source:clean(x.source,40),reason:clean(x.reason,120),selection:clean(x.selection,28),
    origin:['local','model','mixed'].includes(x.origin) ? x.origin : 'unknown'};
  for (const k of ['people','peopleIds']) if (Array.isArray(x[k])) row[k]=strings(x[k],68);
  for (const k of ['directCount','otherCount']) if (x[k]===0 || dayNumber(x[k])) row[k]=x[k];
  if (dayNumber(x.observedDay)) row.observedDay=x.observedDay;
  if (dayNumber(x.evidenceCount)) row.evidenceCount=x.evidenceCount;
  if (typeof x.eventId==='string' && /^[\w:-]{1,72}$/.test(x.eventId)) row.eventId=x.eventId;
  if (clean(x.place,72)) row.place=clean(x.place,72);
  if (x.related?.[0] && validId(x.related[0])) row.related=[x.related[0]];
  return row;
}

export function createChronicle(ctx) {
  let rows=[], seq=0, dropped=0, omitted=0, reviewedThrough=0;
  function load(s) {
    const ok=s?.version===1 && Array.isArray(s.rows);
    rows=ok ? s.rows.slice(-LIMIT).map(rowOf).filter(Boolean) : [];
    seq=rows.reduce((n,r)=>Math.max(n,+r.id.slice(1)),0);
    dropped=ok && dayNumber(s.dropped) ? s.dropped : 0;
    omitted=ok && dayNumber(s.omitted) ? s.omitted : 0;
    reviewedThrough=ok && dayNumber(s.reviewedThrough) ? s.reviewedThrough : 0;
  }
  function add(x) {
    const day=x.day ?? ctx.time.day;
    const row=rowOf({clock:ctx.time.clockString(),source:'Village',selection:'World event',
      ...x,day,id:'v'+(seq+1)});
    if (!row) return;
    const fire=row.kind==='Fire' && row.place && row.eventId;
    const related=fire ? rows.findLast(r=>r.kind==='Fire' && r.place===row.place && r.day<=day) :
      row.eventId && rows.findLast(r=>r.eventId===row.eventId && r.day<=day);
    const today=[];
    for (let i=rows.length-1; i>=0 && rows[i].day>=day; --i) if (rows[i].day===day) today.push(rows[i]);
    // The day review already grouped by private event ID. Distinct events
    // can have identical summaries after that ID is withheld.
    const old=(row.kind!=='Accounts' || row.eventId) &&
      today.find(r=>r.kind===row.kind && r.text===row.text && r.eventId===row.eventId);
    if (old) {
      // A joint announcement is broadcast separately to each owner.
      for (const k of ['people','peopleIds']) if (row[k]) old[k]=strings([...(old[k]||[]),...row[k]],68);
      return;
    }
    if (related && !fire && related.text===row.text && day-related.day<=6) return;
    if (today.filter(r=>r.kind===row.kind).length>=kindLimit || today.length>=dailyLimit) { omitted++;return; }
    if (related) {
      row.related=[related.id];
      if (fire) row.reason='Another fire was logged at this address on day '+related.day+' at '+related.clock+'.';
      if (row.kind==='Accounts' && related.kind==='Accounts' && related.day<day)
        row.text='The same story surfaced again after day '+related.day+'. '+row.text;
    }
    seq++;
    // Midnight hour listeners may already have posted tomorrow's first item.
    if (rows.at(-1)?.day>day) rows.splice(rows.findIndex(r=>r.day>day),0,row);
    else rows.push(row);
    if (rows.length>LIMIT) { rows.shift(); dropped++; }
  }
  observeChanges(ctx,add);
  ctx.bus.on('game:start',e=>{ if (!e?.continued) load(); });
  ctx.bus.on('time:day',({day})=>{
    const previous=day-1;
    if (previous<=reviewedThrough) return;
    const accounts=ctx.minds?.dayAccounts?.(previous)||[];
    omitted+=Math.max(0,accounts.length-accountLimit);
    for (const a of accounts.slice(0,accountLimit)) {
      // Only generated story IDs are public, never share a free-text event key.
      const eventId=/^s[a-z0-9]{1,12}$/.test(a.event) ? 'story:'+a.event :
        /^case-\d+$/.test(a.event) ? a.event : undefined;
      const place=ctx.layout?.OUTDOOR_PLACES?.find(p=>p.id===a.place)?.name;
      add({day:previous,clock:null,observedDay:day,kind:'Accounts',text:a.text,
        source:'Daily review',selection:'Accounts',evidenceCount:a.count,eventId,place,
        directCount:a.direct,otherCount:a.count-a.direct,
        reason:'Several residents retained a notable account under the same event ID.'});
    }
    reviewedThrough=previous;
  });
  const list=()=>structuredClone(rows);
  return {list, load, save:()=>({version:1,rows:list(),dropped,omitted,reviewedThrough}),
    meta:()=>({version:1,limit:LIMIT,retained:rows.length,dropped,selection,reviewedThrough,
      dailyLimit,kindLimit,accountLimit,omitted,
      firstDay:rows[0]?.day??null,lastDay:rows.at(-1)?.day??null})};
}
