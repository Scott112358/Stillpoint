import { villageText } from '../core/village-name.js';
// LIVES data: hobbies, illnesses, staffing needs, offline lines. Pure data and tiny helpers.

// Hobbies are done at real places. days: weekdays (0 Mon … 6 Sun) it usually happens; s/len in hours.
// kind/place/act/tag become a plan block; home hobbies (place '@home') fill evenings at home instead.
export const HOBBIES = {
  gym:       { label: 'the gym', kind: 'leisure', place: 'gym', act: 'working out', s: 18.4, len: 1.2, days: [0, 2, 4], fit: 0.12, age: [16, 70], w: { sporty: 3 } },
  running:   { label: 'running on the prom', kind: 'stroll', place: 'promenade', act: 'out for a run', s: 7.0, len: 0.7, days: [1, 3, 5], fit: 0.1, age: [16, 62], w: { sporty: 3, restless: 1 } },
  fishing:   { label: 'fishing off the pier', kind: 'leisure', place: 'pier', act: 'fishing', s: 8.5, len: 2.5, days: [5, 6], fit: 0, age: [12, 89], w: { dreamy: 1, nostalgic: 1, careful: 1 } },
  quiz:      { label: 'the Wednesday pub quiz', kind: 'pub', place: 'pub', act: 'quiz', s: 19.75, len: 2, days: [2], fit: 0, age: [18, 85], w: { funny: 2, bookish: 1, chatty: 1 } },
  choir:     { label: "the choir at St Brendan's", kind: 'church', place: 'church', act: 'choir', tag: 'pew', s: 19, len: 1.4, days: [3], fit: 0, age: [10, 89], w: { cheerful: 1, kind: 1 } },
  reading:   { label: 'reading at the library', kind: 'leisure', place: 'library', act: 'reading', s: 10.5, len: 1.5, days: [1, 5], fit: 0, age: [8, 89], w: { bookish: 3, dreamy: 1 } },
  park:      { label: 'walks in Mill Pond Park', kind: 'leisure', place: 'park', act: 'walking', s: 16.5, len: 1, days: [0, 2, 4, 6], fit: 0.05, age: [5, 89], w: { dreamy: 1, restless: 1 } },
  football:  { label: 'kickabouts in the park', kind: 'leisure', place: 'park', act: 'playing football', s: 16.2, len: 1.2, days: [1, 3, 5], fit: 0.08, age: [7, 30], w: { sporty: 2, restless: 1 } },
  birds:     { label: 'watching the boats and birds at the marina', kind: 'leisure', place: 'marina', act: 'birdwatching', s: 9.5, len: 1.5, days: [0, 4, 6], fit: 0, age: [40, 89], w: { careful: 1, dreamy: 1 } },
  darts:     { label: 'darts at The Stopped Clock', kind: 'pub', place: 'pub', act: 'darts', s: 20, len: 1.8, days: [4], fit: 0, age: [18, 75], w: { funny: 1, blunt: 1 } },
  painting:  { label: 'painting on the promenade', kind: 'leisure', place: 'promenade', act: 'painting', s: 14, len: 2, days: [2, 6], fit: 0, age: [14, 89], w: { dreamy: 2, romantic: 1 } },
  // at home
  sketching: { label: 'sketching', home: true, act: 'sketching', learned: true },
  stories:   { label: 'story time', home: true, act: 'reading stories', learned: true },
  baking:    { label: 'baking', home: true, act: 'baking', w: { generous: 1, kind: 1 } },
  gaming:    { label: 'video games', home: true, act: 'gaming', age: [8, 45], w: { restless: 1 } },
  knitting:  { label: 'knitting', home: true, act: 'knitting', age: [30, 89], w: { careful: 1, gentle: 1 } },
  gardening: { label: 'the garden', home: true, act: 'gardening', age: [30, 89], w: { gentle: 1, careful: 1 } },
  crosswords:{ label: 'crosswords', home: true, act: 'doing the crossword', age: [40, 89], w: { careful: 1, bookish: 1 } },
  telly:     { label: 'telly', home: true, act: 'watching telly', w: {} },
  music:     { label: 'playing the guitar', home: true, act: 'playing the guitar', age: [12, 60], w: { romantic: 1, dreamy: 1 } },
};

// Illnesses. sev: peak severity range; dur: days; beta: chance per contagious contact-hour; kids: susceptibility multiplier.
export const ILLS = {
  cold:      { label: 'a cold', sev: [0.18, 0.4], dur: [3, 5], beta: 0.022, kids: 1.4 },
  winterbug: { label: 'the winter vomiting bug', sev: [0.38, 0.6], dur: [2, 3], beta: 0.032, kids: 1.5 },
  flu:       { label: 'flu', sev: [0.45, 0.72], dur: [4, 7], beta: 0.026, kids: 1.2 },
  chest:     { label: 'a chest infection', sev: [0.55, 0.9], dur: [5, 9], beta: 0, kids: 0.6 },
  injury:    { label: 'a bad fall', sev: [0.5, 0.9], dur: [4, 10], beta: 0, kids: 1 },
  cardiac:   { label: 'a heart scare', sev: [0.8, 1], dur: [4, 8], beta: 0, kids: 0 },
};
export const CHRONIC = [
  { key: 'asthma', label: 'asthma', p: 0.07, age: 5, load: 0.05 },
  { key: 'bad back', label: 'a bad back', p: 0.08, age: 30, load: 0.04 },
  { key: 'diabetes', label: 'type 2 diabetes', p: 0.06, age: 40, load: 0.06 },
  { key: 'heart', label: 'a heart condition', p: 0.1, age: 58, load: 0.09 },
  { key: 'arthritis', label: 'arthritis', p: 0.22, age: 62, load: 0.05 },
  { key: 'copd', label: 'a bad chest (COPD)', p: 0.07, age: 60, load: 0.08 },
];

export const SICK_T = 0.55;      // below this you stay off work or school
export const KID_SICK_T = 0.6;   // parents keep children home a little earlier
export const ADMIT_T = 0.2;      // below this: hospital

// Staffing: per place, roles (job keys) and how many are needed now. Places not listed are not staffed services.
const H = (h, a, b) => (h >= a && h < b);
export const SERVICES = {
  hospital: { name: 'St Agnes Hospital', roles: (h) => [['nursing', H(h, 7.5, 19.5) ? 3 : 2], ['medical', H(h, 8, 20) ? 1 : 0]], baseWait: 25, always: true },
  cafe: { name: 'Kettle & Crumb', roles: () => [['cafe', 2]], baseWait: 4 },
  bakery: { name: 'Rise Bakery', roles: () => [['bakery', 1]], baseWait: 3 },
  pub: { name: 'The Stopped Clock', roles: (h) => [['pub', h >= 16 ? 2 : 1]], baseWait: 4 },
  cornershop: { name: "Patel's Corner Shop", roles: () => [['cornershop', 1]], baseWait: 2 },
  market: { name: 'the Covered Market', roles: () => [['market', 2]], baseWait: 3 },
  library: { name: 'the library', roles: () => [['library', 1]], baseWait: 2 },
  school: { get name() { return villageText('Merrowby Academy'); }, roles: () => [['teaching', 3]], baseWait: 0 },
  office: { name: 'Calder & Finch', roles: () => [['office', 2]], baseWait: 3 },
  police: { get name() { return villageText('Merrowby Police Station'); }, roles: () => [['police', 1]], baseWait: 15, always: true },
  bus: { name: 'the 7 bus', roles: () => [['bus', 1]], baseWait: 12 },
  firestation: { get name() { return villageText('Merrowby Fire Station'); }, roles: () => [['fire', 2]], baseWait: 6, always: true },
  church: { name: "St Brendan's", roles: (h, wd) => [['church', wd === 6 && H(h, 9.5, 12.5) ? 1 : 0]], baseWait: 0 },
  bank: { get name() { return villageText('Merrowby Savings Bank'); }, roles: () => [['bank', 2]], baseWait: 5 },
  vet: { name: 'Harbour Vets', roles: () => [['vet', 2]], baseWait: 10 }, // the vet and a nurse on reception
  gym: { name: 'Ironworks Gym', roles: () => [['gym', 1]], baseWait: 0 }, // a staffed front desk
  chippy: { name: 'The Golden Haddock', roles: () => [['chippy', 1]], baseWait: 6 },
  newsagent: { get name() { return villageText('Merrowby News'); }, roles: () => [['newsagent', 1]], baseWait: 1 },
  townhall: { name: 'the Town Hall', roles: () => [['council', 1]], baseWait: 6 }, // the enquiries desk
  // shops round (world/places2.js, econ SHOPS)
  supermarket: { name: 'Tidemark Supermarket', roles: (h) => [['supermarket', h >= 9 && h < 18 ? 2 : 1]], baseWait: 4 },
  boutique: { name: 'Driftwood Clothing', roles: () => [['boutique', 1]], baseWait: 2 },
  outfitters: { name: 'Quayside Outfitters', roles: () => [['outfitters', 1]], baseWait: 3 },
  hospiceshop: { get name() { return villageText('the Merrowby Hospice Shop'); }, roles: () => [['charity', 1]], baseWait: 2 }, // a manager or a volunteer at the till
  lifeboatshop: { name: 'the Harbour Lifeboat Shop', roles: () => [['charity', 1]], baseWait: 2 },
};
// Hours come from ECON's catalogue (SHOPS, SERVICE_HOURS); these are the fallback when ECON is missing.
export const FALLBACK_HOURS = { bank: { open: [9, 16.5], shut: [5, 6] }, library: { open: [9, 17], shut: [6] }, townhall: { open: [9, 17], shut: [5, 6] } };
// job key -> [place, role, weight]
export const ROLE_OF = {
  office: ['office', 'office', 1],
  nurse: ['hospital', 'nursing', 1], nurseNight: ['hospital', 'nursing', 1], hca: ['hospital', 'nursing', 0.6], doctor: ['hospital', 'medical', 1], registrar: ['hospital', 'medical', 1],
  barista: ['cafe', 'cafe', 1], cafeowner: ['cafe', 'cafe', 1], baker: ['bakery', 'bakery', 1], bakeshop: ['bakery', 'bakery', 1], policeLate: ['police', 'police', 1], barstaff: ['pub', 'pub', 1], landlord: ['pub', 'pub', 1],
  shopkeeper: ['cornershop', 'cornershop', 1], shopassist: ['cornershop', 'cornershop', 1], trader: ['market', 'market', 1], librarian: ['library', 'library', 1],
  teacher: ['school', 'teaching', 1], headteacher: ['school', 'teaching', 0.8], police: ['police', 'police', 1], policeNight: ['police', 'police', 1],
  busdriver: ['bus', 'bus', 1], busdriverLate: ['bus', 'bus', 1], firefighter: ['firestation', 'fire', 1], firefighterNight: ['firestation', 'fire', 1],
  vicar: ['church', 'church', 1], banker: ['bank', 'bank', 1], vet: ['vet', 'vet', 1], trainer: ['gym', 'gym', 1],
  vetnurse: ['vet', 'vet', 1], gymdesk: ['gym', 'gym', 1], fryer: ['chippy', 'chippy', 1], newsagent: ['newsagent', 'newsagent', 1], clerk: ['townhall', 'council', 1],
  smmanager: ['supermarket', 'supermarket', 1], smcashier: ['supermarket', 'supermarket', 1], smlate: ['supermarket', 'supermarket', 1], fashmanager: ['boutique', 'boutique', 1], fashassist: ['boutique', 'boutique', 1],
  outfitter: ['outfitters', 'outfitters', 1], outfitassist: ['outfitters', 'outfitters', 1], hospicemgr: ['hospiceshop', 'charity', 1], hospicevol: ['hospiceshop', 'charity', 1], lifeboatmgr: ['lifeboatshop', 'charity', 1], lifeboatvol: ['lifeboatshop', 'charity', 1],
};
// How easily someone can take a day off at short notice (higher = easier), for "who stays home".
export const FLEX = { office: 0.8, freelance: 1, clerk: 0.6, banker: 0.4, student: 0.9, librarian: 0.5, trader: 0.3, builder: 0.4, postie: 0.3, cleaner: 0.4, station: 0.3, airport: 0.3,
  barista: 0.4, shopassist: 0.5, barstaff: 0.5, baker: 0.15, bakeshop: 0.5, policeLate: 0.15, cafeowner: 0.2, shopkeeper: 0.15, landlord: 0.2, trainer: 0.5, vet: 0.25, fisher: 0.5,
  nurse: 0.1, nurseNight: 0.2, hca: 0.2, doctor: 0.05, registrar: 0.05, teacher: 0.15, headteacher: 0.05, police: 0.15, policeNight: 0.2, busdriver: 0.15, busdriverLate: 0.2, firefighter: 0.1, firefighterNight: 0.15, vicar: 0.6,
  vetnurse: 0.3, gymdesk: 0.5, fryer: 0.2, newsagent: 0.15,
  smmanager: 0.15, smcashier: 0.45, smlate: 0.45, fashmanager: 0.2, fashassist: 0.5, outfitter: 0.15, outfitassist: 0.45, hospicemgr: 0.25, hospicevol: 0.8, lifeboatmgr: 0.25, lifeboatvol: 0.8 };
export const TITLES = { nurse: ['staff nurse', 'senior staff nurse', 'ward sister'], nurseNight: ['night nurse', 'senior night nurse', 'night sister'], doctor: ['doctor', 'consultant'], registrar: ['junior doctor', 'registrar'],
  teacher: ['teacher', 'head of year', 'deputy head'], police: ['constable', 'sergeant'], office: ['junior associate', 'associate', 'team lead'], banker: ['cashier', 'senior cashier', 'branch supervisor'],
  barista: ['barista', 'shift lead'], smcashier: ['checkout assistant', 'checkout supervisor'], fashassist: ['sales assistant', 'senior sales assistant'], barstaff: ['barman', 'bar manager'], clerk: ['clerk', 'senior clerk'], busdriver: ['driver', 'senior driver'], busdriverLate: ['driver', 'senior driver'], firefighter: ['firefighter', 'crew manager'], hca: ['healthcare assistant', 'senior HCA'] };

// Offline lines (first person). {x} is filled in.
export const LINES = {
  closed: ['Shut? {place} is never shut on a {day}.', "No one in at {place}. That's a first.", "{place}'s closed. Short-staffed, I bet.", 'Locked. Typical.'],
  cover: ["{place} rang. They're short, so I'm going in.", 'Covering at {place}. Someone has to.', "I'm doing an extra shift at {place}, they've no one else."],
  wait: ['Three hours in A&E. Three.', "They're run off their feet in there.", 'Sat on those plastic chairs half the day.'],
  sickText: ['{child} is poorly. Temperature, the lot. Can you stay home today? I have {shift}.', "{child}'s not well. I can't get out of work today, could you take it?"],
  sickYes: ['OK. I will ring in. Give {child} a hug.', 'Fine, leave it with me.', 'Yeah, go. I will sort it.'],
  sickNo: ["I can't, love, we're short as it is. Can your mum have {child}?", 'No chance today. Sorry.'],
  granny: ["Mum, {child}'s poorly. Any chance you could have them today?", "Could you come round and sit with {child}? They're not well."],
  grannyYes: ['Course I can. Kettle on, I will be round.', "I'll be there in half an hour, love."],
  pickupText: ["Stuck at work, can you get {child} from school?", "I'm going to be late. Can you do the school run for {child}?"],
  pickupYes: ['On it.', "Yeah, I'll grab them.", 'No problem, I will be there for quarter past.'],
  hospitalFam: ["{name}'s been taken into St Agnes.", "It's {name}. They've kept them in at St Agnes."],
  borrow: ['Could you lend me a few quid till payday? Cupboards are bare.', "Don't tell anyone, but I'm skint. Could you help me out?"],
  lend: ["Course. Don't be daft, it's what family's for.", "I'll send you something now."],
};
export function line(rng, key, vars = {}) { const a = LINES[key]; if (!a) return ''; let s = a[Math.floor(rng() * a.length)]; for (const [k, v] of Object.entries(vars)) s = s.split(`{${k}}`).join(v); return s; }
export const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
export const DAYNAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
