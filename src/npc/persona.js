import { fixCoat } from '../core/describe.js';
// Persona cards: deterministic, offline, a Northern-English / Welsh-border seaside flavour.
// Every townsperson gets a name, age, traits, a want, a worry, a secret and a way of talking.

export const NAMES = {
  old: {
    f: ['Doris', 'Edna', 'Gwen', 'Mavis', 'Joan', 'Brenda', 'Pat', 'Sheila', 'Maureen', 'Glenys', 'Myfanwy', 'Eileen', 'Rita', 'Dilys', 'Vera', 'Nora', 'Peggy', 'Iris', 'Olwen', 'Betty'],
    m: ['Arthur', 'Stan', 'Ken', 'Dennis', 'Glyn', 'Emlyn', 'Harold', 'Ron', 'Walter', 'Idris', 'Frank', 'Cyril', 'Bryn', 'Alf', 'Norman', 'Bert', 'Wilf', 'Eric', 'Gwilym', 'Reg'],
  },
  mid: {
    f: ['Julie', 'Karen', 'Tracey', 'Angela', 'Bethan', 'Sian', 'Dawn', 'Lorraine', 'Nia', 'Mandy', 'Carol', 'Lesley', 'Rhian', 'Wendy', 'Debbie', 'Alison', 'Helen', 'Nasreen', 'Gail', 'Lynne'],
    m: ['Gary', 'Dave', 'Steve', 'Gareth', 'Paul', 'Mark', 'Ian', 'Rhys', 'Darren', 'Neil', 'Huw', 'Kevin', 'Martin', 'Dylan', 'Phil', 'Tony', 'Clive', 'Imran', 'Graham', 'Wayne'],
  },
  young: {
    f: ['Chloe', 'Megan', 'Ffion', 'Jess', 'Amy', 'Lauren', 'Cerys', 'Hannah', 'Sophie', 'Gemma', 'Elin', 'Zara', 'Priya', 'Aisha', 'Leah', 'Kasia', 'Niamh', 'Tegan', 'Holly', 'Becca'],
    m: ['Liam', 'Ryan', 'Josh', 'Callum', 'Tom', 'Owain', 'Kieran', 'Jordan', 'Dan', 'Rhodri', 'Sam', 'Aled', 'Jamal', 'Kai', 'Nathan', 'Tomasz', 'Ollie', 'Connor', 'Iwan', 'Ben'],
  },
  kid: {
    f: ['Ruby', 'Isla', 'Poppy', 'Ellie', 'Mia', 'Evie', 'Seren', 'Lily', 'Macy', 'Maisie', 'Gracie', 'Nansi', 'Amira', 'Freya'],
    m: ['Alfie', 'Freddie', 'Noah', 'Oscar', 'Osian', 'Harley', 'Jac', 'Tyler', 'Leo', 'Archie', 'Rocco', 'Gethin', 'Zain', 'Charlie'],
  },
};
export const SURNAMES = ['Jones', 'Davies', 'Williams', 'Evans', 'Roberts', 'Hughes', 'Lloyd', 'Pritchard', 'Parry', 'Griffiths', 'Morgan', 'Owen', 'Price', 'Thomas',
  'Holt', 'Atherton', 'Barlow', 'Crompton', 'Entwistle', 'Fairclough', 'Greenhalgh', 'Hesketh', 'Kershaw', 'Leigh', 'Moss', 'Pickering', 'Rawcliffe', 'Sutcliffe',
  'Whittle', 'Ashworth', 'Brennan', 'Patel', 'Khan', 'Okafor', 'Nowak', 'Chen', 'Hussain', 'Ramsay', 'Doyle', 'McCann', 'Bevan', 'Jenkins', 'Mostyn', 'Clegg'];

// Traits with the knobs the sim reads. soc = sociability, pub/park/cafe = leisure pulls.
export const TRAITS = {
  cheerful: { soc: 0.3, pub: 0.1, park: 0.2, cafe: 0.1, mood: 'cheerful' },
  grumpy: { soc: -0.3, pub: 0.2, park: -0.1, cafe: 0, mood: 'irritable' },
  shy: { soc: -0.4, pub: -0.2, park: 0.2, cafe: 0.1 },
  chatty: { soc: 0.5, pub: 0.2, park: 0, cafe: 0.3 },
  nosy: { soc: 0.3, pub: 0.1, park: 0.1, cafe: 0.2, gossip: 0.5 },
  anxious: { soc: -0.2, pub: -0.1, park: 0.1, cafe: 0.1, mood: 'anxious' },
  kind: { soc: 0.2, pub: 0, park: 0.1, cafe: 0.1 },
  proud: { soc: 0, pub: 0.1, park: 0, cafe: 0.1 },
  dreamy: { soc: -0.1, pub: 0, park: 0.4, cafe: 0.1 },
  blunt: { soc: 0, pub: 0.2, park: 0, cafe: 0 },
  funny: { soc: 0.4, pub: 0.3, park: 0, cafe: 0.1 },
  careful: { soc: -0.1, pub: -0.1, park: 0.1, cafe: 0.1 },
  restless: { soc: 0.1, pub: 0.1, park: 0.3, cafe: 0 },
  gentle: { soc: 0.1, pub: -0.1, park: 0.3, cafe: 0.1 },
  stubborn: { soc: -0.1, pub: 0.1, park: 0, cafe: 0 },
  romantic: { soc: 0.2, pub: 0.1, park: 0.3, cafe: 0.1 },
  bookish: { soc: -0.2, pub: -0.1, park: 0.1, cafe: 0.3, library: 0.6 },
  sporty: { soc: 0.1, pub: 0, park: 0.4, cafe: -0.1, gym: 0.6 },
  gossip: { soc: 0.5, pub: 0.2, park: 0, cafe: 0.3, gossip: 0.9 },
  sceptical: { soc: -0.1, pub: 0.1, park: 0, cafe: 0 },
  generous: { soc: 0.2, pub: 0.2, park: 0, cafe: 0.1 },
  frugal: { soc: -0.1, pub: -0.3, park: 0.2, cafe: -0.2 },
  impatient: { soc: -0.1, pub: 0.1, park: -0.1, cafe: 0 },
  nostalgic: { soc: 0.1, pub: 0.1, park: 0.2, cafe: 0.1 },
};
const TRAIT_KEYS = Object.keys(TRAITS);
// Pairs that don't sit well together in one person.
const CLASH = [['cheerful', 'grumpy'], ['shy', 'chatty'], ['shy', 'gossip'], ['careful', 'impatient'], ['generous', 'frugal'], ['gentle', 'blunt'], ['dreamy', 'sceptical']];

export const WANTS = [
  'to buy back the fishing boat her dad sold', 'to get out of Merrowby before thirty', 'to be asked to sing at the open mic at the Stopped Clock',
  'one quiet hour where nobody needs anything', 'to make it up with an estranged sister', 'to win the allotment show with his marrows',
  'to get a little more recognition for what I do', 'to see the Northern Lights once', 'to open a little bookshop on Gull Lane', 'a dog, a proper one, a big daft one',
  'to finish the novel in the bottom drawer', 'to pay off the van', 'for the kids to visit more than at Christmas', 'to learn Welsh properly before the eisteddfod',
  'to swim the bay on New Year\'s Day', 'to be taken seriously at work', 'to fall in love before it is too late, whatever that means', 'to get the café through the winter',
  'to find out who left flowers on the bench every Friday', 'to fix the town hall clock, because it bothers him', 'a holiday that isn\'t Rhyl', 'to stop renting',
  'to coach the under-tens to a trophy', 'to get the band back together', 'to retire somewhere with no gulls', 'to be the first in the family to go to university',
];
export const WORRIES = [
  'the rent going up again', 'her mum\'s memory slipping', 'being found out at work', 'the café not making enough', 'that nobody would notice if she left',
  'his knees', 'a lump she hasn\'t had checked', 'the gap on his CV', 'her daughter\'s new boyfriend', 'the boiler', 'the sea wall in the next big storm',
  'that he peaked at nineteen', 'the letters from the bank', 'getting old in an empty house', 'the hospital cutting night staff', 'being boring',
  'the dog\'s cough', 'his son not ringing back', 'that the town is dying a shop at a time', 'that she said the wrong thing at the funeral',
  'losing his licence', 'what the scan will say', 'that time goes faster every year', 'exams', 'that his best mate is moving to Leeds',
];
export const SECRETS = [
  'still writes letters to her late husband and posts them into the sea', 'has never read the books she recommends', 'got a job offer in Manchester and hasn\'t told anyone',
  'owes Gary from the pub four hundred quid', 'is the one who feeds the stray cats behind the station', 'cashed a winning scratchcard and told nobody',
  'took a fiver from the till in 2009 and still thinks about it', 'can\'t swim, despite thirty years on the boats', 'reads tarot cards for the night nurses',
  'is learning the piano at fifty-one, in secret', 'cried at the bus stop last Tuesday for no reason at all', 'keeps a list of everyone who was ever kind to him',
  'once kissed someone on the end of the pier and never saw them again', 'is quietly in love with a colleague', 'failed the driving test six times',
  'has started counting the seconds between the town hall chimes, and they don\'t always match', 'sometimes feels the town skip, like a record, and can\'t explain it',
  'sold her wedding ring to pay the gas bill', 'doesn\'t actually like the sea', 'wrote the anonymous letter to the council about the bins',
  'sleeps with the radio on because silence frightens him', 'pretends to be on the phone so people won\'t talk to her', 'still has his old dad\'s pocket watch, stopped at 4:17',
];
export const STYLES = {
  northern: { desc: 'warm Northern English, calls people "love" and "pet", short plain sentences', tags: ['love', 'pet'], open: ['Ey up', 'Ooh', 'Right', 'Aye'], close: ['love', 'pet'] },
  welsh: { desc: 'Welsh lilt; says "now in a minute", "tidy", "cariad", ends with "isn\'t it"', tags: ['cariad', 'bach'], open: ['Duw', 'Oh aye', 'Well now'], close: ['cariad', 'bach'] },
  dry: { desc: 'dry and deadpan, few words, understatement', tags: [], open: ['Hm', 'Well', 'Right'], close: [] },
  rambling: { desc: 'chatty, runs sentences together, says "anyway" a lot', tags: ['anyway'], open: ['Oh, well, anyway', 'Ooh, now', 'You know what'], close: ['anyway'] },
  posh: { desc: 'careful, slightly formal grammar, polite', tags: [], open: ['Ah', 'Well', 'I must say'], close: [] },
  teen: { desc: 'teenage: "literally", "proper", "innit", a bit mumbly', tags: ['literally', 'proper'], open: ['Like', 'Erm', 'Bro'], close: ['innit'] },
  salty: { desc: 'old sea-dog turns of phrase, gruff but kind', tags: [], open: ['Aye', 'Now then', 'Hah'], close: ['lad', 'girl'] },
  nervous: { desc: 'hesitant, trails off with "…", apologises a lot', tags: ['sorry'], open: ['Oh — sorry', 'Um', 'Er'], close: [] },
  scouse: { desc: 'Merseyside-ish, quick and funny, says "la" and "boss"', tags: ['la'], open: ['Ah here', 'Go way', 'Eh'], close: ['la', 'mate'] },
  kid: { desc: 'a child: excited, blunt, asks questions back', tags: [], open: ['Guess what', 'Ooh', 'Hey'], close: [] },
};

export function ageBand(age) { return age < 13 ? 'kid' : age < 20 ? 'teen' : age < 40 ? 'young' : age < 66 ? 'mid' : 'old'; }

// Only used when creating the original census. Saved names and chosen baby names are kept.
export function distinctChildName(persona,sex,residents){
  const taken=first=>residents.some(n=>n.first===first&&n.surname===persona.surname);
  if(!taken(persona.first))return;
  const first=[...NAMES.kid[sex],...NAMES.young[sex]].find(x=>!taken(x));
  if(first){persona.first=first;persona.name=first+' '+persona.surname;}
}

export function pickName(rng, age, sex, surname) {
  const band = ageBand(age); const pool = NAMES[band === 'teen' ? (rng.chance(0.5) ? 'kid' : 'young') : band];
  return { first: rng.pick(pool[sex]), surname: surname || rng.pick(SURNAMES) };
}

export function pickTraits(rng, n = 2 + (rng.chance(0.45) ? 1 : 0)) {
  const out = [];
  let guard = 0;
  while (out.length < n && guard++ < 50) {
    const t = rng.pick(TRAIT_KEYS);
    if (out.includes(t) || CLASH.some(([a, b]) => (a === t && out.includes(b)) || (b === t && out.includes(a)))) continue;
    out.push(t);
  }
  return out;
}

export function pickStyle(rng, age, traits) {
  if (age < 13) return 'kid';
  if (age < 20) return rng.chance(0.8) ? 'teen' : 'northern';
  if (traits.includes('anxious') && rng.chance(0.5)) return 'nervous';
  if (traits.includes('chatty') || traits.includes('gossip')) return rng.chance(0.6) ? 'rambling' : 'northern';
  if (traits.includes('blunt') || traits.includes('sceptical')) return rng.chance(0.6) ? 'dry' : 'northern';
  if (age > 62 && rng.chance(0.25)) return 'salty';
  return rng.pick(['northern', 'northern', 'welsh', 'welsh', 'dry', 'posh', 'scouse', 'rambling']);
}

// Full persona card for a townsperson (deterministic given rng).
export function makePersona(rng, { age, sex, job, surname, first }) {
  const nm = first ? { first, surname: surname || rng.pick(SURNAMES) } : pickName(rng, age, sex, surname);
  const traits = pickTraits(rng);
  const style = pickStyle(rng, age, traits);
  const kidWants = ['a puppy', 'to be the best at football in Year Six', 'to stay up for the fireworks', 'a go on the big slide at Rhyl', 'to find a real fossil on the beach'];
  const kidWorries = ['the dark', 'the big kids at the bus stop', 'spelling tests', 'mum and dad arguing', 'the man who shouts at gulls'];
  const kidSecrets = ['broke the greenhouse window and blamed the wind', 'has a pet snail called Kevin in a shoebox', 'thinks the town hall clock watches people', 'saw a lady freeze like a statue once'];
  const kid = age < 13, teen = age >= 13 && age < 18;
  const hopes=['to play in a band','to make something people remember','to travel with my friends','to be picked for the team'];
  const worries=['losing touch with friends','being taken seriously','what to do after school','letting the family down'];
  const secrets=['keeps a journal nobody else has seen','writes songs but never plays them to anyone','rehearses conversations in the mirror'];
  return {
    first: nm.first, surname: nm.surname, name: `${nm.first} ${nm.surname}`,
    age, sex, job, traits, style,
    want: rng.pick(kid ? kidWants : teen ? hopes : WANTS),
    worry: rng.pick(kid ? kidWorries : teen ? worries : WORRIES),
    secret: rng.pick(kid ? kidSecrets : teen ? secrets : SECRETS),
    backstory: null, // filled by AI enrichment (cached) when available
  };
}

// Keep a familiar way of speaking as school vocabulary gradually drops out.
function registers(p){
  if(!['kid','teen'].includes(p.style))return;
  const adult=p.social==='introvert'?'dry':p.social==='extrovert'?'rambling':'northern';
  if(p.age<15)return ['kid','teen',Math.max(0,(p.age-11)/4)];
  return ['teen',adult,Math.min(1,Math.max(0,(p.age-16)/5))];
}
export function speech(p){
  const blend=registers(p);
  if(!blend)return STYLES[p.style]?.desc||STYLES.northern.desc;
  const [from,to,t]=blend;
  if(!t||t===1)return STYLES[t?to:from].desc;
  return (t<.5?STYLES[from]:STYLES[to]).desc+', gradually '+(to==='teen'?'picking up teenage expressions':'leaving school slang behind');
}
export function confidence(p) {
  return p.confidenceAge&&p.age>=18?'remembered from age '+p.confidenceAge+' · '+p.secret:p.secret;
}

export function personaCard(p) {
  const deep = p.temperament ? ` ${cap(p.social)}, ${p.temperament}; ${OUTLOOK[p.outlook]?.card || p.outlook}. Values ${p.values}.` : '';
  return `${p.name}, ${p.age}, ${p.job}. Traits: ${p.traits.join(', ')}.${deep} Wants ${p.want}. Worries about ${p.worry}. Secret (never say it outright): ${confidence(p)}. Speaks: ${speech(p)}.${p.backstory ? ` Background: ${p.backstory}` : ''}`;
}
const cap = (s) => (s ? s[0].toUpperCase() + s.slice(1) : '');

// ── Round 4 (MINDS): the deeper, fixed persona axes, dealt out across the town with quotas so the
// population is a deliberate spread rather than whatever the dice give. Existing traits steer who gets what.
export const SOCIAL = { introvert: 0.33, ambivert: 0.30, extrovert: 0.37 };
export const TEMPERAMENT = { 'good-natured': 0.17, cheerful: 0.13, 'easy-going': 0.13, 'self-centred': 0.12, cynical: 0.12, anxious: 0.12, 'hot-headed': 0.09, gentle: 0.12 };
// card = how the prompt describes it; belief = the starting value of facts.beliefs (mutable later)
export const OUTLOOK = {
  devout: { q: 0.12, card: 'takes questions of faith seriously', belief: 'Faith is personal. No assumed affiliation.' },
  spiritual: { q: 0.11, card: 'highly spiritual: signs, energies, the moon', belief: 'Everything happens for a reason; reads signs into things.' },
  philosophical: { q: 0.10, card: 'philosophical, turns small things into big questions', belief: 'Wonders what a life is for; distrusts easy answers.' },
  logical: { q: 0.13, card: 'logical and evidence-minded', belief: 'There is an explanation for everything, if you look.' },
  agnostic: { q: 0.14, card: 'agnostic, shrugs at the big questions', belief: 'Nobody really knows; tries to be decent anyway.' },
  atheist: { q: 0.08, card: 'firmly atheist', belief: 'No God, no fate; this life is the one you get.' },
  conspiracy: { q: 0.08, card: 'conspiracy-minded, trusts nobody official', belief: 'The council, the bank and the papers are hiding something.' },
  superstitious: { q: 0.09, card: 'superstitious: magpies, ladders, touching wood', belief: 'Luck is real and you don\'t tempt it.' },
  pragmatic: { q: 0.15, card: 'pragmatic, no strong beliefs', belief: 'Doesn\'t think about it much; gets on with things.' },
};
const KID_OUTLOOK = { imaginative: 'Half believes the town hall clock is alive.', curious: 'Asks why about everything.', fearful: 'Scared of the dark and of storms.' };
export const VALUES = ['family', 'loyalty', 'honesty', 'money', 'being liked', 'freedom', 'faith', 'quiet', 'the town', 'getting on', 'fairness', 'fun'];
// trait -> affinity nudges per axis value
const AFF = {
  shy: { introvert: 3, anxious: 1, gentle: 1, extrovert: -3 }, bookish: { introvert: 2, philosophical: 2, logical: 1 }, careful: { introvert: 1, logical: 1, anxious: 1 }, dreamy: { introvert: 1, spiritual: 2, philosophical: 1 },
  chatty: { extrovert: 3, introvert: -3 }, gossip: { extrovert: 3, 'self-centred': 1, introvert: -3 }, funny: { extrovert: 2, cheerful: 1 }, cheerful: { extrovert: 1, cheerful: 3, cynical: -2, anxious: -2 }, nosy: { extrovert: 1, conspiracy: 1 },
  kind: { 'good-natured': 3, gentle: 1, 'self-centred': -2, 'hot-headed': -2 }, generous: { 'good-natured': 2, 'self-centred': -2 }, gentle: { gentle: 3, 'hot-headed': -2 }, grumpy: { cynical: 2, 'hot-headed': 1, cheerful: -2 }, blunt: { 'hot-headed': 1, logical: 1, gentle: -2 },
  anxious: { anxious: 4, superstitious: 1 }, proud: { 'self-centred': 3 }, sceptical: { cynical: 1, logical: 2, atheist: 1, conspiracy: 1 }, stubborn: { 'hot-headed': 1, conspiracy: 1 },
  impatient: { 'hot-headed': 2, gentle: -2 }, romantic: { spiritual: 1, cheerful: 1, cynical: -2 }, nostalgic: { devout: 1, superstitious: 1 }, restless: { extrovert: 1, 'easy-going': -1 }, frugal: { pragmatic: 2 }, sporty: { 'easy-going': 1, pragmatic: 1 },
};
// Deal one value of an axis to each person: highest (quota left × trait affinity) wins.
function deal(list, table, key, rng, quotaOf) {
  const n = list.length, left = {}; for (const k of Object.keys(table)) left[k] = Math.max(1, Math.round(quotaOf(k) * n));
  for (const p of rng.shuffle([...list])) {
    let best = null, bs = -1;
    for (const k of Object.keys(table)) { const a = p.traits.reduce((s, t) => s + (AFF[t]?.[k] || 0), 0); if (a <= -2) continue; const sc = (left[k] / n) * (1 + 0.6 * Math.max(-0.9, a)) + rng() * 0.02; if (sc > bs) { bs = sc; best = k; } }
    p[key] = best; left[best] = Math.max(0, left[best] - 1);
  }
}
// personas: array of persona objects (mutated). Deterministic for a given rng and order.
export function assignSpread(personas, rng) {
  const adults = personas.filter((p) => p.age >= 13), kids = personas.filter((p) => p.age < 13);
  deal(personas, SOCIAL, 'social', rng, (k) => SOCIAL[k]);
  deal(personas, TEMPERAMENT, 'temperament', rng, (k) => TEMPERAMENT[k]);
  deal(adults, OUTLOOK, 'outlook', rng, (k) => OUTLOOK[k].q);
  const kk = Object.keys(KID_OUTLOOK); kids.forEach((p, i) => { p.outlook = kk[(i + Math.floor(rng() * 3)) % kk.length]; });
  for (const p of personas) {
    const v = new Set(); if (p.outlook === 'devout') v.add('faith'); if (p.temperament === 'self-centred') v.add(rng() < 0.5 ? 'getting on' : 'being liked'); if (p.temperament === 'good-natured') v.add('fairness');
    while (v.size < 2) v.add(VALUES[Math.floor(rng() * VALUES.length)]);
    p.values = [...v].slice(0, 2).join(' and ');
  }
}
export function baseBelief(p) { return OUTLOOK[p.outlook]?.belief || KID_OUTLOOK[p.outlook] || 'Nothing strong.'; }
export function extroversion(p) { return p?.social === 'extrovert' ? 1 : p?.social === 'introvert' ? 0 : 0.5; }

// Light dialect seasoning for offline lines.
export function voice(p, line, rng = Math.random) {
  const r = typeof rng === 'function' ? rng : Math.random, blend=registers(p);
  const style=blend?(blend[2]===1||blend[2]>0&&r()<blend[2]?blend[1]:blend[0]):p.style;
  const st=STYLES[style]||STYLES.northern;
  let s = fixCoat(line);
  if (st.open.length && r() < 0.3 && !/^[A-Z][a-z]+,/.test(s)) s = `${st.open[Math.floor(r() * st.open.length)]}, ${/^(I\b|I'|[A-Z][a-z]+ [A-Z])/.test(s) ? s : s[0].toLowerCase() + s.slice(1)}`;
  if (st.close.length && r() < 0.35 && /[.!?]$/.test(s) && !/\?$/.test(s)) s = s.replace(/[.!]$/, `, ${st.close[Math.floor(r() * st.close.length)]}.`);
  if (p.style === 'welsh' && r() < 0.2 && /\.$/.test(s)) s = s.replace(/\.$/, ', isn\'t it.');
  if (style === 'teen' && r() < 0.25) s = s.replace(/\breally\b/, 'literally').replace(/\bvery\b/, 'proper');
  if (p.style === 'nervous' && r() < 0.35) s = s.replace(/\.$/, '…');
  return s;
}
