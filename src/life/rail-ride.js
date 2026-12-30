import { villageText } from '../core/village-name.js';
import { railStops } from '../core/rail-line.js';

const stop = id => railStops.find(p => p.id === id);
const near = (p,a,r) => !!p && Math.hypot(p.x-a.x,p.z-a.z) <= r;

// Along the platform the doors span the full tram. Across it, only
// the village side is reachable, never the rails or the far bank.
function onPlatform(u,p) {
  if (!u?.position || u.driving || u.riding || u.carrying) return false;
  const dx=u.position.x-p.x, dz=u.position.z-p.z;
  const across=p.east?-dx:dz;
  return across>=-1.6 && across<=(p.id==='tram_central'?4.8:2.8)
    && Math.abs(p.east?dz:dx)<=6;
}

// Walking times are independent of the clock multiplier, like the road bus.
function departures(t) {
  const result = new Map();
  let s = t.s, i = t.i, dir = t.dir, eta = t.at ? t.dwell : 0;
  if (t.at) result.set(t.at, {eta:0,dir});
  for (let n=0;n<railStops.length*2;n++) {
    i += dir;
    const dest = railStops[i];
    eta += Math.abs(dest.s-s)/13 + 6;
    if (i===0 || i===railStops.length-1) dir *= -1;
    if (!result.has(dest)) result.set(dest, {eta,dir});
    eta += 8; s = dest.s;
  }
  return result;
}

export function setupTram(ctx,t) {
  const player = () => ctx.player;
  const ride = () => player()?.riding?.vehicle === t.vehicle ? player().riding : null;
  const toast = text => ctx.ui?.toast?.(text, {icon:'🚋',secs:4});
  t.notify = text => { if (ride() || near(player()?.position,t,32)) toast(text); };
  t.timetable = p => {
    if (t.at && ride()?.blockedStop===t.at.id) return 'Waiting for the platform to clear at '+villageText(t.at.name)+'.';
    if (t.delayed) return t.status();
    const {eta,dir} = departures(t).get(p);
    const towards = dir>0 ? railStops.at(-1) : railStops[0];
    const due = eta ? 'Due in about ' + Math.ceil(eta/5)*5 + 's' : 'Departs in ' + Math.ceil(t.dwell) + 's';
    return `${villageText(p.name)} · ${due} towards ${villageText(towards.name)}. Free.${ctx.time.paused?' Time is paused.':''}`;
  };
  function enter(from,to) {
    if (!from || !to || from===to) return;
    const h = player()?.enterVehicle?.(t.vehicle, {stop:from});
    if (h) { h.to = to.id; h.toName = villageText(to.name); }
    return h;
  }
  t.restoreRide = data => { if (data) enter(stop(data.from),stop(data.to)); };
  t.board = async (p,to) => {
    const ready = () => p === t.at && onPlatform(player(),p);
    if (!ready() || t.choosing) return;
    const ticket = t.choosing = {};
    try {
      const order = [...railStops].sort((a,b)=>t.dir*(a.s-b.s)).filter(a=>a!==p);
      const id = to ?? await ctx.ui.showChoice({
        title:'Woodland tram · free', text:villageText(p.name) + ' · next stop ' + villageText(t.next.name),
        cancelable:true, options:order.sort((a,b)=>Number((a.s-p.s)*t.dir<0)-Number((b.s-p.s)*t.dir<0))
          .map(a=>({label:villageText(a.name), value:a.id, hint:(a.s-p.s)*t.dir<0 ? 'After the return at '+(t.dir>0?railStops.at(-1):railStops[0]).name : 'Direct'})),
      });
      if (t.choosing !== ticket || !ready()) return;
      const h = enter(p,stop(id));
      if (h) {
        toast('Aboard for ' + h.toName + '. Next stop ' + villageText(t.next.name) + '.');
        ctx.bus.emit('life:trainBoarded',{from:p.id,to:id});
      }
      return h;
    } finally { if (t.choosing === ticket) t.choosing = null; }
  };
  // A platform may itself be blocked by a car. Never unload into a vehicle,
  // the far track or the narrow strip beyond the eastern boundary.
  t.landing = p => {
    const a = p ? p.east ? 0 : Math.PI/2 : t.yaw;
    const B = ctx.layout.BOUNDS;
    for (const side of p ? [0,1,-1] : [3,-3,4,-4]) for (const n of [0,1,-1,2,-2,3,-3,4,-4,5,-5]) {
      const x = (p||t).x+n*Math.sin(a)-side*Math.cos(a);
      const z = (p||t).z+n*Math.cos(a)+side*Math.sin(a);
      if (x>B.x1-1 || x<B.x0+1 || z<B.z0+1 || z>B.z1-1) continue;
      if (ctx.world?.blocked?.(x,z,.45) || ctx.life.solid.overlaps(x,z,.45)) continue;
      if (!ride() && near(player()?.position,{x,z},.8)) continue;
      if (ctx.npcs?.list?.some(u=>!u.hidden && near(u.position,{x,z},.7))) continue;
      return {x,z,id:p?.id};
    }
  };
  function stepOff() {
    if (!ride() || t.speed || (!t.at && !t.delayed)) return;
    const spot = t.landing(t.at);
    if (!spot) {
      const h=ride();
      if (!t.at || h.to!==t.at.id) { toast('The doors are obstructed. Try again shortly.'); return; }
      if (h.blockedStop!==t.at.id) toast('The doors are obstructed. Waiting for a gap.');
      h.blockedStop=t.at?.id;
      return;
    }
    player().exitVehicle({stop:spot});
    toast(t.at ? villageText(t.at.name) + ' · follow the path to the village.' : 'You step clear of the line.');
  }
  t.checkPlatform = () => {
    const h=ride();
    if (h && h.to===t.at.id) stepOff();
    return h && ride()===h && h.to===t.at.id;
  };
  t.riderActions = () => {
    const h = ride(); if (!h) return [];
    if (t.at) {
      const here=t.at, actions=[{key:'E', label:'Get off at ' + villageText(here.name), run:stepOff}];
      if (h.blockedStop===here.id) actions.push({key:'F',label:'Continue to '+villageText(t.next.name),run:()=>{
        if (ride()!==h || t.at!==here || h.blockedStop!==here.id) return;
        h.to=t.next.id;h.toName=villageText(t.next.name);h.blockedStop=null;
        toast('Staying aboard until '+h.toName+'.');
      }});
      return actions;
    }
    if (t.delayed && t.speed===0) return [{key:'E',label:t.hold.clear?'Checking line · step off':'Line blocked · step off',run:stepOff}];
    return [{key:'E',label:'Next · ' + villageText(t.next.name),run:()=>toast(t.status()+' Getting off at '+h.toName+'.')}];
  };
  ctx.bus.on('life:trainArrived',({stop:p}) => {
    const h = ride();
    if (h?.to===p.id) stepOff();
    else if (h) toast(villageText(p.name) + ' · next ' + villageText(t.next.name) + '.');
    else if (near(player()?.position,p,12)) toast(t.timetable(p));
  });
  for (const p of railStops) ctx.interact.register({
    id:p.id,kind:'tramstop',priority:3,radius:4.8,height:2,
    getPosition:o=>{
      const pos=player()?.position;
      const along=pos?Math.max(-5,Math.min(5,p.east?pos.z-p.z:pos.x-p.x)):0;
      const x=p.x+(p.east?0:along), z=p.z+(p.east?along:0);
      return o.set(x,ctx.world?.groundHeight?.(x,z) || 0,z);
    },
    actions:()=>{
      if (!onPlatform(player(),p)) return [];
      if (t.at===p) return [{key:'E',label:'Board free tram · ' + villageText(t.next.name),run:()=>t.board(p)}];
      return [{key:'E',label:villageText(p.name) + (t.delayed?' · tram delayed':' · tram times'),run:()=>toast(t.timetable(p))}];
    },
  });
}
