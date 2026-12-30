// More places you can walk into: Ironworks Gym and Harbour Vets (layout places, now with
// interiors), The Golden Haddock chip shop on the promenade, and Merrowby News on the
// High Street (world-only places; see EXTRA_PLACES). The interiors themselves are built in fit-*.js.
// Shops round: Tidemark Supermarket, Driftwood Clothing, Quayside Outfitters and two charity shops (world-only,
// built in fit-supermarket.js / fit-clothes*.js). See core/village.js for the shared plots.
import { chippy } from './fit-food.js'; // the fitted-out interiors (interiors round)
import { news } from './fit-shops.js';
import { vet, gym } from './fit-services.js';
import { supermarket } from './fit-supermarket.js';
import { boutique, outfitters } from './fit-clothes.js';
import { charity } from './fit-clothes2.js';

export function extraPlaces(L) { return L.EXTRA_PLACES; }
export const ICONS = { home: '🏠', cafe: '☕', pub: '🍺', bakery: '🥐', cornershop: '🛒', bank: '🏦', library: '📚', market: '🍎', gym: '🏋️', vet: '🐾', chippy: '🍟', newsagent: '📰', school: '🏫', church: '⛪', firestation: '🚒', townhall: '🏛️',
  supermarket: '🛒', boutique: '👗', outfitters: '🥾', hospiceshop: '💜', lifeboatshop: '⚓' };
export const TYPES = { home: 'home', cafe: 'cafe', pub: 'pub', bakery: 'bakery', cornershop: 'shop', bank: 'bank', library: 'library', market: 'market', gym: 'gym', vet: 'vet', chippy: 'takeaway', newsagent: 'shop', school: 'school', church: 'church', firestation: 'fire', townhall: 'civic',
  supermarket: 'supermarket', boutique: 'clothes', outfitters: 'clothes', hospiceshop: 'charity', lifeboatshop: 'charity' };

export function buildExtraPlaces(W) {
  const L = W.L, rng = W.rng.fork(77);
  const P = (id) => L.PLACES.find((p) => p.id === id);
  W.extraPlaces = extraPlaces(L);
  gym(W, P('gym'), rng); vet(W, P('vet'), rng);
  const reserve = (p) => W.reserved.push({ minX: p.x - p.w / 2, maxX: p.x + p.w / 2, minZ: p.z - p.d / 2, maxZ: p.z + p.d / 2 });
  for (const p of W.extraPlaces) {
    if (p.id === 'chippy') { (W.holes.prom ||= []).push({ x0: p.x - p.w / 2, z0: p.z - p.d / 2, x1: p.x + p.w / 2, z1: p.z + p.d / 2 }); chippy(W, p, rng); }
    if (p.id === 'newsagent') { reserve(p); news(W, p, rng); }
  }
  // shops round: their own rng fork (no draws), so every earlier sequence is unchanged
  const by = (id) => W.extraPlaces.find((p) => p.id === id);
  for (const [id, fn] of [['supermarket', supermarket], ['boutique', boutique], ['outfitters', outfitters], ['hospiceshop', charity], ['lifeboatshop', charity]]) {
    const p = by(id); if (!p) continue;
    try { reserve(p); fn(W, p); } catch (e) { console.error(`[world] ${id} failed`, e); }
  }
}
