import { fixCoat } from '../core/describe.js';
// Offline "Read the moment": the inner thought of someone caught mid-instant.
// Surface (what they're doing right now) + depth (their want / worry / secret), in first person.

const pick = (r, a) => a[Math.floor(r() * a.length)];

// Convert a third-person secret ("still writes letters to her late husband…") to first person.
export function firstPerson(s) {
  let t = ` ${s} `.replace(/ her $/, ' me ');
  t = t.replace(/ (her|his)self /g, ' myself ').replace(/ (her|his) /g, ' my ').replace(/ (she|he) /g, ' I ').replace(/ him /g, ' me ');
  t = t.trim();
  const advs = '(still|sometimes|once|quietly|never|actually)';
  const m = t.match(new RegExp(`^(${advs} )?(\\S+)(.*)$`));
  if (!m) return `I ${t}`;
  const adv = m[1] || '', verb = m[3], rest = m[4];
  const irregular = { is: "I'm", has: 'I have', was: 'I was', "doesn't": "I don't", "can't": "I can't", does: 'I do' };
  let head;
  if (irregular[verb]) head = adv ? `${irregular[verb].replace(/^I('m)?/, (x) => x)} ${adv.trim()}` : irregular[verb];
  else if (/ed$|^took$|^got$|^sold$|^wrote$|^saw$|^broke$|^cried$|^failed$|^cashed$/.test(verb)) head = `I ${adv}${verb}`;
  else if (/ies$/.test(verb)) head = `I ${adv}${verb.replace(/ies$/, 'y')}`;
  else if (/(sh|ch|x|ss)es$/.test(verb)) head = `I ${adv}${verb.replace(/es$/, '')}`;
  else if (/s$/.test(verb)) head = `I ${adv}${verb.replace(/s$/, '')}`;
  else head = `I ${adv}${verb}`;
  if (irregular[verb] && adv) head = verb === 'is' ? `I'm ${adv.trim()}` : `I ${adv}${verb === 'has' ? 'have' : verb === 'does' ? 'do' : verb}`;
  let out = `${head}${rest}`;
  out = out.replace(/ and (still )?(posts|keeps|tells|feeds|reads|thinks) /, (x, a, v) => ` and ${a || ''}${v.replace(/s$/, '')} `).replace(/ and hasn't /, " and haven't ");
  out = out.replace(/I have started/, "I've started").replace(/I have never/, "I've never").replace(/^I have never/, "I've never");
  out = out.replace(/the books I recommends/, 'the books I recommend');
  return out.charAt(0).toUpperCase() + out.slice(1);
}

// her/his/she/he → my/I (wants and worries are written about the person)
export function mine(s) { return ` ${s} `.replace(/ her $/, ' me ').replace(/ (her|his)self /g, ' myself ').replace(/ (her|his) /g, ' my ').replace(/ (she|he) /g, ' I ').replace(/ him /g, ' me ').trim(); }
function wantLine(r, want) {
  want = mine(want);
  if (/^to /.test(want)) { const v = want.slice(3); return pick(r, [`One day I'm going to ${v}. One day.`, `All I want is to ${v}. Is that so much?`, `Imagine if I could just ${v}.`]); }
  return pick(r, [`All I want is ${want}.`, `${want.charAt(0).toUpperCase() + want.slice(1)}. That's all.`, `If I had ${want}, I'd stop wanting things. Probably.`]);
}
function worryLine(r, worry) {
  worry = mine(worry);
  if (/^that /.test(worry)) { const c = worry.slice(5).replace(/\bI (\w+)s\b/, 'I $1'); return pick(r, [`What if ${c}?`, `I keep thinking ${c}.`, `Don't think it. Don't think ${c}.`]); }
  return pick(r, [`Don't think about ${worry}. Don't.`, `It's ${worry} again. Always ${worry}.`, `Maybe if I don't look at it, ${worry} sorts itself out.`, `Why does ${worry} always come back when I'm happy?`]);
}
function secretLine(r, secret, age) {
  if(age)return 'I remember being '+age+' and keeping this to myself. '+firstPerson(secret)+'.';
  const s = firstPerson(secret).replace(/\.$/, '');
  return pick(r, [`${s}. Nobody knows. Nobody needs to.`, `${s}. If they knew, they'd look at me differently.`, `${s}. Funny what you carry about.`]);
}

const SURFACE = {
  commute: ['If the lights are kind I\'ll make it with two minutes spare.', 'Nine hours. I can do nine hours.', 'Did I lock the back door? I locked it. Did I?', 'Same pavement, same cracks, same me.'],
  late: ['Late again. They\'ll do that face.', 'Run? Don\'t run. Don\'t be the person who runs.'],
  kerb: ['Come on, little green man.', 'Everyone else is just walking across. Should I?'],
  crossing: ['Halfway. Don\'t look at the bus.', 'Why do I always cross at the last second?'],
  chat: ['{o} is talking but I\'ve stopped listening. Nod.', 'I like {o}. I should tell them that sometime.', 'Say something funny. Anything. Go.', '{o} always smells of oranges. Odd thing to notice.'],
  pub: ['One more, then home. That\'s what I said last time.', 'This is the best bit of the day, the first sip.', 'Everyone\'s laughing. Am I laughing? I\'m laughing.'],
  cafe: ['Extra shot. I\'ve earned it. Have I earned it?', 'The window seat. Mine. Mine, mine.'],
  park: ['The ducks don\'t have rent.', 'Breathe. Trees. Breathe.', 'I used to come here with Dad.'],
  sea: ['The sea doesn\'t care what I did. That\'s the nice thing about it.', 'Smell of chips and salt. Home.', 'Out there it just keeps going.'],
  rain: ['Wet socks. The whole day is going to be wet socks.', 'I love the rain, secretly. Don\'t tell anyone.'],
  fog: ['Can\'t see the pier. Like the world stops at the railings.'],
  phone: ['Three dots. Typing. Stopped. Typing.', 'Why hasn\'t she replied?', 'Scroll. Scroll. Why am I doing this?'],
  shopping: ['Milk, bread, the thing for Mum\'s tablets — what was the third thing?', 'Fifteen pounds for that? Fifteen?'],
  work: ['Look busy. Look busy. Look busy.', 'Is it lunch yet? It\'s not lunch.', 'If one more person says "quick question"…'],
  kid: ['If I jump on every crack the pavement can\'t get me.', 'I\'m going to be a vet. Or a gull.', 'Chips. Chips chips chips.'],
  teen: ['Everyone\'s looking at me. Nobody\'s looking at me.', 'Three more years and I\'m gone. Gone gone.'],
  old: ['My knees know the weather before the telly does.', 'I\'ve walked this street sixty years. It still surprises me.'],
  night: ['Quiet now. I like it when it\'s quiet.', 'Everyone\'s windows are lit. Little lives in boxes.'],
  idle: ['What was I doing? I was doing something.', 'I should ring my sister.', 'That gull is looking at me.'],
  player: ['That stranger again. Kind eyes, I think.', 'Why is that stranger looking at me like that?'],
};

export function offlineThought(r, npc, snap) { return fixCoat(offlineThought_(r, npc, snap)); }
function offlineThought_(r, npc, snap) {
  const p = npc.persona;
  let key = 'idle';
  const a = snap.activity;
  if (npc.age < 13) key = 'kid';
  else if (npc.age < 18 && r() < 0.6) key = 'teen';
  else if (snap.waitingCross) key = 'kerb';
  else if (snap.onCrossing) key = 'crossing';
  else if (snap.chatWith) key = 'chat';
  else if (snap.gesture === 'phone' || snap.gesture === 'phoneEar') key = 'phone';
  else if (a === 'pub') key = 'pub';
  else if (a === 'work' && snap.moving) key = snap.late ? 'late' : 'commute';
  else if (a === 'work') key = 'work';
  else if (a === 'shop' || npc.carryingBag) key = 'shopping';
  else if (snap.place === 'cafe') key = 'cafe';
  else if (snap.place === 'park') key = 'park';
  else if (['pier', 'promenade', 'marina'].includes(snap.place)) key = 'sea';
  else if (snap.weather === 'rain' || snap.weather === 'storm') key = 'rain';
  else if (snap.weather === 'fog') key = 'fog';
  else if (snap.hour > 21 || snap.hour < 5) key = 'night';
  else if (npc.age > 65) key = 'old';
  if (snap.playerNear && npc.relationshipWithPlayer > 20 && r() < 0.35) key = 'player';
  const surface = pick(r, SURFACE[key]).replace('{o}', snap.chatWith || 'they');
  const roll = r();
  let depth = '';
  if (npc.memory.length && r() < 0.35) {
    const m = [...npc.memory].reverse().find((x) => x.notable) || npc.memory[npc.memory.length - 1];
    if (m.about === 'player') depth = m.notable && m.kind && m.kind !== 'seen' && r() < 0.6 ? `${m.text.replace(/\.$/, '')}. I keep thinking about that.` : 'And that stranger. I keep thinking about them.';
    else if (m.notable && m.kind && !['routine', 'work', 'chat'].includes(m.kind)) depth = `${m.text.replace(/\.$/, '')}. Can't stop thinking about it.`;
  }
  if (!depth) depth = roll < 0.4 ? worryLine(r, p.worry) : roll < 0.75 ? wantLine(r, p.want) : secretLine(r, p.secret, p.age>=18&&p.confidenceAge);
  return r() < 0.15 ? depth : `${surface} ${depth}`;
}

// ── Deep read: the frozen-mind view behind the quick thought (ui/thought.js). Pure data from what the game already
// knows; no AI call. Every section tolerates a missing module (minds, lives ambitions, rumours).
import { blockAt, describeBlock, fmtHour } from './schedule.js';

const up = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);
const IGNORE = new Set(['seen', 'chat', 'routine', 'talk', 'work']);
export function relWord(npc) {
  const r = npc.relationshipWithPlayer ?? 0, met = npc.metPlayer || 0;
  if (r > 60) return 'Holds you dear'; if (r > 35) return 'Counts you a friend'; if (r > 15) return 'Warm towards you';
  if (r < -30) return 'Does not like you'; if (r < -5) return 'Wary of you';
  return met ? 'Still making up their mind about you' : 'Has barely noticed you';
}
export function deepRead(sys, npc, thought) {
  const ctx = sys.ctx, M = sys.mind?.minds, t = ctx.time, name = (id) => ctx.npcs?.get?.(id)?.first || null;
  let debunked = new Set(), rumours = [];
  try { rumours = ctx.minds?.rumours?.list?.() || []; for (const r of rumours) if (/debunk|false|untrue/i.test(r.state || r.status || '') || r.debunked) debunked.add(r.sid ?? r.id); } catch {}
  const mind = [];
  try {
    for (const m of sys.mind.recalled(npc, 5)) {
      let mark = null, cls = null;
      let from = (m.source && !/^(self|me|ambitions|you)$/i.test(m.source) ? m.source : null) || (Array.isArray(m.heardFrom) && m.heardFrom.length ? name(m.heardFrom[0]) : null);
      if (from === npc.first) from = null;
      if (m.false || m.debunked || m.untrue || debunked.has(m.sid)) { mark = 'turned out not to be true'; cls = 'false'; }
      else if (m.drift || m.drifted || m.distorted || m.garbled || (m.conf != null && m.conf < 0.6)) { mark = from ? `heard it from ${from}, and it may have drifted` : 'may have drifted in the telling'; cls = 'drift'; }
      else if (from) { mark = `heard it from ${from}`; cls = 'src'; }
      const text = String(m.text || '').replace(/^\(heard from [^)]*\)\s*/, '');
      if (text) mind.push({ text: up(text), mark, cls });
    }
  } catch {}
  const today = [];
  try {
    const hr = t.hour, plan = (npc.plan || []).filter((b) => b.e > hr && b.kind !== 'sleep');
    const cur = blockAt(npc.plan, hr);
    for (const b of plan.slice(0, 6)) today.push({ time: b === cur || (b.s <= hr && b.e > hr) ? 'now' : fmtHour(b.s), text: up(describeBlock(b, (id) => sys.placeName(id))), now: b === cur || (b.s <= hr && b.e > hr) });
    if (!today.length) today.push({ time: 'now', text: 'Nothing more planned today; home, and the evening.', now: true });
  } catch {}
  const wants = [];
  try {
    const A = ctx.lives?.ambitions; let a = A?.of?.(npc.id);
    a = Array.isArray(a) ? a : a ? [a] : [];
    for (const x of a.slice(0, 2)) {
      const o = typeof x === 'object', tx = typeof x === 'string' ? x : x.title || x.text || x.label || x.desc || x.name; if (!tx) continue;
      const prog = o && Number.isFinite(x.progress) ? Math.max(0, Math.min(1, x.progress)) : null, cp = o && Number.isFinite(x.claimedProgress) ? x.claimedProgress : null;
      const differs = o && typeof x.claimed === 'string' && x.claimed && (x.overclaims || (cp != null && prog != null && Math.abs(cp - prog) > 0.08));
      wants.push({ label: 'An ambition', text: up(String(tx)), progress: prog, tells: differs ? x.claimed : null, claimedProgress: differs ? cp : null });
    }
  } catch {}
  const p = npc.persona || {};
  if (p.want) wants.push({ label: 'Longs for', text: up(String(p.want)) });
  if (p.worry) wants.push({ label: 'Worries about', text: up(String(p.worry)) });
  const you = { word: relWord(npc), met: npc.metPlayer || 0, memory: null };
  try {
    const rec = M ? sys.mind.minds.recall(npc.id, { about: 'player', n: 6 }).filter((m) => !IGNORE.has(m.kind)) : [];
    const m = rec[0] || [...(npc.memory || [])].reverse().find((x) => x.about === 'player' && x.notable);
    if (m?.text) you.memory = up(String(m.text).replace(/\s+/g, ' ').slice(0, 150));
  } catch {}
  return { name: npc.name, job: npc.job, age: npc.age, mood: npc.mood, thought, mind, today, wants, you };
}
