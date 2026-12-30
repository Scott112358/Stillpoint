// Home life data: chores, relaxing, hosting, holidays, door lines. Pure data and tiny helpers (homeacts.js,
// homelife.js and hosting.js read it).

// The weekly big clean, a run of jobs (one after another, ~20-30 min each)
export const BIG_CLEAN = ['hoovering', 'dusting', 'cleaning the bathroom', 'mopping the kitchen floor', 'changing the beds', 'cleaning the windows', 'wiping down the kitchen'];
// everyday chores (a day off, a weekend morning, before bed for the tidy ones)
export const CHORES = ['putting a wash on', 'hanging the washing out', 'washing up', 'tidying up', 'hoovering', 'emptying the bins', 'folding the laundry', 'ironing'];
export const WASH_UP = ['washing up', 'loading the dishwasher', 'drying up'];
// relaxing at home
export const RELAX = ['watching telly', 'relaxing', 'reading', 'on the phone', 'having a cup of tea'];
export const TEEN = ['on their phone', 'gaming', 'listening to music in their room', 'doing homework'];
export const KID = ['playing', 'playing with toys', 'drawing', 'watching cartoons'];

// Hosting. s/e = the visit, prep = hours of getting ready before it (tidying up, cooking).
export const HOST = {
  tea:    { s: [14.5, 15.5], len: 1.5, prep: 0.5, cook: false, label: 'tea' },
  dinner: { s: [18.6, 19.1], len: 2.3, prep: 1.1, cook: true, label: 'dinner' },
  sunday: { s: [13, 13.3], len: 2.5, prep: 1.8, cook: true, label: 'Sunday lunch' },
  kids:   { s: [16, 16.2], len: 1.8, prep: 0, cook: false, label: 'play' },
  kidsWk: { s: [14, 14.5], len: 2.5, prep: 0, cook: false, label: 'play' },
};

// Holidays and day trips (the North West coast: what's in reach by bus and train)
export const TRIPS = ['Blackpool', 'Southport', 'Liverpool', 'Chester', 'the Lakes', 'Llandudno', 'Manchester', 'Lancaster'];
export const HOLIDAYS = ['Tenerife', 'a caravan in Wales', 'the Lake District', 'Majorca', 'Scotland', "her sister's in Leeds", 'Cornwall', 'Benidorm'];

// Weekend errands and day-off errands (real places with opening hours in npc/schedule.js HOURS)
export const ERRANDS = [['bank', 'paying something in at the bank'], ['library', 'visiting the library'], ['townhall', 'sorting the council tax'], ['market', 'getting a few bits at the market'], ['vet', "picking up the cat's tablets"], ['cornershop', 'popping to the shop']];

// What a guest says at the front door, and the host's word for the visit
export const DOOR = ['Only me!', 'Coo-ee!', "It's me, love!", 'Hiya!', 'Knock knock!', "Kettle on?"];
export const KID_DOOR = ['Can Ellie come out? I mean, I\'m here to play!', 'Hiya!', "I'm here!"];

// tidy 0..1 from personality (careful/gentle tidy; restless/dreamy/funny messy)
const TIDY_W = { careful: 0.25, gentle: 0.1, kind: 0.05, frugal: 0.1, restless: -0.2, dreamy: -0.2, funny: -0.08, blunt: -0.05 };
export function tidiness(npc, r) {
  let t = 0.45 + (r() - 0.5) * 0.3;
  for (const tr of npc.traits || []) t += TIDY_W[tr] || 0;
  if (npc.age >= 66) t += 0.12; if (npc.age < 25) t -= 0.12;
  const tm = npc.life?.temperament; if (tm === 'anxious') t += 0.08; if (tm === 'easy-going') t -= 0.06;
  return Math.max(0, Math.min(1, t));
}
// a word for a host as a guest sees them: Mum's, Nan's, Jen's
export function hostWord(guest, host) {
  const k = guest.kin || {};
  if (k.parents?.includes(host.id)) return host.sex === 'm' ? "Dad's" : "Mum's";
  if (k.grandparents?.includes(host.id)) return host.sex === 'm' ? "Grandad's" : "Nan's";
  if (k.children?.includes(host.id)) return `${host.first}'s`;
  return `${host.first}'s`;
}
export function names(list) { const f = list.map((n) => n.first); return f.length <= 1 ? (f[0] || 'someone') : f.length === 2 ? `${f[0]} and ${f[1]}` : `${f.slice(0, -1).join(', ')} and ${f.at(-1)}`; }
export const pick = (r, a) => a[Math.floor(r() * a.length)];
