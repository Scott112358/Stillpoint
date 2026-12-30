// landmarks-town.js — every landmark of Merrowby, painted and placed in world coordinates.
//
// paintLandmarks(world?) -> [placed sprite]
//   world: optional ctx.world (uses world.pier, world.marina, world.rail, world.airport when present; falls
//   back to the same numbers src/world/outdoor.js / landmarks.js / airport.js build with).
//   Each item: { id, canvas, glow?, w, h, ax, ay, wx, wz, layer: 'ground'|'sorted'|'over', anims?, beacon?,
//   elev? } — draw at (wx·PPM − ax, wz·PPM − ay); 'sorted' items sort by wz with entities.
//   Contents: pier deck/rails/arch, pier kiosks + pavilion (elev 1.6), bandstand, ice-cream kiosk, five
//   promenade shelters, 28 beach huts, marina basins (quay faces + pontoons), harbourmaster's hut, marina
//   lighthouse (+ beacon {x,y} for paintBeam), both station platforms (+ canopies), airport terminal, control
//   tower, two hangars, the sea wall and promenade railing (tiled strips).
// paintMarina(basins) -> [ground sprite]  quay faces dropping to the water, bollards and floating pontoons
import { PPM, RAMP } from './palette.js';
import { K, ramp } from './buildings-kit.js';
import { paintBuilding } from './buildings.js';
import { paintPier, paintPierArch, paintBandstand, paintPlatform, paintSeaWall, paintRailing, worldLayer } from './landmarks.js';

const SEA_Y = -1.6;
const placeB = (id, spec, wx, wzc) => { const b = paintBuilding(spec); return { ...b, id, title:spec.name, wx, wz: wzc + spec.d / 2, layer: 'sorted' }; };

export function paintMarina(basins) {
  const out = [];
  for (const r of basins) {
    const L = worldLayer(r.x0 - 1, r.z0 - 1, r.x1 + 1, r.z1, 4, 14); const { P, X, Y } = L; const St = ramp('#8d877c'), Wd = ramp('#9a7a5a');
    const yq = Y(r.z0, 0.15), yw = Y(r.z0, SEA_Y + 0.4);
    P.frect(X(r.x0), yq, X(r.x1) - X(r.x0), yw - yq, (x, y) => ((y - yq) % 5 === 4 ? St[1] : (x + ((y - yq) / 5 | 0) * 7) % 14 === 0 ? St[1] : y > yw - 4 ? RAMP.sage[1] : St[2]));
    P.hline(X(r.x0), yq, X(r.x1) - X(r.x0), St[4]); P.hline(X(r.x0), yq + 1, X(r.x1) - X(r.x0), St[3]);
    for (let x = r.x0 + 2; x < r.x1; x += 4) { const bx = X(x), by = Y(r.z0 - 0.4, 0.15); P.rect(bx - 2, by - 6, 5, 7, '#2b2e33'); P.hline(bx - 2, by - 6, 5, '#5d656f'); }
    const py = SEA_Y + 0.75; const zc = (r.z0 + r.z1) / 2;
    const deck = (xa, za, xb, zb) => { for (let z = za; z < zb; z += 1 / PPM) { const y = Y(z, py); for (let x = X(xa); x < X(xb); x++) P.set(x, y, (x - X(xa)) % 5 === 4 ? Wd[1] : Math.round((z - za) * PPM) % 9 === 0 ? Wd[1] : Wd[3]); } const fy = Y(zb, py); P.rect(X(xa), fy, X(xb) - X(xa), 4, Wd[0]); P.hline(X(xa), fy, X(xb) - X(xa), Wd[2]); };
    for (let x = r.x0 + 5; x < r.x1 - 4; x += 5) deck(x - 0.6, r.z0 + 3, x + 0.6, zc - 1);
    deck(r.x0 + 3, zc - 1, r.x1 - 3, zc + 1);
    out.push({ id: 'marina_basin', ...L.finish('ground', (r.x0 + r.x1) / 2, r.z1) });
  }
  return out;
}

// Both the retaining wall and each physical rail have a partial last panel.
// Split at the real gap first so the art never bridges the pier or leaves
// entire lengths of solid barrier invisible either side of the approach.
export function seaFront(world) {
  const W=world.W, P=W?.L?.PROMENADE || {x0:-220,x1:220};
  const sea=world.pier?.z0 ?? W?.L?.SEA_Z ?? 262, p=world.pier || {x0:-51,x1:-39};
  const parts=[];
  function run(id, start, end, wz) {
    for(let wx=start;wx<end;wx+=60)parts.push({id,wx,wz,len:Math.min(60,end-wx)});
  }
  // Do not paint the stone retaining wall across the wooden access ramp.
  run('seawall',P.x0,p.x0,sea);
  run('seawall',p.x1,P.x1,sea);
  const runs=W?.railRuns?.filter(r=>r.color==='#2a6f75' && r.az===r.bz && Math.abs(r.az-sea)<3);
  if(runs?.length){
    for(const r of runs)run('prom_rail',Math.min(r.ax,r.bx),Math.max(r.ax,r.bx),r.az);
  } else {
    run('prom_rail',P.x0,p.x0-.5,sea-.35);
    run('prom_rail',p.x1+.5,P.x1,sea-.35);
  }
  return parts;
}

// Keep the existing landmark and collision records. Only the small arch
// and platform canopies carry lettering, never repaint the entire pier.
export function refreshLandmarkSigns(world,landmarks) {
  const pier=world.pier;
  const arch=landmarks.find(a=>a.id==='pier_arch');
  if(arch)Object.assign(arch,pier?paintPierArch((pier.x0+pier.x1)/2,pier.z0+1.5):paintPierArch());
  const canopies=landmarks.filter(a=>a.id==='platform_canopy');
  let index=0;
  for(const p of world.rail?.platforms||[]){
    const {canopy}=paintPlatform(p,{y:world.rail.platformY??.95,edge:p.z0>(world.rail.z??-268)?'n':'s'});
    if(canopy&&canopies[index])Object.assign(canopies[index++],canopy);
  }
}

export function paintLandmarks(world = {}) {
  const out = [];
  // ── pier, kiosks, pavilion ──
  const pier = world.pier || undefined; const pr = paintPier(pier,!world.W?.lamps?.length); const pz = world.pier || { x0: -51, x1: -39, z0: 262, z1: 446, head: { x0: -66, x1: -24, z0: 412, z1: 446 } };
  out.push({ ...pr.deck, id: 'pier_deck' }, { ...pr.rails, id: 'pier_rails' }, { ...pr.arch, id: 'pier_arch' });
  const plan = world.W?.L, SEA_Z = pz.z0, px0 = pz.x0, pz0 = SEA_Z;
  for (const [kz, col, roofCol, name] of [[pz0 + 35, '#f0c040', '#e0503a', 'Doughnuts'], [pz0 + 62, '#e0503a', '#5b3a6b', 'Fortune Teller']]) out.push({ ...placeB('pier_kiosk', { id: 'kiosk_' + name, type: 'kiosk', name, w: 2.8, d: 3.2, h: 2.6, facing: 'e', elev: 1.6, style: { col, roofCol } }, px0 + 3, kz) });
  const H = pz.head || { x0: -66, x1: -24, z0: 412, z1: 446 };
  out.push(placeB('pavilion', { id: 'pavilion', type: 'pavilion', w: 24, d: 16, h: 7, facing: 'n', elev: 1.6 }, (H.x0 + H.x1) / 2, H.z0 + 19));
  // ── promenade: ices kiosk, shelters, beach huts, sea wall, railings ──
  out.push(placeB('ices', { id: 'ices', type: 'kiosk', name: 'Ices', w: 4, d: 3.2, h: 2.9, facing: 's', style: { col: '#f4c6d4', roofCol: '#e46a8a' } }, -62, SEA_Z - 8));
  for (const x of plan?.SHELTERS || [-140, 60, 170]) out.push(placeB('shelter', { id: 'shelter', type: 'shelter', w: 8.2, d: 5.2, h: 4, facing: 's' }, x, ((plan?.PROMENADE.z0 ?? 231) + SEA_Z) / 2 + 2));
  const hut = ['#e0503a', '#f0c040', '#3f7f8c', '#8fa58a', '#f4f1ea', '#5b8fd0', '#e88a5a', '#d070b0'];
  for (const [x0, dir] of [[-234, -1], [234, 1]]) for (let k = 0; k < 4; k++) { const c = hut[k % 8]; out.push(placeB('beachhut', { id: 'hut' + (k % 8) + (k % 3 ? 'w' : 'c'), type: 'beachhut', w: 3.6, d: 3.8, h: 3.4, facing: 's', style: { col: c, roofCol: k % 3 ? '#f4f1ea' : null } }, x0 + dir * k * 4.2, SEA_Z - 6 + 0.3)); }
  const strips=new Map();
  for(const {id,wx,wz,len} of seaFront(world)){
    const key=id+len;
    if(!strips.has(key))strips.set(key,id==='seawall'?paintSeaWall(len):paintRailing(len));
    out.push({id,wx,wz,...strips.get(key)});
  }
  // ── bandstand ──
  out.push({ id: 'bandstand', ...paintBandstand(-24, -18) });
  // ── marina ──
  const mar = world.marina || { basins: [{ x0: 193, x1: 218, z0: 165, z1: 212 }, { x0: 232, x1: 257, z0: 165, z1: 212 }] };
  out.push(...paintMarina(mar.basins));
  const cx = (mar.basins[0].x1 + mar.basins[1].x0) / 2;
  out.push(placeB('harbourmaster', { id: 'harbourmaster', type: 'harbour', w: 6, d: 5, h: 4.6, facing: 's' }, cx, mar.basins[0].z0 - 2));
  const lh = placeB('lighthouse', { id: 'lighthouse', type: 'lighthouse', w: 3.2, d: 3.2, h: 9, facing: 's' }, cx, mar.basins[0].z1 - 1); out.push(lh);
  // ── station platforms ──
  const plats = world.rail?.platforms || [{ x0: -115, x1: 15, z0: -266.1, z1: -259 }, { x0: -115, x1: 15, z0: -281.5, z1: -274.4 }];
  const RZ = world.rail?.z ?? -268;
  for (const pl of plats) { const r = paintPlatform(pl, { y: world.rail?.platformY ?? 0.95, edge: pl.z0 > RZ ? 'n' : 's' }); out.push({ id: 'platform', ...r.base }); if (r.canopy) out.push({ id: 'platform_canopy', ...r.canopy }); }
  void K;
  return out;
}
