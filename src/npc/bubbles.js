// Lightweight floating text above heads: speech (freezes with the world) and thoughts
// (shown while paused, in the frost colour). DOM elements pooled, positioned by projection.

import { aboveUmbrella } from './umbrella.js';

const CSS = `
.npcb-root{position:fixed;inset:0;pointer-events:none;z-index:5;overflow:hidden}
.npcb{position:absolute;left:0;top:0;max-width:240px;padding:7px 11px 8px;border-radius:14px;background:rgba(243,237,226,.94);color:#14181f;
 font:500 13px/1.32 Inter,system-ui,sans-serif;box-shadow:0 4px 18px rgba(20,24,31,.22);opacity:0;transition:opacity .35s ease;white-space:normal;text-align:center;will-change:transform}
.npcb::after{content:'';position:absolute;left:50%;bottom:-6px;margin-left:-6px;border:6px solid transparent;border-bottom:0;border-top-color:rgba(243,237,226,.94)}
.npcb.on{opacity:1}
.npcb .who{display:block;font:600 10px/1 Inter,sans-serif;letter-spacing:.08em;text-transform:uppercase;color:#c2593b;margin-bottom:3px}
.npcb.thought{background:rgba(16,22,34,.82);color:#e6f0ff;font:italic 400 15px/1.38 Fraunces,Georgia,serif;max-width:300px;border:1px solid rgba(207,227,255,.35);
 box-shadow:0 0 24px rgba(207,227,255,.25)}
.npcb.thought::after{border-top-color:rgba(16,22,34,.82)}
.npcb.thought .who{color:#cfe3ff;font-style:normal}
.npcb.shout{font-weight:700;background:rgba(255,246,228,.97)}
.npcb.faint{opacity:.0}
`;

export class Bubbles {
  constructor(ctx) {
    this.ctx = ctx; this.list = [];
    const style = document.createElement('style'); style.textContent = CSS; document.head.appendChild(style); this.style = style;
    this.root = document.createElement('div'); this.root.className = 'npcb-root';
    (document.getElementById('ui-root') || document.body).appendChild(this.root);
    this.max = 10;
  }
  // kind: 'speech' | 'thought' | 'shout'. clock: 'sim' (freezes) | 'real'.
  show(npc, text, { secs = 4, kind = 'speech', clock = kind === 'thought' ? 'real' : 'sim', who = null } = {}) {
    if (!text) return null;
    // one bubble per npc: replace
    for (const b of this.list) if (b.npc === npc && !b.dead) this._kill(b);
    const el = document.createElement('div'); el.className = `npcb ${kind}`;
    const sk = this.ctx.pixel?.bubbleSkin; // pixel view: the art's tag-style bubbles (same class names)
    if (sk) { if (!this.skinned) { this.style.textContent = sk.css; this.skinned = true; } sk.fill(el, { who, text, kind }); }
    else {
      if (who) { const w = document.createElement('span'); w.className = 'who'; w.textContent = who; el.appendChild(w); }
      el.appendChild(document.createTextNode(text));
    }
    this.root.appendChild(el);
    const b = { npc, el, text, life: secs, clock, kind, dead: false, shown: false };
    this.list.push(b);
    requestAnimationFrame(() => { if (!b.dead) el.classList.add('on'); });
    return b;
  }
  has(npc) { return this.list.some((b) => b.npc === npc && !b.dead); }
  clear(npc) { for (const b of this.list) if (!npc || b.npc === npc) this._kill(b); }
  _kill(b) { if (b.dead) return; b.dead = true; b.el.classList.remove('on'); setTimeout(() => b.el.remove(), 400); }
  update(dt, simDt, draw=true) {
    const cam = this.ctx.camera;
    const cp = cam.position;
    // nearest first so the cap keeps the relevant ones
    this.list = this.list.filter((b) => !b.dead || b.el.isConnected);
    const live = this.list.filter((b) => !b.dead);
    for (const b of live) { b.life -= b.clock === 'real' ? dt : simDt; if (b.life <= 0) this._kill(b); b.dist = b.npc.position.distanceTo(cp); }
    if(!draw)return;
    live.sort((a, b2) => a.dist - b2.dist);
    let n = 0;
    for (const b of live) {
      if (b.dead) continue;
      const npc = b.npc; const maxD = b.kind === 'thought' ? 70 : 38;
      const room = this.ctx.rooms?.position(npc);
      const outside = !room && !npc.inside && this.ctx.world?.playerIndoors && !this.ctx.observer?.target;
      const hidden = outside || (room ? room.private || !this.ctx.rooms.visible(npc) : npc.hidden || npc.extHidden || this.ctx.rooms?.obscured(npc)) ||
        npc.despawned || b.dist > maxD || n >= this.max;
      if (hidden) { sty(b, 'visibility', 'hidden'); continue; }
      // The drawn seated torso drops much less than the old rig's hip offset.
      const p = room || npc.position;
      const seated = (room?.pose || npc.animMode) === 'sit';
      const head = (npc.rig?.d?.H ?? 1.7) + (seated ? .06 : .25);
      const top = room ? head : aboveUmbrella(npc,this.ctx.world?.weather,head);
      // screen position from the pixel view; bubbles keep one size
      const o = this.ctx.pixel?.project(p.x, p.y + top, p.z, this._po || (this._po = {}));
      if (!o?.visible) { sty(b, 'visibility', 'hidden'); continue; }
      const x = o.x;
      let y = o.y - (npc.talkingToPlayer ? 37 : 15);
      // Keep both the speech tail and the observer arrow clear of the text.
      const target = this.ctx.observer?.target;
      if (target) {
        const q = this.ctx.rooms?.position(target) || target.position;
        const mark = this.ctx.pixel.project(q.x, (q.y || 0) + aboveUmbrella(target,this.ctx.world?.weather,2.15), q.z);
        if (mark.visible && Math.abs(x - mark.x) < 160 && Math.abs(y - mark.y) < 78) y = Math.min(y, mark.y - 38);
      }
      n++;
      sty(b, 'visibility', 'visible');
      sty(b, 'transform', `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,-100%)`);
      sty(b, 'transformOrigin', '50% 100%');
      sty(b, 'zIndex', String(1000 - Math.round(b.dist)));
    }
  }
}
// perf: inline-style write only when the value changes (unchanged writes still cost style work)
function sty(b, k, v) { const c = b._sty || (b._sty = {}); if (c[k] !== v) { c[k] = v; b.el.style[k] = v; } }
