// Pixel-mode input: wheel and +/- zoom (integer steps), X toggles X-ray,
// and the camera director (follow the player, cinematic look targets, a slow pan on the title screen,
// pcam= / debug pinning). Movement itself stays in the player module: the camera rig's yaw is pinned to 0
// there (player/camera.js), so W = north and D = east with the existing maths.
const isTyping = (t) => t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable);

import { inspector } from './inspect.js';
export function makeControls(ctx, view, api) {
  const off = [];
  const on = (t, e, f, o) => { t.addEventListener(e, f, o); off.push(() => t.removeEventListener(e, f, o)); };
  const blocked = () => !!((ctx.ui?.modalOpen && !ctx.observer?.active) || ctx.ui?.titleOpen || ctx.ui?.creatorOpen);
  on(window, 'keydown', (e) => {
    if (isTyping(e.target) || e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
    if (blocked()) return;
    // by code and by key, so every layout's +/- (main row and numpad) works
    const up = e.code === 'Equal' || e.code === 'NumpadAdd' || e.key === '+' || e.key === '=';
    const dn = e.code === 'Minus' || e.code === 'NumpadSubtract' || e.key === '-' || e.key === '_';
    if (up || dn) {
      if(ctx.voyage?.step(up?1:-1)){e.preventDefault();return}
      const z0 = view.zoom; api.setZoom(view.zoom + (up ? 1 : -1)); e.preventDefault();
      ctx.ui?.toast?.(view.zoom === z0 ? (dn ? 'Zoomed out as far as it goes' : 'Zoomed in as far as it goes') : `Zoom x${view.zoom}`, { secs: 1 });
    } else if (e.code === 'KeyX') {
      ctx.rooms.upper = e.shiftKey && !(api.xray && ctx.rooms.upper);
      api.xray = e.shiftKey || !api.xray;
      ctx.ui?.toast?.(!api.xray ? 'X-ray off' : ctx.rooms.upper ? 'Flats above shops · Shift + X for street level' :
        'X-ray · Hover to inspect · Shift + X for flats', { secs: 3 });
    }
  });
  let wheelAcc = 0;
  on(window, 'wheel', (e) => {
    if (blocked() || isTyping(e.target) || e.target?.closest?.('.sp-panel,.sp-dlg,.sp-phone,[data-scroll]')) return;
    if(ctx.voyage&&!ctx.observer?.active){
      if(e.target!==ctx.renderer.domElement&&!e.target?.matches?.('.voyage'))return;
      if(ctx.voyage.wheel(e)){e.preventDefault();return}
    }
    wheelAcc += e.deltaY; if (Math.abs(wheelAcc) < 60) return;
    api.setZoom(view.zoom + (wheelAcc < 0 ? 1 : -1)); wheelAcc = 0;
  }, { passive: false });
  // HUD hint chips (the HUD's own markup; we only append two chips)
  const addHints = () => { const h = document.querySelector('.sp-hints'); if (!h || h.querySelector('[data-px]')) return !!h; h.insertAdjacentHTML('beforeend', '<span data-px><b>X</b>X-ray</span><span data-px><b>+</b><b>&minus;</b>Zoom</span>'); return true; };
  let hintTries = 0;

  // ── camera director ──
  const pin = (ctx.qp('pcam', null) || '').split(',').map(Number);
  const C = { pinned: pin.length >= 2 && pin.every(Number.isFinite) ? { x: pin[0], z: pin[1] } : null, x: 0, z: 0, init: false, titleT: 0 };
  if (C.pinned && pin[2]) view.setZoom(pin[2]);
  function target(dt) {
    const pl = ctx.player, rig = pl?.camera;
    if (C.pinned) return C.pinned;
    if (rig?.title) { C.titleT += dt; const t = C.titleT; return { x: 10 + Math.sin(t * 0.035) * 190, z: 10 + Math.sin(t * 0.023 + 1) * 120, snap: true }; }
    if (rig?.cin && rig._l) return { x: rig._l.x, z: rig._l.z };
    const subject = ctx.observer?.target;
    const watch = ctx.observer?.site || (subject?.onBus ? ctx.life.getBus() || subject.position : ctx.rooms.position(subject) || subject?.position);
    if (watch) {
      const shift = ctx.observer.shift();
      return { x:watch.x + shift.x / (16 * view.zoom), z:watch.z + (shift.z - 12) / (16 * view.zoom), snap:ctx.observer.rate > 1 };
    }
    const P = pl?.position; if (!P) return { x: 0, z: 0 };
    const dn = ctx.ui?.dialogueOpen ? ctx.ui.dialogueNpc?.position : null;
    if (dn) return { x: (P.x + dn.x) / 2, z: (P.z + dn.z) / 2 };
    const py = P.y - (ctx.pixel?.floorLift?.(P.x, P.y, P.z) || 0); // upstairs at home: the plan is drawn at ground level
    return { x: P.x, z: P.z - Math.max(0, py - 0.3) * 0.75 }; // keep raised players centred on screen
  }
  let titleZoom = null;
  function update(dt) {
    if (hintTries < 200 && !addHints()) hintTries++;
    // title screen: pull back one zoom step for the slow pan; restore the player's zoom after
    const title = !!ctx.player?.camera?.title;
    if (title && titleZoom == null) { titleZoom = view.zoom; api.setZoom(Math.max(1, view.zoom - 1)); }
    else if (!title && titleZoom != null) { api.setZoom(titleZoom); titleZoom = null; }
    const t = target(dt);
    if (!C.init || t.snapNow) { C.x = t.x; C.z = t.z; C.init = true; }
    else if (t.snap) { C.x = t.x; C.z = t.z; }
    else { const k = 1 - Math.exp(-7 * dt); C.x += (t.x - C.x) * k; C.z += (t.z - C.z) * k; if (Math.hypot(t.x - C.x, t.z - C.z) > 60) { C.x = t.x; C.z = t.z; } }
    const j = ctx.glass?.shake || 0;
    if (j && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const sway = ctx.glass.sway;
      view.setCenter(C.x + Math.sin(j * (sway ? 7 : 50)) * j * (sway ? 1.2 : 0.38), C.z + Math.sin(j * 31) * 0.18 * j);
    } else view.setCenter(C.x, C.z);
  }
  const probe=inspector(ctx,api,on,()=>blocked()||ctx.voyage?.active);
  return {
    update, C, inspect:probe.inspect,
    pinTo(x, z) { C.pinned = x == null ? null : { x, z }; C.init = false; },
    dispose() { probe.dispose(); for (const f of off) f(); },
  };
}
