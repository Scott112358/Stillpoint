// Arrangements, part 2: can this person actually do it? Checked against their day (schedule.js blockAt, read only),
// their age, health, how they feel about the player, the weather and the hour, opening times and anything they've
// already promised. Returns { ok } or { ok:false, why, counter } where `counter` is an honest alternative
// ("Can't till 6, I'm on shift. Half 6?"). Also the offline words for yes / no / maybe-later, and a short
// "YOUR DAY" summary for the AI prompts.
import { blockAt, describeBlock, fmtHour, isOpen } from './schedule.js';
import { extroversion } from './persona.js';
import { JOBS, worksToday } from './jobs.js'; // read only: a future day's shift (rota, weekdays) without that day's plan
import { clock, hourWords, whenWords, whenOf, placeFromLayout, VENUES, OUTDOORS } from './promises-parse.js';
import { arrivalFor, tooLate, walkWords } from './promises-eta.js';

const DAY = 86400;
const pick = (key, a) => { let h = 2166136261; for (const c of String(key)) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0; return a[h % a.length]; };
const hourOf = (at) => (at % DAY) / 3600;
const roundUpHalf = (h) => Math.ceil(h * 2 - 1e-6) / 2;
const has = (n, ...t) => t.some((x) => n.traits?.includes(x));
const sick = (n) => !!(n.life?.today?.sick || n.life?.hospital || n.life?.collapsed || blockAt(n.plan, 12)?.act === 'sick');

// rest of today, in words, for the prompt: "now-17:00 working at Rise Bakery; 17:00-19:00 at home; asleep from 23:00"
export function dayText(sys, npc, nowH) {
  if (!npc.plan?.length) return 'nothing fixed';
  const out = [];
  for (const b of npc.plan) {
    if (b.e <= nowH) continue;
    if (b.kind === 'sleep' && b.s >= nowH) { out.push(`asleep from ${fmtHour(b.s)}`); break; }
    out.push(`${b.s <= nowH ? 'now' : fmtHour(b.s)}-${fmtHour(b.e)} ${describeBlock(b, (id) => sys.placeName(id))}`);
    if (out.length >= 6) break;
  }
  return out.join('; ') || 'nothing fixed';
}

// What ties someone down at absolute time `at`. Today: their actual plan (LIVES' changes included). A later day has no
// plan yet (plans are made at midnight), so: their job's shift on that weekday (rota, weekdays, night shifts that run
// past midnight), school for pupils, and today's bedtime as their usual one.
const livesOf = (ctx) => { const L = ctx.lives; return L && !L.stub && typeof L.blockAtDay === 'function' ? L : null; };
const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

// A question about the walk needn't reconfirm or recreate a booking.
// Keep ordinary rounding in speech. Correct a materially different shift
// or departure, including in a note that would outlast the conversation.
export function scheduleReply(ctx,n,text,out,open){
  const now=ctx.time.worldSeconds,work=blockAt(n.plan,ctx.time.hour);
  const shift=work?.kind==='work'&&work.e>ctx.time.hour?work.e*3600:null;
  const meeting=open.find(r=>r.kind==='meet'&&r.state==='agreed'&&r.leaveAt>now);
  const say=String(out.say||'').replaceAll('’',"'");
  const wrong=(re,at)=>{
    if(at==null)return false;
    const line=say.match(re)?.[1];
    const t=line&&whenOf('at '+line,now,{pm:at%DAY>=12*3600})?.at;
    return Number.isFinite(t)&&Math.abs(t%DAY-at%DAY)>300;
  };
  const badShift=wrong(/\b(?:(?:work(?:ing)?|on shift|on duty) (?:until|till?|to)|(?:shift (?:ends|finishes)|i finish) at) ([^?!,;]+)/i,shift);
  const badDeparture=wrong(/\b(?:set(?:ting)? off|head(?:ing)? off|out the door|leaving) (?:at |around |about )?([^?!,;]+)/i,meeting?.leaveAt);
  const timing=meeting&&/\b(?:finish work|shift (?:end|finish)|set off|travelling far|how far|when (?:will|do|are) you (?:leave|leaving))\b/i.test(text);
  if(!badShift&&!badDeparture&&!timing)return;
  out.plan=null;
  if(!badShift&&!badDeparture)return null;
  out.remember=null;
  const line=shift!=null?'My shift ends at '+clock(shift)+'. ':'';
  return (line+(meeting?"I'd set off around "+clock(meeting.leaveAt)+' for '+meeting.place.name+' at '+clock(meeting.at)+'.':'')).trim();
}
// on holiday on `day`? → { where, until: 'Friday' } (LIVES offOn; the last day found by looking ahead)
export function holidayOn(ctx, npc, day) {
  const L = livesOf(ctx); let o = null; try { o = L?.offOn?.(npc.id, day); } catch {} if (o?.off !== 'holiday') return null;
  let last = day; for (let k = 1; k < 21; k++) { let q = null; try { q = L.offOn(npc.id, day + k); } catch {} if (q?.off !== 'holiday') break; last = day + k; }
  return { where: o.where || 'away', until: last - ctx.time.day > 6 ? `day ${last}` : DAYS[(last - 1) % 7] };
}
// a day off (rota, weekend, rest day, half day) makes people readier to say yes
export function dayOff(ctx, npc, day) { let o = null; try { o = livesOf(ctx)?.offOn?.(npc.id, day); } catch {} return ['rota', 'weekend', 'rest', 'half'].includes(o?.off); }
export function busyAt(ctx, npc, at) {
  const day = Math.floor(at / DAY) + 1, d = day - ctx.time.day, h = (at % DAY) / 3600;
  const hol = holidayOn(ctx, npc, day); if (hol) return { kind: 'away', ...hol, s: 0, e: 24, future: d > 0 };
  if (d <= 0) return busyBlock(npc, h);
  // a later day: LIVES' prediction of that day (job, rota, rest days, holidays, a dinner they're hosting)
  const L = livesOf(ctx); let bd = null; try { bd = L?.blockAtDay(npc.id, day, h); } catch {}
  if (bd) {
    if (bd.state === 'work' || bd.state === 'school') return { kind: bd.state, s: bd.s, e: bd.e, place: bd.place, future: true };
    if (bd.state === 'away') return { kind: 'away', s: bd.s, e: bd.e, future: true };
    if (bd.state === 'hosting' || bd.state === 'guest') return { kind: bd.state, s: bd.s, e: bd.e, host: bd.host, future: true };
    if (bd.state === 'sleep' && (h >= 21 || h < 10)) return { kind: 'sleep', s: bd.s, e: bd.e, future: true };
    return null;
  }
  // no LIVES: the job's shift that weekday, and their usual sleep
  const job = JOBS[npc.jobKey], wd = (x) => (x - 1) % 7;
  if (job?.shift) {
    const [s, e] = job.shift;
    if (worksToday(job, wd(day), npc) && h >= s && h < Math.min(24, e)) return { kind: job.place === 'school' ? 'school' : 'work', s, e: Math.min(e, 24), place: job.place, future: true };
    if (e > 24 && worksToday(job, wd(day - 1), npc) && h < e - 24) return { kind: 'work', s: 0, e: e - 24, place: job.place, future: true };
  }
  const sl = npc.plan?.find((b) => b.kind === 'sleep' && h >= b.s && h < b.e); // their usual sleep (a night worker's is by day)
  if (sl || (!npc.plan?.length && (h >= 23 || h < 7))) return { kind: 'sleep', s: sl?.s ?? 23, e: sl?.e ?? 7, future: true };
  return null;
}
function freeFromAt(ctx, npc, at) {
  const b = busyAt(ctx, npc, at); if (!b) return (at % DAY) / 3600; if (b.kind === 'sleep') return null;
  return b.future ? b.e : freeFrom(npc, (at % DAY) / 3600);
}
// the blocks that tie someone down (today's plan)
function busyBlock(npc, h) {
  const b = blockAt(npc.plan, h); if (!b) return null;
  if (b.kind === 'work' || b.kind === 'school' || b.kind === 'away' || b.kind === 'errand' && b.act === 'collect') return b;
  if (b.kind === 'sleep' && (h >= 22.5 || h < 7)) return b;
  if (b.kind === 'home' && (b.act === 'hosting' || b.act === 'prep')) return { ...b, kind: 'hosting' };
  if (b.kind === 'visit' && b.act === 'guest') return { ...b, kind: 'guest' };
  return null;
}
// end of a run of busy blocks from hour h
function freeFrom(npc, h) {
  let end = h, guard = 0, b;
  while ((b = busyBlock(npc, end)) && guard++ < 8) { if (b.kind === 'sleep') return null; end = b.e; }
  return end;
}

// req: { do:'meet', place, at, now } | { do:'go_home' } | { do:'wait_here', minutes } | { do:'tell', who }
export function canDo(ctx, sys, npc, req, { channel = 'face', plans = null } = {}) {
  const now = ctx.time.worldSeconds, nowH = ctx.time.hour, rel = npc.relationshipWithPlayer || 0, kid = (npc.age ?? 30) < 13, teen = !kid && (npc.age ?? 30) < 18;
  if (sick(npc)) return { ok: false, why: 'sick' };
  if (rel < -30) return { ok: false, why: 'dislike' };
  if (req.do === 'go_home') {
    const b = busyBlock(npc, nowH); if (b && (b.kind === 'work' || b.kind === 'school')) return { ok: false, why: b.kind, until: b.e };
    return { ok: rel > -10 || has(npc, 'anxious', 'shy') ? true : false, why: 'dislike' };
  }
  if (req.do === 'wait_here') {
    if (channel !== 'face') return { ok: false, why: 'phone' };
    const b = busyBlock(npc, nowH + (req.minutes || 20) / 60); if (b && b.kind !== 'sleep') return { ok: false, why: b.kind, until: b.e };
    return { ok: rel > -5 || kid, why: 'dislike' };
  }
  if (req.do === 'tell') return { ok: rel > -15, why: 'dislike' };
  if (req.do !== 'meet' || !req.place) return { ok: true };
  // ── meeting up ──
  const place = req.place, id = place.id;
  if (place.sea) return { ok: false, why: 'sea' };
  // when they'd really get there: now + getting ready + the walk, for "now" or anything sooner than that
  const arr = arrivalFor(ctx, npc, req), at = arr.at, eta = arr.eta, pushed = arr.pushed, h = hourOf(at);
  const night = h >= 22 || h < 6.5;
  if (at - now > 3 * DAY) return { ok: false, why: 'far ahead' };
  if (kid) return { ok: false, why: 'kid' };
  if (pushed && tooLate(npc, rel, at)) return { ok: false, why: 'late', at, eta, pushed, counter: tomorrowSlot(ctx, npc, req, at) };
  if (teen && (night || h >= 21 || place.kind === 'theirs')) return { ok: false, why: 'parents', counter: h >= 21 && !night ? { ...req, at: at - (h - 18) * 3600 } : null };
  // their own commitments at that hour (today's plan stands in for tomorrow's: routines repeat)
  const b = busyAt(ctx, npc, at);
  if (b) {
    if (b.kind === 'away') return { ok: false, why: 'away', where: b.where, until: b.until };
    if (b.kind === 'hosting' || b.kind === 'guest') { const free = b.e; return { ok: false, why: b.kind, host: b.host, counter: free < 21.5 ? { ...req, at: at - (h - roundUpHalf(free + 0.25)) * 3600, now: false } : { ...req, at: at - (at % DAY) + DAY + 19 * 3600, now: false } }; }
    if (b.kind === 'sleep') return { ok: false, why: 'asleep', counter: has(npc, 'restless', 'chatty') && rel > 50 ? null : tomorrowSlot(ctx, npc, req, at) };
    const free = freeFromAt(ctx, npc, at); if (free == null || free > 22) return { ok: false, why: b.kind };
    const ch = roundUpHalf(free + 0.4); return { ok: false, why: b.kind, until: free, counter: { ...req, at: at - (h - ch) * 3600, now: false } };
  }
  if (req.now) { const nb = busyBlock(npc, nowH); if (nb && nb.kind !== 'sleep') { const free = freeFrom(npc, nowH); return { ok: false, why: nb.kind, until: free, counter: free != null && free < 22 ? { ...req, at: now + (roundUpHalf(free + 0.4) - nowH) * 3600, now: false } : null }; } }
  // something already promised to the player around then
  const other = plans?.openFor?.(npc.id)?.find((r) => r.kind === 'meet' && Math.abs(r.at - at) < 5400 && r.place?.id !== id);
  if (other&&!req.revision) return { ok: false, why: 'already', counter: { ...req, place: other.place, at: other.at } };
  // where and when it is
  const weather = ctx.world?.weather || 'clear', wet = (weather === 'rain' || weather === 'storm') && at - now < 4 * 3600;
  const pubOpen = isOpen('pub', h), cafeOpen = isOpen('cafe', h);
  const indoorAlt = () => (cafeOpen && h < 16 ? placeFromLayout(ctx, 'cafe') : pubOpen && (npc.age ?? 30) >= 18 ? placeFromLayout(ctx, 'pub') : null);
  if (OUTDOORS.has(id) || place.outdoor) {
    if (wet && !has(npc, 'sporty', 'dreamy')) { const alt = indoorAlt(); return { ok: false, why: 'weather', counter: alt ? { ...req, place: alt } : null }; }
    if (night && !(has(npc, 'restless', 'romantic') && rel > 40)) { const alt = indoorAlt(); return { ok: false, why: 'dark', counter: alt ? { ...req, place: alt } : null }; }
  }
  if (place.kind === 'building' || place.venue) {
    if(ctx.econ?.ceased?.(id)||ctx.town?.society?.isClosed?.(id))return {ok:false,why:'closed'};
    const weekday=Math.floor(at/DAY)%7;
    if (!isOpen(id, h, weekday===6, weekday)) { const alt = id !== 'pub' && pubOpen && !teen ? placeFromLayout(ctx, 'pub') : null; return { ok: false, why: 'closed', counter: alt ? { ...req, place: alt } : null }; }
    if (id === 'pub' && (npc.age ?? 30) < 18) { const alt = cafeOpen ? placeFromLayout(ctx, 'cafe') : null; return { ok: false, why: 'underage', counter: alt ? { ...req, place: alt } : null }; }
  }
  // do they want to? trust, temperament, the hour, whose place
  const met = npc.metPlayer || 0, extro = extroversion(npc.persona);
  const off = dayOff(ctx, npc, Math.floor(at / DAY) + 1);
  let want = (off ? 0.15 : 0) + 0.5 + rel / 70 + extro * 0.22 + (VENUES.has(id) ? 0.08 : 0) - (night ? 0.25 : 0) - (met ? 0 : 0.18) - ((npc.needs?.energy ?? 1) < 0.25 ? 0.2 : 0);
  if (place.kind === 'theirs') want -= rel > 35 ? 0 : 0.3;            // round a near-stranger's flat? not likely
  if (place.kind === 'mine') want -= rel > 45 ? 0 : 0.35;
  if (has(npc, 'shy', 'anxious', 'careful')) want -= 0.1; if (has(npc, 'chatty', 'cheerful', 'kind', 'funny')) want += 0.08;
  if (req.prev?.counter) want += 0.15;                                  // they suggested it themselves
  if (want < 0.42) return { ok: false, why: (npc.needs?.energy ?? 1) < 0.25 ? 'tired' : met ? 'not keen' : 'stranger', want };
  return { ok: true, want, at, eta, pushed };
}
// a sensible time on the next day (or later this morning, after midnight) that fits their day and the place's hours
export function tomorrowSlot(ctx, npc, req, at) {
  const h0 = hourOf(at), base = at - (at % DAY) + (h0 < 12 ? 0 : DAY), place = req.place;
  const hs = h0 >= 16 && h0 < 22 ? [19, 19.5, 18, 12, 14, 10, 11] : [10, 11, 12, 14, 15, 17.5, 19];
  for (const hh of hs) {
    const t = base + hh * 3600; if (t <= ctx.time.worldSeconds + 3600) continue;
    if (busyAt(ctx, npc, t)) continue;
    const wd = Math.floor(t / DAY) % 7;
    if ((place.kind === 'building' || place.venue) && !isOpen(place.id, hh, wd === 6, wd)) continue;
    return { ...req, at: t, now: false, eta: null, pushed: false };
  }
  return { ...req, at: base + 11 * 3600, now: false, eta: null, pushed: false };
}

// ── words (offline) ──────────────────────────────────────────────────────────
export function agreeLine(npc, req, now, key) {
  if (req.do === 'go_home') return pick(key, ['Yeah, you\'re right. I\'m off home.', 'Go on then. Home it is.', 'Fair enough. I\'ll head back.']);
  if (req.do === 'wait_here') return pick(key, ['Alright. Don\'t be long.', `I'll wait. ${req.minutes || 20} minutes, mind.`, 'Go on, I\'ll be here.']);
  if (req.do === 'tell') return pick(key, [`I'll let ${cap(req.who)} know.`, `Leave it with me, I'll tell ${cap(req.who)}.`, `Right, I'll pass that on to ${cap(req.who)}.`]);
  const w = whenWords(req.at ?? now, now), at = req.place?.name || 'there';
  if (req.eta && (req.now || req.pushed)) {
    const mins = Math.max(5, Math.round((req.at - now) / 300) * 5), hw = hourWords((req.at % DAY) / 3600);
    if (req.pushed && !req.now) return pick(key, [`That's ${walkWords(req.eta)} from here. I'll be there for ${hw}.`, `Can't be there that quick, it's ${walkWords(req.eta)}. Say ${hw}?`]);
    if (mins <= 50) return pick(key, [`On my way. Be there in about ${mins} minutes.`, `Coming now. ${cap(at)}, about ${mins} minutes.`, `Give me ${mins} minutes. ${cap(at)}, right?`]);
    return pick(key, [`On my way. It's a fair walk, I'll be there for ${hw}.`, `Right, setting off. I'll be there for ${hw}.`]);
  }
  if (req.now || w === 'now') return pick(key, [`On my way. Give me a few minutes.`, `Coming now. Where, ${at}? Right.`, 'Be there in a bit.']);
  const day=Math.floor(req.at/DAY)-Math.floor(now/DAY);
  const when=(day===0?'today':day===1?'tomorrow':['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'][Math.floor(req.at/DAY)%7])+' at '+clock(req.at);
  if(req.revision)return 'Right, '+at+' '+when+' instead. See you then.';
  if(req.prev?.counter)return 'That suits me. I’ll see you at '+at+' '+when+'.';
  if(has(npc,'blunt','grumpy','impatient'))return at+', '+when+'. Don’t be late.';
  if(has(npc,'shy','anxious','careful'))return 'I’d like that. '+at+', '+when+', right?';
  if(npc.relationshipWithPlayer>30)return 'Love a catch-up with you. '+at+', '+when+' it is.';
  if(has(npc,'funny','cheerful','dreamy'))return 'That sounds lovely. See you at '+at+' '+when+'!';
  return pick(key,['Go on then. '+at+', '+when+'.','I can do '+when+'. See you at '+at+'.']);
}
export function declineLine(npc, res, req, now, key) {
  const c = res.counter, cw = c ? `${whenWords(c.at ?? now, now)}${c.place && c.place.id !== req.place?.id ? ` at ${c.place.name}` : ''}` : '';
  const until = res.until ? hourWords(res.until) : '';
  const tail = c ? ` ${pick(key + 'c', [`${cap(cw)}?`, `How about ${cw}?`, `I could do ${cw}.`])}` : '';
  switch (res.why) {
    case 'work': return pick(key, [`Can't, I'm on shift till ${until}.`, `I'm working till ${until}, love.`, `Not then, I'm at work till ${until}.`]) + tail;
    case 'school': return pick(key, [`I'm at school till ${until}!`, 'I\'ll be in lessons.']) + tail;
    case 'errand': return pick(key, ['I\'ve got to do the school run then.', 'That\'s when I collect the kids.']) + tail;
    case 'late': {
      const nh = (now % DAY) / 3600, ah = ((res.at ?? now) % DAY) / 3600;
      const gone = nh >= 21 ? `It's gone ${hourWords(Math.floor(nh))}` : nh < 5 ? "It's the middle of the night" : "It's late";
      const till = ah >= 23.9 || ah < 1 ? 'gone midnight' : ah < 6.5 ? `${hourWords(ah)} in the morning` : hourWords(ah), walk = res.eta ? walkWords(res.eta) : 'a fair walk';
      if (has(npc, 'grumpy', 'blunt')) return `At this hour? No chance. ${gone} and that's ${walk}.` + tail;
      return pick(key, [`${gone} and that's ${walk}, I'd not get there till ${till}.`, `${gone}, love. It's ${walk}, I wouldn't be there till ${till}.`, `Bit late for that. It's ${walk}, I'd not get there till ${till}.`]) + tail;
    }
    case 'sea': return pick(key, ["That's in the sea, you daft thing! Somewhere with ground under it?", "That spot's in the water. Try again?"]);
    case 'asleep': return pick(key, ['At that hour? I\'ll be fast asleep.', 'I\'m in bed by then, love.', 'That\'s the middle of the night!']) + tail;
    case 'away': return res.where && res.where !== 'away' ? pick(key, [`I'm in ${res.where} till ${res.until}!`, `Can't, I'm off to ${res.where}. Back ${res.until}.`]) : 'I\'m away then, sorry.';
    case 'hosting': return pick(key, ['I\'ve got people round for dinner that night.', 'I\'m hosting that evening, the whole lot of them.']) + tail;
    case 'guest': return pick(key, ['I\'m round at a friend\'s for dinner that night.', 'I\'ve been invited out for tea then.']) + tail;
    case 'sick': return pick(key, ['I\'m not well, sorry. Another time.', 'I\'m proper poorly. Not today.']);
    case 'kid': return pick(key, ['I\'m not allowed to go off with grown-ups I don\'t know.', 'I\'d have to ask my mum. She\'ll say no.']);
    case 'parents': return pick(key, ['My mum won\'t let me out that late.', 'I\'d get grounded.']) + tail;
    case 'weather': return pick(key, ['In this weather? No chance.', 'It\'s chucking it down!']) + tail;
    case 'dark': return pick(key, ['In the dark? Not a chance.', 'Bit late to be wandering about out there.']) + tail;
    case 'closed': return pick(key, ['It\'ll be shut by then.', 'That\'s not open then.']) + tail;
    case 'underage': return 'I\'m not old enough for the pub!' + tail;
    case 'already': return `We already said ${cw}, didn't we?`;
    case 'far ahead': return 'That\'s ages away. Ask me nearer the time.';
    case 'tired': return pick(key, ['I\'m shattered, honestly. Another night.', 'Not tonight, I\'m dead on my feet.']);
    case 'phone': return 'I can\'t wait anywhere for you, I\'m not even there!';
    case 'dislike': return pick(key, ['I don\'t think so.', 'No. I don\'t think I will.', 'Why would I?']);
    case 'stranger': return pick(key, ['I don\'t even know you, love.', 'Bit forward. I don\'t really know you.', 'Maybe once I know you a bit better.']);
    default: return pick(key, ['Not really my thing, sorry.', 'I\'ll pass, if it\'s all the same.', 'Maybe another time.']);
  }
}
export const askWhenLine = (key, place) => pick(key, [`Go on then. What time${place ? `, at ${place.name}` : ''}?`, 'When were you thinking?', 'Maybe. What time?']);
export const askWhereLine = (key) => pick(key, ['Where, though?', 'Alright. Where?', 'Where shall we meet?']);
const cap = (s) => (s ? String(s).charAt(0).toUpperCase() + String(s).slice(1) : s);
