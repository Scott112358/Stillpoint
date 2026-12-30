import { season } from '../../pixel/village-life.js';
import { parcels, wooded } from '../../core/woodland.js';

const unit = n => Math.max(0, Math.min(1, n));

// Prefer the current source while two trees or gulls are almost equidistant.
// Each group shares one continuous loop, even in a dense flock.
function nearest(points, x, z, radius, current, best=null, cuts) {
  let score = best ? ((best.x-x)**2+(best.z-z)**2)*(best===current ? .72 : 1) : radius*radius;
  if (points) for (const p of points) {
    if (p.carried || cuts?.[p.index]) continue;
    const dx = p.x - x, dz = p.z - z, d2 = dx * dx + dz * dz;
    if (d2 >= radius * radius) continue;
    const rank = p === current ? d2 * 0.72 : d2;
    if (rank < score) { best = p; score = rank; }
  }
  return best;
}

export function createLandscape(ctx) {
  let tree, gull, strike = false;
  // The flash can flicker or stay frozen. The bus fires exactly once per strike.
  ctx.bus.on('world:lightning', () => { strike = true; });

  function scan({ x, z }, emit) {
    const W = ctx.world?.W, weather = ctx.world?.weatherState;
    const rain = weather?.rain || 0, wind = unit(weather?.wind || 0);
    const { hour, daylight, day } = ctx.time;
    const dry = unit(1 - rain * 1.4);
    const sea = ctx.layout?.SEA_Z;
    const coast = unit(1 - Math.abs(sea - z) / 80) || 0;

    // Global weather has no simulated point of origin. Keep its source outside
    // even indoors, so the mixer still applies wall attenuation.
    if (strike) {
      strike = false;
      emit('sky:thunder', 'thunder', x, z, { room: null, radius: 150, level: 0.62, once: true, wide: true });
    }
    if (rain > 0.015) emit('sky:rain', 'rain', x, z, {
      room: null, radius: 100, level: 0.36 * Math.min(1.6, rain), wide: true,
    });
    let candidate = nearest(W?.trees, x, z, 32, tree);
    for(const p of parcels){
      if(Math.abs(p.x-x)>40||Math.abs(p.z-z)>40)continue;
      const lot=ctx.town?.land?.get(p.id);
      if(wooded(lot))candidate=nearest(p.trees,x,z,32,tree,candidate,lot?.cuts);
      if(lot?.stage!=='open'||!['sawmill','forestry'].includes(lot.use))continue;
      const work=ctx.town?.rural?.forestWork?.(p.id);
      if(!work)continue;
      if(work.job==='fell'&&work.tree&&work.progress>=1/3&&work.progress<=.75){
        const t=work.tree;
        if(Math.hypot(t.x-x,t.z-z)<32)emit('felling:'+p.id,'saw',t.x,t.z,{
          room:null,radius:32,level:.39,rate:1.04,tone:6900,
        });
      }
      if(work.job==='saw'&&work.progress<1&&Math.hypot(p.x-x,p.z-z)<28){
        emit('mill:'+p.id,'saw',p.x,p.z,{room:p.id,radius:28,level:.34,rate:.83,tone:3900});
      }
    }
    tree=candidate;
    if (wind > 0) {
      const foliage = tree ? unit(1 - Math.hypot(tree.x - x, tree.z - z) / 14) : 0;
      if(foliage&&dry)emit('trees:leaves','leaves',tree.x,tree.z,{
        room:null,radius:19,level:(.08+.26*wind)*dry,
      });
      emit('sky:wind', 'wind', x, z, {
        room: null, radius: 100, level: wind * (0.22 + 0.14 * foliage + 0.1 * coast), wide: true,
      });
    }

    // The shoreline is a line across the map. Use its nearest point.
    if (coast) emit('shore:surf', 'surf', x, sea, { room: null, radius: 80, level: 0.38 + 0.18 * wind });
    const fountain = W?.water?.find(w => w.kind === 'disc');
    if (fountain && Math.hypot(fountain.x - x, fountain.z - z) < 24) {
      emit('square:fountain', 'water', fountain.x, fountain.z, { room: null, radius: 24, level: 0.42 });
    }

    if (!dry) return;
    if (daylight > 0) {
      gull = nearest(ctx.life?.birds?.gulls, x, z, 48, gull);
      if (gull) emit('flock:gulls', 'gulls', gull.x, gull.z, {
        room: null, radius: 48, level: 0.23 * dry * unit(daylight * 3),
      });
    }
    // Songbirds and insects are habitat ambience. Use actual trees, with a
    // louder dawn chorus and a short twilight transition to the night loop.
    if (!tree) return;
    const morning = unit((11 - hour) / 3);
    if (daylight > 0) emit('trees:birds', 'birds', tree.x, tree.z, {
      room: null, radius: 32, level: (0.10 + 0.20 * morning) * dry * unit(daylight * 4),
    });
    if (daylight < 0.15 && season(day) !== 2) emit('trees:crickets', 'crickets', tree.x, tree.z, {
      room: null, radius: 32, level: 0.15 * dry * (1 - daylight / 0.15),
    });
  }
  scan.reset = () => { tree = gull = null; strike = false; };
  return scan;
}
