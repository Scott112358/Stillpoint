import { villageText } from '../core/village-name.js';
// Life at Flat 3: interactables for the bed, sofa, TV, bookshelf, kitchen, wardrobe, bath
// and Mr Miggles' bowl. Built on player.rest / player.sit / player.eat (all null-checked).
import * as THREE from 'three';
import { outfit } from '../core/describe.js';

const PROGRAMMES = [
  { title: "Gardeners' World", blurb: 'A man in a fleece is very pleased about his compost.' },
  { title: 'The Repair Shop', blurb: "Someone's grandad's clock is ticking again. You are not crying." },
  { title: 'The Great British Bake Off', blurb: 'A sponge has collapsed. Everyone is very kind about it.' },
  { title: 'Countryfile', blurb: 'Sheep, a weather map, and a long look at a dry-stone wall.' },
  { title: 'Antiques Roadshow', blurb: 'The vase is worth a fortune. She will never sell it.' },
  { title: 'Coast', blurb: 'A slow helicopter shot of somewhere a lot like Merrowby.' },
  { title: 'Escape to the Country', blurb: 'A couple from Croydon would like an Aga and a paddock.' },
  { title: 'Pointless', blurb: 'Nobody else knew it was Lesotho. You did.' },
  { title: 'Springwatch', blurb: 'A blue tit nest, live, for forty minutes. It is riveting.' },
  { title: 'Shipping Forecast (the late repeat)', blurb: 'Dogger, Fisher, German Bight. Moderate or good.' },
  { title: 'All Creatures Great and Small', blurb: 'A Yorkshire vet, a difficult calving, a cup of tea after.' },
  { title: 'Bargain Hunt', blurb: 'The red team paid too much for a toast rack.' },
];
const BOOKS = [
  ['Three Men in a Boat', 'You laugh out loud at the bit with the tin of pineapple.'],
  ['The Wind in the Willows', 'Toad is being Toad again. Mole is a good friend.'],
  ['Persuasion', 'Eight and a half years. Some people wait that long for a letter.'],
  ['Cider with Rosie', 'A whole childhood of summers in a valley. You can smell the hay.'],
  ['The Diary of a Nobody', 'Mr Pooter has been wronged by a tradesman. Again.'],
  ['Tide Tables of Merrowby, 1987', 'Strangely soothing. High water, low water, high water.'],
  ['A Field Guide to British Gulls', "There are more kinds than you'd guessed. They are all, frankly, gulls."],
  ['The Remains of the Day', 'A butler, a long drive, and everything left unsaid.'],
  ['Wolf Hall', 'You read a chapter and feel you have been in a meeting with Cromwell.'],
  ['The Hitchhiker\'s Guide to the Galaxy', 'Time is an illusion. Lunchtime doubly so.'],
];
const MEALS = ['beans on toast', 'a cheese omelette', 'sausage and mash', 'a jacket potato with beans', 'cheese on toast', 'a bowl of tomato soup', 'fish finger sandwiches', 'spaghetti hoops on toast'];
const TEAS = ['The kettle rumbles, clicks off. A proper brew, milk in second.', 'Tea, strong enough to stand a spoon in. You drink it at the window.', 'You warm the pot first, like your nan did. It does taste better.'];
const STROKES = ['Mr Miggles leans into your hand and purrs like a small outboard motor.', 'He headbutts your knuckles, then pretends it was an accident.', 'A slow blink. In cat, that is a love letter.', 'He allows exactly four strokes, then bites you gently. Fair.'];

export function makeHomeLife(ctx, W, view, cat) {
  const H = W.house; if (!H) return null;
  const { F, K } = H; const G1 = 2.8;
  const P = (x, y, z) => { const q = F.p(x, y, z); return new THREE.Vector3(q[0], q[1], q[2]); };
  const toast = (t, o = {}) => ctx.ui?.toast?.(t, { secs: 4.5, ...o });
  const pl = () => ctx.player; const paused = () => ctx.time.paused;
  const lvl = () => (pl()?.position ? H.level(pl().position.y) : 0);
  const free = () => { const p = pl(); return p && !p.resting && !p.sitting && !p.carrying && !p.driving && !p.riding; };
  const stats = () => pl()?.stats; const bump = (k, v) => { const s = stats(); if (s && s[k] != null) s[k] = Math.max(0, Math.min(100, s[k] + v)); };
  const state = { tv: false, prog: 0, watchT: 0, progT: 0, larderDay: -1, larder: 0, bookI: 0, cooking: false, busy: false };
  const life = { state, PROGRAMMES, BOOKS };

  async function spend(hours, o = {}) {
    const p = pl(); if (!p || state.busy) return false; state.busy = true;
    try {
      if (p.rest) {
        const completed = await p.rest(hours, { sleep: !!o.sleep, message: o.sleep ? undefined : false });
        if (completed === false) return false;
      }
      else if (paused()) ctx.time.liveWhilePaused(hours * 3600);
      if (o.mood) bump('mood', o.mood); if (o.hunger) bump('hunger', o.hunger); if (o.energy) bump('energy', o.energy);
      if (o.msg) toast(o.msg, { kind: 'good', icon: o.icon });
    } finally { state.busy = false; }
    return true;
  }
  const reg = (id, pos, radius, level, acts, prio = 2, h = 1.2) => ctx.interact.register({
    id: `home_${id}`, kind: 'home', radius, height: h, priority: prio,
    getPosition: (o) => o.copy(typeof pos === 'function' ? pos() : pos),
    actions: (c) => (state.busy || !free() || lvl() !== level || !view.inside ? [] : acts(c)),
  });

  // ── bed ──
  reg('bed', P(-1.5, G1, 2.2), 1.9, 1, () => paused()
    ? [{ key: 'E', label: 'Sleep inside the pause', run: () => spend(8, { sleep: true }) }, { key: 'F', label: 'Lie down in the stillness', run: () => spend(2, { mood: 3, msg: 'You lie on the covers and watch a dust mote that will not fall.' }) }]
    : [{ key: 'E', label: ctx.time.hour > 5 && ctx.time.hour < 19 ? 'Sleep until evening' : 'Sleep until morning', run: () => spend(sleepHours(), { sleep: true }) },
       { key: 'F', label: 'Lie down a while', run: () => spend(2, { mood: 4, msg: 'You lie down for a bit. The traffic outside sounds like the sea.' }) }]);
  function sleepHours() { const h = ctx.time.hour; if (h >= 19) return 24 - h + 7; if (h < 6) return 7 - h; return Math.max(2, 19 - h); }

  // ── sofa ──
  const sofaSeat = (() => {
    const q=F.p(H.sofa.x,0,H.sofa.z);
    // Step out past the corner of the coffee table.
    return { x:q[0], z:q[2], rotY:F.rot+H.sofa.rotY, seatH:.45, home:'sofa', stand:P(.05,0,4.95) };
  })();
  life.sofaSeat = sofaSeat;
  const sit = () => { const p = pl(); if (p?.sit) { p.sit(sofaSeat); return true; } return false; };
  reg('sofa', P(0.6, 0, 4.4), 1.6, 0, () => [
    { key: 'E', label: 'Sit', run: () => { sit(); } },
    { key: 'F', label: paused() ? 'Doze on the sofa (in your own time)' : 'Relax for an hour', run: () => spend(1, { mood: 6, msg: paused() ? 'You doze. Nothing outside moves an inch.' : 'You put your feet up. An hour goes by in a pleasant blur.' }) },
  ]);

  // ── TV ──
  function watch() {
    if (paused()) { const pr = PROGRAMMES[state.prog]; state.tv = true; toast(`${pr.title}, frozen mid-frame. You study it like a painting.`, { kind: 'info' }); sit(); return; }
    state.tv = true; state.prog = (state.prog + 1 + Math.floor(Math.random() * (PROGRAMMES.length - 1))) % PROGRAMMES.length; state.progT = 0; state.watchT = 0;
    sit(); cat?.joinSofa?.();
    announce();
  }
  function announce() { const pr = PROGRAMMES[state.prog]; const msg = `On the telly: ${pr.title}. ${villageText(pr.blurb)}`; if (ctx.ui?.subtitle) ctx.ui.subtitle(msg, 6); else toast(msg, { kind: 'info', icon: '📺' }); }
  reg('tv', P(-2.4, 0, 5.65), 2.0, 0, () => {
    const a = [{ key: 'E', label: paused() ? 'Look at the frozen picture' : 'Watch TV', run: watch }];
    if (state.tv) a.push({ key: 'F', label: 'Turn the TV off', run: () => { state.tv = false; } });
    return a;
  });

  // ── bookshelf ──
  reg('books', P(1.1, 0, 2.2), 1.5, 0, () => [{ key: 'E', label: paused() ? 'Read a book (the clocks will wait)' : 'Read a book', run: async () => {
    const [title, line] = BOOKS[state.bookI % BOOKS.length];
    const read = await spend(1, { mood: 8, msg: `You read a few chapters of ${villageText(title)}. ${line}`, icon: '📖' });
    if (read) state.bookI++;
    return read;
  } }, ...(ctx.ui?.openKeepsakes ? [{key:'F',label:'Possessions & keepsakes',run:()=>ctx.ui.openKeepsakes()}] : []),
    ...(ctx.ui?.openHall&&ctx.town.market?.of('player') ? [{key:'G',label:'Market workshop',run:()=>ctx.ui.openHall(null,'Workshop')}] : [])]);

  // ── kitchen ──
  const larder = () => { const d = ctx.time.day ?? 0; if (state.larderDay !== d) { state.larderDay = d; state.larder = 2; } return state.larder; };
  life.larder = larder;
  function makeTea() {
    if (paused()) ctx.time.liveWhilePaused?.(600);
    bump('energy', 6); bump('mood', 5); bump('hunger', 2);
    toast(paused() ? 'You make tea in the stopped world. The kettle boils for you alone.' : TEAS[Math.floor(Math.random() * TEAS.length)], { kind: 'good', icon: '🫖' });
  }
  async function cook() {
    const inv = pl()?.inventory; let src = null;
    if (larder() > 0) { state.larder--; src = 'larder'; }
    else if (inv) for (const id of ['bread', 'sausage_roll', 'apple', 'banana']) if (inv.has(id)) { inv.remove(id, 1); src = id; break; }
    if (!src) { toast("The cupboard's bare until tomorrow and you've nothing to cook. The corner shop's open till seven.", { kind: 'warn' }); return; }
    const meal = src === 'bread' ? 'cheese on toast' : MEALS[Math.floor(Math.random() * MEALS.length)];
    const ate = await spend(0.5, { hunger: 45, mood: 6, msg: `You make ${meal} and eat it at the little table.`, icon: '🍳' });
    if (ate) ctx.bus.emit('player:eat', { item: { id: 'homecooked', name: meal } });
  }
  function eat() {
    const p = pl(); const list = p?.inventory?.list?.().filter((it) => it.food > 0) || [];
    if (!list.length) { toast(`Nothing to hand. ${larder() > 0 ? 'There\'s food in the cupboard: cook something.' : 'The shops are your best bet.'}`, { kind: 'info' }); return; }
    list.sort((a, b) => b.food - a.food); p.eat(list[0].id);
  }
  reg('kitchen', P(0.0, 0, -3.6), 1.9, 0, () => [
    { key: 'E', label: paused() ? 'Make tea (the kettle boils just for you)' : 'Make tea', run: makeTea },
    { key: 'F', label: larder() > 0 ? `Cook something (${larder()} in the cupboard)` : 'Cook something', run: cook },
    { key: 'G', label: 'Eat', run: eat },
  ]);

  // ── wardrobe ──
  reg('wardrobe', P(2.1, G1, 5.3), 1.5, 1, () => [{ key: 'E', label: 'Change clothes', run: () => {
    if (ctx.ui?.openWardrobe) return ctx.ui.openWardrobe();
    toast(`You try a few things on and settle, as ever, on the ${outfit().replace(/^long /, '')}.`, { kind: 'info', icon: '🧥' });
  } }]);

  // ── bath ──
  reg('bath', P(-2.2, G1, -3.4), 1.7, 1, () => [{ key: 'E', label: paused() ? 'Have a bath in the stillness' : 'Have a bath', run: () => spend(0.75, {
    mood: 12, energy: 4, icon: '🛁', msg: paused() ? 'The water stays exactly as hot as you poured it. It is the best bath of your life.' : 'A long hot bath, the radio on, the window steamed. You emerge a new person, or at least a pinker one.' }) }]);

  // ── Mr Miggles' bowl ──
  const bowl=P(1.9,0,-3.8);
  const atBowl=()=>cat?.st.state==='rest' && cat.spot==='bowl' && cat.position.distanceTo(bowl)<.85;
  reg('bowl', bowl, 1.4, 0, () => [{ key: 'E', label: state.bowl?'Check the bowl':'Feed Mr Miggles', run: () => {
    const inv = pl()?.inventory,care=ctx.animalCare,a=ctx.animals?.get('miggles');
    const food=['catfood','cat_treats'].find(id=>inv?.has?.(id)&&!inv.get?.(id)?.revealing);
    if(paused())return toast('Mr Miggles will have to wait until time starts again.');
    if(state.bowl)return toast('There’s still food in the bowl.');
    if(a&&care?.info(a).fed)return toast('Mr Miggles has eaten recently.');
    if(!food || !inv.remove(food,1))return toast('You need a pouch of cat food or some cat treats.');
    state.bowl=food;
    if(!atBowl())cat?.feed?.();
    toast('You put out '+(food==='catfood'?'a pouch of cat food.':'the cat treats.'), { kind: 'good', icon: '🐈' });
  } }, ...life.stroke('G')], 2, 0.6);

  // ── Mr Miggles himself ──
  life.stroke=key=>{
    const p=pl()?.position;
    if(!cat?.visible || !view.inside || !p || !free() || state.busy || H.level(cat.position.y)!==lvl() ||
      (H.roomAt && H.roomAt(p)!==H.roomAt(cat.position)) ||
      Math.hypot(cat.position.x-p.x,cat.position.z-p.z)>1.6)return [];
    return [{ key, label: paused() ? 'Stroke Mr Miggles (he is mid-blink)' : 'Stroke Mr Miggles', run: () => {
      if(paused())return toast('His fur is warm and perfectly still. A purr, stopped halfway out.');
      const a=ctx.animals?.get('miggles');
      if(a&&ctx.animalCare){
        if(!ctx.animalCare.pet(a,()=>cat.pet?.()))return;
      }else cat.pet?.();
      bump('mood',4);
      toast(STROKES[Math.floor(Math.random() * STROKES.length)], { kind: 'good', icon: '🐈' });
    } }];
  };
  if (cat) ctx.interact.register({
    id: 'home_cat', kind: 'animal', radius: 1.6, height: 0.7, priority: -.5,
    getPosition: (o) => o.copy(cat.position),
    actions: () => life.stroke('E'),
  });

  // ── per-frame: TV watching, programme changes ──
  life.update = (dt) => {
    if(state.bowl && cat && !paused() && !ctx.time.hold) {
      if(atBowl()) {
        const a=ctx.animals?.get('miggles'),id=state.bowl;
        state.bowl=null;
        if(a)ctx.animalCare?.meal(a,id);
        cat.st.fedT=2700;
        if(view.inside){bump('mood',2);toast('Mr Miggles tucks in.',{icon:'🐈'});}
      } else if(cat.st.state==='rest' && !cat.st.hop && cat.st.petT<=0)cat.feed();
    }
    const p = pl(); const watching = state.tv && p?.sitting === sofaSeat;
    if (!state.tv || paused() || ctx.time.hold) return;
    if (watching) {
      state.watchT += dt; state.progT += dt;
      if (state.watchT > 20) { state.watchT = 0; bump('mood', 2); bump('energy', 1); }
      if (state.progT > 50) { state.progT = 0; state.prog = (state.prog + 1) % PROGRAMMES.length; announce(); }
    }
  };
  life.watch = watch; life.makeTea = makeTea; life.cook = cook; life.eat = eat; life.spend = spend;
  return life;
}
