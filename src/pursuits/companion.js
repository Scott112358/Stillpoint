const dogs = [
  { name: 'Pip', size: 0.84, tint: 0xd69748, coat: 'Small golden terrier' },
  { name: 'Scout', size: 1.08, tint: 0x51382b, coat: 'Chocolate retriever' },
  { name: 'Fennel', size: 0.93, tint: 0xd5cfb4, coat: 'Cream village crossbreed' },
];
const cap = v => Math.max(0, Math.min(100, v));
const PRICE = 24;

export function companion(api) {
  const { ctx, toast, pick, spend, visit, adjust } = api, pl = ctx.player;
  let animal = null, warned = false;
  const current = () => api.state.dog;
  function restore() {
    const s = current();
    warned = false;
    if (!s) {
      if (animal) animal.hidden = animal.pursuitInactive = true;
      return true;
    }
    const spec = dogs[s.index];
    if (!spec) return false;
    animal ||= ctx.life?.attachDogTo?.(pl, spec);
    if (!animal) return false;
    const p = pl.position;
    Object.assign(animal, {
      name: spec.name, tint: spec.tint, scale: spec.size, friendship: s.bond,
      hidden: false, pursuitInactive: false, x: p.x + 0.9, z: p.z + 0.4, y: p.y,
      ownerPrev: { x: p.x, z: p.z, hx: 0, hz: 1 }, goal: null, speed: 0, petT: 0,
    });
    animal.position?.set(animal.x, animal.y, animal.z);
    return true;
  }
  function update(hours, metres) {
    const s = current(); if (!s || !animal) return;
    const riding = pl.driving || pl.riding;
    animal.hidden = !!riding;
    if (!hours) return;
    s.food = cap(s.food - hours * 4.2);
    s.water = cap(s.water - hours * 5);
    s.exercise = cap(s.exercise - hours * 3);
    const distance = Math.hypot(pl.position.x - animal.x, pl.position.z - animal.z);
    if (!riding && !api.state.cycling && !ctx.world.playerIndoors && distance < 6 && metres > 0) {
      s.exercise = cap(s.exercise + metres * 0.22);
      if(Math.floor((s.walked+metres)/40)>Math.floor(s.walked/40))
        ctx.bus?.emit('activity:leisure',{topic:'exercise',version:'walk',dog:animal});
      s.walked += metres;
    }
    const low = Math.min(s.food, s.water, s.exercise);
    s.bond = cap(s.bond + hours * (low < 10 ? -2 : low > 45 ? 0.55 : 0));
    animal.friendship = s.bond;
    if (low < 20 && !warned) {
      warned = true;
      toast(animal.name + (low === s.food ? ' needs feeding.' : low === s.water ? ' needs water.' : ' needs a walk.') + ' Press U for dog care.', 'warn');
    } else if (low >= 20) warned = false;
  }
  function stroke() {
    const s = current(); if (!s || !animal || animal.hidden || ctx.time.paused) return;
    const care=ctx.animalCare,a=care?.find(animal);
    if(a){
      if(!care.pet(a,()=>ctx.life.pets.pet(animal)))return;
    }else ctx.life.pets.pet(animal);
    if (ctx.time.worldSeconds - s.lastStroke >= 1800) {
      s.bond = cap(s.bond + 4); adjust('mood', 3); s.lastStroke = ctx.time.worldSeconds;
    }
    toast(animal.name + (s.bond > 70 ? ' leans into your hand.' : ' wags their tail.'));
  }
  async function menu() {
    const s = current();
    if (!s) {
      const index = await pick('Harbour Vets', 'A dog costs £24 including three meals. You’ll need to feed, water and walk your dog every day. They follow you on foot.', dogs.map((d, value) => ({
        label: d.name + ' · £24', hint: d.coat, value,
      })));
      if (index == null || !visit('vet')) return;
      if (!animal && (!ctx.life?.attachDogTo || ctx.life.pets.dogSp.used >= ctx.life.pets.dogSp.N)) return toast('No dogs available today.', 'warn');
      if (!spend('vet', PRICE, 'Dog and starter kit')) return;
      api.state.dog = { index, food: 75, water: 75, exercise: 65, meals: 3, bond: 25, walked: 0, lastStroke: -1800 };
      if (!restore()) {
        ctx.econ.pay('vet', 'player', PRICE, 'Dog purchase refund');
        api.state.dog = null;
        return toast('No dogs available today. The vet has refunded you.', 'warn');
      }
      return toast(animal.name + ' trots after you. Press U to look after your dog.');
    }
    const v = await pick(dogs[s.index].name + ' · bond ' + Math.round(s.bond) + '%',
      'Food ' + Math.round(s.food) + '% · water ' + Math.round(s.water) + '% · exercise ' + Math.round(s.exercise) + '%. Walked ' + Math.floor(s.walked) + ' m together.', [
        { label: 'Feed a meal', hint: s.meals + ' meals left', value: 'feed' },
        { label: 'Refill water bowl', value: 'water' },
        { label: 'Give a fuss', value: 'pet' },
        { label: 'Buy five meals · £4', hint: 'Harbour Vets or Patel’s Corner Shop', value: 'food' },
        { label: 'Plan a walk', hint: 'Head to Mill Pond Park together', value: 'walk' },
      ]);
    if (v === 'walk') { api.pin('park'); return toast('Walk to the park together. Every metre on foot counts.'); }
    if (v === 'food') {
      const place = api.near('cornershop') ? 'cornershop' : 'vet';
      if (visit(place) && spend(place, 4, 'Dog food')) { s.meals += 5; toast('Five meals packed.'); }
      return;
    }
    if (!v) return;
    if (!animal || animal.hidden || Math.hypot(animal.x - pl.position.x, animal.z - pl.position.z) > 4) return toast('Let your dog catch up first.');
    if (v === 'pet') return stroke();
    if (v === 'feed') {
      const care=ctx.animalCare,a=care?.find(animal);
      if(a&&!care.reachable(a,2.1))return toast('Let your dog catch up first.');
      if (!s.meals) return toast('Buy more meals at the vet or corner shop.', 'warn');
      if (s.food >= 90) return toast(animal.name + ' is still full.');
      s.meals--; s.food = cap(s.food + 60);
      if(a)care.meal(a,'dog food',true);
      toast('A clean bowl and a wagging tail.');
    }
    if (v === 'water') { s.water = 100; toast('The bowl is full of fresh water.'); }
  }
  ctx.interact?.register({
    id: 'pursuits:dog', kind: 'animal', priority: 0, radius: 2.1, height: 0.9,
    getPosition: o => o.set(animal?.x ?? -999, animal?.y ?? 0, animal?.z ?? -999),
    actions: () => !current() || !animal || animal.hidden || ctx.time.paused ? [] : [
      { key: 'E', label: 'Pet ' + animal.name, run: stroke },
      { key: 'F', label: 'Dog care', run: () => api.open('dog') },
    ],
  });
  return { menu, restore, update, name: () => current() ? dogs[current().index].name : 'Get a dog' };
}
