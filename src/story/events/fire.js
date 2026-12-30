// The fire at Rise Bakery (side quest "Rise Bakery": carry everyone out while paused).
// A real fire now (life/firefx.js): it burns at the shopfront until the fire crew's hose puts it out, the building
// is shut while it burns and for hours after, and the townsfolk inside get out by themselves within seconds
// (npc/hazard.js: staff shout, try the extinguisher, ring 999 from across the road; bystanders watch from the far
// pavement). Three people CAN'T get out on their own, and they are the quest: Kit (the apprentice) collapsed in the
// smoke at the back by the ovens, Ron the baker went back in for him, and old Mr Lowe froze by the counter. They are
// INSIDE the shop, not in the doorway. Carry each one out of the building (while paused) before the smoke gets them
// (the crew can take over after 45 s of world time); once out they stay out and join the others across the road.
// State the pixel view can read: ev.data.fx (the firefx fire: x, z, intensity, rect, door, placeId 'bakery',
// story 'fire'), ev.data.fire (the story prop node at the same spot), ev.data.inside (the building rect).
import { CAST, TEXT } from '../data/events.js';
import { fire } from '../props.js';
import { frontage, playerPos, door, distXZ } from '../util.js';

const T = TEXT;
const shortName = (n) => (/^(Mr|Mrs|Ms|Dr)\b/.test(n) ? n : n.split(' ')[0]);
const normalOf = (facing) => ({ x: Math.round(Math.sin(facing || 0)), z: Math.round(Math.cos(facing || 0)) });

export const fireEvent = {
  id: 'fire', kind: 'bad', window: [6, 13], cooldownH: 30, weight: 0.8, minAct: 1,
  near: (ctx, s, o) => { const dd = door(ctx, 'bakery'); return o?.force || distXZ(playerPos(ctx), dd) < 110 ? { ...frontage(ctx, 'bakery', 0, 0), placeId: 'bakery' } : null; },
  setup(ev, at) {
    const ctx = ev.ctx, placeId = at.placeId || 'bakery', pl = ctx.layout.place(placeId);
    const n = normalOf(at.facing ?? pl?.facing); ev.data.n = n; const along = { x: n.z, z: -n.x };
    const face = { x: at.x - n.x * 1.25, z: at.z - n.z * 1.25 }; ev.data.face = face; // the shopfront
    const depth = pl?.d || 12, inPt = (k, s) => ({ x: face.x - n.x * k + along.x * s, z: face.z - n.z * k + along.z * s });
    // the building: interior bounds from the world if it has them, else the footprint
    const B = ctx.world?.interiors?.[placeId]?.bounds;
    ev.data.inside = B ? { ...B } : pl ? { minX: pl.x - pl.w / 2, maxX: pl.x + pl.w / 2, minZ: pl.z - pl.d / 2, maxZ: pl.z + pl.d / 2 } : null;
    // the fire: just inside the shopfront, a real fire the crew can put out (and that shuts the shop)
    const fp = inPt(1.6, -1.2);
    ev.data.fire = ev.prop(fire(9), fp.x, 0, fp.z); ev.data.fire.rotation.y = at.facing || 0;
    const FX = ctx.life?.dispatch?.fx;
    ev.data.fx = ev.restoring ? FX.fires.find(f=>f.id===ev.restoring.fireId&&!f.out) : FX?.start(fp.x, fp.z, { size: 2, id: 'bakery_fire', placeId, story: 'fire', burnOut: 900 }) || null;
    if (!ev.data.fx) ctx.bus.emit('life:fire', { state: 'start', placeId, x: fp.x, z: fp.z, id: 'bakery_fire', story: 'fire', fire: null }); // no life module: the hazard still runs
    // the three who can't get out: Kit collapsed at the back, Ron going back for him, Mr Lowe frozen by the counter
    const spots = [inPt(Math.min(depth - 2, depth * 0.8), 1.5), inPt(depth * 0.55, -1.0), inPt(depth * 0.35, 2.2)];
    const who = [CAST.baker, CAST.apprentice, CAST.customer], order = [1, 0, 2]; // spots: Kit back, Ron middle, Mr Lowe front
    ev.data.people = who.map((c, i) => { const p = spots[order[i]]; const a = ev.actor(c, p.x, p.z); a.setRot(Math.atan2(n.x, n.z) + Math.PI); return a; });
    const [ron, kit, lowe] = ev.data.people;
    kit.handle?.setPose?.('sitGround'); kit.face?.(face.x, face.z);
    ron.pose('panic'); ron.face?.(kit.position.x, kit.position.z);
    if (lowe.handle) lowe.handle.setGesture?.('hunch'); else lowe.pose('panic');
    ev.data.carryables = [];
    ev.data.people.forEach((a) => {
      const nm = shortName(a.name); const cc = a.carryable(a.name, `Put ${nm} down`); ev.data.carryables.push(cc);
      ev.interactOn(a, (c) => (c.time.paused && !a.saved && !ev.carry.held ? [{ key: 'F', label: `Carry ${nm} out`, run: () => { ev.carry.pick(cc); ctx.ui?.setTrackedQuest?.(ev.qid); } }] : []), { radius: 3.4 });
    });
    ron.say(T.fire.shout[1], 3); ev.data.coughT = 4;
    ev.quest(0, at); ev.notify(T.fire.notify); ev.sfx('fire', { loop: true });
  },
  update(ev, dt) {
    const d = ev.data, sim = ev.ctx.time.simDt;
    d.fire.userData.update(sim);
    if (ev.state !== 'live') return;
    if (ev.paused && !d.saidPaused) { d.saidPaused = true; ev.say(T.fire.paused); }
    // A drop only counts while the person is safe, including when picked up again.
    for (const a of d.people) {
      const p=a.position;
      if(a.lastCheck?.x===p.x && a.lastCheck.z===p.z && a.lastCheck.held===!!(a.carried||a.handle?.carried))continue;
      a.lastCheck={x:p.x,z:p.z,held:!!(a.carried||a.handle?.carried)};
      const clear = !a.lastCheck.held && outside(d,p,ev.ctx.layout);
      if (clear === !!a.saved) continue;
      a.saved = clear;
      if (clear) {
        a.pose('idle'); a.handle?.setGesture?.(null); a.lookAt = d.face;
      } else if (a.handle) a.handle.rescued = null;
    }
    if(!ev.paused)for(const a of d.people)if(a.saved&&!a.handle?.rescued)rescued(ev,a);
    const left=d.people.filter(a=>!a.saved), all=left.length===0;
    const q=ev.story.quests.get(ev.qid);
    if(all && !ev.paused) {
      q.desc='You got Ron, Kit and Mr Lowe clear of Rise Bakery.';
      d.people[0].say(T.fire.bakerAfter,5); toMuster(ev); return ev.succeed(T.fire.successLines);
    }
    const key=ev.ctx.keys?.label?.('pause')||'Q';
    const held=left.find(a=>a.carried||a.handle?.carried), near=left.find(a=>!inShop(d,a.position));
    const action=all ? 'All three clear · '+key+' to resume' : held ? 'Put '+shortName(held.name)+' on the pavement'
      : near ? 'Move '+shortName(near.name)+(ev.ctx.layout.isOnRoad(near.position.x,near.position.z)?' out of the road':' further from the flames') : (ev.paused?'Carry ':'Pause and carry ')+left.map(a=>shortName(a.name)).join(', ')+' out';
    const cleared=d.people.filter(a=>a.saved).map(a=>shortName(a.name));
    const status=action+cleared.join();
    if(d.lastAction!==status){
      d.lastAction=status;
      q.steps[0].text=cleared.length+'/3 safe · '+action;
      q.desc=(cleared.length?'Safe outside: '+cleared.join(', ')+'. ':'')+action+'.';
      ev.story.quests.dirty=true;
      ev.marker(all?null:held ? pavement(d,d.people.indexOf(held)) : (near||left[0]).position);
    }
    if(ev.paused)return;
    if ((d.coughT -= sim) <= 0) { d.coughT = 6 + Math.random() * 5; const a = left.find(p=>!p.carried); if (a) a.say(a === d.people[1] ? '*cough*' : a === d.people[0] ? 'Kit! Can you hear me?' : "I can't see the door…", 2); }
    ev.simT += sim;
    // An arriving crew can intervene. Never claim a rescue before they actually reach the shop.
    if (!held && (d.fx?.out || ev.simT>45 && (d.fx?.water||!d.fx))) {
      const crew=!!d.fx?.water;
      for(const a of left){
        const p=pavement(d,d.people.indexOf(a)); a.setPos(p.x,p.z);
        a.saved=true; a.pose('idle'); rescued(ev,a,crew?'crew':'after');
      }
      const help=crew?'The fire crew brought out ':'As the smoke cleared, out came ';
      q.desc=(cleared.length?'You got '+cleared.join(', ')+' clear. ':'')+help+left.map(a=>shortName(a.name)).join(', ')+'.';
      d.outcome=help+left.map(a=>shortName(a.name)).join(', ')+'.';
      toMuster(ev);
      ev.fail([q.desc]);
    }
  },
};
function inShop(d,p){
  const B=d.inside;
  return B && p.x > B.minX - 0.4 && p.x < B.maxX + 0.4 && p.z > B.minZ - 0.4 && p.z < B.maxZ + 0.4;
}
function outside(d,p,L) {
  const f=d.fx || d.fire?.position;
  return !inShop(d,p) && (!f || Math.hypot(p.x-f.x,p.z-f.z)>5) && !L.isOnRoad(p.x,p.z);
}
// A clear stretch beside Rise Bakery on this side of the road. Taking the
// original straight route across the road would send them back into traffic.
function pavement(d,i){
  const along=2.6+i*1.5;
  return {x:d.face.x+d.n.x*2.85+d.n.z*along,z:d.face.z+d.n.z*2.85-d.n.x*along};
}
function toMuster(ev){
  const d=ev.data;
  d.people.forEach((a,i)=>{
    const p=pavement(d,i);
    if(Math.hypot(p.x-a.position.x,p.z-a.position.z)<13)a.walkTo?.(p.x,p.z);
  });
}

// what each of the three lived through, as they remember it: npc/scene.js puts it in their prompts (npc.rescued), so
// they can talk about the fire without identifying whoever moved them. Carried while time was
// stopped, so to them they were inside one second and on the pavement the next.
const LIVED = [
  "You went back into the smoke for Kit and couldn't see your own hands. Next thing you were out on the pavement and you can't say how.",
  "You were at the back by the ovens when the smoke came; you went down and couldn't breathe. You came round outside on the pavement, coughing, with no idea how you got there.",
  "You froze by the counter when the smoke came in and couldn't make your legs move. Then, somehow, you were outside.",
];
function rescued(ev, a, late = false) {
  const n = a.handle; if (!n) return; const i = ev.data.people.indexOf(a);
  n.rescued = { place: ev.data.fx?.placeId || 'bakery', at: ev.ctx.time.worldSeconds, text: late ? (late==="crew" ? "The fire crew got you out of the bakery." : "You made it out when the smoke cleared.") : LIVED[i] || LIVED[2], player: false };
}
