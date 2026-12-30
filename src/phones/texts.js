import { villageText } from '../core/village-name.js';
// Message templates: the default words for every text and call. Picked deterministically (hash of a key),
// British and short, the way people actually text. Haiku only ever re-voices a few important ones.
import { hash } from './people.js';

export const pick = (arr, key) => arr[hash(key) % arr.length];
const fill = (s, v) => s.replace(/Merrowby|\{(\w+)\}/g, (part, k) => k ? (v[k] ?? '') : villageText(part));
const T = {
  sickAsk: [
    "{child}'s not well, temperature's up and {she}'s all floppy. Can you come home? I can't get off till {end}.",
    "Can you get home? {child}'s poorly, been sick twice. I'm stuck at {work} till {end} x",
    "{child}'s got a fever. Any chance you can leave early? I really can't today.",
  ],
  sickSchool: [
    "Merrowby Academy office: {child} is unwell and needs collecting, please. Thank you.",
    "Hello, it's the school office. {child} has a temperature and is asking for you. Can someone collect?",
  ],
  sickAskFriend: [
    "Massive favour. {child}'s poorly and neither of us can get away. Could you sit with {her} for a few hours?",
    "Are you about? {child}'s ill and I'm stuck at {work}. Could you have {her} this afternoon? I owe you.",
  ],
  sickYes: ["On my way. Tell {her} I'm coming x", "Leaving now, be home in twenty.", "Yep, I'll sort it. Don't worry.", "Told my boss. Heading home now."],
  sickNoCritical: ["Can't, we're short on the ward. Can you ask your mum?", "I'm on my own here till {end}. Sorry. Try {alt}?", "Honestly can't leave, there's nobody to cover. Can anyone else?"],
  sickNo: ["I'm stuck till {end}, sorry. Can you try {alt}?", "Can't get away, sorry love. Any chance of {alt}?", "Not today, I'm really sorry."],
  sickLate: ["I can be back by {when}. Can you hang on till then?", "Shift ends at {end}, I'll come straight home."],
  sickFyi: ["{child}'s poorly so I'm staying home with {her} today.", "Keeping {child} off school, {she}'s not right. I'll stay with {her}."],
  pickupAsk: [
    "Held up at {where}. Any chance you can get {kids} from school at quarter past three?",
    "Nightmare, I'm stuck at {where}. Can you do pick-up today? {kids} come out at 3.15.",
    "Running really late. Could you grab {kids} from the gates? Sorry!",
  ],
  pickupYes: ["No problem, I'll get them.", "Yep, leaving now.", "Got it. Shall I give them tea too?"],
  pickupNo: ["Can't, sorry, I'm in the middle of something. Can you ask {alt}?", "I'm not free till five. Sorry."],
  hospital: [
    "Hello, this is {staff} at St Agnes Hospital. {patient} was brought in by ambulance {when}. They're being looked after. Are you able to come in?",
    "St Agnes Hospital here ({staff}). {patient} has been admitted after {reason}. You're listed as next of kin. Visiting is until eight.",
  ],
  hospitalYes: ["I'm on my way now.", "Thank you. Coming straight in.", "Oh god. I'll be there as soon as I can."],
  hospitalLater: ["Thank you. I finish at {end}, I'll come straight after.", "I can't leave work yet but I'll be in by {when}."],
  call999: {
    ambulance: ["Ambulance, please. Someone needs help {where}.", "Ambulance please, quick. {who}'s on the ground {where}."],
    fire: ["Fire, please! There's a fire {where}, smoke everywhere.", "Fire brigade, please. Something's on fire {where}."],
    police: ["Police, please. Someone needs help {where}.", "Police. There's trouble {where}, can you send someone?"],
  },
  afterCall_ambulance: ["Just had to ring 999. Someone needed help {where}. Bit shaken.", "Had to call an ambulance for someone {where}."],
  afterCall_fire: ["I rang the fire brigade {where}.", "Smoke everywhere {where}. Rang the fire brigade. Hope everyone got out."],
  afterCall_police: ["Rang the police {where}. Proper drama.", "I had to ring the police {where}. Hope everyone’s all right."],
  statement: ["I'll stick to what I know, officer.", "I'm the one who rang.", "I'll tell you what I can."],
  // ── to the player ──
  thanks: ["Saw what you did {where}. Proper hero. Thank you.", "Still thinking about earlier. Thank you, honestly.", "Whoever you are, thank you for today. The whole street's talking about it."],
  pub: ["Few of us at The Stopped Clock tonight from half seven. You coming?", "Pint later? Stopped Clock, half seven. My round.", "Quiz at the Clock tonight, we're one short. In?"],
  miggles: ["Hiya, is that your grey cat on our wall again? He's welcome, just checking he's not lost.", "Your cat's been sat on our bin for an hour looking at me like I owe him money.", "Mr Miggles came in through the back door and ate the dog's biscuits. Thought you should know x"],
  news: ["Did you hear about {what}? {how}.", "Mad day. {what}. {how}."],
  pubNoShow: ["No show then! Another time.", "We saved you a seat. Next week?"],
  pubCame: ["So glad you came!", "Told you the Clock was the best pub in town."],
  dispatcher: {
    ambulance: "Merrowby Control: an ambulance is on its way to you. Stay with them if it's safe.",
    fire: "Merrowby Control: the fire service is on its way. Keep well back and keep others back.",
    police: "Merrowby Control: officers are on their way. Don't put yourself at risk.",
  },
  dispatcherArrive: "Merrowby Control: the crew are with you now. Thank you for calling.",
  dispatcherDelay: "Merrowby Control: crews are stretched today. Help is coming, but it will take longer.",
};
export function txt(kind, key, vars = {}) { const a = T[kind]; if (!a) return ''; return fill(Array.isArray(a) ? pick(a, key) : a, vars); }
export function txt999(service, key, vars) { return fill(pick(T.call999[service] || T.call999.police, key), vars); }
export const DISPATCHER = T.dispatcher;
export const ARRIVE = T.dispatcherArrive, DELAY = T.dispatcherDelay;

// "outside Rise Bakery" / "on Rope Walk" for a position
export function whereText(L, x, z) {
  let best = null, bd = 55;
  for (const p of [...L.PLACES, ...L.OUTDOOR_PLACES]) { const q = p.entrance || p.center; if (!q) continue; const d = Math.hypot(q.x - x, q.z - z); if (d < bd) { bd = d; best = p; } }
  if (best) return best.type === 'park' || best.type === 'square' || best.type === 'pier' || best.type === 'promenade' ? `in ${villageText(best.name)}` : `outside ${villageText(best.name)}`;
  let r = null; bd = 160; for (const p of L.RESIDENCES) { const d = Math.hypot(p.entrance.x - x, p.entrance.z - z); if (d < bd) { bd = d; r = p; } }
  return r ? `on ${r.name.replace(/^\d+\s+/, '')}` : 'in the middle of town';
}
