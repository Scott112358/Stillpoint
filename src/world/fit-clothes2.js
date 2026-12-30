// The charity shops (shops round): Merrowby Hospice Shop (12 × 12) and Harbour Lifeboat Shop (12 × 16). Rails of
// second-hand clothes, a coat rail on the wall, shoes, bookcases, bric-a-brac shelving, a window display, a toy box,
// the vinyl crate, the counter with the till, donation bags and a sorting table at the back. Every piece is a furniture
// record (furniture.js). Staff spots: kind 'counter', tag 'staff'. Local frame as shell() gives it (front = +z).
import { SURF } from './materials.js';
import { shell } from './places.js';
import { furnish } from './furniture.js';
import { plant } from './decor.js';

const MIX = ['#9c1a2c', '#2b3a4f', '#c9a46a', '#8fa58a', '#f0e4c6', '#6e4a6a', '#3a3f4a', '#d29a3e', '#2f6f7a', '#b5543c', '#e7a9b8', '#5a4632'];
const COATS = ['#3a3f4a', '#5a4632', '#2b3a4f', '#c9a46a', '#2f4a3a', '#7a2e36', '#9c1a2c'];
const BRIC = ['#6fa8dc', '#f3ede2', '#d2a656', '#2f6f7a', '#c2593b', '#e9d9a0', '#7fbf5a', '#b065c9'];
const THEME = { hospiceshop: { floor: '#9c8a74', col: '#6e4a6a', top: '#efe3cc' }, lifeboatshop: { floor: '#8f8a80', col: '#1f3a5f', top: '#f2c230' } };

export function charity(W, p) {
  const T = THEME[p.id] || THEME.hospiceshop;
  const s = shell(W, p, { floorCol: T.floor, floor: SURF.WOODFLOOR, g: 3.9, doorW: 1.6 });
  const { F, hd, spot, till } = s; const f = (k, a, b, c, d, o) => furnish(W, F, k, a, b, c, d, o);
  const big = hd > 7; const z0 = -hd + 0.3, zf = hd - 0.3; // back and front walls (inner faces)
  // the window: a dressed mannequin one side, a table of bric-a-brac the other
  f('mannequin', -4.2, zf - 1.5, -3.6, zf - 0.9, { h: 1.8, px: { coat: '#c9a46a', top: '#6e4a6a', legs: '#2b3a4f', hat: big ? '#2b3a4f' : null } });
  f('tablefold', 2.4, zf - 1.6, 4.6, zf - 0.8, { h: 0.85, px: { items: BRIC, bric: true } });
  // walls: coats on a wall rail (west), shoes below the window end, bric-a-brac and books (east)
  f('crail', -5.7, z0 + 2.4, -5.1, zf - 3.0, { h: 1.7, px: { items: COATS, long: true } });
  f('shoewall', -5.7, zf - 2.6, -5.1, zf - 0.8, { h: 1.1, px: { items: ['#35261e', '#17120f', '#e9e6e0', '#7b5538', '#8a2f2a'] } });
  f('bric', 5.1, z0 + 2.6, 5.7, big ? 1.0 : -0.2, { h: 1.9, px: { items: BRIC } });
  f('books', 5.1, big ? 1.4 : 0.2, 5.7, zf - 2.0, { h: 2.0, px: { col: '#6b4530' } });
  // the floor: two rails of mixed clothes (three in the bigger shop), a toy box and the vinyl crate
  f('crail', -2.8, -0.9, -0.6, -0.4, { h: 1.55, px: { items: MIX } });
  f('crail', -2.8, 1.4, -0.6, 1.9, { h: 1.55, px: { items: MIX.slice(3).concat(MIX.slice(0, 3)) } });
  if (big) { f('crail', -2.8, 3.7, -0.6, 4.2, { h: 1.55, px: { items: ['#f0e4c6', '#88a9c7', '#e7a9b8', '#ffffff', '#c97a9a'] } }); f('display', 1.4, 3.4, 3.4, 4.2, { h: 1.0, px: { col: '#1f3a5f', items: ['#f2c230', '#1f3a5f', '#c2593b', '#f3ede2'] } }); }
  f('crates', 1.4, 1.2, 2.4, 2.0, { h: 0.55, px: { items: ['#e46a8a', '#f2b632', '#6fa8dc', '#7fbf5a'] } }); // toys
  f('crates', 2.8, 1.2, 3.8, 2.0, { h: 0.5 }); // vinyl
  f('bric', 1.4, zf - 2.8, 3.8, zf - 2.3, { h: 1.3, px: { items: BRIC } }); // a low unit of glassware behind the window table
  f('display', -0.4, z0 + 2.6, 1.0, z0 + 3.4, { h: 1.0, px: { col: T.col, items: ['#d2a656', '#c3cbd2', '#9c1a2c', '#f3ede2', '#2f6f7a'] } }); // jewellery and watches by the till
  f('crail', -2.8, -2.9, -0.6, -2.4, { h: 1.55, px: { items: ['#2b3a4f', '#88a9c7', '#ffffff', '#3a3d42', '#e7a9b8'] } }); // shirts
  // the counter and till, donation bags behind it, the sorting table at the back
  f('counter', 1.4, z0 + 2.6, 4.4, z0 + 3.4, { h: 1.0, px: { col: T.col, top: T.top, deco: ['till'] } });
  spot(2.4, z0 + 1.7, 0, 'counter', { tag: 'staff' }); spot(3.8, z0 + 1.7, 0, 'counter', { tag: 'staff' });
  till(2.9, z0 + 4.3); spot(2.9, z0 + 4.3, Math.PI, 'stand', { tag: 'queue' });
  f('donbin', 4.8, z0, 5.7, z0 + 1.3, { h: 1.2 });
  f('tablefold', -5.4, z0, -2.8, z0 + 1.0, { h: 0.85, px: { items: MIX, sorting: true } });
  f('sacks', -2.4, z0, -0.8, z0 + 0.7, { h: 0.6, band: '#6e4a6a' });
  f('noticeboard', -0.4, z0, 1.0, z0 + 0.25, { h: 1.8, px: { col: T.col === '#1f3a5f' ? '#e9d9a0' : '#b58a5a' } });
  plant(W, F, 5.2, zf - 0.6, 0.9);
  for (const [x, z, r] of [[-1.7, 0.5, Math.PI], [-4.4, 0.0, -Math.PI / 2], [-1.7, -1.8, 0], [4.4, z0 + 4.6, Math.PI / 2], [4.4, zf - 2.6, Math.PI / 2], [2.0, 0.2, 0], [-4.4, zf - 2.4, -Math.PI / 2], ...(big ? [[-1.7, 2.8, Math.PI], [2.4, 2.6, Math.PI]] : [])]) spot(x, z, r, 'stand', { tag: 'browse' });
}
