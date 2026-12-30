// Population: households in the terraced streets (families, single parents, couples, retirees, singles,
// flatshares, three generations under one roof), grandparents living a few doors away, and the people
// who keep the town's services running. Every spec carries `kin` (ids of partner, children, parents,
// grandparents, grandchildren, siblings, flatmates) and a rota offset so shift workers stagger their days.
// Every household gets a home of its own: the terraces (layout.RESIDENCES) first, then the flats over the shops
// (layout.FLATS). When both are full the town stops growing (no two unrelated households ever share a door);
// a grandparent couple with nowhere of their own moves in with family (a three-generation household).
import { pickJob, JOBS } from './jobs.js';
import { SURNAMES } from './persona.js';

// Jobs that must exist so places visibly function, most essential first (small towns fill the head of the list).
// Keys missing from jobs.js are skipped (the staffing round adds fryer / newsagent / vetnurse there).
const MUST_T1 = [
  // 1. one at every desk, so every place in town can open (hospital, police and the bus round the clock first)
  'nurse', 'nurse', 'doctor', 'nurseNight', 'police', 'policeLate', 'policeNight', 'teacher', 'teacher', 'headteacher', 'busdriver', 'busdriverLate',
  'barista', 'cafeowner', 'baker', 'bakeshop', 'landlord', 'barstaff', 'shopkeeper', 'shopassist', 'fryer', 'newsagent', 'banker', 'banker',
  'smmanager', 'smcashier', 'smlate', 'librarian', 'vicar', 'firefighter', 'firefighterNight', 'trader', 'vet', 'vetnurse', 'gymdesk', 'trainer',
  'clerk', 'fashmanager', 'outfitter', 'hospicemgr', 'lifeboatmgr', 'hospicevol', 'lifeboatvol', 'icecream', 'nurse', 'nurseNight', 'registrar', 'hca'];
const MUST_REST = [
  // 2. cover for the one-person counters' rest days, then depth
  'fryer', 'newsagent', 'shopassist', 'fashassist', 'outfitassist', 'smcashier', 'firefighter', 'firefighterNight', 'police', 'busdriver', 'busdriverLate',
  'teacher', 'barista', 'barstaff', 'station', 'postie', 'builder', 'cleaner', 'fisher', 'office', 'office', 'office', 'trader', 'nurse',
  // 3. a bigger town
  'police', 'policeLate', 'policeNight', 'builder', 'office', 'librarian', 'fisher', 'baker', 'nurseNight', 'banker'];
export const MUST = () => [...MUST_T1, ...MUST_REST].filter((k) => JOBS[k]);
const JOBLESS = 0.04; // share of working-age adults out of work (lives/services.js hires from them)

// Append new households after the original census. Regenerating that census
// with a higher count can change the last family and invalidate old saves.
export function fillVacancies(specs,L) {
  const free=L.FLATS.filter(h=>!specs.some(n=>n.home===h.id));
  for(const [jobKey,target,age,sex] of [['station',1,38,'f'],['office',1,27,'m'],['office',2,46,'f']]) {
    if(!free.length || specs.filter(n=>n.jobKey===jobKey).length>=target)continue;
    specs.push({id:'local_'+jobKey+'_'+target,role:'townsfolk',home:free.shift().id,age,sex,jobKey,rotaOff:target-1,
      kin:{partner:null,children:[],parents:[],grandparents:[],grandchildren:[],siblings:[],flatmates:[]}});
  }
}
// Headcounts include Nell. Only ordinary households participate in the
// generations register and close the ledger at £8,000 per available place.
export const VILLAGE_SIZES = [84, 100, 120, 150];
export const DEFAULT_SIZE = 150;
export function villageSize(value) {
  const n=Number(value);
  return VILLAGE_SIZES.includes(n) ? n : DEFAULT_SIZE;
}

export function foundVillage(rng, L, total, story = true) {
  if (total === 84) {
    // Preserve the original sequence, including the three named job vacancies.
    const specs = populate(rng, 80, L, false, true);
    fillVacancies(specs,L);
    const sizes = new Map();
    for (const n of specs) sizes.set(n.home, (sizes.get(n.home) || 0) + 1);
    if (specs.length === total - Number(story) && Math.max(...sizes.values()) <= 5) return specs;
  }
  return populate(rng, total - Number(story), L, true);
}

export function populate(rng, count, L, planned = false, retry = false) {
  const homes = rng.shuffle([...L.RESIDENCES]); const flats = [...(L.FLATS || [])];
  const used = new Set(), specs = [], rotaN = {}; let mustI = null;
  const large = planned && count >= 149;
  const roles = MUST();
  let tier1 = MUST_T1.filter((k) => JOBS[k]).length;
  if (planned) {
    // Include the station and office in the requested total, before relief shifts.
    for (const k of ['station','office','office']) {
      const i = roles.indexOf(k,tier1);
      if (i >= 0) { roles.splice(i,1); roles.splice(tier1++,0,k); }
    }
  }
  if (large) {
    // Four shifts a week per worker. Three day nurses need six people,
    // two on nights or each fire watch need four, late checkout needs two.
    // Protect these rotas and all bus and police shifts before adding depth.
    const watches = ['nurse','nurseNight','firefighter','firefighterNight','smlate',
      'busdriver','busdriverLate','police','policeLate','policeNight'];
    const relief = roles.splice(tier1);
    roles.push(...relief.filter(k=>watches.includes(k)),
      'nurse','nurse','nurseNight','firefighter','firefighter','firefighterNight','firefighterNight','smlate');
    tier1 = roles.length;
    roles.push(...relief.filter(k=>!watches.includes(k)));
    // Spread any remaining workers across relief jobs without duplicating owners.
    roles.push('station','hca','registrar','doctor','teacher','bakeshop','fashassist','outfitassist',
      'cleaner','postie','vetnurse','freelance','trainer','clerk','gymdesk','smcashier','barista','barstaff');
  }
  const must = roles.map((k,i)=>({k,i}));
  // Leave two doors free for a move or a growing family. A new household
  // fits at most four in a share, or five in a family with children.
  const doors = () => homes.length + flats.length - used.size - 2;
  const priority = () => must.filter(m=>m.i<tier1);
  const free = () => homes.some((h) => !used.has(h.id)) || flats.some((h) => !used.has(h.id));
  // the nearest free terrace (or the first in the shuffled list), else a flat; null when the town is full
  const takeHome = (near) => {
    let best = null, bd = Infinity;
    for (const list of [homes, flats]) {
      for (const h of list) { if (used.has(h.id)) continue; if (!near) { best = h; break; } const d = Math.hypot(h.x - near.x, h.z - near.z); if (d < bd) { bd = d; best = h; } }
      if (best) break;
    }
    if (best) used.add(best.id);
    return best;
  };
  const adultJob = (age, sex, opts = {}) => {
    if (age >= 66) { // charity-shop volunteers are often retired: a part day a few times a week
      const v = age <= 80 ? must.findIndex((m) => JOBS[m.k].volunteer) : -1;
      if (v < 0) return 'retired'; const m = must.splice(v, 1)[0]; mustI = m.i; return m.k;
    }
    for (let i = 0; i < must.length; i++) {
      const j = JOBS[must[i].k]; if (j.volunteer) continue; // the charity shops' volunteers are mostly retired (below)
      if (age >= j.ages[0] && age <= j.ages[1] && (!j.sex || j.sex === sex)) { const m = must.splice(i, 1)[0]; mustI = m.i; return m.k; }
    }
    if (opts.carer && rng() < 0.55) return 'parent';
    if (large) return age <= 22 ? 'student' : age >= 30 ? 'carer' : 'jobless';
    let k = pickJob(rng, age); if (k === 'parent' && !opts.carer) k = rng() < 0.5 ? 'carer' : 'jobless';
    return k;
  };
  // Households are sized against what's left before anyone is created, so this never runs out mid-household.
  const person = (home, surname, age, sex, forceJob, opts = {}) => {
    sex = sex || (rng() < 0.5 ? 'f' : 'm'); mustI = null;
    const jobKey = forceJob || (age <= 10 ? 'child' : age <= 16 ? 'pupil' : age <= 18 && rng() < 0.7 ? 'student' : adultJob(age, sex, opts));
    const c = (rotaN[jobKey] = (rotaN[jobKey] ?? -1) + 1);
    const s = { id: `npc_${specs.length}`, age, sex, jobKey, home: home.id, surname, role: 'townsfolk', rotaOff: (c * 3) % 7,
      kin: { partner: null, children: [], parents: [], grandparents: [], grandchildren: [], siblings: [], flatmates: [] } };
    if (mustI != null) s.mustI = mustI; specs.push(s); return s;
  };
  const couple = (a, b) => { if (a && b) { a.kin.partner = b.id; b.kin.partner = a.id; } };
  const parentOf = (ps, kids) => { for (const k of kids) for (const p of ps) if (p && k) { k.kin.parents.push(p.id); p.kin.children.push(k.id); } for (const a of kids) for (const b of kids) if (a && b && a !== b) a.kin.siblings.push(b.id); };
  const kidsFor = (home, sur, youngest, n) => { const out = []; for (let k = 0; k < n; k++) out.push(person(home, sur, rng.int(5, Math.min(16, youngest - 20)))); return out; };
  const grandparentsFor = (fam, parentSpec, kids) => {
    // a retired couple or widow(er) a few doors away (or under the same roof)
    if (!parentSpec || specs.length + 2 > count) return;
    const together = rng() < 0.18;
    const same = together || (planned && count-specs.length-1 > (doors()-1)*4);
    // Reserve room for both grandparents before creating either one.
    if (planned && same && specs.filter(n=>n.home===parentSpec.home).length>3) return;
    const home = same ? { id: parentSpec.home } : (takeHome(fam) || { id: parentSpec.home }); // nowhere free: they move in with family
    const ga = Math.min(88, parentSpec.age + rng.int(24, 32)); const gp = [];
    const sur = rng() < 0.5 ? parentSpec.surname : rng.pick(SURNAMES);
    gp.push(person(home, sur, ga, 'f', ga >= 66 ? 'retired' : null));
    if (rng() < 0.55) { const gb = Math.min(89, ga + rng.int(-3, 4)); gp.push(person(home, sur, gb, 'm', gb >= 66 ? 'retired' : null)); }
    if (gp.length === 2) couple(gp[0], gp[1]);
    for (const g of gp) { g.kin.children.push(parentSpec.id); parentSpec.kin.parents.push(g.id); for (const k of kids) { g.kin.grandchildren.push(k.id); k.kin.grandparents.push(g.id); } }
  };
  while (specs.length < count) {
    if (!free()) { if (!retry) console.warn(`[npc] Merrowby is full: ${specs.length} townsfolk in ${used.size} homes (asked for ${count})`); break; }
    const left = count - specs.length;
    let roll = rng();
    const minimum = planned ? Math.max(1,left-4*(doors()-1)) : 1;
    const needed = planned ? priority().length : 0;
    const cover = needed > 0 && left < needed + 7;
    if (cover) roll = 1;
    else if (planned) {
      // Bias towards families and shared flats as the supply of doors tightens.
      if (roll>=0.3 && roll<0.9 && (minimum>2 || left>doors()*2.8 && rng()<0.6))
        roll = rng()<0.55 ? 0.2 : 1;
      if (minimum>1 && roll>=0.58 && roll<0.9) roll=1;
    }
    if (roll < 0.3 && left >= 3) { // two-parent family
      const home = takeHome(); const sur = rng.pick(SURNAMES);
      const a = rng.int(28, 48); const nk = Math.min(left - 2, Math.max(minimum-2,rng.int(1, 3)));
      const m = person(home, sur, a, 'f', null, { carer: true }); const d = person(home, rng() < 0.85 ? sur : rng.pick(SURNAMES), a + rng.int(-3, 5), 'm', null, { carer: m.jobKey !== 'parent' });
      couple(m, d); const kids = kidsFor(home, sur, a, nk); parentOf([m, d], kids);
      if (rng() < 0.5) grandparentsFor(home, rng() < 0.5 ? m : d, kids);
    } else if (roll < 0.38 && left >= 2) { // single parent
      const home = takeHome(); const sur = rng.pick(SURNAMES); const a = rng.int(26, 50);
      const p = person(home, sur, a, rng() < 0.8 ? 'f' : 'm'); const kids = kidsFor(home, sur, a, Math.min(left - 1, rng.int(1, 2))); parentOf([p], kids);
      if (rng() < 0.65) grandparentsFor(home, p, kids);
    } else if (roll < 0.5 && left >= 2) { // working-age couple
      const home = takeHome(); const sur = rng.pick(SURNAMES); const a = rng.int(23, 64);
      couple(person(home, sur, a, 'f'), person(home, sur, a + rng.int(-4, 4), 'm'));
    } else if (roll < 0.58 && left >= 2) { // retired couple
      const home = takeHome(); const sur = rng.pick(SURNAMES); const a = rng.int(66, 86);
      couple(person(home, sur, a, 'f', 'retired'), person(home, sur, Math.min(89, a + rng.int(-4, 4)), 'm', 'retired'));
    } else if (roll < 0.7) { // older person living alone
      person(takeHome(), rng.pick(SURNAMES), rng.int(66, 89), null, 'retired');
    } else if (roll < 0.9) { // single adult
      person(takeHome(), rng.pick(SURNAMES), rng.int(20, 62));
    } else if (left >= 2 || cover) { // flatshare or final essential worker
      const home = takeHome(); const n = Math.min(left, Math.max(minimum,rng.int(2, 3))); const fl = [];
      for (let k = 0; k < n; k++) {
        if (cover && must[0]?.i<tier1) {
          const role=must.shift(), job=JOBS[role.k];
          const worker=person(home,rng.pick(SURNAMES),rng.int(Math.max(19,job.ages[0]),Math.min(60,job.ages[1])),job.sex,role.k);
          worker.mustI=role.i;
          fl.push(worker);
        } else fl.push(person(home, rng.pick(SURNAMES), rng.int(19, 31)));
      }
      for (const a of fl) for (const b of fl) if (a !== b) a.kin.flatmates.push(b.id);
    } else person(takeHome(), rng.pick(SURNAMES), rng.int(20, 60));
  }
  // volunteer slots nobody retired took on the way: the youngest-old retirees first, else someone between jobs
  for (const m of must.filter((x) => JOBS[x.k].volunteer)) {
    const p = specs.filter((q) => q.jobKey === 'retired' && q.age <= 80).sort((a, b) => a.age - b.age)[0] || specs.find((q) => q.jobKey === 'jobless' && q.age >= 17);
    if (p) { p.jobKey = m.k; must.splice(must.indexOf(m), 1); }
  }
  // a few people between jobs (never someone holding a place's only desk): the least essential jobs go first
  const adults = specs.filter((p) => p.age >= 19 && p.age < 66 && !['parent', 'carer', 'student'].includes(p.jobKey));
  const want = Math.max(2, Math.round(adults.length * JOBLESS)) - adults.filter((p) => p.jobKey === 'jobless').length;
  const spare = adults.filter((p) => p.jobKey !== 'jobless' && JOBS[p.jobKey]?.shift && !JOBS[p.jobKey].volunteer && !(p.mustI < tier1)).sort((a, b) => (b.mustI ?? 1e9) - (a.mustI ?? 1e9) || (a.id < b.id ? 1 : -1));
  for (const p of spare.slice(0, Math.max(0, want))) p.jobKey = 'jobless';
  for (const p of specs) delete p.mustI;
  // nobody's kin points at someone who doesn't exist
  const ids = new Set(specs.map((s) => s.id));
  for (const s of specs) { const k = s.kin; if (k.partner && !ids.has(k.partner)) k.partner = null; for (const key of ['children', 'parents', 'grandparents', 'grandchildren', 'siblings', 'flatmates']) k[key] = k[key].filter((id) => ids.has(id)); }
  return specs;
}
