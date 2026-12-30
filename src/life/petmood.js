// Animal moods from Jev (cheap typed decisions), prefetched as the player approaches so the answer is ready the
// moment they reach out: will this cat accept a stroke or stalk off; how interested is this dog in the player?
// Cached per animal for a minute or two; deterministic fallback from the animal's personality when Jev is off.
export function installPetMood(pets, ctx) {
  const jev = () => ctx.life?.jev ?? pets.jev;
  const stats = { catAsked: 0, dogAsked: 0, strokes: 0, declined: 0, dogApproach: 0 };
  const T = () => performance.now() / 1000;
  const describeCat = (a) => ({
    cat: a.name, temperament: [a.bold > 0.7 ? 'bold' : a.bold < 0.35 ? 'timid' : 'steady', a.lazy > 0.6 ? 'lazy' : 'active', a.shy ? 'shy with strangers' : 'used to people'].join(', '),
    knows_the_player: a.friendship >= 2 ? 'yes, friends' : a.friendship >= 1 ? 'a little' : 'no', doing: a.perch ? 'perched up high' : a.pose === 'loaf' ? 'loafing, half asleep' : a.pose === 'groom' ? 'grooming' : a.moving ? 'wandering' : 'sitting',
    player_is: pets.pSpeed > 3 ? 'running' : pets.pSpeed > 0.6 ? 'walking up' : 'standing still', stroked_minutes_ago: a.lastPet ? Math.round((T() - a.lastPet) / 60) : 'never', weather: ctx.world?.weather || 'clear',
  });
  const describeDog = (a) => ({
    dog: a.name, size: a.scale < 0.8 ? 'small' : a.scale > 1.1 ? 'big' : 'medium', temperament: a.bold > 0.7 ? 'bold, friendly' : a.bold < 0.4 ? 'nervous' : 'easy-going',
    on_a_lead: !!a.owner, knows_the_player: a.friendship >= 1 ? 'yes' : 'no', player_is: pets.pSpeed > 3 ? 'running' : pets.pSpeed > 0.6 ? 'walking' : 'standing still', distance_m: Math.round(Math.hypot(a.x - ctx.player.position.x, a.z - ctx.player.position.z)),
  });
  // Cat: deterministic default (used offline, or until Jev answers)
  const catRule = (a) => !(a.shy && a.friendship < 1 && pets.pSpeed > 0.6) && !(a.bold < 0.3 && a.friendship < 1) && !(a.pose === 'loaf' && a.lazy > 0.7 && a.friendship < 2);
  pets.moodTick = () => {
    // The shared encounter queue already considers nearby pets. Stroke
    // consent remains independent, even after an animal chose to approach.
    if(ctx.animalJev)return;
    const pl = ctx.player?.position, J = jev(); if (!pl || !J?.available) return;
    const now = T();
    for (const a of pets.cats) {
      if (a.carried || (a.moodAt && now - a.moodAt < 75) || a.moodPending) continue;
      if (Math.abs(a.x - pl.x) > 7 || Math.abs(a.z - pl.z) > 7 || Math.hypot(a.x - pl.x, a.z - pl.z) > 6.5) continue;
      a.moodPending = true; stats.catAsked++;
      J.ask('pets', `cat_${a.idx}`, describeCat(a), { stroke: { type: 'noul', instructions: 'A stranger reaches down to stroke this cat. Does it accept the stroke?', criteria: { true: 'leans in and lets them', false: 'ducks away and wanders off' } } }, { maxCases: 3, waitMs: 150 })
        .then((r) => { a.moodPending = false; a.moodAt = T(); a.strokeP = r?.stroke?.noul ?? null; });
    }
    for (const a of pets.dogs) {
      if (a.owner === ctx.player || a.pursuitInactive) continue;
      if (a.carried || (a.moodAt && now - a.moodAt < 120) || a.moodPending) continue;
      if (Math.abs(a.x - pl.x) > 15 || Math.abs(a.z - pl.z) > 15 || Math.hypot(a.x - pl.x, a.z - pl.z) > 14) continue;
      a.moodPending = true; stats.dogAsked++;
      J.ask('pets', `dog_${a.idx}`, describeDog(a), { interest: { type: 'score', instructions: 'How interested is this dog in the stranger nearby?', criteria: ['ignores them', 'a glance', 'curious', 'keen, wants to say hello', 'beside itself with excitement'] } }, { maxCases: 3, waitMs: 150 })
        .then((r) => { a.moodPending = false; a.moodAt = T(); a.interest = r?.interest?.score ?? null; J.count('dog interest', a.interest == null ? 'fallback' : 'jev', a.interest == null ? null : a.interest >= 2.5 ? 'comes over' : a.interest < 1.2 ? 'ignores' : 'looks'); });
    }
  };
  // Will the cat take the stroke? Jev's P(yes) if we have it, else the rule. Decline: it stalks off a few metres.
  const pet = pets.pet.bind(pets);
  pets.pet = (a) => {
    if (a.kind !== 'cat' || a.carried) return pet(a);
    const J = jev(), p = a.strokeP;
    const ok = p != null ? Math.random() < p : catRule(a);
    J?.count?.('cat stroke', p != null ? 'jev' : 'fallback', ok ? 'accepts' : 'wanders off');
    a.strokeP = null; a.moodAt = 0; // re-ask next time
    if (ok) { stats.strokes++; a.lastPet = T(); return pet(a); }
    stats.declined++;
    const pl = ctx.player?.position; if (!pl) return;
    const ang = Math.atan2(a.x - pl.x, a.z - pl.z) + (Math.random() - 0.5) * 1.2, d = 3.5 + Math.random() * 2.5;
    a.tx = a.x + Math.sin(ang) * d; a.tz = a.z + Math.cos(ang) * d; a.state = 'walk'; a.run = false; a.sub = 'sit'; a.petT = 0; a.tailTarget = 0.2;
    ctx.ui?.toast?.(`${a.name} is not in the mood.`, { secs: 2.2 });
    ctx.bus.emit('life:pet', { animal: a, kind: 'cat', name: a.name, declined: true, friendship: a.friendship });
  };
  // Dog: does it come over? Returns true (approach), false (ignore), or null (keep the default behaviour).
  pets.dogWants = (a, dp) => {
    if (a.interest == null) return null;
    if (a.interest >= 2.5 && dp < 12 && dp > 1.5 && pets.pSpeed < 2.5) { if (!a.wantLogged) { a.wantLogged = true; stats.dogApproach++; } return true; }
    if (a.interest < 1.2) return false;
    return null;
  };
  pets.moodStats = stats;
  return stats;
}
