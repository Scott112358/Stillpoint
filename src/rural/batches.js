import { goods } from './recipes.js';

// A transfer changes custody only. Split lots retain their original age and provenance.
const MAX_LOTS = 256;
export const siteId = site => typeof site === 'string' ? site : site?.id;
const valid = id => typeof id === 'string' && id.length > 0 && !(id in Object.prototype);
const lots = (R, site) => R.s.production.batches[siteId(site)] || [];
const live = (b, now) => !b.expires || b.expires > now;
const amount = qty => Number.isSafeInteger(qty) && qty > 0 && qty <= 100000;
function replace(R, site, batches) {
  if (batches.length) R.s.production.batches[site] = batches;
  else delete R.s.production.batches[site];
}

export function stock(R, site, item) {
  if (!valid(siteId(site))) return 0;
  const now = R.U.now();
  let count = 0;
  for (const b of lots(R, site)) if (b.item === item && live(b, now)) count += b.qty;
  return count;
}

export function canPut(R, site, item, qty) {
  return valid(siteId(site)) && Object.hasOwn(goods, item) && amount(qty) && lots(R, site).length < MAX_LOTS;
}

export function put(R, site, item, qty, source, actor = null) {
  if (!canPut(R, site, item, qty)) return false;
  const made = R.U.now(), hours = goods[item].hours;
  const batches = R.s.production.batches[siteId(site)] ??= [];
  batches.push({ item, qty, made, expires: hours ? made + hours*3600 : 0,
    source: String(source || siteId(site)).slice(0, 200), actor });
  return true;
}

// Preflight all inputs and reserve output space before committing any changes.
export function select(R, site, inputs, outputCount = 0) {
  if (!valid(siteId(site))) return null;
  const now = R.U.now(), remaining = { ...inputs }, used = [], kept = [];
  for (const [item, qty] of Object.entries(inputs)) {
    if (!Object.hasOwn(goods, item) || !amount(qty)) return null;
  }
  const ordered = lots(R, site).slice().sort((a, b) => (a.expires - b.expires) || (a.made - b.made));
  for (const b of ordered) {
    if (!remaining[b.item] || !live(b, now)) { kept.push(b); continue; }
    const qty = Math.min(remaining[b.item], b.qty);
    used.push({ ...b, qty });
    if (qty < b.qty) kept.push({ ...b, qty:b.qty-qty });
    remaining[b.item] -= qty;
  }
  if (Object.values(remaining).some(Boolean) || kept.length + outputCount > MAX_LOTS) return null;
  return { kept, used };
}

// Once ingredient counts are checked, only a near-full store needs a dry run.
export function hasRoom(R, site, inputs, outputCount) {
  return lots(R, site).length + outputCount <= MAX_LOTS || !!select(R, site, inputs, outputCount);
}

export function take(R, site, item, qty) {
  const selection = select(R, site, { [item]:qty });
  if (!selection) return false;
  replace(R, siteId(site), selection.kept);
  return true;
}

function planTransfer(R, from, to, item, qty) {
  const src = siteId(from), dest = siteId(to);
  if (src === dest || !valid(dest)) return false;
  const selection = select(R, src, { [item]:qty });
  if (!selection || lots(R, dest).length + selection.used.length > MAX_LOTS) return false;
  return selection;
}

export function canTransfer(R, from, to, item, qty) {
  return !!planTransfer(R, from, to, item, qty);
}

export function transfer(R, from, to, item, qty) {
  const selection = planTransfer(R, from, to, item, qty);
  if (!selection) return false;
  replace(R, siteId(from), selection.kept);
  (R.s.production.batches[siteId(to)] ??= []).push(...selection.used);
  return true;
}

export function expire(R) {
  const P = R.s.production, now = R.U.now();
  for (const [site, batches] of Object.entries(P.batches)) {
    if (!batches.some(b => !live(b, now))) continue;
    let paper = 0, lost = 0;
    const transit = /^cart\d+$/.test(site);
    replace(R, site, batches.filter(b => {
      if (live(b, now)) return true;
      if (!transit && b.item === 'newspaper') paper += b.qty;
      lost += b.qty;
      return false;
    }));
    if (paper) put(R, site, 'wastepaper', paper, site + ' · unsold papers');
    const owner = transit ? 'inTransit' : site;
    P.waste[owner] = (P.waste[owner] || 0) + lost;
    R.note?.(lost + ' expired' + (transit ? ' in transit' : paper ? ', including ' + paper + ' papers for recycling' : ''), transit ? 'depot' : site, null);
  }
}
