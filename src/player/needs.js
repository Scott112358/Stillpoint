import { villageText } from '../core/village-name.js';
// Inventory + needs (energy, hunger, mood, money). Needs run on LIVED time.
import { toggleUmbrella } from './umbrella.js';
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export const ITEMS = {
  eggs: {id:'eggs',name:'Boiled farm eggs',icon:'🥚',food:15,mood:1,desc:'Two eggs from the farm shop.'},
  honey: {id:'honey',name:'Jar of honey',icon:'🍯',food:9,mood:3,desc:'A spoonful of summer.'},
  jam: {id:'jam',name:'Fruit preserve',icon:'🫙',food:12,mood:4,desc:'A small pot of orchard fruit and honey.'},
  cheese: {id:'cheese',name:'Farmhouse cheese',icon:'🧀',food:22,mood:3,desc:'A wedge from the farm shop.'},
  groceries: {id:'groceries',name:'Vegetable box',icon:'🥕',food:24,mood:2,desc:'Fresh vegetables from West Lane.'},
  formula:  { id:'formula',name:'Infant formula',icon:'🍼',desc:'Send a tin to a family from the family register in Observer mode.' },
  nappies:  { id:'nappies',name:'Pack of nappies',icon:'🧺',desc:'Give these to a family from the family register in Observer mode.' },
  keys:     { id: 'keys', name: 'Flat keys', icon: '🔑', desc: 'Cold brass. Number 3, Alma Terrace. Yours, for now.' },
  bbq: { id: 'bbq', name: 'Barbecue box', icon: '🍢', desc: 'Smoky skewers, rolls and a tub of slaw from the grill. Ready for a picnic.', food: 56, mood: 6 },
  sandwich: { id: 'sandwich', name: 'Cheese & pickle sandwich', icon: '🥪', desc: 'Wrapped in greaseproof paper. Slightly squashed.', food: 38, mood: 3 },
  apple:    { id: 'apple', name: 'Apple', icon: '🍎', desc: 'Crisp, a little too cold.', food: 14, mood: 1 },
  pastry:   { id: 'pastry', name: 'Custard pastry', icon: '🥐', desc: 'Still faintly warm. It will not stay that way.', food: 22, mood: 6 },
  tea:      { id: 'tea', name: 'Takeaway tea', icon: '🍵', desc: 'Strong, milky, scalding.', food: 6, energy: 8, mood: 5 },
  milk:     { id: 'milk', name: 'Milk', icon: '🥛', desc: 'A carton of milk.', food: 8, energy: 3, mood: 1 },
  bread:    { id: 'bread', name: 'Loaf of bread', icon: '🍞', desc: 'Still warm from Rise Bakery. The ducks will know.', food: 16, mood: 2 },
  phone:    { id: 'phone', name: 'Phone', icon: '📱', desc: 'Two bars. Nobody is texting you. The screen shows the time and, below it, a smaller number that you try not to read.' },
  // shop stock (round 2: world/core shops)
  coffee:       { id: 'coffee', name: 'Flat white', icon: '☕', desc: 'Kettle & Crumb do a leaf in the foam. It is a slightly wonky leaf.', food: 4, energy: 12, mood: 4 },
  cake:         { id: 'cake', name: 'Slice of Victoria sponge', icon: '🍰', desc: 'Jam, cream, a dusting of sugar. Structurally optimistic.', food: 20, mood: 9 },
  scone:        { id: 'scone', name: 'Fruit scone', icon: '🧁', desc: 'Jam first or cream first. Choose carefully, people are watching.', food: 18, mood: 5 },
  sausage_roll: { id: 'sausage_roll', name: 'Sausage roll', icon: '🥐', desc: 'Flaky, hot, and shedding pastry down your coat already.', food: 26, mood: 4 },
  crisps:       { id: 'crisps', name: 'Packet of crisps', icon: '🥔', desc: 'Salt and vinegar. The bag is mostly air, as is tradition.', food: 8, mood: 3 },
  chocolate:    { id: 'chocolate', name: 'Chocolate bar', icon: '🍫', desc: 'Smaller than it used to be. Everyone says so.', food: 10, energy: 4, mood: 6 },
  newspaper:    { id: 'newspaper', get name() { return villageText('Merrowby Gazette'); }, icon: '📰', desc: 'Front page: PIER LIGHTS TO STAY ON ALL WINTER. Page 7: a gull has stolen a whole pasty, with photographs.' },
  catfood:      { id: 'catfood', name: 'Cat food pouch', icon: '🐟', desc: "Salmon in jelly. For Mr Miggles, not you. Feed him at his bowl at home." },
  cat_treats:   { id: 'cat_treats', name: 'Cat treats', icon: '🐾', desc: 'Crunchy, fish-shaped. Mr Miggles can hear this bag from two streets away.' },
  pint:         { id: 'pint', name: 'Pint of bitter', icon: '🍺', desc: 'Brown, cloudy, local. Tastes faintly of the sea.', food: 4, mood: 8, energy: -2,
    use(ctx, p) { const it = p.inventory.get('pint'); const s = p.stats; s.mood = Math.min(100, s.mood + 8); s.hunger = Math.min(100, s.hunger + 4); s.energy = Math.max(0, s.energy - 2); p.inventory.remove('pint', 1); ctx.ui?.toast?.('You drink the pint. The edges of things go pleasantly soft.', { kind: 'good', icon: '🍺', secs: 3 }); ctx.bus.emit('player:eat', { item: it }); } },
  water:        { id: 'water', name: 'Bottle of water', icon: '💧', desc: 'Cold. The label shows a mountain. It was bottled in Swindon.', food: 1, energy: 3, mood: 1,
    use(ctx, p) { const it = p.inventory.get('water'); const s = p.stats; s.energy = Math.min(100, s.energy + 3); p.inventory.remove('water', 1); ctx.ui?.toast?.('You drink the water. Virtuous.', { kind: 'good', icon: '💧', secs: 2.5 }); ctx.bus.emit('player:eat', { item: it }); } },
  protein_bar:  { id: 'protein_bar', name: 'Protein bar', icon: '🍫', desc: 'Tastes of cardboard that has heard of peanuts.', food: 16, energy: 6, mood: 1 },
  pie:          { id: 'pie', name: 'Steak & ale pie', icon: '🥧', desc: 'With chips and a jug of gravy the size of a small boat.', food: 55, mood: 8 },
  ploughmans:   { id: 'ploughmans', name: "Ploughman's lunch", icon: '🧀', desc: 'Cheddar, pickle, a crusty roll and an apple that looks surprised to be there.', food: 42, mood: 6 },
  fish_chips:   { id: 'fish_chips', name: 'Cod & chips', icon: '🐟', desc: 'Wrapped in paper, salt and vinegar, eaten on the sea wall while a gull watches.', food: 60, mood: 10 },
  chips:        { id: 'chips', name: 'Bag of chips', icon: '🍟', desc: 'Hot, soft, vinegary. The best kind of chips: seaside ones.', food: 32, mood: 7 },
  mushy_peas:   { id: 'mushy_peas', name: 'Mushy peas', icon: '🫛', desc: 'An alarming green. Delicious.', food: 14, mood: 3 },
  banana:       { id: 'banana', name: 'Banana', icon: '🍌', desc: 'Exactly ripe, for about the next hour.', food: 16, energy: 4, mood: 1 },
  strawberries: { id: 'strawberries', name: 'Punnet of strawberries', icon: '🍓', desc: 'English, sweet, the smell of June.', food: 14, mood: 6 },
  pear:         { id: 'pear', name: 'Pear', icon: '🍐', desc: 'Hard as a rock, then perfect, then gone. This one is perfect.', food: 13, mood: 2 },
};

export function createInventory(ctx, api) {
  const bus = ctx.bus;
  const items = new Map();
  const inv = {
    add(item, n) {
      const base = typeof item === 'string' ? ITEMS[item] : item; if (!base) return false;
      const qty = n ?? base.qty ?? 1; const cur = items.get(base.id);
      if (cur && base.stack !== false) cur.qty += qty; else items.set(base.id, { ...base, qty });
      bus.emit('inventory:add', { item: items.get(base.id), qty }); bus.emit('inventory:change', {});
      return true;
    },
    remove(id, n = 1) {
      const cur = items.get(id); if (!cur) return false;
      cur.qty -= n; if (cur.qty <= 0) items.delete(id);
      bus.emit('inventory:remove', { id, qty: n }); bus.emit('inventory:change', {}); return true;
    },
    has: (id, n = 1) => (items.get(id)?.qty ?? 0) >= n,
    count: (id) => items.get(id)?.qty ?? 0,
    get: (id) => items.get(id) || null,
    list: () => [...items.values()],
    use(id) {
      const it = items.get(id); if (!it) return false;
      if (id === 'umbrella') return toggleUmbrella(ctx, it);
      if (ctx.wellbeing && (id === 'plasters' || id === 'paracetamol')) return ctx.wellbeing.medicine(id);
      if (it.use) { try { it.use(ctx, api); } catch (e) { console.warn(e); } return true; }
      if (it.wear && api.wearItem) { const r = api.wearItem(id); if (!r?.ok && r?.msg) ctx.ui?.toast?.(r.msg, { kind: 'warn', secs: 3 }); return !!r?.ok; } // clothes: put it on (player/appearance.js)
      if (it.food != null || it.energy != null) return api.eat(id);
      ctx.ui?.toast?.(it.desc ? `${it.name}. ${it.desc}` : it.name, { kind: 'info', secs: 4 });
      return true;
    },
    serialize: () => [...items.values()].map(({ use, ...rest }) => rest),
    load(list) {
      items.clear();
      let bottles = 0;
      for (const it of list || []) {
        // Only unambiguous water gifts made by the old dialogue code.
        if (/^gift_/.test(it.id) && /^(?:a |some )?(?:bottle of |bottled )?water[.!]?$/i.test(it.name?.trim())) {
          bottles += it.qty || 1;
          continue;
        }
        items.set(it.id, { ...(ITEMS[it.id] || {}), ...it, qty: it.qty ?? 1 });
      }
      if (bottles) {
        const old = items.get('water');
        items.set('water', { ...ITEMS.water,qty:bottles+(old?.qty || 0) });
      }
      bus.emit('inventory:change', {});
    },
  };
  return inv;
}

export function createNeeds(ctx, api) {
  const stats = { energy: 82, hunger: 68, mood: 64, money: 42.5 };
  const flags = { lowE: false, lowH: false, zeroE: false };
  let resting = false;
  const n = {
    stats,
    setResting(v) { resting = v; },
    // gameSeconds of LIVED time elapsed this frame
    tick(livedSeconds, sitting) {
      if (resting || livedSeconds <= 0 || ctx.observer?.rate>1) return;
      const h = livedSeconds / 3600;
      stats.energy = clamp(stats.energy - h * (sitting ? -2.2 : 4.8), 0, 100);
      stats.hunger = clamp(stats.hunger - h * 6.2, 0, 100);
      const target = 34 + stats.energy * 0.32 + stats.hunger * 0.28 + (sitting ? 6 : 0);
      stats.mood = clamp(stats.mood + (target - stats.mood) * Math.min(1, h * 0.25), 0, 100);
      const say = (t, kind = 'warn') => ctx.ui?.toast?.(t, { kind, secs: 4.5 });
      if (stats.hunger < 22 && !flags.lowH) { flags.lowH = true; say('Your stomach files a polite complaint.'); }
      if (stats.hunger > 35) flags.lowH = false;
      if (stats.energy < 18 && !flags.lowE) { flags.lowE = true; say('You are running on fumes. A bench would do.'); }
      if (stats.energy > 30) flags.lowE = false;
      if (stats.energy <= 0.2 && !flags.zeroE) { flags.zeroE = true; api.collapse?.(); }
      if (stats.energy > 15) flags.zeroE = false;
    },
    // Lived time that passes in one jump (a night in the stillness, eleven years in the library): the needs move as they
    // would have, but never to a collapse (you ate and dozed somewhere in those years). Sleep restores instead.
    jump(sec, sleep = false) {
      const h = sec / 3600;
      stats.energy = clamp(sleep ? stats.energy + h * 13 : Math.min(stats.energy, Math.max(8, stats.energy - h * 4.8)), 0, 100);
      stats.hunger = clamp(Math.min(stats.hunger, Math.max(8, stats.hunger - h * (sleep ? 3.2 : 6.2))), 0, 100);
      stats.mood = clamp(stats.mood + (sleep ? 3 : 0) * Math.min(h, 10), 0, 100);
    },
    // speed multiplier from fatigue and hunger
    get speedMul() {
      const w = ctx.wellbeing?.status(api);
      return (stats.energy < 12 ? 0.8 : 1) * (stats.hunger < 5 ? 0.9 : 1) *
        (w?.water < 15 ? 0.84 : 1) * (w?.health < 45 ? 0.75 : 1);
    },
    serialize: () => ({ ...stats }),
    load(s) { if (s) Object.assign(stats, s); },
  };
  return n;
}
