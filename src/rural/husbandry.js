import { DAY } from '../town/util.js';
import { adult } from '../town/circles.js';
import { recipes } from './recipes.js';

const animals = { pasture:'Sheep and cattle', coop:'Hens', dairy:'Dairy cows', sheep:'Sheep' };
const farming = new Set(['farm','allotments','greenhouse','apiary','wheat','vegetables','orchard', ...Object.keys(animals)]);
const produce = new Set(['wool','milk','dairy_milk','eggs','sheep_wool']);
export const feeding = id => id.endsWith('_feed');

// One ration covers the whole holding for a day. Anchor the calculation to
// the last visit so a time skip costs exactly as much as ordinary play.
export function livestock(R, site) {
  const type = R.type(site);
  if (!Object.hasOwn(animals, type)) return null;
  const P = R.s.production, now = R.U.now(), record = P.herds?.[site];
  const missed = Math.max(0, (now - (record?.at ?? now)) / DAY - 1);
  return {
    animals:animals[type], welfare:Math.max(0, (record?.health ?? 100) - Math.floor(missed * 32)),
    due:!(P.ready[site]?.[type+'_feed'] > now),
    lastFed:record?.lastFed ?? null, carer:record?.carer ?? null,
  };
}

export function checkHerd(R, site, type) {
  if (!Object.hasOwn(animals, type)) return;
  const herds = R.s.production.herds ??= {};
  herds[site] ??= { at:R.U.now(), health:100 };
}

export function needsCare(R, site, id) {
  return produce.has(id) && livestock(R, site).welfare <= 25;
}

export function farmSkill(R, id) {
  return R.s.production.farmers?.[id] ?? null;
}

// Sites have a single shift slot. A handover connects successive shifts,
// including the next morning, with no extra paid or simulated worker.
function teacher(R, site, n) {
  const previous = R.s.production.handover?.[site];
  if (!previous || previous.id === n.id || R.U.now() - previous.at > DAY * 1.25) return;
  const senior = R.U.npc(previous.id);
  if (!adult(senior) || senior.age - n.age < 15) return;
  const skill = farmSkill(R, senior.id)?.skill || 0;
  if (skill < 3 || skill <= (farmSkill(R,n.id)?.skill || 0)) return;
  const family = n.kin?.parents?.includes(senior.id) || n.kin?.grandparents?.includes(senior.id)
    || senior.kin?.children?.includes(n.id) || senior.kin?.grandchildren?.includes(n.id);
  if (family || R.U.aff?.(n.id, senior.id) >= 12) return senior;
}

export function farmFit(R, site, n) {
  if (!farming.has(R.type(site)) || !adult(n)) return 0;
  if (teacher(R, site, n)) return 5;
  const f = farmSkill(R, n.id);
  return f ? Math.min(3, f.skill / 4 + Number(f.site === site)) : 0;
}

function practise(R, site, id) {
  const n = R.U.npc?.(id);
  if (!adult(n)) return;
  const P = R.s.production, mentor = teacher(R, site, n);
  const farmers = P.farmers ??= {};
  const f = farmers[id] ??= { skill:0, shifts:0, mentor:null, lessons:0 };
  f.site = site;
  f.shifts++;
  f.skill = Math.min(12, f.skill + (mentor ? 2 : 1));
  (P.handover ??= {})[site] = { id, at:R.U.now() };
  if (!mentor) return;
  f.mentor = mentor.id;
  f.lessons++;
  R.U.bond?.(id, mentor.id, 1);
  const text = n.name+' learnt from '+mentor.name+'’s handover at '+(R.name?.(site) || site)+'.';
  R.note?.(text,site,id,'local',mentor.id);
  R.U.remember?.(mentor.id,text,{kind:'project',about:[id]});
}

// Called only once all inputs and output slots are secured. Feed is spent
// on care even when the store already has enough milk, eggs or fleece.
export function farmWork(R, site, id, actor, origins) {
  const job = recipes[id], type = job.type;
  if (!farming.has(type)) return job.outputs;
  checkHerd(R,site,type);
  const skill = farmSkill(R,actor)?.skill || 0;
  practise(R,site,actor);
  if (!feeding(id) && !produce.has(id)) return job.outputs;
  const record = R.s.production.herds[site], {welfare} = livestock(R,site);
  if (feeding(id)) {
    record.health = Math.min(100, welfare + 40 + skill * 2);
    record.at = record.lastFed = R.U.now();
    record.carer = actor;
    record.source = [...origins].join(' + ').slice(0,150);
    return job.outputs;
  }
  if (record.source) origins.add(record.source);
  const [[item, count]] = Object.entries(job.outputs);
  return { [item]:Math.max(1,Math.floor(count * welfare / 100)) };
}
