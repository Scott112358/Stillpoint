import { season } from '../pixel/village-life.js';
import { treeReason, tendTree, regrow } from './forestry.js';
import { DAY } from '../town/util.js';
import { recipes, goods, jobAt } from './recipes.js';
import { checkHerd, farmWork, feeding, needsCare } from './husbandry.js';
import { siteId, select, expire, put, stock, hasRoom } from './batches.js';
export { recipes, goods } from './recipes.js';
export { stock, put, take, transfer, canPut, canTransfer } from './batches.js';

export function productionState() {
  return { batches:{}, equipment:{}, fields:{}, ready:{}, waste:{} };
}

const fieldTypes = new Set(['farm','allotments','greenhouse','wheat','vegetables','orchard']);
const outside = new Set(['farm','allotments','woodland','marina','apiary','pasture','wheat','vegetables','orchard','forestry','boathouse','sheep']);
const byType = {};
for (const [id, job] of Object.entries(recipes)) (byType[job.type] ??= []).push(id);
const sowing = id => id === 'sow' || id.endsWith('_sow');
const harvesting = id => id === 'harvest' || id.endsWith('_harvest');
const initial = id => id === 'farm' || id === 'allotments' ? 1 : 0;
const weather = R => R.ctx.world?.weatherState?.kind || R.U.weather();

export function phase(R, site) {
  const id = siteId(site), growth = R.s.production.fields[id]?.growth ?? initial(id);
  return growth >= 1 ? 3 : growth >= .35 ? 2 : growth > 0 ? 1 : 0;
}

export function condition(R, site) {
  return R.s.production.equipment[siteId(site)] ?? 100;
}

// One crop takes about a game day in summer. Winter slows outdoor growth;
// a greenhouse protects its beds. Integrate across season boundaries on time skips.
function grow(R, site, type) {
  const now = R.U.now(), P = R.s.production;
  const field = P.fields[site] ??= { growth:initial(site), at:now, ripe:now };
  if (!field.growth || now <= field.at) return;
  const covered = type === 'greenhouse', sky = weather(R);
  const moisture = sky === 'storm' ? .35 : sky === 'rain' ? 1.25 : 1;
  while (field.at < now && field.growth < 1) {
    const day = Math.floor(field.at / DAY) + 1, end = Math.min(now, day * DAY);
    const speed = covered ? 1.35 : [1, .8, .3, 1.1][season(day)] * moisture;
    const finish = field.at + (1 - field.growth) * DAY / speed;
    if (finish <= end) { field.growth = 1; field.ripe = finish; }
    else field.growth += (end - field.at) * speed / DAY;
    field.at = end;
  }
  field.at = now;
  if (field.growth >= 1 && now - field.ripe >= 2 * DAY) {
    field.growth = 0;
    const job = recipes[byType[type].find(harvesting)];
    const lost = Object.values(job.outputs).reduce((a,b) => a+b, 0);
    P.waste[site] = (P.waste[site] || 0) + lost;
    R.note?.('Overripe crop lost. Replant with fresh seed.', site, null);
    R.ctx.bus?.emit('rural:lost',{site,point:R.location?.(site)});
  }
}

export function tickProduction(R) {
  expire(R);
  for (const site of R.sites()) {
    const id = siteId(site), type = R.type(id);
    if (fieldTypes.has(type)) grow(R, id, type);
    if (type==='forestry') regrow(R,id);
    checkHerd(R, id, type);
  }
}

export function reason(R, site, recipeId) {
  site = siteId(site);
  const type = R.type(site), job = jobAt(type,recipeId), repair = recipeId === 'repair';
  if (!Object.hasOwn(byType, type) || type === '*' || !job || (!repair && job.type !== type)) return 'Wrong workplace';
  if(type==='forestry'){
    const blocked=treeReason(R,site,recipeId);
    if(blocked)return blocked;
  }
  const wear = condition(R, site);
  if (repair && wear > 25) return 'Equipment still in good order';
  if (!repair && !feeding(recipeId) && wear <= 0) return 'Equipment stopped. Fit a tool kit';
  if (sowing(recipeId) && phase(R, site)) return 'Already planted';
  if (harvesting(recipeId) && phase(R, site) !== 3) return 'No ripe crop';
  if (outside.has(type) && recipeId !== 'candles') {
    const sky = weather(R);
    if (sky === 'storm' || R.ctx.world?.weatherState?.storm > .5) return 'Unsafe in a storm';
    if ((type === 'marina'||type==='boathouse') && sky === 'fog') return 'Poor visibility at sea';
    if (['honey','wool','sheep_wool'].includes(recipeId) && sky === 'rain') return 'Wait for dry weather';
    if (recipeId === 'honey' && season(R.U.day()) === 2) return 'Leave winter stores for the bees';
  }
  const wait = R.s.production.ready[site]?.[recipeId] - R.U.now();
  if (wait > 0) return 'Ready in ' + Math.ceil(wait/60) + ' min';
  if (needsCare(R, site, recipeId)) return 'Feed and tend the animals first';
  for (const [item, qty] of Object.entries(job.inputs)) {
    if (stock(R, site, item) < qty) return 'Need ' + qty + ' × ' + goods[item].label;
  }
  return hasRoom(R, site, job.inputs, Object.keys(job.outputs).length) ? null : 'Store full';
}

export function options(R, site) {
  const choices = byType[R.type(siteId(site))] || [];
  return ['repair', ...choices].filter(id => !reason(R, site, id));
}

// The caller checks presence and handles wages. This transaction only moves goods.
export function make(R, site, recipeId, actorID) {
  site = siteId(site);
  if (reason(R, site, recipeId)) return null;
  const P = R.s.production, job = jobAt(R.type(site),recipeId), now = R.U.now();
  const plan = select(R, site, job.inputs, Object.keys(job.outputs).length);
  if (!plan) return null;
  const origins = new Set(plan.used.map(b => b.source));
  if (harvesting(recipeId) && P.fields[site]?.source) origins.add(P.fields[site].source);
  origins.delete(site);
  const outputs = farmWork(R, site, recipeId, actorID, origins);
  const tree=recipeId==='fell'||recipeId==='replant'?tendTree(R,site,recipeId,actorID):null;
  const source = site + (origins.size ? ' ← ' + [...origins].join(' + ') : '');
  P.batches[site] = plan.kept;
  for (const [item, qty] of Object.entries(outputs)) put(R, site, item, qty, source, actorID);
  if (harvesting(recipeId)) P.fields[site] = { growth:0, at:now };
  if (sowing(recipeId)) P.fields[site] = { growth:.001, at:now, source:plan.used[0].source };
  P.equipment[site] = recipeId === 'repair' ? 100 : Math.max(0, condition(R, site) - job.wear);
  if (job.hours) (P.ready[site] ??= {})[recipeId] = now + job.hours * 3600;
  R.ctx.bus?.emit('rural:made',{site,job:recipeId,actor:actorID,tree,point:tree||R.location?.(site)});
  const detail = Object.entries(outputs).map(([item, qty]) => qty + ' × ' + goods[item].label).join(', ');
  return job.label + (detail ? ' · ' + detail : '');
}
