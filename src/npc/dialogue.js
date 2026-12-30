import { villageText, villageName } from '../core/village-name.js';
// Player ↔ NPC conversations: opening the UI, applying replies and actions,
// summarising into memory, and an offline intent engine that still sounds like them.
import { ordinaryMemory } from '../minds/accounts.js';
import { voice } from './persona.js';
import { describeBlock, patchPlan } from './schedule.js';
import { planChange } from './outing-time.js';
import { partOfDay } from './lines.js';
import { firstPerson, mine } from './thoughts.js';
import { hasCoat, redCoat, outfit } from '../core/describe.js';
import { can999, emergencyFor } from './scene.js';
import { closeChat, directReply, exchange, recallChat } from './conversation.js';
import { visitSuggestions } from './visit.js';
import { offerGreeting, planChips } from './arrangements.js';
import { contactGift, favourInput, favourOptions, resolveFavour } from './favours.js';
import { passion } from './research-talk.js';
import { curious } from './inquiry-talk.js';
import { setbacks } from './setback-talk.js';
import { thankYou, supportChip } from './support-talk.js';
import { welcome, attachmentChip } from './attachment-talk.js';
import { momentChip, momentGreeting } from './moment-talk.js';
import { askAround, interview, spoken, stillCurrent } from './interview.js';

const pick = (r, a) => a[Math.floor(r() * a.length)];

const INTENTS = [
  ['emergency', /\b(fire brigade|fire engine|fire ?fighters?|firem[ae]n|999|ambulance|call the police|get help|call (for )?help|ring (for )?(help|someone)|there'?s a fire|on fire|it'?s burning)\b/i],
  ['bye', /\b(bye|see (you|ya)|ta-?ra|goodbye|cheerio|gotta go|i'?ll leave you|laters?)\b/i],
  ['insult', /\b(stupid|idiot|ugly|hate you|shut up|boring|weirdo|loser|moron)\b/i],
  ['thanks', /\b(thank|thanks|cheers|ta\b|appreciate)/i],
  ['howareyou', /how (are|r) (you|ya)|how'?s it going|you (ok|alright)|how do you do|how have you been/i],
  ['name', /\b(your name|who are you|what are you called)\b/i],
  ['job', /\b(job|work|do for a living|what do you do|busy)\b/i],
  ['follow', /\b(follow me|come with me|walk with me|come along)\b/i],
  ['coat', /\b(my coat|red coat|the coat|my (jacket|parka|jumper|hoodie|shirt|blouse|clothes|outfit|scarf)|what i'?m wearing)\b/i],
  ['time', /\b(time|clock|stop(ped)?|frozen|freeze|pause|watchmaker|watch)\b/i],
  ['strange', /\b(strange|odd|weird|seen anything|noticed|unusual|ghost)\b/i],
  ['secret', /\b(secret|hiding|tell me something|confess)\b/i],
  ['want', /\b(want|dream|wish|hope|plans?)\b/i],
  ['worry', /\b(worr|scared|afraid|trouble|problem|wrong|sad|upset)\b/i],
  ['help', /\b(help|favour|need anything|can i do)\b/i],
  ['town', /\b(town|merrowby|live here|around here|this place)\b/i],
  ['weather', /\b(weather|rain|sunny|cold|fog|wind|storm)\b/i],
  ['food', /\b(pub|pint|drink|eat|food|hungry|coffee|tea|chips|cafe)\b/i],
  ['compliment', /\b(nice|lovely|great|beautiful|kind|like your|love your|cool)\b/i],
  ['greet', /^\s*(hi|hello|hiya|hey|morning|afternoon|evening|alright|oi|excuse me)\b/i],
];
export function intentOf(text) {
  for (const [k, re] of INTENTS) if (re.test(text)) return k;
  const name = villageName().toLowerCase(), words = String(text).toLowerCase();
  // Even a single letter can be a name. Avoid matching it inside unrelated words.
  const pieces = words.split(name);
  return pieces.some((part,i) => i && !/[\p{L}\p{N}]$/u.test(pieces[i-1]) && !/^[\p{L}\p{N}]/u.test(part)) ? 'town' : 'other';
}

const mindsOf = (mind) => { const m = mind.ctx.minds; return m && !m.stub && typeof m.recall === 'function' ? m : null; };
// the most telling thing this person has on file about the player (heard or seen)
export function knownAbout(mind, npc) { const M = mindsOf(mind); if (!M) return null; return M.recall(npc.id, { about: 'player', n: 4 }).find((m) => ordinaryMemory(m)&&!['seen', 'routine', 'chat', 'gist', 'work'].includes(m.kind)) || null; }

export function greeting(mind, npc) {
  const r = () => mind.sys.rnd(); const h = mind.ctx.time.hour;
  const pg = mind.ctx.phones?.plans?.greetFor?.(npc); if (pg) return voice(npc.persona, pg, r); // a meeting you arranged (or didn't turn up to)
  const hs = heardStoodUp(mind, npc); if (hs) return voice(npc.persona, hs, r); // the town talks: someone you stood up told them
  const k = knownAbout(mind, npc), rep = mindsOf(mind)?.reputation?.('player');
  if (k && k.priority === 'high' && k.valence > 0.3 && npc.relationshipWithPlayer > -10) return voice(npc.persona, pick(r, ['Oh! You\'re the one everyone\'s on about.', 'It\'s you! I\'ve heard all about you.', `Ooh, ${k.heardFrom?.length ? 'I\'ve heard about you' : 'I know you'}. Hiya.`]), r);
  if (k && k.valence < -0.3) return voice(npc.persona, pick(r, ['Oh. You. I\'ve heard about you.', 'Hm. People have been talking about you.']), r);
  if (!k && rep?.fame > 0.5 && npc.age >= 13 && r() < 0.5) return voice(npc.persona, pick(r, ['Are you the one people keep talking about?', redCoat() ? 'You\'re that red coat everyone\'s on about, aren\'t you?' : 'You\'re the one everyone\'s on about, aren\'t you?']), r);
  if (npc.relationshipWithPlayer > 30) return voice(npc.persona, pick(r, ['Oh, it\'s you! Hiya.', 'Hello again, you.', 'There they are. Alright, love?']), r);
  if (npc.relationshipWithPlayer < -25) return voice(npc.persona, pick(r, ['What now?', 'Oh. It\'s you.', 'Make it quick.']), r);
  if (npc.age < 13) return pick(r, [redCoat() ? 'Hi! Why\'s your coat so red?' : hasCoat() ? `Hi! I like your ${outfit().split(' ').pop()}.` : 'Hi! Aren\'t you cold?', 'Are you lost?', 'Hello! I\'m not allowed to talk to strangers. But hi.']);
  if (npc.goalBlock?.kind === 'work' && !npc.settled) return voice(npc.persona, pick(r, ['Sorry, I\'m dashing — what is it?', 'Quick one? I\'m late.']), r);
  const pod = partOfDay(h);
  return voice(npc.persona, pick(r, [pod === 'morning' ? 'Morning. Can I help you?' : pod === 'evening' ? 'Evening. You alright?' : 'Hiya. You alright?', 'Yes, love?', 'Oh — hello. Do I know you?', 'Alright? You look like you\'re looking for something.']), r);
}

// heard (gossip, minds) that you stood someone up: they say so, once
export function heardStoodUp(mind, npc) {
  const M = mindsOf(mind); if (!M) return null;
  const m = M.recall(npc.id, { about: 'player', kind: 'promise', n: 6 }).find((x) => x.heardFrom?.length && x.valence < -0.15 && /stood|left .* waiting/.test(x.tell || x.text) && !(npc._heardSaid || []).includes(x.sid));
  if (!m) return null; (npc._heardSaid ||= []).push(m.sid);
  const k = /stood (\w+) up(.*)$/.exec(m.tell || ''), who = k?.[1], where = (k?.[2] || '').trim(), teller = mind.sys.byId.get(m.heardFrom[0]);
  if (!who) return "I've heard about you. Leaving people waiting.";
  const src = teller && teller.first !== who ? ` ${teller.first} told me.` : '';
  return `Heard you stood ${who} up${where ? ` ${where}` : ''}. Not very nice, that.${src}`;
}

// asked about their clothes: answer about what they are actually wearing
function coatAnswer(r) {
  if (redCoat()) return pick(r, ['It\'s very… red.', 'Suits you. You\'d never lose it.', 'Half the town\'s talking about that coat.', 'Bit much for round here. I like it.']);
  const o = outfit().replace(/^long /, '');
  if (hasCoat()) return pick(r, [`The ${o}? Suits you.`, `Nice ${o.split(' ').pop()}, that. Practical.`, 'You\'ll be glad of it when the wind gets up.']);
  return pick(r, ['What coat? You\'re not wearing one, love.', `Just the ${o}? Brave, in this wind.`, `I like the ${o}. You'll want a coat later, mind.`]);
}

export function suggestions(mind, npc) {
  const s = [];
  if (npc._topicMem?.source==='aftermath') return ['Are they all right?', 'How do you know?', 'I was there.'];
  if (npc._topicMem) return ['That was me, yes.', 'Who told you about that?', 'Anyone would have done the same.'];
  const favour=favourOptions(mind.ctx,npc);
  if(favour)return favour;
  const moment=momentChip(mind.ctx,npc);
  const visit=visitSuggestions(mind.ctx,npc)||planChips(mind.ctx,npc);
  if(visit){
    if(moment&&visit[1]==='What’s on your mind?')visit[1]=moment;
    return visit;
  }
  s.push(supportChip(mind.ctx,npc)||attachmentChip(mind.ctx,npc)||(npc.metPlayer ? 'How have you been?' : 'Hi, I\'m new around here.'));
  const adult=npc.age>=18&&mind.ctx.town?.agency&&mind.ctx.minds?.knowledge;
  if(moment)s.push(moment);
  s.push(adult&&npc.metPlayer?setbacks:npc.age < 13 ? 'What are you up to?' : 'What do you do?');
  const r = () => mind.sys.rnd();
  s.push(mind.ctx.minds?.knowledge?askAround:pick(r, ['Seen anything strange lately?', 'What\'s on your mind?', 'What do you want most?', 'Tell me about this town.']));
  if(adult)s.push(curious,passion);
  return s;
}

export function offlineReply(mind, npc, text) {
  const r = () => mind.sys.rnd(); const p = npc.persona; const sys = mind.sys;
  const it = intentOf(text); const trust = npc.relationshipWithPlayer;
  const v = (s) => voice(p, s, r); // declared before the memory-aware answers use it
  const M = mindsOf(mind), topic = npc._topicMem;
  // memory-aware answers first: the thing they stopped you about, who told them, odd goings-on they've seen
  if (topic && /\b(who told|how do you know|how did you hear|who said)\b/i.test(text)) { const t = topic.heardFrom?.[0]; const tn = t && sys.byId.get(t); return { say: v(tn ? `${tn.first} told me. ${tn.first} tells everyone everything.` : topic.source==='aftermath' ? "I only saw how it ended. I never saw how it happened." : 'I saw it with my own eyes!'), rel: 1 }; }
  if(topic?.source==='aftermath' && /\b(all right|okay|there|safe)\b/i.test(text))return {say:v("They looked safe, thank goodness. I don't know any more than that."),rel:1};
  if (topic && /\b(me|yes|yeah|it was|that was|anyone would|just glad)\b/i.test(text) && !npc._topicDone) { npc._topicDone = true; return { say: v(topic.valence < 0 ? 'Well. Just so you know, people noticed.' : pick(r, ['Well, I think it was brilliant. Let me shake your hand.', 'Not anyone would. Most people would have stood there gawping. Like me.', 'You\'ve made a lot of people\'s week, you know.'])), rel: topic.valence < 0 ? -1 : 4, mood: topic.valence < 0 ? null : 'cheerful', remember: topic.valence < 0 ? null : 'Met the stranger in the red coat I\'d heard about. Shook their hand.' }; }
  if (M && it === 'strange') { const u = M.recall(npc.id, { kind: 'uncanny', n: 1 })[0]; if (u) return { say: v(`Funny you should ask. ${u.text.replace(/^\w+ told me /, 'Someone told me ')}`), rel: 2 }; }
  if (M && (it === 'town' || it === 'other') && r() < 0.5) { const h = M.recall(npc.id, { n: 3 }).find((m) => ordinaryMemory(m)&&m.tell && !m.about.includes('player') && m.priority === 'high'); if (h) return { say: v(`Did you hear? ${h.tell.charAt(0).toUpperCase() + h.tell.slice(1)}.`), rel: 1 }; }
  // something is happening right here (a fire, someone down): that comes before small talk
  const service=it==='emergency'&&['ambulance','police','fire'].find(s=>text.toLowerCase().includes(s));
  const em = emergencyFor(sys, npc, service), live = em && Math.hypot(em.at.x - npc.position.x, em.at.z - npc.position.z) < 90;
  if (live && it === 'emergency') {
    const done = em.knownCall, how = can999(npc);
    if (done) return { say: v(em.service === 'fire' ? "The brigade have been called. Stay back from it!" : "Someone's already rung."), rel: 0, mood: 'shaken' };
    if (!how) return { say: v("I haven't got a phone! Somebody ring them!"), rel: 0, mood: 'scared' };
    return { say: v(how === 'radio' ? `On it. Control, urgent assistance, ${em.service === 'fire' ? 'fire brigade' : em.service === 'ambulance' ? 'ambulance' : 'units'} required${em.placeId ? ` at ${sys.placeName(em.placeId)}` : ''}.` : "Right, I'm ringing them now!"), rel: 0, mood: 'shaken', action: `call_999:${em.service}` };
  }
  if (live && em.kind === 'fire' && !['bye', 'thanks'].includes(it)) return { say: v(pick(r, [`Not now, love, ${em.placeId ? sys.placeName(em.placeId) : 'that place'}'s on fire!`, 'Can you not see the smoke? Is everyone out?', 'Never mind that, look at it go up!'])), rel: 0, mood: 'shaken' };
  const doing = describeBlock(npc.goalBlock, (id) => sys.placeName(id));
  // someone they know mentioned by name?
  for (const o of sys.list) {
    if (o === npc || o.first.length < 3) continue;
    if (new RegExp(`\\b${o.first}\\b`, 'i').test(text)) {
      const lab = sys.social.label(npc, o);
      if (lab === 'stranger') return { say: v(`${o.first}? Can't say I know them. Big town, small brain.`), rel: 0 };
      if (/can't stand/.test(lab)) return { say: v(`${o.first}. Don't get me started.`), rel: 0, mood: 'irritable' };
      return { say: v(`${o.first}? My ${lab}. ${pick(r, ['Good sort.', 'Bit of a character.', 'Owes me a tenner, actually.', 'Haven\'t seen them in a bit.'])}`), rel: 1 };
    }
  }
  switch (it) {
    case 'bye': return { say: v(pick(r, ['Ta-ra then.', 'Mind how you go.', 'See you around.', 'Bye now.'])), rel: 1, action: 'end' };
    case 'insult': return { say: v(pick(r, ['Charming.', 'Who d\'you think you\'re talking to?', 'Right. I\'m off.', 'Rude.'])), rel: -6, mood: 'irritable', action: trust < 0 ? 'walk_away' : null };
    case 'thanks': return { say: v(pick(r, ['Don\'t mention it.', 'Any time.', 'No bother at all.'])), rel: 2 };
    case 'howareyou': {
      const m = npc.mood; const n = npc.needs;
      const why = n.energy < 0.3 ? 'Shattered, if I\'m honest.' : n.money < 0.2 ? 'Skint. Payday can\'t come soon enough.' : n.stress > 0.6 ? 'Up to my eyes in it.' : n.social < 0.25 ? 'Bit quiet, to be honest. Nice to talk to someone.' : m === 'cheerful' || m === 'merry' ? 'Can\'t complain! Well, I could, but I won\'t.' : 'Oh, you know. Ticking along.';
      return { say: v(why), rel: 2 };
    }
    case 'name': return { say: v(`${p.first}. ${p.first} ${p.surname}. ${npc.metPlayer ? 'I did tell you!' : 'And you are?'}`), rel: 1 };
    case 'job': {
      if (npc.age < 13) return { say: 'I go to school. It\'s alright. We\'re doing volcanoes.', rel: 1 };
      return { say: v(`I'm ${/^(a|an|the) /.test(p.job) || /^retired|between/.test(p.job) ? '' : /^[aeiou]/i.test(p.job) ? 'an ' : 'a '}${villageText(p.job)}. ${pick(r, ['Pays the bills. Mostly.', 'Twenty years, near enough.', 'Wouldn\'t do anything else. Some days.', 'Don\'t ask me what that means, I just turn up.'])}`), rel: 1 };
    }
    case 'follow': return { say: v(npc.goalBlock?.kind==='work'?"I can't leave my shift.":trust>25?"I've got places to be, sorry.":'I don’t know you well enough.'), rel: 0 };
    case 'coat': return { say: v(coatAnswer(r)), rel: 1 };
    case 'time': {
      const odd = /seconds between|skip|4:17|clock/i.test(p.secret);
      if (odd && trust > 10) return { say: v('Funny you ask. Sometimes I\'d swear the town hall clock loses a minute. Then it\'s back. Don\'t tell anyone I said that.'), rel: 3, remember: 'Told the stranger about the clock. Felt good to say it out loud.' };
      return { say: v(`It's ${mind.ctx.time.clockString()}. ${pick(r, ['Town hall clock says otherwise, mind.', 'Where does it go, eh?', 'Shouldn\'t you know? You\'ve got the look of someone who\'s always early.'])}`), rel: 1 };
    }
    case 'strange': return { say: v(pick(r, ['Strange? Gulls nicked a whole pasty off a pensioner yesterday. Bold as brass.', 'The pier lights flicker when nobody\'s on it. Probably the wiring.', 'Saw someone stood stock still by the crossing the other day. Like a statue. Then gone.', 'Only strange thing round here is you, love. No offence.'])), rel: 1 };
    case 'secret': return trust > 40 ? { say: v(`Alright. Between us… ${firstPerson(p.secret)}.`), rel: 4, remember: 'Told the stranger something I\'ve never told anyone.' } : { say: v(pick(r, ['Ha! Nice try.', 'Buy me a pint first.', 'Everyone\'s got something. Doesn\'t mean they tell strangers.'])), rel: 0 };
    case 'want': { const w = villageText(mine(p.want)); return { say: v(/^to /.test(w) ? `Honestly? I'd like ${w}. Daft, isn't it.` : `Honestly? ${w.charAt(0).toUpperCase() + w.slice(1)}. Daft, isn't it.`), rel: 2 }; }
    case 'worry': { const w = mine(p.worry); return trust > 5 ? { say: v(/^that /.test(w) ? `Just… worried ${w}. Keeps me up.` : `It's ${w}, if you must know. Keeps me up.`), rel: 2 } : { say: v('Oh, the usual. Bills. Knees. Gulls.'), rel: 1 }; }
    case 'help': return { say: v(npc.needs.hunger > 0.7 ? 'Unless you\'ve got a sausage roll on you, no.' : npc.needs.social < 0.3 ? 'You\'re helping already, just stopping to chat.' : 'I\'m alright, thanks. Kind of you to ask.'), rel: 3 };
    case 'town': return { say: v(villageText(pick(r, ['Merrowby? Quiet in winter, mad in August. Pier\'s the heart of it.', 'Town\'s alright. Everyone knows your business, mind.', 'Used to be busier. The Stopped Clock\'s still the best pub on the coast though.', 'Watch the gulls on the prom. They\'re organised.']))), rel: 1 };
    case 'weather': return { say: v({ rain: 'Rain, rain, rain. You get used to it. You don\'t.', fog: 'Sea fret. Comes in like a ghost, goes when it likes.', storm: 'Stay off the prom in this, love.', clear: 'Gorgeous, isn\'t it? Won\'t last.' }[mind.ctx.world?.weather || 'clear'] || 'Could be worse.'), rel: 1 };
    case 'food': return { say: v(pick(r, ['Kettle & Crumb does a decent bacon bap.', 'Chips on the prom. Mind the gulls.', 'Pint at the Stopped Clock, you can\'t go wrong.', 'Rise Bakery. The cheese scones. Trust me.'])), rel: 1 };
    case 'compliment': return { say: v(pick(r, ['Oh, give over!', 'Aw. You\'ve made my day, that.', 'Flattery\'ll get you everywhere.'])), rel: 3, mood: 'cheerful' };
    case 'greet': return { say: v(pick(r, ['Hiya.', 'Hello, hello.', `Alright? I'm ${p.first}.`])), rel: 1 };
    default: return { say: v(pick(r, [`Sorry, I'm ${doing} — what was that?`, 'Hm. I\'ll have to think about that one.', 'You\'re an odd one. I like it.', 'Couldn\'t tell you, love.', 'Is that right?', 'Funny thing to ask a stranger.'])), rel: 0 };
  }
}

// Use the worker's own record. Keep reports of a live emergency on the 999 path.
export function workplaceReply(sys, npc, text) {
  const fire = npc.workFire;
  if (!fire || intentOf(text) === 'emergency') return null;
  const closed = sys.hazard.closed(fire.place);
  const question = /\b(fire|blaze|burnt|burned|smoke|what happened|why.*closed)\b/i.test(text);
  const sale = /\b(sell|selling|buy|order|open|serving|sausage rolls?|bread|pastries)\b/i.test(text);
  if (!question && !(closed && (sale || intentOf(text) === 'job'))) return null;
  const place = sys.placeName(fire.place);
  if (closed && fire.outAt == null) return { say: `There's a fire at ${place}. We're shut. Please keep back.`, mood: 'shaken' };
  return { say: `We had a fire at ${place}. ${closed ? "It's out now, but we're still closed." : "It's out now."}` };
}

// Open the dialogue UI and run the conversation.
export function talk(mind, npc, opts = {}) {
  const sys = mind.sys, ctx = mind.ctx;
  if (!npc || npc.hidden || npc.talkingToPlayer || npc._hzHold || npc.carried ||
      npc.despawned || npc.life?.dead || (npc.override?.hazard && !npc.override.done)) return false;
  if(!opts.greeting&&!opts.topic&&npc._offerChat)opts=npc._offerChat()||opts;
  npc._topicMem = opts.topic || null; npc._topicDone = false; const rel0 = npc.relationshipWithPlayer;
  sys.social.endChat(npc);
  npc.speed = 0;
  npc.nav.progress = null;
  npc.talkingToPlayer = true; npc.animMode = npc.animMode === 'sit' || npc.animMode === 'sitGround' ? npc.animMode : 'idle';
  const pp = ctx.player?.position; if (pp) { if (npc.animMode !== 'sit') npc.yaw = Math.atan2(pp.x - npc.position.x, pp.z - npc.position.z); npc.lookAt = { x: pp.x, z: pp.z, y: pp.y + 1.6 }; }
  npc.transcript = [];
  const topics = new Set(); let lastRemember = null, rememberedPlan;
  mind.enrich(npc); // non-blocking; cached after the first time
  npc._previousChat=recallChat(ctx,npc);
  const desk = ctx.hospitalVisit?.conversation?.(npc);
  const arranged=desk?.greeting||contactGift(ctx,npc)||opts.greeting||offerGreeting(ctx,npc);
  const personal=!arranged&&!npc._previousChat?.recent&&!ctx.phones?.plans?.openFor?.(npc.id)?.length&&
    (thankYou(ctx,npc)||welcome(ctx,npc)||momentGreeting(ctx,npc));
  const hello=arranged||personal?.say||npc._previousChat?.greeting||greeting(mind,npc);
  if (!desk) sys.say(npc, hello, 4);
  if(personal)spoken(ctx,personal);
  npc.transcript.push({ role: 'assistant', content: JSON.stringify({ say: hello, mood: npc.mood }) });
  let closed = false, closeReason = 'player', exchanged = false, shared = false;
  const finish = (why) => {
    if (closed) return; closed = true;
    ctx.trade?.close(npc);
    npc._closeConversation = null;
    npc.talkingToPlayer = false; npc.lookAt = null; npc.chatCool = 30;
    sys.resumeConversationRoute(npc, why === 'interrupted');
    npc.metPlayer++;
    const said = npc.transcript.filter((m) => m.role === 'user').map((m) => m.content);
    if(exchanged)closeChat(ctx,npc,why);
    npc._previousChat=null;
    if (said.length) {
      const NICE = { howareyou: 'how I was', job: 'my work', want: 'what I want', worry: 'what\'s worrying me', secret: 'secrets', time: 'the time and the clock', coat: 'what they were wearing', strange: 'odd goings-on', town: 'the town', weather: 'the weather', food: 'where to eat', help: 'whether I needed help', name: 'my name', follow: 'going somewhere together', compliment: 'nice things', insult: 'something rude', thanks: 'thanks' };
      const tl = [...topics].map((t) => NICE[t]).filter(Boolean).slice(0, 3);
      const list = tl.length > 1 ? `${tl.slice(0, -1).join(', ')} and ${tl[tl.length - 1]}` : tl[0];
      const dRel = npc.relationshipWithPlayer - rel0, topic = npc._topicMem;
      const text = lastRemember || (topic ? `Finally talked to the stranger about what I'd heard${list ? `; we got on to ${list}` : ''}.` : `Talked with the stranger${list ? ` about ${list}` : ''}.`);
      sys.social.remember(npc, text, { about: 'player', notable: !!lastRemember || npc.relationshipWithPlayer > 30 || !!topic, kind: 'talk', valence: Math.max(-1, Math.min(1, dRel / 10)) });
    }
    ctx.bus.emit('npc:dialogueEnd', { npc, transcript: npc.transcript.map((m) => ({ role: m.role === 'user' ? 'player' : 'npc', text: m.role === 'user' ? m.content : safeSay(m.content) })), why, attachmentPrivate:!shared });
    npc._topicMem = null;
  };
  const ui = ctx.ui;
  const close = (why) => {
    if (closed) return;
    closeReason = why;
    try { if (ui?.dialogueNpc === npc) ui.closeDialogue(); }
    finally { finish(why); }
  };
  npc._closeConversation = close;
  const onPlayerSay = async (text, meta) => {
    if (closed) return { text: '…' };
    topics.add(intentOf(text));
    const request=favourInput(ctx,npc,text,'face');
    let immediate=desk?.reply(text) || (request?await resolveFavour(ctx,npc,text,request,()=>!closed):
      directReply(ctx,npc,text)||interview(ctx,npc,text));
    if(immediate?.then)immediate=await immediate;
    if(closed)return {text:'…'};
    if(!stillCurrent(ctx,immediate))return {text:'Sorry, I need to check that first.'};
    if(immediate){
      ctx.trade?.close?.(npc);
      npc.transcript.push({role:'user',content:text},{role:'assistant',content:JSON.stringify({say:immediate.say})});
      if(npc.transcript.length>16)npc.transcript.splice(0,npc.transcript.length-16);
    }
    const out = immediate || ctx.trade?.answer(npc,text) || await mind.reply(npc, String(text || ''), meta || {});
    if (closed) return { text: '…' }; // the player left while the reply was on its way: it changes nothing now
    ctx.trade?.resolve(npc,text,out);
    npc.relationshipWithPlayer = Math.max(-100, Math.min(100, npc.relationshipWithPlayer + (out.rel || 0)));
    if (out.mood) { npc.moodOverride = { mood: String(out.mood).toLowerCase().slice(0, 16), until: ctx.time.worldSeconds + 1800 }; npc.mood = npc.moodOverride.mood; ctx.bus.emit('npc:mood', { npc, mood: npc.mood }); }
    // A generated summary cannot change the identity of a known attacker.
    const incident=!out.interview&&ctx.justice?.recollection?.(npc,[text,out.say,out.remember].join(' '));
    // A booking is already in the resident's journal. Don't file its
    // earlier summary as fresh news after they changed or cancelled it.
    if(rememberedPlan?.state==='done')lastRemember=null;
    if (incident || out.remember) {
      lastRemember = incident || out.remember;
      rememberedPlan=!incident&&out.arrangement&&ctx.phones?.plans?.openFor?.(npc.id)?.[0];
    }
    if (!desk) sys.say(npc, out.say, Math.min(7, 2 + out.say.length * 0.05));
    spoken(ctx,out);
    if(!out.attachmentPrivate)shared=true;
    const follow=exchange(ctx,npc,text,out,task=>sys.setOverride(npc,task));
    exchanged=true;
    const end=()=>setTimeout(()=>close('npc'),1600);
    if(follow||out.action==='stop_follow')end();
    else applyAction(mind,npc,out.action,end);
    return { text: out.say, mood: npc.mood, suggestions: out.suggestions||planChips(ctx,npc,out)||favourOptions(ctx,npc)||visitSuggestions(ctx,npc)||(out.arrangement||out.favour?[]:undefined) };
  };
  if (ui?.openDialogue) {
    try {
      ui.openDialogue({ npc, title: npc.name, subtitle: npc.job, greeting: hello, portraitColor: npc.look.coat?.color || npc.look.top, onPlayerSay, suggestions: desk?.suggestions || suggestions(mind, npc), allowFreeText: true, onClose: () => finish(closeReason) });
    } catch (e) { console.warn('[npc] openDialogue failed', e); finish('error'); return false; } // otherwise the NPC would stay frozen mid-conversation
  } else {
    sys.later(6, () => finish('noui'));
  }
  return { onPlayerSay, close: () => close('api') };
}

function safeSay(s) { try { return JSON.parse(s).say; } catch { return s; } }

function applyAction(mind, npc, action, end) {
  if (!action) return;
  const sys = mind.sys, ctx = mind.ctx;
  const [kind, arg] = String(action).split(':').map((x) => x.trim());
  if (kind === 'end') { end(); return; }
  if (kind === 'walk_away') { end(); return; }
  if (kind === 'call_999') { // ring it in (or radio it, for a police officer) for the nearest fire / casualty
    const em = emergencyFor(sys, npc, ['fire', 'ambulance', 'police'].includes(arg) ? arg : null), how = can999(npc);
    if (!em || !how || em.knownCall || ctx.time.paused || ctx.time.hold) return;
    const H = em.placeId && em.service === 'fire' ? sys.hazard?.active?.get(em.placeId) : null;
    npc.setGesture?.('phoneEar'); // radio to the shoulder or phone to the ear: same pose
    try {
      // Dispatch against the incident they saw, even if someone else
      // nearby has also called. Control can identify duplicate requests.
      if(em.inc){
        const result=ctx.phones.emergency.call999(npc.id,{incident:em.inc,service:em.service});
        if(!result?.services?.includes(em.service))return;
      }else if(!ctx.phones?.call?.(npc.id, '999', { service: em.service, at: em.at, kind: em.kind, reason: em.kind }))return;
    } catch { return; }
    if(H)H.called=true;
    sys.social.remember?.(npc, `The stranger asked me to call ${em.service === 'fire' ? 'the fire brigade' : 'for help'}${em.placeId ? ` at ${sys.placeName(em.placeId)}` : ''}, so I did.`, { about: 'player' });
    ctx.bus.emit('npc:called999', { npc, service: em.service, at: em.at, via: how });
    return;
  }
  if (kind === 'change_plan' && arg) {
    const window=planChange(ctx,npc,arg);
    if(!window)return;
    npc.plan = patchPlan(npc.plan, window.start, window.end, arg === 'pub' ? 'pub' : arg === 'home' ? 'home' : 'leisure', arg === 'home' ? npc.home : arg);
    ctx.bus.emit('npc:planChanged', { npc, place: arg, why: 'talked to the stranger' });
  }
}
