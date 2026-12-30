// Story carry: pick up people/things inside the pause and put them down somewhere safer.
// Independent of the player module's own carrying; exposes `story.carry.held` so player can animate.
import { groundY, playerPos, playerFwd } from './util.js';

export class Carry {
  constructor(story) {
    this.story = story; this.ctx = story.ctx; this.held = null;
    this.ctx.bus.on('time:play', (e) => { if (e?.reason !== 'load' && this.held && !this.held.keepOnPlay) this.drop(); }); // a load clears the carry itself (story.resetTransient)
    this.ctx.interact.register({
      id: 'story_carry', kind: 'story', radius: 2.6, height: 1.2, priority: 8,
      getPosition: (out) => { const p = playerPos(this.ctx), f = playerFwd(this.ctx); return out.set(p.x + f.x * 0.8, p.y, p.z + f.z * 0.8); },
      actions: () => (this.held && !this.delegated && !this.held.noDrop ? [{ key: 'F', label: this.held.dropLabel || `Put down ${this.held.name}`, run: () => this.drop() }] : []),
    });
  }
  // When the player module offers carry(handle) we hand it the object (it animates and positions it);
  // otherwise the story carries it itself.
  pick(ent) {
    if (this.held) this.drop();
    this.held = ent; ent.onPick?.();
    const P = this.ctx.player;
    if (typeof P?.carry === 'function' && ent.object3D) {
      const h = {
        object3D: ent.object3D, story: true, name: ent.name,
        setPosition: (x, y, z) => ent.setPos(x, y, z), setRotation: (r) => ent.setRot?.(r),
        carryHeight: ent.carryY ?? 0.9, dropLabel: ent.dropLabel || `Put down ${ent.name}`,
        onDrop: ({ x, z }) => { if (this.held !== ent) return; this.held = null; this.delegated = null; this._placed(ent, x, z); },
      };
      try { if (P.carry(h)) this.delegated = h; } catch (e) { console.warn('[story] player.carry failed', e); }
    }
    this.story.log('carry', `picked ${ent.name}${this.delegated ? ' (player)' : ''}`);
    this.story.bus.emit('story:carry', { name: ent.name, held: true });
  }
  _placed(e, x, z) {
    e.setPos(x, groundY(this.ctx, x, z) + (e.restY || 0), z);
    e.onDrop?.(x, z);
    this.story.log('carry', `dropped ${e.name} at ${x.toFixed(1)},${z.toFixed(1)}`);
    this.story.bus.emit('story:carry', { name: e.name, held: false, x, z });
  }
  // Drop in front of the player (or at `at`). Returns the drop point.
  drop(at) {
    const e = this.held; if (!e) return null;
    const p = playerPos(this.ctx), f = playerFwd(this.ctx);
    let x = at?.x ?? p.x + f.x * 0.9, z = at?.z ?? p.z + f.z * 0.9;
    this.held = null;
    if (this.delegated) {
      this.delegated = null;
      const P = this.ctx.player; const before = { x: e.object3D?.position.x, z: e.object3D?.position.z };
      try { P.drop?.(); } catch {}
      if (!at && e.object3D) { x = e.object3D.position.x; z = e.object3D.position.z; } else if (!at) { x = before.x ?? x; z = before.z ?? z; }
    }
    this._placed(e, x, z);
    return { x, z };
  }
  // Hand the held thing to someone else's logic (e.g. "leave the bag on the desk"); caller positions it.
  take() {
    const e = this.held; this.held = null;
    if (this.delegated) { this.delegated = null; try { this.ctx.player?.drop?.(); } catch {} }
    if (e) this.story.bus.emit('story:carry', { name: e.name, held: false });
    return e;
  }
  isHolding(name) { return !!this.held && (!name || this.held.name === name || this.held.tag === name); }
  update() {
    const e = this.held; if (!e || this.delegated) return;
    if (this.ctx.player?.carrying && this.ctx.player.carrying !== this.delegated) return;
    const p = playerPos(this.ctx), f = playerFwd(this.ctx);
    const x = p.x + f.x * 0.75, z = p.z + f.z * 0.75;
    e.setPos(x, groundY(this.ctx, x, z) + (e.carryY ?? 0.9), z);
    e.setRot?.(Math.atan2(f.x, f.z) + (e.rotOffset || 0));
  }
}

// Wrap a plain THREE object as carryable.
export function objCarry(obj, name, { tag, carryY = 0.95, restY = 0, onPick, onDrop } = {}) {
  return { name, tag, carryY, restY, object3D: obj, setPos: (x, y, z) => obj.position.set(x, y, z), setRot: (r) => (obj.rotation.y = r), onPick, onDrop };
}
