// Arrangements, part 3: talking things into being. Shared by every channel (face to face, a text, a phone call, the
// red phone box):
//  • planPrompt(mind, npc, text, channel) → the prompt lines: YOUR DAY, PLANS WITH THE STRANGER, OPEN OFFER, and, when
//    the words look like a request, what the code worked out about whether they CAN
//  • offlineArrange(mind, npc, text, channel) → an offline reply for a request (agree / decline / counter / ask when)
//  • settle(mind, npc, text, out, channel) → turns an agreed plan into something real: a commitment in
//    ctx.phones.plans (meet / wait), going home now, a text passed on to someone; keeps counter-offers open
//  • remoteReply(mind, npc, history, channel, o) → a reply by text or on the phone, in their voice, knowing where they
//    are and what they're doing, with the same plan handling and an offline fallback
import { personaCard } from './persona.js';
import { inView } from '../town/sight.js';
import { directions } from './directions.js';
import { interview } from './interview.js';
import { cancellation, meetingHistory, meetingReply, pastMeeting, unrelatedBooking, reminder, revision, invitationRequest, spokenAgreement, offerGreeting } from './arrangements.js';
import { awarenessPrompt, checkPromise, favourInput, resolveFavour } from './favours.js';
import { patchPlan } from './schedule.js';
import { requestOf, whenOf, placeOf, placeById, whenWords, clock, VAGUE_WHEN } from './promises-parse.js';
import { placeIdsFor, knows, namedPhrase, stripAddresses } from './places-vocab.js';
import { arrivalFor, walkWords } from './promises-eta.js';
import { unknownLine } from './promises-words.js';
import { canDo, dayText, scheduleReply, agreeLine, declineLine, askWhenLine, askWhereLine } from './promises-decide.js';

const OFFER_LIFE = 3 * 3600; // a counter-offer or a half-made plan stays open this long (game s)
const plansOf = (ctx) => ctx.phones?.plans || null;
const names = (sys, npc) => sys.list.filter((o) => o !== npc && o.first?.length > 2).map((o) => o.first.toLowerCase());
const arr = (mind, npc) => { const a = npc._arr; if (a && (mind.ctx.time.worldSeconds - a.t >= OFFER_LIFE||a.t>mind.ctx.time.worldSeconds)) npc._arr = null; return npc._arr || null; };
const ppos = (ctx) => { const p = ctx.player?.position; return p ? { x: p.x, z: p.z } : null; };

export const PLAN_RULES = `PLANS: if they ask you to DO something real (meet up somewhere at a time, come now, come round, go home, wait here, pass a message on to someone, or call off a plan you made with them), decide honestly from YOUR DAY and how you feel about them. If you agree, set "plan". If you can't or won't, say so in your own words; if you'd like to suggest another time or place, say it and put it in "offer" instead (not yet agreed). If they say yes to your OPEN OFFER, set "plan" to it. If they ask without a time or place, ask them.
If they name a place you don't know, or one that isn't in Merrowby, say so honestly and ask them to send you the map code (three words like ///gull.anchor.toffee from the map on their phone); never invent a place. If you agree to come now, say roughly when you'll get there (GETTING THERE).
plan / offer shapes: {"do":"meet","place":"<an id from PLACE IDS, or the ///map.code they sent>","time":"HH:MM"|"now","day":"today"|"tomorrow"|"monday".."sunday"} (time is the 24-hour clock, so 7pm is "19:00" and 9am is "09:00"; day is optional and means today if left out); {"do":"go_home"}; {"do":"wait_here","minutes":20}; {"do":"tell","who":"<first name>","msg":"<the message>"}; {"do":"cancel"}.`;

// the extra prompt lines
export function planPrompt(mind, npc, text, channel) {
  const lines0 = [];
  const ctx = mind.ctx, sys = mind.sys, now = ctx.time.worldSeconds, P = plansOf(ctx);
  if (!sharedHistory(mind, npc)) lines0.push('HISTORY WITH THE STRANGER: none at all. You have never met up, been stood up or done anything together; never say or hint "last time", "as usual", "like before", "again" or any past meeting.');
  lines0.push(`PLACE IDS (places you know): ${placeIdsFor(ctx, npc)}.`);
  const lines = [...lines0, `YOUR DAY: ${dayText(sys, npc, ctx.time.hour)}. (Work, school, the school run and sleep are fixed; free time, shopping and being at home you can change if you want to.)`];
  const open = P?.openFor(npc.id) || [];
  const recent=meetingHistory(ctx,npc);
  if(recent)lines.push(recent);
  lines.push('Distinguish what they told you from what you witnessed, including in memory notes. Their latest correction supersedes earlier claims. A conversation or a booking alone does not prove a meeting took place. If unsure, say so.');
  const remote=npc.phoneExchange,face=npc.conversation;
  const booked=open.find(r=>r.kind==='meet'&&r.state==='agreed'&&r.leaveAt>now);
  if(booked)lines.push('Estimated departure for the current booking: around '+clock(booked.leaveAt)+' from your present position. The appointment itself is at '+clock(booked.at)+'.');
  if(remote&&(!face||remote.at>=face.at||channel==='face'))
    lines.push('Previous '+remote.channel+' exchange (record only, never repeat an action): '+JSON.stringify(remote));
  if(channel!=='face'&&face?.turns?.length)lines.push('Previous in-person conversation (history only, do not act on it): '+JSON.stringify(face.turns.slice(-2)));
  if (open.length) lines.push(`PLANS WITH THE STRANGER: ${open.map((r) => P.describe(r)).join('; ')}.`);
  const a = arr(mind, npc); if (a?.offer) lines.push(`OPEN OFFER (you suggested it, they haven't said yes yet): ${describeReq(a.offer, now)}.`);
  const req = parseReq(mind, npc, text, channel, { offer: !!a?.offer, open: open.length > 0 });
  if (req?.do === 'meet' && req.place?.unknown) lines.push(`THEY ARE ASKING YOU to meet at "${req.place.name}". PLACE THEY NAMED: ${req.place.unknown === 'nowhere' ? 'there is no such place in Merrowby (don\'t invent one, don\'t guess where they mean)' : req.place.of ? `you don't know where ${req.place.of.first} lives` : 'you don\'t know where that is'}. Say so honestly and ask them to send you the map code from their map. Don't agree to anything yet.`);
  else if (req?.do === 'meet' && req.place && req.at != null) {
    const res = canDo(ctx, sys, npc, req, { channel, plans: P }), ar = res.eta ? { at: res.at, eta: res.eta, pushed: res.pushed } : arrivalFor(ctx, npc, req), eta = ar.eta;
    const spot = req.place.code ? ` (a map code they sent you: ${req.place.near || 'a spot in town'})` : '';
    const go = `GETTING THERE: ${req.place.name}${spot} is ${walkWords(eta)} from where you are (about ${eta.dist} m)${ar.pushed ? `; setting off now you'd get there about ${clock(ar.at)}` : `; you'd set off about ${clock(ar.at - eta.lead)}`}.`;
    lines.push(`THEY ARE ASKING YOU: to meet ${describeReq({ ...req, at: ar.at }, now)}. ${go} CHECKED AGAINST YOUR DAY (for when you'd actually get there): ${res.ok ? 'you are free then and could go' : `you can't really (${res.why === 'away' && res.where ? `you'll be on holiday in ${res.where} till ${res.until}` : WHY[res.why] || res.why})${res.counter ? `; an honest alternative would be ${describeReq(res.counter, now)}` : ''}`}.`);
  } else if (req?.do === 'meet') lines.push(`THEY ARE ASKING YOU to meet up${req.place ? ` at ${req.place.name}` : ''}${req.at != null ? ` ${whenWords(req.at, now)}` : ''}, but haven't said ${req.place ? 'when' : 'where'}.`);
  return lines.join('\n');
}
const WHY = { late: 'you would not get there till far too late at night', sea: 'that spot is in the sea', hosting: 'you have people round for dinner that evening', guest: 'you are going round to someone for dinner then', work: 'you are working then', school: 'you are at school then', asleep: 'you would be asleep', away: 'you are away', sick: 'you are unwell', kid: 'you are a child and not allowed', parents: 'your parents would not allow it', weather: 'the weather is awful for being outside', dark: 'it would be dark and late to be out there', closed: 'that place will be shut', underage: 'you are too young for the pub', already: 'you already arranged something with them then', tired: 'you are exhausted', dislike: 'you do not like them', stranger: 'you barely know them', 'not keen': 'you are not keen', errand: 'you have to collect the children', 'far ahead': 'it is days away' };
export const describeReq = (r, now) => (r.do === 'meet' ? `${r.place?.name || 'somewhere'} ${whenWords(r.at ?? now, now)} (${r.now ? 'now' : clock(r.at ?? now)})` : r.do);

// read a request from the player's words (+ what was half-agreed before)
export function parseReq(mind, npc, text, channel, o) {
  const ctx = mind.ctx, now = ctx.time.worldSeconds; const a = arr(mind, npc);
  text=text.replaceAll('’',"'");
  if(unrelatedBooking(text)||pastMeeting(text)||reminder(ctx,npc,text))return null;
  text=invitationRequest(ctx,npc,text);
  if(a&&/^(?:no(?: thanks)?|nope|nah|another time|never ?mind|forget it|please forget it|i changed my mind)\b/i.test(text.trim()))return {do:'refuse'};
  const edit=revision(ctx,npc,text,a?.offer||plansOf(ctx)?.openFor(npc.id)?.[0]);
  if(edit)return knows(ctx,npc,edit.place)?edit:{...edit,place:{...edit.place,unknown:'npc'}};
  if(/\b(?:what if|imagine|suppose|yesterday|did we|remember when|don'?t (?:want to )?meet|do not meet)\b/i.test(text))return null;
  if (channel === 'face' && /\b(follow me|come with me|walk with me|come along)\b/i.test(text) && !/\b(at|tonight|tomorrow|later)\b/i.test(text)) return null; // that's follow_player (dialogue.js)
  const r = requestOf(text, { names: names(mind.sys, npc), offer: !!a?.offer, open: o.open });
  const clean = stripAddresses(ctx, text), dayAt = a?.partial?.dayAt;
  let pl = placeOf(ctx, npc, text, ppos(ctx));
  const w = whenOf(clean, now, { ...(dayAt != null ? { dayAt } : {}), pm: (pl || a?.partial?.place)?.id === 'pub' }); // a pint at "8" is 8pm
  const vague = !w && VAGUE_WHEN.test(clean.toLowerCase()); // "later", "next week": ask when, don't guess "now"
  const wAt = w?.dayOnly ? null : w?.at;                     // a day with no hour ("on Friday"): ask what time
  if (pl && !knows(ctx, npc, pl)) pl = { ...pl, unknown: 'npc' }; // a real place they've never noticed (or a house they don't know)
  if (!r) { // "7pm?" / "the pub" after they asked when / where
    if (a?.partial && (w || pl)) return { ...a.partial, place: a.partial.place || pl, at: a.partial.at ?? wAt ?? null, now: a.partial.now || !!w?.now, dayAt: w?.dayAt ?? a.partial.dayAt };
    return null;
  }
  if (r.do === 'meet') {
    let place = pl, at = wAt ?? null, isNow = !!w?.now;
    if (!place && /\bcome (now|quick|here)\b|\bwhere i am\b/i.test(text)) place = placeOf(ctx, npc, 'here', ppos(ctx));
    if (!place) { const ph = namedPhrase(text); if (ph) place = { id: 'unknown', name: ph, kind: 'unknown', unknown: 'nowhere' }; } // "the cinema": no such place
    if (place && at == null && !w && !vague && NOW_IMP.test(text) && !/\b(sometime|some time|one day|soon|this week|at some point|when you'?re free|some ?day)\b/i.test(text)) { at = now; isNow = true; } // "meet me at Tidemark" by text means now
    if (place && at == null && !w && !vague && /\b(come|pop) (round|over|now|here)\b/i.test(text)) { at = now; isNow = true; }
    if (!place && a?.partial?.place) place = a.partial.place; if (at == null && a?.partial?.at != null) at = a.partial.at;
    return { do: 'meet', place, at, now: isNow, ...(w?.dayAt != null ? { dayAt: w.dayAt } : {}) };
  }
  return r;
}

const NOW_IMP = /\b(meet me|come (down |over |up |along )?to|come and (meet|find) me|get (down|over) to|head (down |over )?to|i'?m (at|in|outside|by))\b/i;
// the AI's time is the 24-hour clock ("19:30") plus an optional day; "7pm" and words still go through whenOf
export function jsonWhen(j, now) {
  const t = String(j.time ?? 'now').trim().toLowerCase(), day = String(j.day || 'today').trim().toLowerCase();
  if (t === 'now' || !t) return { at: now, now: true };
  const DAY = 86400, start = now - (now % DAY), wd = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'].indexOf(day);
  const off = day === 'tomorrow' ? 1 : wd >= 0 ? ((wd - (Math.floor(now / DAY) % 7) + 7) % 7) || 7 : 0;
  const m = /^(\d{1,2})(?:[:.](\d{2}))?$/.exec(t);
  if (m && +m[1] <= 24 && +(m[2] || 0) < 60) {
    let at = start + off * DAY + (+m[1] + +(m[2] || 0) / 60) * 3600;
    if (!off && at < now - 900) at += DAY; // that hour has gone today: the next one
    return { at: Math.max(at, now), now: false };
  }
  const w = whenOf(t, now, off ? { dayAt: start + off * DAY } : {});
  return { at: w && !w.dayOnly ? w.at : now, now: !!w?.now };
}
// the AI's plan / offer JSON → a request
function fromJSON(mind, npc, j) {
  if (!j || typeof j !== 'object') return null; const ctx = mind.ctx, now = ctx.time.worldSeconds;
  const d = String(j.do || j.action || '').toLowerCase();
  if (d === 'meet') {
    const place = placeById(ctx, npc, j.place, ppos(ctx)); if (!place) return null;
    return { do: 'meet', place, ...jsonWhen(j, now) };
  }
  if (d === 'go_home' || d === 'cancel') return { do: d };
  if (d === 'wait_here') return { do: 'wait_here', minutes: Math.max(5, Math.min(90, +j.minutes || 20)) };
  if (d === 'tell' && j.who) return { do: 'tell', who: String(j.who).toLowerCase().split(/\s+/)[0], msg: String(j.msg || '').slice(0, 160) };
  return null;
}

// offline: an answer to a request, or null if the words aren't one
export function offlineArrange(mind, npc, text, channel) {
  const ctx = mind.ctx, sys = mind.sys, now = ctx.time.worldSeconds, P = plansOf(ctx), a = arr(mind, npc), key = npc.id + Math.floor(now / 60);
  const line=reminder(ctx,npc,text);
  if(line)return {say:line,arrangement:true,_local:true};
  let req = parseReq(mind, npc, text, channel, { open: (P?.openFor(npc.id) || []).length > 0 });
  if (!req) return null;
  const v = (s) => s;
  if (req.do === 'accept') { req = a.offer; npc._arr = null; }
  if (req.do === 'refuse') { npc._arr = null; return { say: P?.openFor(npc.id)?.length?"We'll stick to the original plan, then.":'No worries. Another time, maybe.', rel: 0, _local: true }; }
  if (req.do === 'cancel') return { say: v(pickK(key, ['Oh. Right. Never mind then.', 'Ah well. Another time.', 'Fair enough. Thanks for letting me know.'])), rel: -1, plan: { do: 'cancel' }, _local: true };
  if (req.do === 'meet') {
    if (req.place?.unknown) { npc._arr = { partial: { ...req, place: null }, t: now }; return { say: v(unknownLine(npc, req.place, key)), rel: 0, _local: true }; }
    if (!req.place || req.at == null) { npc._arr = { partial: req, t: now }; return { say: v(req.place ? askWhenLine(key, req.place) : askWhereLine(key)), rel: 0, _local: true }; }
    const res = canDo(ctx, sys, npc, req, { channel, plans: P });
    if (res.ok) { npc._arr = null; const plan = { ...req, at: res.at ?? req.at, eta: res.eta, pushed: res.pushed }; return { say: v(agreeLine(npc, plan, now, key)), rel: 2, mood: 'cheerful', plan, _local: true }; }
    npc._arr = res.counter?{ offer: { ...res.counter, prev: { counter: true } }, t: now }:null;
    return { say: v(declineLine(npc, res, req, now, key)), rel: res.why === 'dislike' ? -1 : 0, _local: true };
  }
  const res = canDo(ctx, sys, npc, req, { channel, plans: P });
  if (!res.ok) return { say: v(declineLine(npc, res, req, now, key)), rel: 0, _local: true };
  return { say: v(agreeLine(npc, req, now, key)), rel: 1, plan: req, _local: true };
}
const pickK = (key, a) => a[[...String(key)].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % a.length];

// make an agreed plan real. `out` comes from the AI ({plan, offer} as JSON) or offlineArrange ({plan} as a request).
// Returns replacement speech for a contradictory answer. Never display a
// confirmation or keep a false memory of a meeting they cannot attend.
export function settle(mind, npc, text, out, channel) {
  const ctx = mind.ctx, sys = mind.sys, now = ctx.time.worldSeconds, P = plansOf(ctx);
  if (!out) return null;
  if(!out._local&&(unrelatedBooking(text)||pastMeeting(text))){
    if(out.plan||out.offer)out.plan=out.offer=out.remember=null;
    return null;
  }
  const existing=P?.openFor(npc.id)||[];
  const spoken=out._local?null:parseReq(mind,npc,text,channel,{open:!!existing.length});
  if(out._local||spoken||out.plan||out.offer)out.arrangement=true;
  if(out._local&&!out.plan)return null;
  if(spoken?.do==='refuse'){
    npc._arr=null;
    out.offer=out.plan=null;
    return null;
  }
  let req = out._local ? out.plan : fromJSON(mind, npc, out.plan);
  const offer = out._local ? null : fromJSON(mind, npc, out.offer);
  if(!req&&!offer&&out.ai)req=spokenAgreement(spoken,arr(mind,npc)?.offer,out.say,ctx,npc);
  if(!spoken&&out.ai&&!offer&&(!req||req.do==='meet')){
    const checked=scheduleReply(ctx,npc,text,out,existing);
    if(checked!==undefined)return checked;
  }
  if(spoken?.do==='cancel'&&out.ai){
    const decision=cancellation(text,out.say);
    out.offer=out.remember=null;
    if(decision==='ask'){out.plan=null;return null;}
    out.plan=spoken;
    npc._arr=null;
    P?.cancelByPlayer(npc.id,channel);
    return decision==='confirm'?"Alright, that's called off.":null;
  }
  const invited=spoken?.do==='accept'?arr(mind,npc)?.offer:spoken;
  // Different details are a counteroffer, never permission to replace
  // an existing appointment. Check the proposed time against the same rota.
  let propose=!req&&!!offer;
  if(propose)req=offer;
  if(!out._local&&req){
    if(req.do==='meet'){
      if(invited?.revision)req={...req,revision:true};
      if(invited?.do!=='meet'||invited.place?.id!==req.place.id||invited.at==null||
        !invited.now&&Math.abs(invited.at-req.at)>120)propose=true;
    }else if(invited?.do!==req.do){out.plan=out.remember=null;return null;}
    if(propose)out.plan=out.remember=null;
    if(propose&&req.do!=='meet'){npc._arr={offer:req,t:now};return null;}
  }
  if (!req) { // the AI may have left a half-made plan in words: keep the parse so "7pm?" next finishes it
    const p = spoken; if (p?.do === 'meet' && (!p.place || p.place.unknown || p.at == null)) npc._arr = { partial: { ...p, place: p.place?.unknown ? null : p.place }, t: now };
    return null;
  }
  const via = channel === 'face' ? 'face' : channel;
  if (req.do === 'cancel') { npc._arr=null;P?.cancelByPlayer(npc.id, via); return null; }
  if (req.do === 'meet') {
    if (!out._local) { // the AI said yes: hold it to the hard facts (work, sleep, age, sickness, the hour they'd get there)
      if (!knows(ctx, npc, req.place)) {
        out.plan=out.remember=null;
        npc._arr = { partial: { ...req, place: null }, t: now };
        return unknownLine(npc, { ...req.place, unknown: 'npc' }, npc.id + 'fix');
      }
      const res = canDo(ctx, sys, npc, { ...req, prev: { counter: true } }, { channel, plans: P });
      const a2 = res.eta ? res : arrivalFor(ctx, npc, req); req = { ...req, at: a2.at, eta: a2.eta, pushed: a2.pushed };
      if (!res.ok && ['work', 'school', 'asleep', 'away', 'sick', 'kid', 'parents', 'errand', 'closed', 'underage', 'hosting', 'guest', 'already', 'far ahead', 'late', 'sea'].includes(res.why)) {
        out.plan=out.remember=null;
        npc._arr = res.counter ? { offer: { ...res.counter, prev: { counter: true } }, t: now } : null;
        return declineLine(npc, res, req, now, npc.id + 'fix');
      }
      if(propose&&existing.some(r=>r.place?.id===req.place.id&&Math.abs(r.at-req.at)<60)){
        npc._arr=out.offer=null;
        return offer?null:reminder(ctx,npc,'Where are we meeting?');
      }
      if(propose){
        npc._arr={offer:{...req,prev:{counter:true}},t:now};
        return offer&&!req.pushed?meetingReply(out,req,now,true):offerGreeting(ctx,npc);
      }
    }
    npc._arr = null;
    const rec = P?.make(npc.id, { kind: 'meet', place: req.place, at: req.at, now: req.now }, { via, by: out.byNpc ? 'npc' : 'player' });
    if (rec) sys.ctx.bus.emit('npc:promised', { npc, plan: rec.id, place: req.place.id, at: req.at });
    if(rec&&out.ai&&!req.now)return meetingReply(out,rec,now);
    return null;
  }
  if (req.do === 'wait_here') { if (channel === 'face') P?.make(npc.id, { kind: 'wait', place: { id: 'here', name: 'here', kind: 'here', x: npc.position.x, z: npc.position.z }, at: now, minutes: req.minutes || 20 }, { via, by: 'player' }); return null; }
  if (req.do === 'go_home') { goHome(mind, npc); return null; }
  if (req.do === 'tell') { passOn(mind, npc, req); return null; }
  return null;
}
function goHome(mind, npc) {
  const ctx = mind.ctx, h = ctx.time.hour; if (!npc.plan || !npc.home) return;
  plansOf(ctx)?.release(npc.id, 'went home'); // a meeting in progress ends here
  npc.plan = patchPlan(npc.plan, h + 0.02, Math.min(23.9, h + 2), 'home', npc.home); npc._arrHold = ctx.time.worldSeconds + 2 * 3600;
  if (npc.override?.type === 'follow' || npc.override?.plan) mind.sys.setOverride(npc, null); else { npc.goalBlock = null; }
  mind.sys.social.remember(npc, 'The stranger told me to go home, so I did.', { about: 'player', kind: 'player' });
  ctx.bus.emit('npc:planChanged', { npc, place: npc.home, why: 'the stranger told them to go home' });
}
// "tell Jess I'll be late": a real text through the phone network (or in person later), so it spreads like news does
function passOn(mind, npc, req) {
  const ctx = mind.ctx, sys = mind.sys; const to = sys.list.find((o) => o !== npc && o.first?.toLowerCase() === req.who); if (!to) return;
  const msg = (req.msg || '').replace(/^(that|to)\s+/i, '').trim(); if (!msg) return;
  const line = `The stranger asked me to tell you: ${msg.replace(/\bi'?m\b/gi, 'they\'re').replace(/\bi\b/g, 'they').replace(/\bmy\b/gi, 'their')}`;
  const note = { about: ['player'], kind: 'message', valence: 0.1 };
  if (ctx.phones?.has?.(npc.id) && ctx.phones.has(to.id)) {
    ctx.phones.text(npc.id, to.id, line, { kind: 'relay', bubble: null }).then((r) => {
      if (!r?.read) return;
      ctx.phones.people.remember(to.id, `${npc.first} texted me: ${line}`, { ...note, priority: 'high' });
      try { ctx.minds?.add?.(to.id, { text: `${npc.first} passed on a message from the stranger: ${msg}`, tell: `the stranger sent ${to.first} a message through ${npc.first}`, priority: 'high', kind: 'message', about: ['player', npc.id], valence: 0.1, source: npc.id }); } catch {}
    });
  } else sys.social.remember(npc, `The stranger asked me to tell ${to.first}: ${msg}`, { about: 'player', kind: 'message', notable: true });
  sys.social.remember(npc, `Passed a message from the stranger on to ${to.first}.`, { about: 'player', kind: 'message' });
}

// ── by text / on the phone ──────────────────────────────────────────────────
// history: [{role:'user'|'assistant', content}] (newest last; the last one is the player's)
export async function remoteReply(mind, npc, history, channel = 'text', o = {}) {
  const ctx = mind.ctx, text = String([...history].reverse().find((m) => m.role === 'user')?.content || '');
  const request=favourInput(ctx,npc,text,channel);
  if(request)return resolveFavour(ctx,npc,text,request,o.current||(()=>true),channel);
  const line=reminder(ctx,npc,text);
  if(line)return {say:line,arrangement:true};
  const report=interview(ctx,npc,text,channel);
  if(report){
    const answer=await report;
    return !o.current||o.current()?answer:null;
  }
  let out = null;
  const heard = mind.hear?.(npc, text);
  const visible=mind.online()?inView(ctx,npc,text):null;
  if (mind.online()) {
    const how = channel === 'text' ? 'The stranger has TEXTED you; you are reading it on your phone wherever you are. Reply as a text message: short (usually under 25 words), the way you would actually text (casual, maybe lowercase, no emojis unless that is you). You cannot see them.'
      : `The stranger is RINGING you${channel === 'phonebox' ? ` from the red phone box on ${o.where || 'the street'}` : ' on your mobile'}; you are on the phone wherever you are. Speak as you would on the phone: one or two short sentences. You cannot see them.`;
    const system = `You are ${npc.name}, a real person in Merrowby, a small, slightly worn seaside town on the North West coast of Britain.
WHO YOU ARE: ${personaCard(npc.persona)}
${mind.worldState(npc, { remote: channel, cue: text,visible })}
${awarenessPrompt(ctx,npc)}
${planPrompt(mind, npc, text, channel)}
${how} British English. Never mention AI or games. You have no idea time can be stopped. If you are busy (working, driving, in bed) it shows. Don't invent big events.
${PLAN_RULES}
Reply ONLY with compact JSON: {"say":"...","mood":"one word","rel":0,"plan":null,"offer":null,"remember":null}
rel: how this shifts your feeling toward them, -5..5. remember: null or a short first-person note worth keeping.`;
    const msgs = history.slice(-12); while (msgs.length > 1 && msgs[0].role !== 'user') msgs.shift();
    const res = await mind.ask(channel === 'text' ? 'text' : 'call', { system, messages: msgs, json: true, tier: 'chat', maxTokens: 650, temperature: 0.85, timeoutMs: 18000 });
    if(o.current&&!o.current())return null;
    const j = res?.json;
    if (j && typeof j.say === 'string' && j.say.trim()) out = { say: j.say.trim().slice(0, 300), mood: j.mood, rel: clamp(j.rel, -5, 5), plan: j.plan || null, offer: j.offer || null, remember: typeof j.remember === 'string' ? j.remember : null, ai: true };
  }
  if (!out && heard?.line) out = { say: heard.line, mood: 'relieved', rel: 2 };
  const sight=directions(ctx,npc,text,out,visible);
  if(sight)out={say:sight,rel:0};
  if (!out) out = offlineArrange(mind, npc, text, channel);
  if (!out) { const small = o.offline?.(text); out = small ? { say: small, rel: 1 } : mind.offlineSmallTalk(npc, text, channel); }
  if (out.ai) out.say = checkPromise(ctx,npc,text,out)||guardHistory(mind, npc, out.say);
  ctx.generations?.dialogue?.(npc,text,out);
  const fix = settle(mind, npc, text, out, channel);
  if (fix) out.say = fix;
  npc.relationshipWithPlayer = Math.max(-100, Math.min(100, (npc.relationshipWithPlayer || 0) + (out.rel || 0)));
  if (out.remember) mind.sys.social.remember(npc, out.remember, { about: 'player', kind: 'player' });
  return out;
}
// Is there anything real behind "last time"? Memories about the player older than this conversation (not just seeing
// them, or the text in front of them), or a plan with them in the past.
export function sharedHistory(mind, npc) {
  if(npc.conversation?.turns?.length||npc.phoneExchange)return true;
  const ctx = mind.ctx, now = ctx.time.worldSeconds;
  if (ctx.phones?.plans?.history?.some((h) => h.npc === npc.id)) return true;
  const M = mind.minds; const mems = M ? M.recall(npc.id, { about: 'player', n: 12 }) : (npc.memory || []).filter((m) => m.about === 'player');
  return mems.some((m) => !['seen', 'text', 'plan', 'routine', 'decision'].includes(m.kind) && now - (m.t ?? now) > 600);
}
const INVENTED = /(like|as|unlike|same as|since) last time|last time (we|you|i|i'?d)\b|\bas usual\b|\blike (we did )?before\b|\bremember when\b|\bnot again\b|\byou always\b|\bsame as always\b|\bagain,? (eh|then|is it)\b/i;
// strip an invented shared past ("I'm not waiting in the cold like last time") when there isn't one
export function guardHistory(mind, npc, say) {
  if (!say || !INVENTED.test(say) || sharedHistory(mind, npc)) return say;
  const cut = (sen) => { const cs = sen.split(/,\s*/), keep = cs.filter((c) => !INVENTED.test(c)); return keep.length === cs.length ? '' : keep.join(', '); }; // the clause, or the whole sentence
  let out = say.split(/(?<=[.!?])\s+/).map((sen) => (INVENTED.test(sen) ? cut(sen) : sen)).filter((x) => x.trim()).join(' ').trim();
  out = out.replace(/,\s*$/, '.').replace(/\s+([,.!?])/g, '$1');
  mind.stats.historyGuard = (mind.stats.historyGuard || 0) + 1;
  return out.length > 3 ? (/[.!?]$/.test(out) ? out : out + '.') : say.replace(INVENTED, '').trim();
}
const clamp = (v, a, b) => Math.max(a, Math.min(b, Number.isFinite(+v) ? +v : 0));
