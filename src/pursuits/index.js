import { villageText } from '../core/village-name.js';
// Village life. The UI owns modal holds and the accelerated clock. Keep state free
// of world handles so loading another slot can also clear a previous companion.
import { makeWork, workState } from './work.js';
import { companion } from './companion.js';

const fresh = () => ({ v: 1, work: workState(), dog: null, bike: false, cycling: false, metres: 0, sketches: {}, commissions: 0 });
const subjects = {
  park: ['Mill Pond Park', 'A duck trailing ripples beneath the branches'],
  pier: ['Merrowby Pier', 'Gulls in the wind above the pavilion'],
  promenade: ['The Promenade', 'Salt on the railings and a long stripe of sea'],
};
const clone = o => JSON.parse(JSON.stringify(o));

export function init(ctx) {
  const { player: p, ui, time } = ctx;
  let state = fresh(), busy = false, last = time.worldSeconds;
  let prevX = p.position.x, prevZ = p.position.z;
  const toast = (text, kind = 'good') => ui.toast(text, { kind, secs: 5 });
  const pick = (title, text, options) => ui.showChoice({ title, text, options, cancelable: true });
  const adjust = (key, delta) => { p.stats[key] = Math.max(0, Math.min(100, p.stats[key] + delta)); };
  const placeName = id => villageText(ctx.layout.place(id)?.name) || id;
  const location = id => ctx.world.doorOf(id) || ctx.layout.placePos(id);
  function unavailable() {
    const health = ctx.wellbeing?.status?.(p);
    return p.driving || p.riding || p.resting || p.state === 'down' || p.anchored || ctx.story?.prologueRunning ||
      ctx.justice?.isHeld?.('player') || health?.dead || health?.care;
  }
  function near(id) {
    if (ctx.world.playerIndoors === id) return true;
    const q = location(id);
    return !!q && Math.hypot(p.position.x - q.x, p.position.z - q.z) <= (subjects[id] ? 25 : 4);
  }
  function pin(id) {
    const q = location(id);
    if (q) ui.setWaypoint?.({ x: q.x, z: q.z, id: 'pursuits:' + id, name: placeName(id) });
  }
  function visit(id, close = 24, needed = 0) {
    if (!near(id)) {
      pin(id); toast('Head to ' + placeName(id) + ' and press U there.', 'info'); return false;
    }
    if (state.cycling) { toast('Dismount through U first.', 'info'); return false; }
    if (ctx.econ.inHours(id) === false || ctx.town?.society?.isClosed?.(id) || time.hour + needed > close) {
      const next = ctx.econ.nextOpen?.(id);
      toast(placeName(id) + (time.hour + needed > close ? ' closes too soon. Try tomorrow.' : ' is closed.' + (next ? ' Opens ' + next + '.' : '')), 'warn');
      return false;
    }
    return true;
  }
  function spend(to, cost, reason) {
    if (ctx.econ.pay('player', to, cost, reason) === cost) return true;
    toast('You need £' + cost.toFixed(2) + '. Your wallet holds £' + p.stats.money.toFixed(2) + '.', 'warn');
    return false;
  }
  async function passTime(minutes, reason, id) {
    const original = state;
    const result = await ui.waitUntil(time.worldSeconds + minutes * 60, { reason });
    return !!result?.reached && state === original && !unavailable() && near(id);
  }
  const api = { ctx, toast, pick, spend, near, visit, pin, adjust, passTime, open, get state() { return state; } };
  const dog = companion(api), work = makeWork(api);

  function canRide() {
    return !unavailable() && !p.carrying && !p.sitting && !ctx.world.playerIndoors && p.stats.energy > 5;
  }
  async function bicycle() {
    if (state.cycling) { state.cycling = false; return toast('Bike folded away.'); }
    if (!state.bike) {
      const yes = await pick('Ironworks Gym', 'A folding bike costs £18. Carry it with you, ride outside and use U to fold it away.', [
        { label: near('gym') ? 'Buy a folding bike · £18' : 'Mark the gym on the map', value: true },
      ]);
      if (!yes || !visit('gym') || !spend('gym', 18, 'Folding bicycle')) return;
      state.bike = true;
      return toast('You own a folding bike. Step outside and choose Ride in U.');
    }
    if (!canRide()) return toast('Stand outside with your hands free and enough energy to cycle.', 'warn');
    state.cycling = true;
    toast('Steer with your movement keys. Sprint to pedal harder. U to dismount.');
  }

  async function sketch() {
    for (const k of Object.keys(state.sketches)) {
      if (!p.inventory.has('view_' + k)) delete state.sketches[k];
    }
    const n = Object.keys(state.sketches).length;
    const opts = Object.entries(subjects).map(([id, [label]]) => ({
      value: id, label, hint: state.sketches[id] ? 'In the portfolio' : near(id) ? 'Sketch here · 20 minutes' : 'Mark on map',
    }));
    if (n === 3) opts.unshift({ label: 'Sell the set at the market', hint: 'Three original sketches · £12', value: 'sell' });
    const id = await pick('Sketchbook · ' + n + '/3', 'Capture three village views and sell your portfolio at the Covered Market. Keep your originals by declining the sale.', opts);
    if (!id) return;
    if (id === 'sell') {
      if (!visit('market')) return;
      if (Object.keys(subjects).some(k => !p.inventory.has('view_' + k))) return toast('Bring all three sketches with you.', 'warn');
      if (!ctx.econ.pay('market', 'player', 12, 'Local art')) return toast('The market cannot cover the price today.', 'warn');
      for (const k of Object.keys(subjects)) p.inventory.remove('view_' + k);
      state.sketches = {}; state.commissions++;
      return toast('Your three sketches sold for £12. Sets sold so far · ' + state.commissions);
    }
    if (state.sketches[id]) return toast(state.sketches[id], 'info');
    if (!near(id)) { pin(id); return toast('Visit ' + placeName(id) + ' and open your sketchbook again.', 'info'); }
    if (state.cycling) return toast('Fold your bike away before sketching.', 'info');
    const style = await pick(villageText(subjects[id][0]), 'Choose a medium for this view.', [
      { label: 'Pencil', value: 'Pencil' }, { label: 'Watercolour', value: 'Watercolour' }, { label: 'Ink', value: 'Ink' },
    ]);
    if (!style || !await passTime(20, 'Drawing ' + placeName(id), id)) return;
    const desc = subjects[id][1] + '. ' + style + ' · ' + time.weekday + ', ' + time.clockString() + ' · ' + ctx.world.weather + '.';
    state.sketches[id] = desc;
    p.inventory.add({ id: 'view_' + id, name: 'Sketch of ' + villageText(subjects[id][0]), icon: '✎', desc });
    ctx.bus?.emit('activity:leisure',{topic:'sketching',version:'sketch'});
    adjust('mood', 6); toast('Sketch packed. ' + Object.keys(state.sketches).length + ' of 3 views finished.');
  }

  async function open(section) {
    if (busy || ui.modalOpen || ui.waitBaseScale) return;
    if (time.paused || unavailable()) return toast('Return to the village on foot with time running first.', 'info');
    busy = true;
    try {
      const original = state;
      const v = section || await pick('Work & pastimes', 'Day ' + time.day + ' · ' + time.clockString() + ' · £' + p.stats.money.toFixed(2), [
        { value: 'work', label: 'Work', hint: work.title() + ' · £' + state.work.paid.toFixed(2) + ' earned after tax' },
        { value: 'study', label: 'Education', hint: 'Library classes · ' + state.work.courses.length + ' of 3 certificates' },
        { value: 'dog', label: state.dog ? 'Care for ' + dog.name() : 'Get a dog', hint: state.dog ? 'Feed, water, walk and pet' : 'Harbour Vets · £24' },
        { value: 'bike', label: state.cycling ? 'Dismount' : state.bike ? 'Ride your bike' : 'Buy a bike', hint: state.bike ? Math.round(state.metres) + ' m cycled' : 'Ironworks Gym · £18' },
        { value: 'sketch', label: 'Sketchbook', hint: 'Village views · ' + Object.keys(state.sketches).length + '/3' },
      ]);
      if (state !== original || !v) return;
      const fn = { work: work.menu, study: work.study, office:work.office, dog: dog.menu, bike: bicycle, sketch }[v];
      if (fn) await fn();
    } finally { busy = false; }
  }
  function update(dt) {
    const now = time.worldSeconds, hours = Math.max(0, now - last) / 3600;
    last = now;
    const distance = Math.hypot(p.position.x - prevX, p.position.z - prevZ);
    prevX = p.position.x; prevZ = p.position.z;
    // Count genuine steps only. Loading, travelling by bus and teleporting do not
    // count towards either exercise or cycling distance.
    const metres = distance <= Math.max(0.35, dt * 15) && p.moving && !p.driving && !p.riding ? distance : 0;
    if (state.cycling && !canRide()) state.cycling = false;
    if (state.cycling && metres) {
      const tuned = state.metres < (state.tunedUntil || 0);
      if(!time.paused&&Math.floor((state.metres+metres)/45)>Math.floor(state.metres/45))
        ctx.bus?.emit('activity:leisure',{topic:'exercise',version:'cycling'});
      state.metres += metres; adjust('energy', -metres * (tuned ? 0.0015 : 0.003));
    }
    dog.update(hours, metres);
  }
  function load(data) {
    const saved = data ? clone(data) : {};
    state = { ...fresh(), ...saved, work: { ...workState(), ...saved.work } };
    if (!state.bike || !canRide()) state.cycling = false;
    last = time.worldSeconds; prevX = p.position.x; prevZ = p.position.z;
    if (!dog.restore()) toast('Your dog could not join you in this village.', 'warn');
  }
  return { update, serialize: () => clone(state), load, menu: () => open(), office: () => open('office'), get cycling() { return state.cycling; },
    resumeAfterAbsence() { last = time.worldSeconds; },
    dogWalk() {
      if (state.dog) state.dog.exercise = Math.min(100, state.dog.exercise + 55);
    },
    tuneBike() { if (state.bike) state.tunedUntil = state.metres + 2000; }
  };
}
