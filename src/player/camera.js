// Camera rig: cinematics, the title orbit, the fixed debug cam (?cam=) and shake. The pixel view frames the
// shot itself (pixel/controls.js reads title, cin and the look point _l); otherwise the rig only pins the
// logical yaw to 0 so movement is screen-relative (W = north, D = east).
import * as THREE from 'three';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const FOV = 60; // nominal: the pixel view's projection ignores fov
const EASE = {
  linear: (t) => t,
  in: (t) => t * t * t,
  out: (t) => 1 - Math.pow(1 - t, 3),
  inOut: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
};
function toVec(v, out, ctx) {
  if (v == null) return null;
  if (typeof v === 'function') return toVec(v(), out, ctx);
  if (v === 'player') return out.copy(ctx.player.position).setY(ctx.player.position.y + 1.5);
  if (Array.isArray(v)) return out.set(v[0], v[1], v[2]);
  if (v.isVector3) return out.copy(v);
  if (v.position && v.position.isVector3) return out.copy(v.position).setY(v.position.y + (v.eyeHeight ?? 1.5));
  if (typeof v.x === 'number') return out.set(v.x, v.y ?? 1.5, v.z);
  return null;
}

export class CameraRig {
  constructor(ctx, player) {
    this.ctx = ctx; this.player = player; this.camera = ctx.camera;
    this.yaw = player.rotY + Math.PI; this.yawS = this.yaw;
    this.focusInit = false;
    this.mode = 'follow'; // 'follow' | 'cinematic' | 'free'
    this.fixed = ctx.qp('cam', null)?.split(',').map(Number) ?? null;
    if (this.fixed && this.fixed.length < 6) this.fixed = null;
    ctx.debug.fixedCam = this.fixed;
    this.kick = { x: 0, v: 0 }; this.pauseAmt = 0;
    this.shakeAmp = 0; this.shakeT = 0;
    this.cin = null; this.title = null;
    this._lastLook = new THREE.Vector3(); this._l = new THREE.Vector3(); this._d = new THREE.Vector3(); this._tmp = new THREE.Vector3();
    this.lastPose = { pos: new THREE.Vector3(), quat: new THREE.Quaternion(), fov: 60 };
    this.bus = ctx.bus;
    this.offs = [
      this.bus.on('time:pause', () => { this.kick.v -= 14; }),
      this.bus.on('time:play', () => { this.kick.v += 22; }),
      this.bus.on('camera:shake', (p) => this.addShake(p?.amount ?? 0.3, p?.duration ?? 0.4)),
    ];
  }

  addShake(a, d = 0.4) { this.shakeAmp = Math.max(this.shakeAmp, a); this.shakeT = Math.max(this.shakeT, d); this._shakeDur = Math.max(d, 0.01); }
  // Forward (look) direction on XZ
  get lookDir() { return this._d.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw)); }

  snapBehind(rotY) { this.yaw = this.yawS = rotY + Math.PI; }

  // ── cinematic ──
  cinematic(shots, opts = {}) {
    if (this.cin) this._endCinematic(true);
    if (!Array.isArray(shots) || !shots.length) return Promise.resolve();
    return new Promise((resolve) => {
      this.cin = { shots, i: -1, t: 0, dur: 0, resolve, opts, from: this._capture(), to: null, hold: 0, fovFrom: this.camera.fov, fovTo: this.camera.fov };
      this._prevMode = this.mode === 'cinematic' ? 'follow' : this.mode; this.mode = 'cinematic';
      if (opts.lock !== false) this.player.lockControls('cinematic');
      if (opts.letterbox !== false) this.ctx.ui?.letterbox?.(true);
      this._nextShot();
    });
  }
  skipCinematic() { if (this.cin) this._endCinematic(false); }
  _capture() {
    const look = this._l.copy(this.camera.position).addScaledVector(this.camera.getWorldDirection(this._tmp), 12);
    return { pos: this.camera.position.clone(), look: look.clone() };
  }
  _nextShot() {
    const c = this.cin; c.i++;
    if (c.i >= c.shots.length) return this._endCinematic(false);
    const s = c.shots[c.i];
    const to = { pos: new THREE.Vector3(), look: new THREE.Vector3() };
    c.getPos = () => toVec(s.pos ?? s.to?.pos, to.pos, this.ctx) || to.pos;
    c.getLook = () => toVec(s.look ?? s.to?.look, to.look, this.ctx) || to.look;
    c.getPos(); c.getLook();
    if (s.fromPos || s.from?.pos) {
      c.from = { pos: toVec(s.fromPos ?? s.from.pos, new THREE.Vector3(), this.ctx), look: toVec(s.fromLook ?? s.from?.look ?? s.look, new THREE.Vector3(), this.ctx) || c.from.look };
    } else if (s.cut) c.from = { pos: to.pos.clone(), look: to.look.clone() };
    if (!s.fromPos && !s.from?.pos && !s.cut && c.i > 0) c.from = { pos: this.camera.position.clone(), look: this._lastLook.clone() };
    c.to = to; c.t = 0; c.dur = Math.max(0.0001, s.dur ?? 2); c.hold = s.hold ?? 0; c.ease = EASE[s.ease] || EASE.inOut;
    c.fovFrom = c.fovTo; c.fovTo = s.fov ?? FOV;
    if (s.shake) this.addShake(s.shake, c.dur);
    if (s.onStart) { try { s.onStart(); } catch (e) { console.warn(e); } }
  }
  _endCinematic(cancelled) {
    const c = this.cin; if (!c) return; this.cin = null;
    this.mode = this._prevMode || 'follow';
    if (c.opts.lock !== false) this.player.unlockControls('cinematic');
    if (c.opts.letterbox !== false) this.ctx.ui?.letterbox?.(false);
    this.focusInit = false;
    c.resolve();
  }

  // ── title orbit ──
  titleMode(on) {
    if (on) { this.title = { a: -0.6, h: 0 }; this.mode = 'title'; }
    else if (this.title) {
      this.title = null; this.mode = 'follow'; this.focusInit = false;
    }
  }

  update(dt) {
    const cam = this.camera, ctx = this.ctx, pl = this.player;
    // pause punch spring
    const k = 70, c = 11;
    this.kick.v += (-k * this.kick.x - c * this.kick.v) * dt; this.kick.x += this.kick.v * dt;
    this.pauseAmt += ((ctx.time.paused ? 1 : 0) - this.pauseAmt) * (1 - Math.exp(-3 * dt));
    const baseFov = FOV;
    let fov = baseFov + this.kick.x * 0.6 - 2.5 * this.pauseAmt;

    if (this.fixed) {
      const f = this.fixed; cam.position.set(f[0], f[1], f[2]); cam.lookAt(f[3], f[4], f[5]);
      this._setFov(baseFov); return;
    }
    if (this.mode === 'free') { return; }

    if (this.title) {
      const T = this.title; T.a += dt * 0.045; T.h += dt;
      const R = 205 + Math.sin(T.h * 0.11) * 18, cx = 10, cz = 30;
      cam.position.set(cx + Math.sin(T.a) * R, 66 + Math.sin(T.h * 0.17) * 8, cz + Math.cos(T.a) * R * 0.8 - 20);
      cam.lookAt(cx, 10, cz - 20);
      this._setFov(52); this._record(); return;
    }

    if (this.cin) {
      const ci = this.cin;
      if (ci.t < ci.dur) ci.t = Math.min(ci.dur, ci.t + dt);
      else { ci.hold -= dt; if (ci.hold <= 0) { this._nextShot(); if (!this.cin) { /* ended */ } } }
      if (this.cin) {
        const e = ci.ease(clamp(ci.t / ci.dur, 0, 1));
        const toP = ci.getPos(), toL = ci.getLook();
        cam.position.lerpVectors(ci.from.pos, toP, e);
        this._l.lerpVectors(ci.from.look, toL, e); cam.lookAt(this._l);
        this._lastLook.copy(this._l);
        fov = lerp(ci.fovFrom, ci.fovTo, e) + this.kick.x * 0.3;
        if (this.shakeT > 0) this._applyShake(dt);
        this._setFov(fov); this._record(); return;
      }
    }

    // the pixel view frames the shot itself (pixel/controls.js): pin the logical yaw to 0 and publish the look point
    this.yaw = this.yawS = 0; this.focusInit = false; this._l.copy(pl.position); this._record();
  }

  _applyShake(dt, v) {
    this.shakeT -= dt; const a = this.shakeAmp * clamp(this.shakeT / (this._shakeDur || 0.4), 0, 1);
    if (this.shakeT <= 0) this.shakeAmp = 0;
    const t = performance.now() * 0.05;
    const tgt = v || this.camera.position;
    tgt.x += Math.sin(t * 1.3) * a * 0.25; tgt.y += Math.sin(t * 1.9 + 1) * a * 0.2; tgt.z += Math.cos(t * 1.1) * a * 0.25;
  }
  _setFov(f) { const cam = this.camera; if (Math.abs(cam.fov - f) > 0.01) { cam.fov = f; cam.updateProjectionMatrix(); } }
  _record() { this.lastPose.pos.copy(this.camera.position); this.lastPose.quat.copy(this.camera.quaternion); }
  dispose() { for (const o of this.offs) o(); }
}
