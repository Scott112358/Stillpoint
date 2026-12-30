// Hand-written "frozen moments" revealed when the player looks inside a stopped car or at a stilled animal.
import { hashStr } from './util.js';

export const CAR = [
  'A man mid-sneeze. A birthday cake on the passenger seat.',
  'A woman singing along with her whole face. The radio is stuck on the second chorus.',
  'Two kids in the back, one pulling a face at the other. Neither will ever win this.',
  'A learner driver, hands at ten and two, eyes enormous. The instructor has a foot hovering over his own brake.',
  'A dog with its head out of the window, ears flat, tongue flung sideways. Pure joy at thirty miles an hour.',
  'A man looking at his phone at the lights. It says: "Running late. Sorry. Love you." He has not sent it yet.',
  'A bride driving herself, veil pressed flat against the roof. She is not late. She is just fast.',
  'An old man with a flask on the dashboard and a map he does not need. He has driven this road for forty years.',
  'A teenager rehearsing a speech to the rear-view mirror. "I would like to thank," he says, and stops there.',
  'A woman crying quietly, then laughing at herself, then crying again. A tissue box rides shotgun.',
  'A man tapping the steering wheel in perfect time with a song you cannot hear.',
  'A mother, a baby asleep in the back, and a sigh the size of a lorry. It took forty minutes to get him down.',
  'Someone rehearsing a break-up in the mirror. The second take is much kinder.',
  'A man eating a sausage roll with the concentration of a surgeon.',
  'Two friends arguing over directions. Both are wrong. The sea is on the other side.',
  'A woman with a cake tin on her lap and a very careful way of taking corners.',
  'A man laughing so hard at something on the radio that he has pulled the seatbelt out an inch.',
  'A girl in the back seat holding a goldfish in a bag of water against the window. It is looking at you.',
  'A man in a suit, tie in his teeth, mid-way through putting on his shoes. Driving, technically.',
  'A couple in a very old argument. His hand is on the gear stick. Hers is on his.',
];
export const PARKED = [
  'Nobody inside. A parking ticket tucked under the wiper, curling in the damp.',
  'Empty. A child\'s drawing of a cat is taped inside the back window.',
  'Locked. On the passenger seat: supermarket flowers, already starting to droop.',
  'A hi-vis jacket on the back seat and a thermos on the dash. Someone is on a long shift.',
  'A forgotten umbrella on the seat. It has not rained for a week.',
  'A gym bag, a spare pair of shoes, a half-eaten packet of mints. A whole small life, parked.',
  'A bumper sticker: "My other car is a bicycle."',
  'An air freshener caught mid-swing. A crossword on the seat with one clue left: seven letters, "standing still".',
  'Dust on the dashboard, and in it, written with a fingertip: "wash me".',
  'A road atlas open at the wrong page. The rest of the world is folded up in there.',
  'A baby seat, empty, with a rabbit left in it. Someone will be back for the rabbit.',
  'A single glove on the dashboard, fingers spread, as if it were waving.',
  'A box of paperbacks and a note: "Take one. Leave one. Keep reading."',
  'The seat is still shaped like someone. The coffee in the holder has gone cold. Everything is waiting for them.',
];
export const TAXI = [
  'A passenger asleep with her head on the window. The driver has switched the meter off and is taking the long way round.',
  'A man in a suit rehearsing a toast. The driver nods as if he has heard it a hundred times.',
  'Two tourists, one pointing at the sea, one photographing the pointing.',
  'The driver is telling a story with both hands off the wheel. The passenger is holding the door handle.',
  'A woman clutching a hospital bag. The driver has just said, "We will make it."',
  'A man going to the airport with one suitcase and the face of someone who has not told anyone yet.',
  'An empty back seat with one lost glove on it. The driver keeps meaning to hand it in.',
  'A child in a school jumper, very straight-backed, being delivered to the most important day of their life.',
];
export const VAN = [
  'A joiner mid-bite of a bacon roll. Sawdust on every surface, his eyebrows included.',
  'A man in a boiler suit singing, window down, elbow out. Behind him, forty copper pipes rattle in time.',
  'A florist\'s van. The cab smells like June. A single peony has fallen on the dashboard.',
  'Tools, a kettle, a 2019 calendar pinned to the sun visor. Someone is very behind on paperwork.',
  'A delivery driver double-checking an address. It says Number 14. It has always been Number 14.',
  'Two builders with one tea each, one of them pointing at the road as if it owed him money.',
  'A van full of sofas, and one tired man who is not looking forward to the stairs.',
];
export const BUS = [
  'Upper deck, front seat: a small boy conducting the entire town with one finger.',
  'A woman with a shopping trolley, asleep bolt upright. Her stop is in four seconds.',
  'A man reading the same page of a paperback he has been reading since March.',
  'Two teenagers sharing one pair of earbuds, in complete agreement about nothing.',
  'An old man holding the pole with one hand and his hat with the other. He has been through worse corners.',
  'Someone has drawn a smiley face on the misted window. It is already starting to run.',
  'A paper bag of chips on its own seat. The whole bus smells of vinegar and quiet resentment.',
  'The driver has a cup of tea wedged between the dash and the windscreen. Steady as a gyroscope.',
  'A girl with a violin case on her knees, silently fingering a tune against her coat.',
];
export const POLICE = [
  'An officer halfway through a sandwich. The radio is crackling: "All units, the cat is on the roof again."',
  'Two officers in silent agreement that neither will be the one to say it is quiet.',
  'Paperwork on the passenger seat, a thermos, a crossword with every clue answered wrongly.',
  'An officer humming along to the radio, half a beat behind it.',
];
export const AMBULANCE = [
  'A paramedic holding a flask in both hands, eyes closed, taking four seconds of peace. The siren is off. For now.',
  'Two paramedics and an empty stretcher. Today\'s call was a false alarm and a very relieved grandmother.',
  'In the back, someone is writing on her glove: a name, a time, a number. The driver is watching the clock.',
];
export const ANIMAL = {
  cat: [
    'Mid-stride. One paw lifted, the whole street balanced on it.',
    'Whiskers forward, pupils wide. It has seen something you have not.',
    'Half a lick, a leg at an angle that should not be possible. Dignity suspended.',
    'The tail is a question mark. The question is whether you have food.',
  ],
  dog: [
    'Mid-wag. The tail is a blur that has decided to become a line.',
    'One ear up, one ear down, entirely certain you are the best thing that has ever happened.',
    'A nose a hand\'s breadth from a smell that will mean nothing to you and everything to him.',
  ],
  pigeon: [
    'One eye on a crumb, one eye on you. It has not decided who to trust.',
    'Feathers fluffed against the chill. A tiny, furious, iridescent bishop.',
    'It was about to peck. It has been about to peck for some time now.',
  ],
  gull: [
    'Hanging in the air with a stolen chip. Someone\'s hand is still open.',
    'The wings are halfway through a thought. The wind is holding the other half.',
    'A gull on a railing, glaring at the sea as if it owed it money.',
  ],
  duck: [
    'Tail in the air, head under the water. Entirely committed.',
    'Ripples hung around it like a halo that forgot to expand.',
    'A duck with the posture of a retired colonel. It knows about the bread.',
  ],
};
export function pickMoment(list, seed) { return list[hashStr(String(seed)) % list.length]; }
export function momentFor(v, day = 0) {
  const seed = `${v.id}:${day}`;
  if (v.parked) return pickMoment(PARKED, seed);
  switch (v.model) {
    case 'taxi': return pickMoment(TAXI, seed);
    case 'van': return pickMoment(VAN, seed);
    case 'bus': return pickMoment(BUS, seed);
    case 'police': return pickMoment(POLICE, seed);
    case 'ambulance': return pickMoment(AMBULANCE, seed);
    default: return pickMoment(CAR, seed);
  }
}
