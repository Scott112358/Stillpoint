import { villageText } from '../core/village-name.js';
// What townsfolk who follow money can say about it: ctx.econ.talkFacts(npc) -> one short line of true facts for
// the NPC prompt ("Milk's gone up 10p this week. Patel's has an offer on bread."), or '' for people who don't
// pay it any mind. Shop owners talk about their own trade; thrifty, careful, nosy and retired folk notice prices;
// anyone behind on the bills feels it. Also the front-page headline and the high street's mood for The Ledger.
import { BASKET } from './stats.js';

const hash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
const NAMES = { bread: 'Bread', milk: 'Milk', groceries: 'The big shop', tea: 'A cup of tea', coffee: 'Coffee', pint: 'A pint', fish_chips: 'Fish and chips', newspaper: 'The paper', apple: 'Apples', paracetamol: 'Paracetamol', fuel: 'Petrol', power: 'The electric' };
const shortTitle = (t) => String(t).replace(/^The /, '').replace(/ Corner Shop$/, "'s").replace(/: (?:front desk|reception)$/, '');

// The basket item that moved most (pence) against `back` days ago (or the first morning).
export function priceMover(M, back = 7) {
  const rows = M.rows, ref = rows.length > back ? rows[rows.length - 1 - back].px : null;
  let best = null;
  for (const [id] of BASKET) {
    const now = M.avgPrice(id); const was = ref?.[id] ?? M.base0.get(id); if (!now || !was) continue;
    const d = now - was; if (Math.abs(d) < 0.045 || (best && Math.abs(d) <= Math.abs(best.d))) continue;
    best = { id, d, now, was, name: NAMES[id] || id, pct: d / was };
  }
  const tNow = M.E.powerTariff, tWas = ref?.power ?? 1;
  if (Math.abs(tNow - tWas) > 0.04 && (!best || Math.abs(best.pct) < Math.abs(tNow / tWas - 1))) best = { id: 'power', d: tNow - tWas, pct: tNow / tWas - 1, name: NAMES.power, power: true };
  return best;
}
const PLURAL = new Set(['Apples', 'Fish and chips']);
export const money = (d) => (Math.abs(d) >= 1 ? `£${Math.abs(d).toFixed(2)}` : `${Math.round(Math.abs(d) * 100)}p`);
const moverText = (m, span) => `${m.name} ${PLURAL.has(m.name) ? 'have' : 'has'} ${m.d > 0 ? 'gone up' : 'come down'} ${m.power ? `${Math.round(Math.abs(m.pct) * 100)}%` : money(m.d)} ${span}.`;
function cheapest(M, id) { let b = null; for (const s of M.E.supply.shops.values()) { const it = s.items.get(id); if (it && it.stock > 0 && !M.E.trade?.closed(s.id) && (!b || it.price < b.price)) b = { price: it.price, shop: s.def.title }; } return b; }

export function talkFacts(M, npc) {
  if (!npc) return '';
  const E = M.E, tr = (t) => npc.traits?.includes(t), facts = [];
  const own = [...E.supply.shops.keys()].find((id) => M.owners.manager(id) === npc);
  const hh = E.households.of(npc.id), skint = E.moneyNeed(npc.id) < 0.2, behind = hh && hh.arrears > 0.5;
  const aware = own || behind || skint || tr('frugal') || tr('careful') || tr('nosy') || tr('gossip') || npc.jobKey === 'retired' || hash(npc.id + 'money') % 3 === 0;
  if (!aware) return '';
  if (own) {
    const D = M.owners.dossier(own), title = shortTitle(E.orgName(own));
    if (D.tkPrev > 0) facts.push(`Takings at ${title} are ${D.trend >= 0 ? 'up' : 'down'} ${Math.abs(Math.round(D.trend * 100))}% on last week.`);
    const last = M.owners.log.filter((r) => r.placeId === own && r.npc === npc.id).at(-1); if (last && last.day >= E.clock.day - 4 && last.action !== 'hold') facts.push(`(You decided: "${last.text}")`);
    const ad = E.ads.active(own)[0]; if (ad) facts.push(`You've got ${ad.channel === 'offer' ? `an offer on ${E.itemShort(ad.item)}` : `${ad.channel === 'paper' ? 'an advert in the Gazette' : ad.channel === 'board' ? 'a board out front' : ad.channel === 'window' ? 'a poster in the window' : 'a card on the noticeboard'}`} till day ${ad.until}.`);
    const hot = D.items.filter((i) => i.soldOutDays >= 2).sort((a, b) => b.soldOutDays - a.soldOutDays)[0]; if (hot) facts.push(`${hot.name.replace(/^./, (c) => c.toUpperCase())} keeps selling out.`);
  }
  const span = M.rows.length >= 7 ? 'this week' : 'lately';
  const m = priceMover(M, Math.min(7, M.rows.length || 7));
  if (m) { const c = !m.power && cheapest(M, m.id); facts.push(moverText(m, span) + (c && (tr('frugal') || npc.jobKey === 'retired') ? ` Cheapest at ${shortTitle(c.shop)} (£${c.price.toFixed(2)}).` : '')); }
  const ad = E.ads.list.filter((a) => a.placeId !== own).sort((a, b) => b.from - a.from)[0];
  if (ad) facts.push(`${shortTitle(E.orgName(ad.placeId))} ${ad.kind === 'offer' ? `has an offer on ${E.itemShort(ad.item)}` : ad.channel === 'paper' ? `is advertising${ad.item ? ` ${E.itemShort(ad.item)}` : ''} in the Gazette` : `has ${ad.channel === 'board' ? 'a board out' : ad.channel === 'window' ? 'a poster up' : 'a card up'}${ad.item ? ` for ${E.itemShort(ad.item)}` : ''}`}.`);
  const so = M.wire.filter((w) => w.kind === 'shortage' && w.day === E.clock.day).at(-1); if (so) facts.push(`${so.text.replace(/^./, (c) => c.toUpperCase())} today.`);
  const shock = E.supply.shocks.find((k) => k.until >= E.clock.day && k.kind !== 'spike'); if (shock) { const w = M.wire.filter((x) => x.kind === 'shock').at(-1); if (w) facts.push(`${w.text}.`); }
  if (behind) facts.push("You're behind on the bills at home.");
  else if (skint) facts.push("Money's tight for you right now.");
  return facts.slice(0, own ? 4 : 3).join(' ').slice(0, 300);
}

// Front page: the day's lead story from what actually happened.
export function headline(M) {
  const E = M.E, day = E.clock.day, recent = M.wire.filter((w) => w.day >= day - 1 && !w.sim);
  const pick = (k) => recent.filter((w) => w.kind === k).at(-1);
  const shock = pick('shock'), owner = M.owners.log.filter((r) => r.day >= day - 2 && ['advertise', 'new_line', 'offer', 'price_up', 'stock_up', 'player'].includes(r.action)).at(-1);
  const mover = priceMover(M, Math.min(7, M.rows.length || 7)), biz = pick('business'), y = M.rows.at(-1), p = M.rows.at(-2);
  let h, kicker;
  if (shock) { h = shock.text; kicker = 'Supply'; }
  else if (biz) { h = biz.text; kicker = 'Business'; }
  else if (mover && Math.abs(mover.pct) > 0.06) { h = `${mover.name} ${mover.d > 0 ? 'up' : 'down'} ${mover.power ? `${Math.round(Math.abs(mover.pct) * 100)}%` : money(mover.d)} ${M.rows.length >= 7 ? 'in a week' : 'since the week began'}`; kicker = 'Prices'; }
  else if (owner) { h = owner.wire; kicker = owner.action === 'player' ? 'You' : 'Trade'; }
  else if (y && p && p.tk) { const c = Math.round((y.tk / p.tk - 1) * 100); h = c >= 0 ? `High street takings up ${c}% on the day` : `Quieter day on the high street, takings down ${-c}%`; kicker = 'Trade'; }
  else { h = villageText('Shutters up, kettles on: a new week of trade in Merrowby'); kicker = 'Trade'; }
  return { h, kicker };
}
// The high street's mood: yesterday's takings against the week, shortages and struggling shops/households.
export function mood(M) {
  const rows = M.rows, y = rows.at(-1), wk = rows.slice(-8, -1);
  const avg = wk.length ? wk.reduce((a, r) => a + r.tk, 0) / wk.length : y?.tk || 0;
  let s = y && avg ? y.tk / avg - 1 : 0;
  s -= Math.min(0.15, (y?.sh || 0) * 0.008);
  const hh = M.E.households.map.size || 1; const st = (y?.st || 0) / hh; s -= st * 0.4;
  const hard = M.wire.filter((w) => w.kind === 'business' && w.day >= M.E.clock.day - 2).length; s -= hard * 0.05;
  const word = st > 0.22 ? 'Hard-pressed' : s >= 0.1 ? 'Buoyant' : s >= 0.03 ? 'Busy' : s >= -0.04 ? 'Steady' : s >= -0.12 ? 'Quiet' : 'Anxious';
  return { word, score: +s.toFixed(3) };
}
