// Open / closed information for a place on the map. Reuses the game's own logic, never re-derives it:
//   ctx.staffing.desk(id)  (lives/staffing.js: closed | shortage | unstaffed | staffed, the same states core/shops.js
//                           turns into "Closed till 9:00", "Closed today, staff shortage", "No one at the till")
//   ctx.econ.shops / serviceHours / nextOpen  (the timetable), falling back to npc/schedule.js HOURS.
// Result: { state: 'open'|'closed'|'maybe'|'none', text, hours } cached per game minute.
import { woodInfo } from './map-woods.js';
import { countryInfo } from './map-country.js';
import { HOURS } from '../npc/schedule.js';

const pad = (n) => String(n).padStart(2, '0');
export const fmtH = (h) => { const m = Math.round(h * 60); return `${pad(Math.floor(m / 60) % 24)}:${pad(m % 60)}`; };
const cache = new Map(); let cacheKey = '';

function hoursDef(ctx, id) {
  const E = ctx.econ && !ctx.econ.stub && !ctx.econ.failed ? ctx.econ : null;
  const d = E?.tradingHours?.(id)||E?.shops?.[id]; if (d?.open) return d;
  if (E?.serviceHours?.[id]) return E.serviceHours[id];
  return HOURS[id] ? { open: HOURS[id], shut: [] } : null;
}

export function placeInfo(ctx, it) {
  if (!it || it.kind !== 'place' || it.cat === 'home') return null;
  if(it.cat==='woods')return woodInfo(ctx,it);
  if(it.cat==='country')return countryInfo(ctx,it.id);
  const key = `${ctx.time.day}|${Math.floor(ctx.time.hour * 60)}`;
  if (key !== cacheKey) { cache.clear(); cacheKey = key; }
  if (cache.has(it.id)) return cache.get(it.id);
  let r = null;
  try { r = compute(ctx, it); } catch (e) { r = null; }
  cache.set(it.id, r); return r;
}

function compute(ctx, it) {
  const id = it.id, h = ctx.time.hour, wd = ((ctx.time.day - 1) % 7 + 7) % 7;
  if(ctx.econ?.ceased?.(id))return {state:'closed',text:'Ceased trading',hours:'Premises for sale'};
  const def = hoursDef(ctx, id);
  const hours = def ? ((def.shut || []).includes(wd) ? 'Shut today' : `Today ${fmtH(def.open[0])} to ${fmtH(def.open[1])}`) : (id === 'hospital' || id === 'police' || id === 'firestation' ? 'Open all hours' : '');
  const opensAt = () => { try { const v = ctx.econ?.nextOpen?.(id) || ctx.staffing?.opensAt?.(id); if (v) return v; } catch {} return def ? fmtH(def.open[0]) : null; };
  const d = (() => { try { return ctx.staffing?.desk?.(id); } catch { return null; } })();
  if (d?.state) {
    if (d.state === 'closed') return { state: 'closed', text: d.reason === 'fire' ? 'Closed (fire)' : (d.opensAt || opensAt()) ? `Closed till ${d.opensAt || opensAt()}` : 'Closed', hours };
    if (d.state === 'shortage') return { state: 'closed', text: 'Closed today (staff shortage)', hours };
    if (d.state === 'unstaffed') return { state: 'maybe', text: 'Open · no one at the till right now', hours };
    return { state: 'open', text: 'Open', hours };
  }
  if (!def) return hours ? { state: 'open', text: 'Open', hours } : null;
  const shut = (def.shut || []).includes(wd), open = !shut && h >= def.open[0] && h < def.open[1];
  if (open) return { state: 'open', text: 'Open', hours };
  return { state: 'closed', text: shut ? 'Closed today' : `Closed till ${opensAt() || fmtH(def.open[0])}`, hours };
}

// Colour of a state, shared with the map's palette (colour-blind safe when that is on).
export const stateColour = (state, pal) => (state === 'open' ? pal.open : state === 'closed' ? pal.shut : pal.maybe);
