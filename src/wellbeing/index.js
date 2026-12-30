import { hashString } from '../core/rng.js';
import { createAppearance } from './appearance.js';
import { createClinic } from './clinic.js';
import { householdMedicine } from './household-medicine.js';

const H = 3600;
const clamp = (x, a = 0, b = 100) => Math.max(a, Math.min(b, x));
const drinks = { water: 49, tea: 26, coffee: 22, milk: 30, pint: 8 };
const distance = (a, b) => Math.hypot(a.position.x - b.position.x, a.position.z - b.position.z);

export function init(ctx) {
  const p = ctx.player, people = ctx.npcs.list, records = new Map();
  const now = () => ctx.time.worldSeconds, lived = () => ctx.time.livedSeconds;
  const who = x => !x || x === 'player' || x === p ? p : typeof x === 'string' ? ctx.npcs.get(x) : x;
  const key = n => n === p ? 'player' : n.id;
  const notify = text => ctx.ui?.toast?.(text, { secs: 4.5, icon: '🏥' });
  let last = lived(), lastCheck = now(), lastCrash = -Infinity;
  function get(n) {
    const id = key(n);
    if (!records.has(id)) {
      const base = n === p ? 72 : n.age < 17 ? Math.round(9 + n.age * 3.1) : 58 + hashString(id) % 31;
      records.set(id, { base, weight: base, health: 100, water: 82, cleanliness: 90, nutrition: 68,
        injury: 0, deaths: 0, dead: false, ill: null, case: null });
    }
    return records.get(id);
  }
  const appearance=createAppearance(ctx,get);
  const hospital = createClinic(ctx, get, notify);
  const medicineAtHome = householdMedicine(ctx, get);
  function status(x) {
    const n = who(x); if (!n) return null;
    const r = get(n), L = n === p ? null : n.life;
    return { health: r.dead ? 0 : Math.round(L ? 100 * L.health : r.health),
      water: Math.round(r.water), cleanliness: Math.round(r.cleanliness), nutrition: Math.round(r.nutrition),
      weight: +r.weight.toFixed(1), dead: r.dead, deaths: r.deaths, smelly: !r.dead && r.cleanliness < 21,
      condition: r.dead ? 'Dead' : L?.ill?.label || r.ill?.label || ((L?.injury || r.injury) > 0.02 ? r.reason || 'Injured' :
        r.water < 12 ? 'Dehydrated' : r.nutrition < 15 ? 'Undernourished' : r.cleanliness < 21 ? 'Needs a wash' : 'Well'),
      care: r.case?.phase || L?.hospital?.phase || (L?.hospital ? 'On the ward' :
        L?.collapsed?.job ? 'In the ambulance' : L?.collapsed ? 'Awaiting ambulance' : '') };
  }
  function death(n, r, reason) {
    if (r.dead) return;
    r.dead = true; r.deaths++; r.case = null;
    if (n === p) {
      r.back = lived() + 120;
      p.lockControls?.('wellbeing');
      notify('You died. Time will bring you back at St Agnes.');
    } else {
      r.back = now() + 12 * H;
      ctx.lives.mortality(n, true);
    }
    ctx.bus.emit('wellbeing:death', { npc: key(n), reason, at: now() });
  }
  function revive(n, r) {
    Object.assign(r, { health: 58, water: 72, cleanliness: 92, nutrition: 56, injury: 0, ill: null, dead: false });
    if (n === p) {
      p.unlockControls?.('wellbeing');
      const d = ctx.layout.place('hospital').entrance;
      p.teleport(d.x, d.z);
      Object.assign(p.stats, { energy: 55, mood: 32, hunger: 58 });
      notify('You’re back at St Agnes. You’re still recovering.');
    } else ctx.lives.mortality(n, false);
    ctx.bus.emit('wellbeing:return', { npc: key(n), at: now() });
  }
  function injure(x, severity, reason = 'Injured') {
    const n = who(x);
    if (!n || (n !== p && !n.life) || !Number.isFinite(severity) || severity <= 0) return false;
    const r = get(n), damage = Math.min(1, severity);
    if (r.dead) return false;
    r.reason = String(reason);
    appearance.mark(n,damage,r.reason);
    if (n === p) {
      delete r.referral;
      r.injury = clamp(r.injury + damage, 0, 1); r.health = clamp(r.health - 100 * damage);
      if (!r.health) death(n, r, reason);
      else if (r.health < 35 || damage >= 0.6) hospital.emergency(r, reason);
      else notify(reason + ' · Visit St Agnes or use first aid.');
    } else {
      const L = n.life;
      L.injury = clamp((L.injury || 0) + damage, 0, 1); L.health = Math.max(0, L.health - damage);
      if (!L.health) death(n, r, reason);
      else if (damage >= 0.6 || L.health < 0.3) ctx.lives.crisis(n, 'injury');
      else if (damage >= 0.25 && !L.hospital && !n.override) {
        ctx.lives.divert(n.id, { kind: 'visit', place: 'hospital', reason: 'a&e', until: Math.min(24, ctx.time.hour + 3) });
      }
    }
    return true;
  }
  function aid(x) {
    const n = who(x); if (!n) return false;
    const r = get(n), target = n === p ? r : n.life;
    if (r.dead || !target?.injury || now() < r.aidUntil) return false;
    target.injury = Math.max(0, target.injury - 0.12);
    const max = n === p ? 100 : 1;
    target.health = Math.min(max, target.health + 0.08 * max);
    r.aidUntil = now() + H; return true;
  }
  function eat(r, amount) {
    const excess = Math.max(0, r.nutrition + amount - 100);
    r.nutrition = clamp(r.nutrition + amount);
    r.weight = Math.min(r.base * 1.6, r.weight + excess * 0.003);
  }
  function meal(n,fill,drink) {
    const r=get(n);
    eat(r,fill*100);
    if(drink)r.water=clamp(r.water+32);
  }
  function metabolise(r, hours, active, asleep=false) {
    r.water = clamp(r.water - hours * (active ? 5.8 : 3.7));
    r.cleanliness = clamp(r.cleanliness - hours * (active ? 2.2 : 1.3));
    r.nutrition = clamp(r.nutrition - hours * (asleep ? 2 : active ? 5 : 4.2));
    if (r.nutrition < 15) r.weight = Math.max(r.base * 0.65, r.weight - hours * 0.023);
    else if (r.nutrition < 78) r.weight += (r.base - r.weight) * hours * 0.001;
    const imbalance = Math.max(0, Math.abs(r.weight / r.base - 1) - 0.12);
    return (r.water < 5 ? 5 : 0) + (r.nutrition < 5 ? 3 : 0) + (r.cleanliness < 15 ? 1.2 : 0) + imbalance * 8;
  }
  // Called once per resident's LIVES tick, after actual meals and ward care.
  function npcTick(n, dtH) {
    const r = get(n), L = n.life;
    if (r.dead || !dtH) return;
    const act = L.status?.indoor?.activity;
    const asleep=act==='sleep' || /^asleep/.test(L.status?.activity||'');
    ctx.econ?.laundryTick?.(n,dtH,asleep);
    appearance.resident(n,asleep);
    if (act === 'shower' || act === 'bath') r.cleanliness = 100;
    if (L.hospital) {
      hospital.ward(n);
      r.cleanliness = Math.max(r.cleanliness, 82); r.water = 85; r.nutrition = 65;
    } else if (!asleep && !L.collapsed && (L.status?.home || L.status?.onShift || L.status?.place==='school' || n.inside && n.at===L.status?.place)) {
      // Drink from the tap when thirsty. A purchased or packed drink has
      // already been counted, even when an eating animation lasts many ticks.
      if (r.water < 52) r.water = Math.min(100, r.water + 38);
    }
    if (r.medicineBag || L.ill) medicineAtHome(n,r,asleep);
    if (!asleep && !L.collapsed && !n.inside && r.water<35 && ctx.trade?.consume?.(n,'water')) r.water=Math.min(100,r.water+38);
    if(!asleep && !L.hospital && !L.collapsed && r.nutrition<24 && ctx.trade?.contents){
      const snack=ctx.trade.contents(n).find(it=>['apple','sandwich','chocolate','crisps','pastry','banana'].includes(it.id));
      if(snack && ctx.trade.consume(n,snack.id)){
        const fill=snack.id==='sandwich' ? .3 : .16;
        meal(n,fill,false); n.needs.hunger=Math.max(0,n.needs.hunger-fill);
      }
    }
    const cost = metabolise(r, dtH, n.speed > 1.8, asleep);
    L.health = clamp(L.health - cost * dtH / 100, 0, 1);
    if (!L.health) death(n, r, L.ill?.label || r.reason || 'Poor health');
    else if (L.health < 0.2 && !L.hospital && !L.collapsed) ctx.lives.crisis(n, 'illness');
  }
  function encounters(r) {
    const seen = people.filter(n => n.life && !n.life.dead && !n.hidden && !n.override && !n.carried);
    for (const n of seen) {
      if (distance(n, p) < 2 && n.life.ill && !r.ill && now() > (r.immune || 0) &&
          ['flu', 'winterbug', 'cold'].includes(n.life.ill.kind) && now() > n.life.ill.t0 &&
          hashString(n.id + ':' + Math.floor(now() / 120)) % 16 === 0) {
        r.ill = { label: n.life.ill.label, until: now() + 36 * H }; notify('You’ve caught ' + r.ill.label + '.');
      }
    }
    for (const subject of [p, ...seen]) {
      const b = get(subject);
      if (b.dead || b.cleanliness >= 21 || now() < b.remark) continue;
      const witness = seen.find(n => n !== subject && !n.speaking && !n.chatWith && distance(n, subject) < 2.8 &&
        !ctx.world?.blocked?.((n.position.x + subject.position.x) / 2, (n.position.z + subject.position.z) / 2, 0.1));
      if (!witness) continue;
      b.remark = now() + 3 * H;
      witness.say?.('Blimey, what’s that smell?', 3);
      witness.remember?.('Noticed a strong smell near ' + (subject === p ? 'the stranger' : subject.first) + '.', { about: key(subject), priority: 'low' });
      witness.needs.stress = Math.min(1, witness.needs.stress + 0.025);
      if (subject === p) witness.relationshipWithPlayer = Math.max(-100, witness.relationshipWithPlayer - 1);
    }
  }
  function update() {
    if (ctx.time.hold) return;
    appearance.update();
    // Fast observation can cover years while player controls are locked.
    // Consume the clock delta now so returning to play never bills it as missed meals.
    const r = get(p), h = ctx.observer?.rate>1 ? 0 : clamp((lived() - last) / H, 0, 12); last = lived();
    if (r.dead) { if (last >= r.back && p.state !== 'down') revive(p, r); }
    else {
      p.laundry?.tick(p.resting?0:h,p.state==='run'||ctx.pursuits?.cycling);
      const water = r.water, clean = r.cleanliness;
      const cost = metabolise(r, h, p.state === 'run', !!p.sleeping);
      if (r.ill && now() >= r.ill.until) { r.ill = null; r.immune = now() + 7 * 24 * H; }
      const sick = r.ill ? (r.ill.relief && now() < r.medUntil ? 0.25 : 0.95) : 0;
      r.injury = Math.max(0, r.injury - 0.009 * h);
      const recovery = cost || sick ? 0 : (p.resting ? 2 : 0.8);
      r.health = clamp(r.health + (recovery - cost - sick) * h, 0, Math.max(r.health, 100 - 65 * r.injury));
      if (water >= 23 && r.water < 23) notify('You’re thirsty. Drink from the kitchen tap or use bottled water.');
      if (clean >= 21 && r.cleanliness < 21) notify('You need a shower. People are starting to notice.');
      if (r.health <= 0) death(p, r, 'Poor health');
      else hospital.update(r);
    }
    if (now() - lastCheck >= 120) {
      lastCheck = now();
      for (const n of people) if (n.life?.dead && now() >= get(n).back) revive(n, get(n));
      if (!r.dead) encounters(r);
    }
  }
  ctx.bus.on('player:eat', ({ item }) => {
    if (!item) return;
    const r = get(p); r.water = clamp(r.water + (drinks[item.id] || 0));
    eat(r, item.food ?? ({ homecooked: 42, doughnut: 16, icecream: 12 }[item.id] || 0));
  });
  ctx.bus.on('activity:shower', () => { get(p).cleanliness = 100; });
  ctx.bus.on('player:hit', e => injure(p, clamp((e.vehicle?.speed || 6) / 18, 0.15, 0.85), 'Hit by traffic'));
  ctx.bus.on('player:crash', e => {
    if (e.impact < 4 || lived() - lastCrash < 60) return;
    lastCrash = lived(); injure(p, Math.min(0.9, e.impact / 23), 'Crash injuries');
  });
  function load(d) {
    records.clear(); last = lived(); lastCheck = now(); lastCrash = -Infinity;
    for (const [id, record] of d?.records || []) records.set(id, structuredClone(record));
    appearance.load();
    for (const n of people) if (n.life && (n.life.dead || get(n).dead)) ctx.lives.mortality(n, get(n).dead, true);
    if (get(p).dead) p.lockControls?.('wellbeing'); else p.unlockControls?.('wellbeing');
  }
  ctx.bus.on('game:loaded',()=>{
    // Dispatch restores the physical ride first. Old saves carry only the
    // patient's record and still need an ambulance from the saved position.
    const r=get(p),c=r.case;
    if (r.dead || !['Awaiting ambulance','In the ambulance'].includes(c?.phase)) return;
    const job=ctx.phones?.dispatch?.()?.jobs?.find(j=>j.id===c.job&&j.service==='ambulance');
    if (job && c.phase==='Awaiting ambulance') return;
    if (job?.patient==='player' && p.riding?.vehicle===job.v) return;
    if (job && ['queued','turnout','enroute'].includes(job.stage)) {
      c.phase='Awaiting ambulance';c.until=now()+3*3600;return;
    }
    r.case=null;
    hospital.emergency(r,'Injury');
  });
  return { update, appearance, status, meal, theatre:hospital.theatre, injure, aid, npcTick, clinic: hospital.clinic, medicine: hospital.medicine,
    resumeAfterAbsence() { last = lived(); lastCheck = now(); },
    assistedWash(n) { const r = get(n); if (!r.dead) r.cleanliness = 100; },
    load, serialize: () => ({ v: 1, records: structuredClone([...records]) }) };
}
