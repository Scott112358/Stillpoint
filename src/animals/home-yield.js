import { HS } from '../world/houseplan.js';

// A blocked player step requests movement. Only a pet's own simulation tick
// may move it. This also keeps stopped time, saves and ordinary walks separate.
const requests = new WeakMap();
const stride = .14, pace = 2.75;

export function requestPass(ctx, animal, from, dx, dz, r) {
  const pet = animal.raw, house = ctx.world?.home?.house;
  if (!pet || !house || ctx.time?.paused || pet.hop || pet.jump || pet.perch ||
      (animal.kind !== 'cat' && animal.kind !== 'dog')) return;
  const floor = house.ground(pet.x, pet.z, pet.y);
  if (floor == null || Math.abs(pet.y - floor) > .32) return;
  const old = requests.get(pet);
  if (old?.path?.length || old?.retry > 0) return;
  const d = Math.hypot(dx, dz);
  if (!d) return;
  requests.set(pet, { animal, house, x:from.x, z:from.z, dx:dx/d, dz:dz/d, r });
}

// Signed clearance of the same horizontal capsule used for player contact.
// A native waypoint can already overlap a furniture edge. Allow the animal
// to retreat from that edge, never to push further into it.
function obstacles(ctx, req) {
  const { animal:a, house:H } = req;
  const bodies = [];
  const add = (p,r,half=0) => {
    if (p && Math.abs(p.x-a.raw.x)<10 && Math.abs(p.z-a.raw.z)<10) bodies.push({p,r,half});
  };
  add(ctx.player.position, req.r);
  for (const n of ctx.npcs?.list || []) {
    if (!n.hidden && n.object3D?.visible !== false) add(n.position,.4);
  }
  for (const b of ctx.animals.list) {
    if (b!==a && b.alive && !b.flying && !b.hidden && !b.raw?.carried) add(b.position,b.radius,b.half);
  }
  return (x,y,z) => {
    let gap = 0;
    for (const c of H.cols) {
      if (y+1.5<c.y0 || y+.3>c.y1) continue;
      const u=Math.max(c.minX-x,x-c.maxX)-a.half, v=Math.max(c.minZ-z,z-c.maxZ);
      if (u>=a.radius || v>=a.radius) continue;
      const d=u<=0 || v<=0 ? Math.max(u,v) : Math.hypot(u,v);
      gap=Math.min(gap,d-a.radius);
    }
    for (const {p,r,half} of bodies) {
      if (Math.abs((p.y??H.K)-y)>1.35) continue;
      const u=Math.max(0,Math.abs(p.x-x)-a.half-half);
      const separation=Math.hypot(u,p.z-z)-r-a.radius;
      if (separation < -1e-6) gap=Math.min(gap,separation);
    }
    return gap;
  };
}

function clearOfPassage(req, point) {
  const {house:H, animal:a, dx, dz} = req;
  const lateral = Math.abs((point.x-req.x)*dz - (point.z-req.z)*dx);
  if (lateral < req.r+a.radius+a.half*Math.abs(dz)+.09) return false;
  const [x,z] = H.local(point.x,point.z);
  if (x>HS.HX && z>HS.SZ1 && z<HS.SZ0) return false;
  if (H.level(point.y)) return Math.abs(x-HS.LX)>.42 && Math.abs(z-HS.BZ)>.4;
  return Math.abs(x-HS.HX)>.4 && Math.abs(z-HS.LZ)>.4 && z<HS.ZF-.65;
}

function step(H, gap, from, x, z) {
  const y = H.ground(x,z,from.y);
  if (y==null || Math.abs(y-from.y)>.28) return null;
  const clearance = gap(x,y,z);
  if (clearance<0 && clearance<=from.clearance) return null;
  return {x,y,z,clearance};
}

// In the hall the first usable recess can be at the other end of the
// stairs. Search connected floor tiles, never a direct line to a free point.
function route(req, pet, gap) {
  const first = {x:pet.x,y:pet.y,z:pet.z,i:0,j:0,clearance:gap(pet.x,pet.y,pet.z)};
  const queue=[first], seen=new Set([0]);
  for (let k=0; k<queue.length && k<1600; k++) {
    const q = queue[k];
    if (q!==first && q.clearance>=0 && clearOfPassage(req,q)) {
      const path=[];
      for (let n=q; n!==first; n=n.prev) path.push(n);
      return path;
    }
    for (const [di,dj] of [[1,0],[-1,0],[0,1],[0,-1]]) {
      const i=q.i+di, j=q.j+dj, key=i*256+j;
      if (seen.has(key)) continue;
      const p=step(req.house,gap,q,pet.x+i*stride,pet.z+j*stride);
      if (!p) continue;
      seen.add(key);
      queue.push({...p,i,j,prev:q});
    }
  }
  return null;
}

export function yieldAtHome(ctx, pet, dt) {
  const req=requests.get(pet);
  if (!req) return false;
  const a=req.animal;
  const target=req.path?.at(-1);
  if (pet.carried || pet.hop || pet.jump || pet.perch || a.hidden || !a.alive ||
      req.house!==ctx.world.home.house || (target && Math.hypot(pet.x-target.x,pet.z-target.z)>stride+.001)) {
    requests.delete(pet);
    return false;
  }
  if (req.retry>0) {
    if ((req.retry-=dt)<=0) requests.delete(pet);
    return false;
  }
  if (req.wait>0) {
    if ((req.wait-=dt)<=0) requests.delete(pet);
    pet.moving=false;
    return true;
  }
  const gap=obstacles(ctx,req);
  req.path ||= route(req,pet,gap);
  if (!req.path) { req.retry=.25; return false; }
  let budget=Math.min(.3,pace*dt);
  while (budget>1e-6 && req.path.length) {
    const target=req.path.at(-1), dx=target.x-pet.x, dz=target.z-pet.z;
    const d=Math.hypot(dx,dz), travel=Math.min(d,budget);
    const from={y:pet.y,clearance:gap(pet.x,pet.y,pet.z)};
    const next=step(req.house,gap,from,pet.x+dx*travel/d,pet.z+dz*travel/d);
    if (!next) { requests.delete(pet); return true; }
    pet.x=next.x; pet.y=next.y; pet.z=next.z;
    pet.yaw=Math.atan2(dx,dz);
    pet.moving=true; pet.speed=pace; pet.pose='stand';
    budget-=travel;
    if (travel===d) req.path.pop();
  }
  if (a.homeCat) {
    pet.state='walk'; pet.spot=null; pet.goal=null; pet.path=[];
    pet.look=null; pet.followT=0; pet.petT=0;
  }
  if (!req.path.length) {
    req.wait=1.4;
    pet.moving=false; pet.pose='sit'; pet.speed=0;
    if (a.homeCat) { pet.state='rest'; pet.t=5; }
  }
  return true;
}
