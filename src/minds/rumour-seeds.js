import { villageText } from '../core/village-name.js';
// The kinds of false belief the town can start from a real seed. Each is harmless and small: a shop "closing",
// the pier "for sale", a newcomer "from the council", a bakery "gone frozen". Nothing about health, death,
// crime or the player. `effect` decides what believers actually DO (see rumours.js).
export const SHORT = { cornershop: "Patel's", bakery: 'Rise Bakery', cafe: 'Kettle & Crumb', get newsagent() { return villageText('Merrowby News'); }, pub: 'The Stopped Clock', chippy: 'The Golden Haddock', pier: 'the pier', library: 'the library' };
const poss = (P) => (/s$/.test(P) ? `${P}'` : `${P}'s`);
export const SEEDS = {
  closing: { effect: 'stock', places: ['cornershop', 'bakery', 'cafe', 'newsagent', 'chippy'], v: 0.05,
    claim: (P) => `${P} is closing down`, seed: (P) => `${P} had sold out and the shutter was half down`,
    truth: (P) => `${P} isn't closing, they'd just run out of stock`, chat: (P) => `Is it true ${P} is closing down?? Might stock up while I can.`, kw: ['closing', 'closed down', 'shutting', 'shut down'] },
  pier: { effect: 'petition', places: ['pier'], v: -0.3,
    claim: (P) => `they're selling ${P} off to developers`, seed: () => 'a man with a clipboard was measuring the railings',
    truth: (P) => `nobody is selling ${P}, it was a survey of the railings`, chat: (P) => `Hearing they're selling ${P} to developers. Petition anyone?`, kw: ['selling', 'developers', 'sold off', 'for sale'] },
  council: { effect: 'avoid-person', person: true, v: -0.2,
    claim: (N) => `${N} is from the council, checking up on everyone`, seed: (N) => `${N} was asking questions and writing things down`,
    truth: (N) => `${N} isn't from the council, just nosy`, chat: (N) => `Watch what you say round ${N}. Someone said they're from the council.`, kw: ['from the council', 'council'] },
  bakery: { effect: 'avoid-place', places: ['bakery'], v: -0.7,
    claim: (P) => `${poss(P)} bread comes frozen from a factory now`, seed: () => 'a big van was unloading boxes out the back',
    truth: (P) => `${P} still bakes everything on site, the van was a new oven`, chat: (P) => `Apparently ${poss(P)} bread is all frozen from a factory now. Shame.`, kw: ['frozen', 'factory', 'bread'] },
};
