// Actor: one story character. Wraps a real npc handle (ctx.npcs.spawn) when the npc module
// can provide one, otherwise drives a procedural stand-in figure owned by the story.
import * as THREE from 'three';
import { call, groundY, playerPos } from './util.js';

let bubbleRoot = null;
function bubbles() {
  if (bubbleRoot) return bubbleRoot;
  const host = document.getElementById('ui-root') || document.body;
  bubbleRoot = document.createElement('div');
  bubbleRoot.style.cssText = 'position:absolute;inset:0;pointer-events:none;overflow:hidden;z-index:4';
  bubbleRoot.className = 'story-bubbles';
  host.appendChild(bubbleRoot);
  return bubbleRoot;
}

export class Actor {
  constructor(story, spec, opts = {}) {
    this.story = story; this.ctx = story.ctx; this.spec = spec;
    this.id = spec.id; this.name = spec.name;
    this.livesInPause = !!opts.livesInPause;
    this.handle = null; this.fig = null;
    const ctx = this.ctx;
    const x = opts.x ?? 0, z = opts.z ?? 0;
    if (!opts.fallback && !this.livesInPause && typeof ctx.npcs?.spawn === 'function' && ctx.qp('storynpc', '1') !== '0') {
      try { this.handle = ctx.npcs.spawn(npcSpec(spec, x, z)) || null; } catch (e) { console.warn('[story] npcs.spawn failed', e); this.handle = null; }
      if (this.handle && !this.handle.position && !this.handle.object3D) this.handle = null;
    }
    if (!this.handle) {
      // a stand-in figure owned by the story: a plain node plus pose / height; the pixel view draws it
      this.fig = { root: new THREE.Object3D(), pose: 'idle', height: spec.appearance?.height || 1.72 };
      this.fig.root.name = `story:${this.id}`; this.fig.root.userData.storyActor = this.id;
      ctx.scene.add(this.fig.root);
    }
    this.target = null; this.speed = 1.4; this.running = false; this._arrive = null;
    this.carried = false; this.lookAt = null; this.bubble = null; this.bubbleT = 0;
    this.setPos(x, z);
    if (opts.rotY != null) this.setRot(opts.rotY);
  }
  get isReal() { return !!this.handle; }
  get object3D() { return this.handle?.object3D || this.fig?.root; }
  get position() { return this.handle?.position || this.handle?.object3D?.position || this.fig.root.position; }

  setPos(x, z, y) {
    const yy = y ?? groundY(this.ctx, x, z);
    if (this.handle) {
      const h = this.handle;
      if (typeof h.teleport === 'function' && y == null) { call(h, 'teleport', x, z); return; }
      h.position?.set?.(x, yy, z);
      const o = h.object3D; if (o && o.position !== h.position) o.position.set(x, yy, z);
      h._dirty = true;
    } else this.fig.root.position.set(x, yy, z);
  }
  setRot(ry) {
    const h = this.handle;
    if (h && 'yaw' in h) { h.yaw = ry; h._dirty = true; return; }
    const o = this.object3D; if (o) o.rotation.y = ry;
  }
  face(x, z) { const p = this.position; if (Math.hypot(x - p.x, z - p.z) > 0.01) this.setRot(Math.atan2(x - p.x, z - p.z)); }
  setVisible(v) { const o = this.object3D; if (o) o.visible = v; if (this.handle) this.handle.noInteract = !v; }
  pose(name) {
    if (this.fig) { this.fig.pose = name; return; }
    const h = this.handle;
    if (name === 'sit') { call(h, 'setOverride', { type: 'sit', at: { x: this.position.x, z: this.position.z } }); return; }
    if (name === 'fallen') { call(h, 'setOverride', { type: 'idle' }); h.animMode = 'lie'; h._dirty = true; return; }
    if (h.animMode === 'lie' && name === 'idle') h.animMode = 'idle';
    call(h, 'setGesture', name === 'cheer' || name === 'panic' ? 'wave' : name === 'reach' ? 'arms' : null);
  }
  // Walk somewhere. `direct` = straight line, story-driven (scripted beats). Resolves on arrival.
  walkTo(x, z, { run = false, direct = false, speed } = {}) {
    if(this.restoring)return;
    this.routeIntent={x,z,run,direct,speed};
    if (this.handle && typeof this.handle.goTo === 'function') {
      try { const tok = (this._walkTok = (this._walkTok || 0) + 1); this.realGoing = true; return Promise.resolve(this.handle.goTo(x, z, { run, direct, speed })).catch(() => {}).finally(() => { if (this._walkTok === tok) this.realGoing = false; }); } catch { /* fall through */ }
    }
    this.path = null;
    const p = this.position;
    if (!direct && Math.hypot(x - p.x, z - p.z) > 12) {
      // follow the pavement graph like everyone else (fallback figures only)
      const wp = this.ctx.layout.findPath(p.x, p.z, x, z);
      if (wp.length > 1) { this.path = wp.slice(1).map((w) => ({ x: w.x, z: w.z })); x = this.path[0].x; z = this.path[0].z; }
    }
    this.target = { x, z }; this.running = run; this.speed = speed ?? (run ? 4.2 : 1.4);
    return new Promise((res) => { this._arrive = res; });
  }
  stop() {
    this.target = null; this.path = null; const r = this._arrive; this._arrive = null; r?.();
    if (this.handle && this.realGoing) { this.realGoing = false; call(this.handle, 'setOverride', { type: 'idle' }); }
  }
  get moving() { return !!this.target || !!this.realGoing; }
  _reached() { if (this.path?.length > 1) { this.path.shift(); this.target = { ...this.path[0] }; return; } this.stop(); }
  release() { call(this.handle, 'setOverride', null); }
  hold() { call(this.handle, 'setOverride', { type: 'idle' }); }

  say(text, secs = 4) {
    if(this.restoring)return;
    this.story.log('say', `${this.name}: ${text}`);
    if (this.handle && typeof this.handle.say === 'function') { call(this.handle, 'say', text, secs); return; }
    if (!this.bubble) {
      this.bubble = document.createElement('div');
      this.bubble.style.cssText = 'position:absolute;transform:translate(-50%,-100%);max-width:260px;padding:7px 11px;border-radius:12px;background:rgba(243,237,226,.94);color:#14181f;font:500 13px/1.35 Inter,system-ui,sans-serif;box-shadow:0 4px 16px rgba(0,0,0,.25);transition:opacity .3s;white-space:normal;text-align:center';
      bubbles().appendChild(this.bubble);
    }
    this.bubble.textContent = text; this.bubble.style.opacity = '1'; this.bubbleT = secs;
  }

  update(dt) {
    const ctx = this.ctx;
    const sim = this.livesInPause ? (ctx.time.paused ? dt : 0) : ctx.time.simDt;
    let moving = 0;
    if (this.target && !this.carried && sim > 0) {
      const p = this.position; const dx = this.target.x - p.x, dz = this.target.z - p.z; const d = Math.hypot(dx, dz);
      const step = this.speed * sim;
      if (d <= step || d < 0.05) { this.setPos(this.target.x, this.target.z, groundY(ctx, this.target.x, this.target.z)); this._reached(); }
      else { const nx = p.x + (dx / d) * step, nz = p.z + (dz / d) * step; this.setPos(nx, nz, groundY(ctx, nx, nz)); this.setRot(Math.atan2(dx, dz)); moving = 1; }
    } else if (this.target && this.carried) this.target = null;
    if (this.handle) this.handle.lookAt = this.lookAt && !this.carried ? { x: this.lookAt.x, z: this.lookAt.z } : null;
    if (this.fig) {
      if (this.carried) this.fig.pose = 'carried'; else if (this.fig.pose === 'carried') this.fig.pose = 'idle';
      if (this.lookAt && !moving && sim > 0) {
        const p = this.position; const want = Math.atan2(this.lookAt.x - p.x, this.lookAt.z - p.z);
        let d = want - this.fig.root.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d));
        this.fig.root.rotation.y += d * Math.min(1, sim * 4);
      }
    }
    if (this.bubble) this._bubble(dt);
  }
  _bubble(dt) {
    this.bubbleT -= dt;
    if (this.bubbleT <= 0) { this.bubble.style.opacity = '0'; return; }
    const v = new THREE.Vector3().copy(this.position); v.y += (this.fig?.height || 1.75) + 0.45;
    const o = this.ctx.pixel?.project(v.x, v.y, v.z) ?? { x: 0, y: 0, visible: false }; // the pixel view's projection
    this.bubble.style.display = o.visible && this.object3D?.visible !== false ? 'block' : 'none';
    this.bubble.style.left = `${o.x}px`; this.bubble.style.top = `${o.y}px`;
  }
  distToPlayer() { const p = this.position, q = playerPos(this.ctx); return Math.hypot(p.x - q.x, p.z - q.z); }

  // Interface for the story carry system.
  carryable(label, dropLabel) {
    return {
      name: label || this.name, dropLabel, carryY: 0.25, actor: this, object3D: this.object3D,
      setPos: (x, y, z) => this.setPos(x, z, y),
      setRot: (r) => this.setRot(r),
      onPick: () => { this.carried = true; this.target = null; this.path = null; if (this.handle) { call(this.handle, 'setOverride', { type: 'idle' }); this.handle.carried = true; } },
      onDrop: () => { this.carried = false; if (this.handle) { this.handle.carried = false; this.handle._dirty = true; } },
    };
  }

  remove() {
    if (this.bubble) { this.bubble.remove(); this.bubble = null; }
    if (this.fig) { this.ctx.scene.remove(this.fig.root); return; }
    const n = this.ctx.npcs;
    if (typeof n?.despawn === 'function') call(n, 'despawn', this.handle.id);
    else if (typeof n?.remove === 'function') call(n, 'remove', this.handle.id);
    else { this.setVisible(false); call(this.handle, 'setOverride', { type: 'hide' }); }
  }
}

// ── real-npc adapters ──
const HAIR = { bob: 'bob', short: 'short', long: 'long', bun: 'bun', ponytail: 'pony', pigtails: 'pony', curls: 'curly', puffs: 'afro', swept: 'short', bald: 'balding' };
const VALID_TRAITS = ['cheerful', 'grumpy', 'shy', 'chatty', 'nosy', 'anxious', 'kind', 'proud', 'dreamy', 'blunt', 'funny', 'careful', 'restless'];
export function toNpcLook(a = {}) {
  const o = {}; const k = a.topKind; const acc = new Set(a.accessories || []);
  if (a.height) o.H = a.height;
  if (a.skin) o.skin = a.skin;
  if (a.hairStyle) o.hair = HAIR[a.hairStyle] ?? 'short';
  if (a.hair) o.hairColor = a.hair;
  if (['jacket', 'coat', 'tweed', 'blazer', 'suit', 'cardigan', 'hoodie'].includes(k)) { o.coat = { len: k === 'coat' ? 0.6 : k === 'tweed' ? 0.45 : 0.36, color: a.top }; o.top = a.inner || a.top; }
  else { if (a.top) o.top = a.top; o.coat = null; }
  if (k === 'apron') { o.apron = a.top; o.top = a.inner || '#e7dcc6'; }
  o.vest = k === 'hivis' ? { color: '#e46b2f', band: '#c9ced4' } : null;
  o.skirt = k === 'dress' ? { len: 0.55, color: a.bottom || a.top } : null;
  if (a.bottom) o.legs = a.bottom; if (a.shoes) o.shoes = a.shoes;
  o.hat = acc.has('policehat') ? 'custodian' : acc.has('chefhat') ? 'bakers' : acc.has('cap') ? 'flatcap' : acc.has('hat') ? 'bowler' : acc.has('balaclava') ? 'beanie' : null;
  o.hatColor = acc.has('policehat') ? '#16181e' : acc.has('balaclava') ? '#16181c' : acc.has('chefhat') ? '#f6f2ea' : '#3a3530';
  if (acc.has('policehat')) o.vest = { color: '#d7f03a', band: '#c9ced4' };
  o.glasses = acc.has('glasses') ? '#2a2420' : null;
  o.tie = acc.has('tie') || k === 'suit' ? '#8a1f2a' : null;
  o.bag = acc.has('backpack') ? 'backpack' : acc.has('handbag') || acc.has('shoppingbag') || a.bag ? 'shoulder' : null;
  if (a.bag) o.bagColor = a.bag;
  o.umbrella = null; o.cane = false; o.habit = null; o.scarf = null; o.beard = null;
  return o;
}
function npcSpec(spec, x, z) {
  const out = { id: spec.id, name: spec.name, age: spec.age > 120 ? 30 : spec.age, sex: spec.sex, job: spec.job, home: spec.home, work: spec.work, role: 'story',
    pos: { x, z }, appearance: toNpcLook(spec.appearance), traits: (spec.traits || []).filter((t) => VALID_TRAITS.includes(t)) };
  if (!out.traits.length) delete out.traits;
  if (spec.persona) out.persona = { backstory: [spec.persona, spec.storyNotes].filter(Boolean).join(' '), secret: spec.secret || undefined, want: spec.want, worry: spec.worry };
  for (const k of Object.keys(out.persona || {})) if (out.persona[k] === undefined) delete out.persona[k];
  return out;
}
