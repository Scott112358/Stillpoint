// Player interactions with townsfolk via ctx.interact.
//  running → E Talk
//  paused  → E Read the moment · F Move them (carry) · G Check their pockets/bag
// Exposes a carry handle {object3D, setPosition, setRotation, putDown} for the player module.
import { settlePose } from './anim.js';
import { ITEMS } from '../player/needs.js';
import { giftAction } from './handover.js';
import { ambulanceAction } from '../phones/casualties.js';
import { makePocket, UNEASE } from './pockets.js';
import { confusedLine, pocketLine } from './lines.js';

export class Actions {
  constructor(sys) { this.sys = sys; this.ctx = sys.ctx; this.carrying = null; this.moved = new Set(); this.robbed = new Map(); }
  rnd() { return this.sys.rnd(); }
  register(npc) {
    const ctx = this.ctx;
    npc._unreg = ctx.interact.register({
      id: `npc:${npc.id}`, kind: 'npc', radius: 2.4, height: (npc.look.H || 1.7) + 0.25, priority: npc.role === 'story' ? 0.5 : 0, npc,
      getPosition: (out) => {
        // The path to a rural shift ends at the lane. Use the worker's
        // indoor station for nearby prompts, as the renderer does.
        const p=ctx.rooms?.position?.(npc) || npc.position;
        return out.set(p.x,p.y,p.z);
      },
      actions: (c) => this.actionsFor(npc, c),
    });
  }
  actionsFor(npc, ctx) {
    if (npc.hidden || npc.noInteract) return [];
    // The tutorial provides Nell’s actions. The generic picker must not lift her again after rescue.
    if (npc.id === 'nell' && ctx.story?.prologueRunning && ctx.time.paused) return [];
    const they = npc.sex === 'f' ? 'her' : npc.sex === 'm' ? 'him' : 'them';
    if (this.carrying === npc) return [{ key: 'F', label: `Put ${they} down`, run: () => this.putDown() }];
    const room=ctx.rooms?.position?.(npc);
    if (room ? room.private || !ctx.rooms.visible(npc) : npc.extHidden || ctx.rooms?.obscured?.(npc)) return [];
    // X-ray reveals a person but never grants physical access through a wall.
    const p=ctx.player?.position, q=room || npc.position;
    if (p && q && ctx.world?.isIndoors && ctx.world.isIndoors(p.x,p.z,p.y)!==ctx.world.isIndoors(q.x,q.z,q.y)) return [];
    if (ctx.time.paused) {
      if (this.carrying) return [{ key: 'E', label: 'Read the moment', run: () => this.sys.mind.readMoment(npc) }];
      return [
        { key: 'E', label: 'Read the moment', run: () => this.sys.mind.readMoment(npc) },
        { key: 'F', label: `Move ${they}`, run: () => this.pickUp(npc) },
        { key: 'G', label: npc.look.bag && npc.look.bag !== 'backpack' ? 'Check their bag' : 'Check their pockets', run: () => this.pockets(npc) },
      ];
    }
    if (npc.life?.collapsed) {
      const call=ambulanceAction(ctx,npc);
      return call ? [call] : [];
    }
    if (npc.talkingToPlayer || npc.animMode === 'lie' || npc.carried) return [];
    const talk={ key: 'E', talk: true, label: npc.metPlayer ? `Talk to ${npc.first}` : 'Talk', run: () => this.sys.mind.talk(npc) };
    const gift=giftAction(ctx,npc);
    const actions=[talk],aid=ctx.town?.society?.neighbours;
    if(npc.doorScene?.player && aid?.offer(npc.home)===npc)actions.push({key:'F',label:'Share a loaf with the household',
      run:()=>npc.doorScene?.player && aid.offer(npc.home)===npc && aid.give(npc.home)});
    if(gift)actions.push(gift);
    return actions;
  }

  // ── carrying ─────────────────────────────────────────
  carryHandle(npc) {
    if (!npc) return null;
    const self = this;
    return {
      kind: 'npc', id: npc.id, npc, name: npc.name, object3D: npc.object3D, weight: npc.look.kid ? 0.4 : 1,
      carryHeight: 0.14, carryDist: 0.85, dropDist: 1.0, radius: 0.35,
      dropLabel: `Put ${npc.sex === 'f' ? 'her' : npc.sex === 'm' ? 'him' : 'them'} down`,
      onDrop: (p) => self.endCarry(npc, p?.x, p?.z),
      setPosition(x, y, z) { npc.position.set(x, y ?? npc.position.y, z); npc._dirty = true; },
      setRotation(yaw) { npc.yaw = yaw; npc._dirty = true; },
      getPosition(out) { return out.copy(npc.position); },
      pickUp() { self.beginCarry(npc); },
      putDown(x, z, yaw) { self.endCarry(npc, x, z, yaw); },
      drop(x, z, yaw) { self.endCarry(npc, x, z, yaw); },
    };
  }
  pickUp(npc) {
    const h = this.carryHandle(npc); const P = this.ctx.player;
    this.beginCarry(npc);
    // let the player module own the carry if it can; otherwise we carry them ourselves
    let external = false;
    try { for (const fn of ['carry', 'pickUp', 'startCarry']) if (typeof P?.[fn] === 'function') { const r = P[fn](h); external = r !== false; break; } } catch { external = false; }
    if (external) { npc.yaw = Math.atan2(P.forward?.x ?? 0, P.forward?.z ?? 1) + Math.PI; }
    this.external = external;
    this.ctx.ui?.toast?.(`You lift ${npc.first}. ${npc.look.kid ? 'Light as a coat.' : 'Heavier than you expected, and utterly still.'}`);
    this.ctx.bus.emit('npc:carried', { npc, handle: h });
  }
  beginCarry(npc) {
    if (this.carrying && this.carrying !== npc) this.endCarry(this.carrying);
    // While time is stopped a person can be moved from the doorstep.
    // A stale goodbye mustn't hide them at the place they're put down.
    if(npc.doorScene?.player){npc.doorScene=null;npc.at=null;npc.inside=false;}
    this.carrying = npc; npc.carried = true; this.moved.add(npc); npc.movedFrom = { x: npc.position.x, z: npc.position.z };
    this.sys.social.endChat(npc); this.sys.walker.stop(npc);
  }
  putDown() {
    const npc = this.carrying; if (!npc) return;
    const P = this.ctx.player;
    if (this.external && P?.carrying && P.carrying.npc === npc) { try { for (const fn of ['drop', 'putDown', 'dropCarry', 'stopCarry']) if (typeof P[fn] === 'function') { P[fn](); break; } } catch {} }
    this.endCarry(npc);
  }
  endCarry(npc, x, z, yaw) {
    if (!npc || !npc.carried) return;
    npc.carried = false; if (this.carrying === npc) this.carrying = null;
    if (Number.isFinite(x)) { npc.position.x = x; npc.position.z = z; }
    if (Number.isFinite(yaw)) npc.yaw = yaw;
    const W = this.ctx.world;
    try { if (W?.collide) { const c = W.collide(npc.position.x, npc.position.z, 0.3); npc.position.x = c.x; npc.position.z = c.z; } } catch {}
    let y = 0; try { y = W?.groundHeight ? W.groundHeight(npc.position.x, npc.position.z) : (this.ctx.layout.isOnRoad(npc.position.x, npc.position.z) ? 0 : this.ctx.layout.KERB_H); } catch {}
    npc.position.y = Number.isFinite(y) ? y : 0;
    // a sensible pose: feet together, standing
    npc.animMode = 'idle'; npc.speed = 0; npc.anim.vs = 0; settlePose(npc.pose); npc._dirty = true;
    // whatever they were doing has been interrupted
    this.sys.walker.stop(npc);
    if (npc.override?.type === 'goTo') { const r = npc.override._resolve; npc.override = { type: 'idle' }; r?.(false); }
    else if (!npc.override) { npc.goalBlock = null; npc.goal = null; npc.settled = false; }
    npc.wasMoved = true;
    this.ctx.bus.emit('npc:dropped', { npc, x: npc.position.x, z: npc.position.z, from: npc.movedFrom });
  }
  update(dt) {
    const npc = this.carrying; if (!npc || this.external) return;
    const P = this.ctx.player; if (!P?.position) return;
    const f = P.forward || { x: 0, z: -1 };
    const fl = Math.hypot(f.x, f.z) || 1;
    const x = P.position.x + (f.x / fl) * 0.8, z = P.position.z + (f.z / fl) * 0.8;
    let gy = 0; try { gy = this.ctx.world?.groundHeight ? this.ctx.world.groundHeight(x, z) : 0; } catch {}
    npc.position.set(x, (Number.isFinite(gy) ? gy : 0) + 0.15, z);
    npc.yaw = Math.atan2(f.x, f.z) + Math.PI; npc._dirty = true;
  }

  // ── pockets ──────────────────────────────────────────
  ensurePocket(npc) { if (!npc.pocket) npc.pocket = makePocket(this.ctx.rng.fork(npc.rngSeed % 100000 | 0), npc); return npc.pocket; }
  async pockets(npc) {
    const ctx = this.ctx, ui = ctx.ui; const items = this.ensurePocket(npc);
    npc.pocketsChecked = (npc.pocketsChecked || 0) + 1;
    ctx.bus.emit('npc:pockets', { npc, items });
    const where = npc.look.bag && npc.look.bag !== 'backpack' ? `${npc.first}'s bag` : `${npc.first}'s pockets`;
    const unease = UNEASE[Math.floor(this.rnd() * UNEASE.length)];
    if (!items.length) { ui?.toast?.(`${where}: nothing but fluff. ${unease}`); return; }
    const inv = ctx.player?.inventory; const mine = (() => { try { return inv?.list?.() || []; } catch { return []; } })();
    const opts = items.flatMap((it, i) => it.commitment?[]:[{ label: `Take ${it.name}`, value: `take:${i}`, hint: it.desc }]);
    if (mine.length) opts.push({ label: 'Leave something of yours', value: 'leave' });
    opts.push({ label: 'Put it all back', value: 'none' });
    const text = items.map((it) => `${it.name}: ${it.desc || ITEMS[it.id]?.desc || 'In their pocket.'}`).join('\n');
    let v = 'none';
    if (ui?.showChoice) {
      try { v = await ui.showChoice({ title: where, text: unease, options: opts }); } catch { v = 'none'; }
    } else { ui?.toast?.(`${where}: ${items.map((i) => i.name).join(', ')}`); return; }
    if (typeof v === 'string' && v.startsWith('take:')) {
      const it = items[+v.slice(5)]; if (!it||it.commitment) return;
      items.splice(items.indexOf(it), 1);
      try { inv?.add?.({ ...it, ...ITEMS[it.id], from: npc.name, takenFrom: npc.id },1); } catch {}
      this.robbed.set(npc, it);
      ctx.ui?.toast?.(`You took ${it.name}. ${npc.first} doesn't move.`);
      ctx.bus.emit('npc:took', { npc, item: it });
    } else if (v === 'leave' && mine.length) {
      let pickId = mine[0]?.id;
      if (mine.length > 1) { try { pickId = await ui.showChoice({ title: `Leave what with ${npc.first}?`, options: mine.slice(0, 6).map((m) => ({ label: m.name || m.id, value: m.id })) }); } catch {} }
      const it = mine.find((m) => m.id === pickId); if (!it) return;
      try { inv?.remove?.(it.id); } catch {}
      items.push({ ...it, qty:1, left: true });
      npc.foundGift = it;
      ctx.ui?.toast?.(`You slip ${it.name || 'it'} into ${where}.`);
      ctx.bus.emit('npc:left', { npc, item: it });
    }
  }

  // ── pause / play ─────────────────────────────────────
  onPlay(e) {
    if (this.carrying) { const n = this.carrying; this.putDown(); n.wasMoved = true; }
    if (e?.reason === 'load') { for (const npc of this.moved) npc.wasMoved = false; this.moved.clear(); this.robbed.clear(); return; } // no "funny turns" from loading a save
    const r = () => this.rnd();
    for (const npc of this.moved) {
      if (!npc.wasMoved) continue; npc.wasMoved = false;
      const d = npc.movedFrom ? Math.hypot(npc.position.x - npc.movedFrom.x, npc.position.z - npc.movedFrom.z) : 0;
      if (d < 0.4) continue;
      this.sys.later(0.5 + r() * 0.8, () => { this.sys.say(npc, confusedLine(r, npc), 3); npc.gestureTemp = { g: 'arms', t: 1.5 }; });
      this.sys.social.remember(npc, d > 3 ? 'Lost a second somewhere today. One moment I was walking, the next I was stood somewhere else.' : 'Had a funny turn. Felt like the world hiccupped.', { notable: d > 3 });
    }
    this.moved.clear();
    for (const [npc, it] of this.robbed) {
      this.sys.later(15 + r() * 45, () => { if (!npc.hidden) this.sys.say(npc, pocketLine(r, npc, it.name.replace(/^(a|an|some|the) /, '')), 3.5); this.sys.social.remember(npc, `Lost ${it.name} today. Could have sworn I had it on me.`, { notable: !!it.revealing }); });
    }
    this.robbed.clear();
    for (const npc of this.sys.list) if (npc.foundGift) {
      const it = npc.foundGift; npc.foundGift = null;
      this.sys.later(20 + r() * 60, () => { if (!npc.hidden) this.sys.say(npc, 'Where did this come from?', 3); this.sys.social.remember(npc, `Found ${it.name || 'something'} in my pocket. No idea how it got there.`, { notable: true }); });
    }
  }
}
