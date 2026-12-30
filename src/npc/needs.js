// Needs (energy, hunger, social, money, stress), mood, and what people hold in their hands.
import { rainy, umbrellaOpen } from './umbrella.js';
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);

export function tickNeeds(npc) {
  const s = npc._needAcc || 0; npc._needAcc = 0; if (s <= 0) return;
  const h = s / 3600, n = npc.needs, k = npc.goalBlock?.kind, at = npc.at;
  const asleep = k === 'sleep' && npc.inside;
  npc.sleepy = n.energy < 0.18 && !asleep;
  n.energy = clamp01(n.energy + (asleep ? 0.12 : k === 'work' ? -0.07 : -0.045) * h);
  if (!npc.life) { // LIVES runs hunger (meals from the pantry, food bought out) and money (bank balance) when it is real
    n.hunger = clamp01(n.hunger + (asleep ? 0.02 : 0.075) * h - (k === 'eat' && npc.settled ? 0.9 : k === 'home' && npc.inside ? 0.25 : at === 'pub' ? 0.2 : 0) * h);
    n.money = clamp01(n.money + (k === 'work' && npc.settled ? 0.025 : 0) * h - ((at === 'pub' || at === 'cafe' || k === 'shop') && npc.settled ? 0.05 : 0.004) * h);
  }
  n.social = clamp01(n.social + (npc.chatWith ? 0.6 : at === 'pub' ? 0.25 : k === 'work' ? 0.04 : -0.035) * h);
  n.stress = clamp01(n.stress + (k === 'work' ? 0.035 : asleep ? -0.04 : ['park', 'promenade', 'pier', 'marina'].includes(at) ? -0.12 : at === 'pub' ? -0.08 : -0.015) * h + (n.money < 0.15 ? 0.02 * h : 0));
}

export function moodFrom(npc, sys) {
  const n = npc.needs; const w = sys.ctx.world?.weather;
  if (npc.moodOverride && npc.moodOverride.until > sys.ctx.time.worldSeconds) return npc.moodOverride.mood;
  const L = npc.life;
  if (L && L.health < 0.55) return 'unwell';
  if (n.energy < 0.2) return 'tired';
  if (L && L.happy < 0.22) return 'low';
  if (n.stress > 0.75) return 'stressed';
  if (n.hunger > 0.85) return 'hungry';
  if (n.social < 0.15) return 'lonely';
  if (npc.traits.includes('grumpy') && (w === 'rain' || n.stress > 0.5)) return 'irritable';
  if (npc.traits.includes('anxious') && n.stress > 0.45) return 'anxious';
  if (npc.at === 'pub' && n.social > 0.6) return 'merry';
  if (n.social > 0.7 && n.stress < 0.3) return 'cheerful';
  if (L?.dayMood === 'good' && n.stress < 0.5) return 'cheerful';
  if (L?.dayMood === 'bad') return npc.traits.includes('grumpy') || npc.persona?.temperament === 'hot-headed' ? 'irritable' : 'fed up';
  if (npc.traits.includes('dreamy')) return 'wistful';
  return npc.traits.includes('cheerful') ? 'cheerful' : 'content';
}

// Hand props and base gestures, re-decided on each think.
export function chooseGesture(sys, npc) {
  const ctx = sys.ctx; const L = npc.look; const rig = npc.rig;
  const w = ctx.world?.weather; const wet = rainy(w) && !npc.inside;
  const moving = npc.speed > 0.2;
  const h = ctx.time.hour;
  let g = null, prop = null;
  npc.phoneT = (npc.phoneT ?? (sys.rnd() * 20)) - sys.thinkDt;
  if (npc.phoneT <= 0) { npc.onPhone = !npc.onPhone && (npc.habit === 'phone' ? sys.rnd() < 0.7 : sys.rnd() < 0.12); npc.phoneCall = sys.rnd() < 0.3; npc.phoneT = npc.onPhone ? 6 + sys.rnd() * 20 : 10 + sys.rnd() * 40; }
  // A sale fills the bag. A long journey or a second errand doesn't empty it.
  if (npc.at === npc.home && npc.inside) npc.shopping = false;
  npc.carryingBag = !!(npc.shopping || npc.life?.foodDrop) && !npc.inside;
  if (wet && L.umbrella) sys.reactions?.stepOutside(npc,w);
  if (umbrellaOpen(npc,w)) { g = 'umbrella'; prop = 'umbrella'; }
  else if (wet && moving) g = 'hunch';
  else if (L.cane && npc.animMode !== 'sit' && npc.animMode !== 'sitGround') { g = 'cane'; prop = 'cane'; }
  else if (npc.override?.type==='follow' && npc.storyGesture==='cup' && npc.settled) { g = prop = 'cup'; }
  else if (npc.frontSpot && npc.at === 'pub' && npc.pubDrink) { g = prop = npc.pubDrink==='pint'?'pint':'cup'; }
  else if (npc.frontSpot && (npc.at === 'cafe' || npc.at === 'bakery')) { g = 'cup'; prop = 'cup'; }
  else if (npc.onPhone && !npc.chatWith) { g = npc.phoneCall ? 'phoneEar' : 'phone'; prop = 'phone'; }
  else if (npc.habit === 'cup' && h < 11 && !npc.chatWith) { g = 'cup'; prop = 'cup'; }
  else if (npc.habit === 'book' && (npc.animMode === 'sit' || npc.animMode === 'sitGround')) { g = 'book'; prop = 'book'; }
  else if (npc.chatWith && (npc.traits.includes('grumpy') || npc.traits.includes('sceptical')) && sys.rnd() < 0.5) g = 'arms';
  else if (npc.goalBlock?.kind === 'work' && L.vest && npc.settled && !npc.inside && sys.rnd() < 0.4) g = 'arms';
  npc.baseGesture = g;
  if (npc.storyProp !== undefined) prop = npc.storyProp;
  rig.setProp('R', prop);
  rig.setProp('L', npc.carryingBag && g !== 'book' ? 'shopbag' : null);
}
