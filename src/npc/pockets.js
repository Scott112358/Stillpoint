import { villageText } from '../core/village-name.js';
// What people carry. Mostly mundane; one thing usually hints at who they really are.

const MUNDANE = [
  ['a till receipt', 'Rise Bakery — 2 x cheese scone, 1 x tea. £5.40. Paid cash.'],
  ['a bus ticket', 'Merrowby Coastliner, single, High Street to St Agnes. Punched twice.'],
  ['a door key on a shell keyring', 'A Yale key. The keyring says RHYL in faded gold.'],
  ['a lip balm', 'Cherry. Nearly used up.'],
  ['a crumpled shopping list', 'milk / bin bags / birthday card for Mam / CALL THE DENTIST'],
  ['a pound coin and some fluff', 'Warm from their pocket.'],
  ['a library card', 'Merrowby Library. Three overdue notices folded around it.'],
  ['a dog biscuit', 'Bone-shaped. For emergencies, presumably.'],
  ['a mint', 'Still in its wrapper, slightly squashed.'],
  ['a betting slip', 'Four-horse accumulator. Three lost. One still running, apparently.'],
  ['a hospital appointment letter', 'Outpatients, Thursday 9:40. "Please arrive fifteen minutes early."'],
  ['a guitar pick', 'Tortoiseshell. Bitten at one corner.'],
  ['a pebble', 'Smooth and grey, with a white ring right round it. A lucky one.'],
  ['a tide timetable', 'This month\'s. Two dates circled in biro.'],
];
const KID = [['a conker on a string', 'Undefeated, according to the felt-tip on the string.'], ['a sticker of a shark', 'Half-peeled.'], ['a note in a child\'s writing', 'DO NOT OPEN. TOP SECRET. (it is a drawing of a gull)'], ['a jelly sweet', 'Fluff-covered. Still a sweet.']];

// One item that leans toward the persona's secret / want / worry.
function revealing(p) {
  const s = `${p.secret} ${p.want} ${p.worry}`.toLowerCase();
  if (/letters? to her late husband/.test(s)) return ['an unsent letter', '"Dear Huw — the sea was grey today and I thought of your jumper. The gulls are still horrible. I miss you in the mornings most."'];
  if (/manchester/.test(s)) return ['a folded job offer', 'Offer of employment, Manchester. Start date in four weeks. Unsigned.'];
  if (/four hundred|owes/.test(s)) return ['an IOU', '"£400 — G. — I WILL pay you back." The ink has been gone over twice.'];
  if (/stray cats/.test(s)) return ['a pouch of cat food', 'Tuna in jelly. And another one. And another.'];
  if (/scratchcard|lottery/.test(s)) return ['a lottery ticket', 'Four numbers match. Unclaimed. Dated three weeks ago.'];
  if (/piano/.test(s)) return ['a page of sheet music', 'Für Elise, with the fingering pencilled in very carefully.'];
  if (/tarot/.test(s)) return ['a tarot card', 'The Tower. Soft at the edges from handling.'];
  if (/pocket watch|4:17/.test(s)) return ['an old pocket watch', 'Brass, heavy. Stopped at 4:17. It doesn\'t tick when you shake it.'];
  if (/counting the seconds|skip/.test(s)) return ['a notebook of times', 'Columns of times in tiny writing: 14:00:00, 14:00:00, 14:00:03?, 14:00:00. "It happened AGAIN."'];
  if (/ring|gas bill/.test(s)) return ['a pawn shop ticket', 'Item: ring, 9ct gold. Redeem by the 30th.'];
  if (/anonymous letter|bins/.test(s)) return ['a draft letter to the council', '"Dear Sir/Madam, I am writing ANONYMOUSLY about the bins on Rope Walk…"'];
  if (/in love/.test(s)) return ['a photo booth strip', 'Four photos. In the last one, they\'re both laughing.'];
  if (/driving test/.test(s)) return ['a provisional licence', 'Still provisional. A post-it on it says "SEVEN IS LUCKY".'];
  if (/radio/.test(s)) return ['a tiny radio', 'Pocket-sized. Tuned to the shipping forecast.'];
  if (/kissed someone on the end of the pier/.test(s)) return ['a faded photograph', 'The end of the pier, years ago. Someone half out of frame, laughing.'];
  if (/list of everyone/.test(s)) return ['a worn notebook', 'Names, dates, small kindnesses. "Woman on bus — gave me her umbrella. 2014."'];
  if (/boat/.test(s)) return ['a boat brochure', 'Second-hand fishing boats. One circled. The price is crossed out and rewritten lower.'];
  if (/bookshop/.test(s)) return ['a sketch of a shopfront', 'Gull Lane, with "BOOKS" over the door in careful capitals.'];
  if (/northern lights/.test(s)) return ['a printout', 'Aurora forecast, Norway. Flights circled. Never booked.'];
  if (/scan|lump/.test(s)) return ['an unopened letter', 'From St Agnes. Still sealed.'];
  return null;
}

import { ITEMS } from '../player/needs.js';
export function makePocket(rng, npc) {
  const out = [];
  const pool = npc.age < 13 ? KID : MUNDANE;
  const n = 1 + Math.floor(rng() * 2);
  for (let i = 0; i < n; i++) { const [name, desc] = pool[Math.floor(rng() * pool.length)]; if (!out.some((o) => o.name === name)) out.push({ id: `pk_${npc.id}_${i}`, name, desc: villageText(desc), owner: npc.id }); }
  const rv = npc.age >= 13 && rng() < 0.75 ? revealing(npc.persona) : null;
  if (rv) out.unshift({ id: `pk_${npc.id}_r`, name: rv[0], desc: rv[1], owner: npc.id, revealing: true });
  // Pack actual single portions. A bottle given away is gone, including on reload.
  if (npc.role !== 'story') {
    const snacks = ['apple','crisps','sandwich','chocolate','banana','pastry'];
    if (rng() < .48) out.push({ id: 'water', name: 'Bottle of water', owner: npc.id });
    const id = snacks[Math.floor(rng()*snacks.length)];
    out.push({ id, name: ITEMS[id].name, owner:npc.id });
  }
  return out;
}

export const UNEASE = [
  'It\'s still warm from them.', 'They\'d never know.', 'Their coat smells of rain and toast.', 'You feel like you\'re reading someone\'s diary.',
  'Somewhere, a second ago, they were about to reach for this.', 'Your hand is shaking a little. Why is your hand shaking?',
];
