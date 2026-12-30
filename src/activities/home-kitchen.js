// Flat 3 kitchen: cook at the hob (pan + sizzle + progress), make tea (kettle steam that freezes mid-curl),
// eat, wash up at the sink. Replaces world/homelife.js's 'home_kitchen' prompt (same id), reusing its larder.
// Heat and water belong to the world: the pan only cooks and the kettle only boils on world time (simDt).
// Stop time mid-fry and the spits of fat hang over the pan; the bar waits for you to press play.
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const MEALS = [['beans on toast', 'beans'], ['a cheese omelette', 'eggs'], ['sausage and mash', 'sausages'], ['a jacket potato with beans', 'beans'], ['cheese on toast', 'toast'], ['fried eggs on toast', 'eggs'], ['fish finger sandwiches', 'fish'], ['spaghetti hoops on toast', 'beans']];
const BAG = [['mackerel', 'pan-fried mackerel, crisp skin, a squeeze of lemon', 'fish', 58, 14], ['bread', 'cheese on toast, bubbling at the edges', 'toast', 40, 6], ['sausage_roll', 'a sausage roll, warmed through (it counts)', 'sausages', 30, 4], ['apple', 'stewed apple with a crumble top', 'beans', 24, 8], ['banana', 'banana fritters, slightly heroic', 'eggs', 24, 7]];

export function installKitchen(A) {
  const { ctx, run, fx, snd, spots } = A, h = spots.home, S = A.state;
  const life = () => ctx.world?.home?.life;
  if (!h.hob) return;
  ctx.interact.unregister?.('home_kitchen');
  const inv = () => ctx.player?.inventory;

  function ingredients() {
    const I = inv();
    if (I?.has?.('mackerel')) return { take: () => I.remove('mackerel', 1), ...row(BAG[0]) };
    const lar = life()?.larder?.() ?? 0;
    if (lar > 0) { const [meal, food] = pick(MEALS); return { take: () => {
      if (!life()?.larder?.()) return false;
      life().state.larder--;
      return true;
    }, meal, food, hunger: 45, mood: 7, larder: true }; }
    for (const r of BAG.slice(1)) if (I?.has?.(r[0])) return { take: () => I.remove(r[0], 1), ...row(r) };
    return null;
  }
  const row = (r) => ({ meal: r[1], food: r[2], hunger: r[3], mood: r[4] });

  function cook() {
    const ing = ingredients();
    if (!ing) return A.say("The cupboard's bare until tomorrow and there's nothing in your bag to cook. The corner shop is open till late.", 4, 'warn');
    if (ctx.time.paused) return coldSupper(ing);
    run.start({ id: 'cook', spot: { ...h.cookAt, face: 'up' }, pose: 'reach', dur: null, bar: `Cooking ${ing.meal.replace(/^(a|an) /, '').split(',')[0]}`,
      hint: 'Move to stop · it only cooks while time runs',
      onStart(s) { s.data.k = 0; S.pan = ing.food; A.say(`You put the pan on. ${ing.larder ? 'Something from the cupboard' : 'From your bag'}: ${ing.meal}.`, 3); },
      tick(dt, s) {
        const sd = ctx.time.simDt; s.data.k = Math.min(1, s.data.k + sd / 9);
        if (Math.random() < sd * 14) fx.emit({ kind: 'puff', opt: { r: 1 }, x: h.hob.x + (Math.random() - 0.5) * 0.35, y: h.hob.y + 0.1, z: h.hob.z + (Math.random() - 0.5) * 0.2, vx: (Math.random() - 0.5) * 1.6, vy: 1.6 + Math.random(), vz: (Math.random() - 0.3) * 0.8, g: 7, life: 0.7, tag: 'sizzle', bias: 0.5 });
        if (Math.random() < sd * (2 + s.data.k * 4)) fx.emit({ kind: 'puff', opt: { r: 2 + (Math.random() * 2 | 0) }, x: h.hob.x + (Math.random() - 0.5) * 0.3, y: h.hob.y + 0.25, z: h.hob.z, vx: (Math.random() - 0.5) * 0.25, vy: 0.5, life: 2.6, fade: 1.2, tag: 'steam', bias: 0.5 });
        if (ctx.time.paused && !s.data.told) { s.data.told = 1; A.say('The gas flame stands like a blue glass crown. Fat hangs over the pan in little gold beads. Nothing cooks in a stopped world.', 5); }
        if (s.data.k >= 1) run.stop('done');
      },
      onEnd(s, why) {
        S.pan = null;
        if (why !== 'done' && (!(s.data.k > 0.6) || why === 'load')) return A.say('You turn the hob off and set the ingredients aside.', 2.5);
        if (!ing.take()) return A.say('There’s nothing left to serve.', 2.5);
        if (why !== 'done') return eatMeal({ ...ing, hunger: Math.round(ing.hunger * 0.7), meal: `${ing.meal}, slightly underdone` });
        eatMeal(ing);
      } });
  }
  function eatMeal(ing) {
    A.bump('hunger', ing.hunger); A.bump('mood', ing.mood); A.bump('energy', 4);
    ctx.audio?.play?.('eat'); A.say(`You eat ${ing.meal} at the little table.${S.freshUntil > ctx.time.worldSeconds ? ' Clean, fed, warm: this is about as good as it gets.' : ''}`, 4.5, 'good', '🍳');
    ctx.bus.emit('player:eat', { item: { id: 'homecooked', name: ing.meal, food: ing.hunger } }); ctx.bus.emit('activity:cooked', { meal: ing.meal });
  }
  function coldSupper(ing) {
    run.start({ id: 'supper', spot: { ...h.cookAt, face: 'up' }, pose: 'reach', dur: 3, bar: 'A cold supper',
      onEnd(s, why) { if (why !== 'done' || !ing.take()) return;
        const food=Math.round(ing.hunger * 0.6);
        if (ctx.time.paused) ctx.time.liveWhilePaused(900);
        A.bump('hunger', food); A.bump('mood', 2); ctx.bus.emit('player:eat', { item: { id: 'homecooked', name: 'cold supper', food } });
        A.say("Nothing heats in the stillness: the hob's flame is a blue glass crown you could snap off. You eat it cold, standing up, the way you'd never let anyone see.", 5, 'info', '🥪'); } });
  }

  // ── tea ──
  function tea() {
    if (ctx.time.paused) {
      if (S.kettle === 'waiting') return A.say('The kettle is on. It is waiting for the world, like everything else.', 3);
      S.kettle = 'waiting'; snd.click();
      return A.say("You flick the kettle on. The little light comes on and stays exactly as it is. It won't boil until the world does.", 4.5);
    }
    const hot = S.kettle === 'hot' && ctx.time.worldSeconds - S.kettleAt < 1800;
    run.start({ id: 'tea', spot: { ...h.teaAt, face: 'up' }, pose: 'reach', dur: null, bar: hot ? 'Pouring' : 'Waiting for the kettle',
      onStart(s) { s.data.k = hot ? 1 : 0; s.data.phase = hot ? 1 : 0; if (!hot) { snd.click(); } },
      tick(dt, s) {
        const sd = ctx.time.simDt;
        if (s.data.phase === 0) {
          s.data.k = Math.min(1, s.data.k + sd / 4.2);
          if (Math.random() < sd * (1 + s.data.k * 7)) kettleSteam(s.data.k);
          if (ctx.time.paused && !s.data.told) { s.data.told = 1; A.say('The kettle stops halfway to the boil. Its steam hangs over it in a curl you could hook a finger through.', 4.5); }
          if (s.data.k >= 1) { s.data.phase = 1; s.data.t1 = s.t; snd.click(); snd.pour(); S.kettle = 'hot'; S.kettleAt = ctx.time.worldSeconds; }
        } else if (s.data.phase === 1 && s.t - (s.data.t1 ?? 0) > 1.2) { s.data.phase = 2; s.data.t2 = s.t; s.pose = 'sip'; run.place({ ...h.teaAt, face: 'down' }); }
        else if (s.data.phase === 2) { if (Math.random() < dt * 1.5) fx.emit({ kind: 'puff', opt: { r: 1 }, x: ctx.player.position.x + 0.15, y: ctx.player.position.y + 1.5, z: ctx.player.position.z + 0.05, vy: 0.4, life: 1.4, fade: 0.8, alpha: 0.6, clock: 'sim', bias: 0.1 }); if (s.t - s.data.t2 > 3.2) run.stop('done'); }
      },
      onEnd(s, why) { if (why !== 'done' && s.data.phase < 2) return A.say('You leave the kettle to it.', 2);
        A.bump('energy', 7); A.bump('mood', 6); A.bump('hunger', 2); snd.sip();
        ctx.bus.emit('player:eat', { item: { id: 'tea', name: 'Tea' } });
        A.say(pick(['A proper brew, milk in second. You drink it at the window.', 'Tea, strong enough to stand a spoon in.', 'You warm the pot first, like your nan did. It does taste better.']), 3.5, 'good', '🫖'); } });
  }
  function kettleSteam(k = 1) { fx.emit({ kind: 'puff', opt: { r: 1 + Math.round(k * 2) + (Math.random() < 0.3 ? 1 : 0) }, x: h.kettle.x + 0.05, y: h.kettle.y + 0.28, z: h.kettle.z + 0.05, vx: -0.15 + Math.random() * 0.3, vy: 0.45 + k * 0.4, life: 2.4, fade: 1.2, tag: 'steam', bias: 0.5, tick: (p, d) => { p.vx += Math.sin(p.age * 3 + p.x0 * 9) * 0.6 * d; } }); }
  // a kettle switched on inside the pause boils by itself once the world runs again
  A.onUpdate((dt) => {
    if (S.kettle !== 'waiting' || ctx.time.paused || ctx.time.hold) return;
    S.kettleT = (S.kettleT || 0) + ctx.time.simDt; if (Math.random() < ctx.time.simDt * 6) kettleSteam(Math.min(1, S.kettleT / 3));
    if (S.kettleT > 3.5) { S.kettle = 'hot'; S.kettleAt = ctx.time.worldSeconds; S.kettleT = 0; snd.click(); A.say(A.atHome() ? 'The kettle clicks off. It has been waiting a long time, from its point of view no time at all.' : 'Somewhere across town, in Flat 3, a kettle clicks off.', 4); }
  });

  // ── eat / wash up ──
  function eat() { if (life()?.eat) return life().eat(); const p = ctx.player, list = p?.inventory?.list?.().filter((it) => it.food > 0) || []; if (list.length) p.eat(list.sort((a, b) => b.food - a.food)[0].id); }
  function washUp() {
    run.start({ id: 'washup', spot: { ...h.sinkAt, face: 'up' }, pose: 'reach', dur: 5, bar: 'Washing up',
      tick: (dt) => { if (Math.random() < dt * 5) fx.emit({ kind: 'puff', opt: { r: 1 }, x: h.sink.x + (Math.random() - 0.5) * 0.5, y: h.sink.y + 0.05, z: h.sink.z, vy: 0.5 + Math.random() * 0.4, life: 1.2, clock: 'reach', reach: 0.6, bias: 0.5 }); },
      onEnd: (s, why) => { if (why !== 'done') return; A.bump('mood', 3); A.say(ctx.time.paused ? 'You wash up in a stopped world. The bubbles you make rise a hand high and stop, a little froth of planets over the sink.' : pick(['There is a mug that has been "soaking" since Tuesday. Not any more.', 'Washing up, the radio on. There are worse ways to spend ten minutes.', 'You find a teaspoon you were sure had been stolen.']), 4, 'good', '🧽'); } });
  }

  const gate = () => A.homeFree(0);
  A.reg({ id: 'home_kitchen', pos: h.cookAt, radius: 1.6, height: 1.3, priority: 2, when: gate, acts: () => {
    const lar = life()?.larder?.() ?? 0, P = ctx.time.paused;
    return [
      { key: 'E', label: P ? 'Make a cold supper' : lar > 0 ? `Cook something (${lar} in the cupboard)` : inv()?.has?.('mackerel') ? 'Cook your mackerel' : 'Cook something', run: cook },
      { key: 'F', label: P ? (S.kettle === 'waiting' ? 'The kettle is waiting' : 'Switch the kettle on') : S.kettle === 'hot' ? 'Pour a tea (the kettle\'s hot)' : 'Make tea', run: tea },
      { key: 'G', label: 'Eat', run: eat },
    ];
  } });
  A.reg({ id: 'home_sink', pos: h.sinkAt, radius: 1.2, height: 1.2, priority: 2, when: gate, acts: () => [
    { key: 'E', label: 'Wash up', run: washUp },
    { key: 'F', label: 'Glass of water', run: () => { A.bump('energy', 2); ctx.bus.emit('player:eat', { item: { id: 'water', name: 'Tap water' } }); if (!ctx.time.paused) snd.pour(); A.say(ctx.time.paused ? 'The tap gives you the water that was already in the pipe, and not a drop more.' : 'Tap water, cold from the back of the pipe.', 2.5, 'good', '💧'); } },
  ] });
  // pixel: the pan on the hob while cooking (its frame runs on sim time, so the sizzle freezes in the pause)
  fx.prop({ kind: 'pan', x: h.hob.x, y: h.hob.y + 0.02, z: h.hob.z, bias: 0.45, get opt() { return { food: S.pan || 'eggs' }; }, frame: (real, sim) => Math.floor(sim * 7) % 2, when: () => !!S.pan });
  return { cook, tea, eat, washUp };
}
