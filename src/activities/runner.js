// The activity runner: one activity at a time. It anchors the player on a spot, faces them, locks their
// controls, shows a pose (pixel view) and an optional progress bar, ticks the activity on REAL dt (it is the
// player's own time: it runs inside the pause too) and ends it on completion, cancel (movement keys / Esc)
// or stop(). World-side effects (water, steam, fish biting) are the activity's job and use ctx.time.simDt.
export function makeRunner(ctx, A) {
  let cur = null;
  const bar = document.createElement('div'); bar.className = 'sp-act-bar'; bar.innerHTML = '<b></b><i><u></u></i>';
  const st = document.createElement('style'); st.textContent = `
.sp-act-bar{position:fixed;left:0;top:0;z-index:30;pointer-events:none;transform:translate(-50%,-100%);display:none;flex-direction:column;align-items:center;gap:3px;font:600 11px Inter,system-ui,sans-serif;color:#f3ede2;text-shadow:0 1px 2px #14181f}
.sp-act-bar i{display:block;width:76px;height:7px;background:#14181fcc;border:1px solid #e9c98f88;border-radius:4px;overflow:hidden}
.sp-act-bar u{display:block;height:100%;width:0;background:linear-gradient(90deg,#c2593b,#e9c98f);text-decoration:none}
.sp-act-bar.paused u{background:linear-gradient(90deg,#8fb4d8,#cfe3ff)}
.sp-act-veil{position:fixed;inset:0;z-index:5;pointer-events:none;opacity:0;transition:opacity 1.5s;background:radial-gradient(ellipse at center,#0b123000 25%,#0b123066 60%,#05081acc 100%)}
.sp-act-scope{position:fixed;inset:0;z-index:5;pointer-events:none;opacity:0;transition:opacity .5s;background:radial-gradient(circle at 50% 46%,#0000 0 34vh,#05070c 34.6vh 36vh,#000 36.2vh)}
.sp-choice p{white-space:pre-line}
body.sp-modal :is(.sp-act-bar,.sp-act-hint){visibility:hidden}
@media(max-width:960px){body .sp-act-hint{bottom:84px}}
.sp-act-hint{position:fixed;left:50%;bottom:64px;transform:translateX(-50%);z-index:30;pointer-events:none;font:500 12px Inter,system-ui,sans-serif;color:#f3ede2cc;background:#14181f99;padding:4px 10px;border-radius:10px;display:none}`;
  document.head.appendChild(st); document.body.appendChild(bar);
  const hint = document.createElement('div'); hint.className = 'sp-act-hint'; document.body.appendChild(hint);
  const veil = document.createElement('div'); veil.className = 'sp-act-veil'; document.body.appendChild(veil);
  const scope = document.createElement('div'); scope.className = 'sp-act-scope'; document.body.appendChild(scope);
  const label = bar.querySelector('b'), fill = bar.querySelector('u');
  const pl = () => ctx.player;

  function project(x, y, z) {
    return ctx.pixel?.project?.(x, y, z) ?? { x: -1e4, y: -1e4, visible: false }; // screen point from the pixel view
  }
  const MOVES = ['moveUp', 'moveDown', 'moveLeft', 'moveRight'];
  window.addEventListener('keydown', (e) => {
    if (!cur || cur.def.cancel === false || cur.t < 0.5 || ctx.ui?.modalOpen) return;
    if (e.code === 'Escape' || MOVES.some((a) => ctx.keys?.match(a, e))) { R.stop('cancel'); }
  });

  const R = {
    get cur() { return cur; },
    get busy() { return !!cur; },
    project,
    veil(on) { veil.style.opacity = on ? '1' : '0'; },
    scope(on) { scope.style.opacity = on ? '1' : '0'; },
    // def = { id, spot:{x,z,y?,face:'down'|'up'|yaw}, pose, view?, dur (real s, null = until stop), bar (label|true|false),
    //         cancel (default true), hint, onStart(s), tick(dt, s), onEnd(s, reason) -> value, exit:{x,z} }
    start(def) {
      const p = pl(); if (!p || cur || p.driving || p.riding || p.state === 'down') return null;
      if (p.sitting) p.stand?.(true);
      if (p.carrying) p.drop?.();
      const s = { def, t: 0, k: 0, pose: def.pose || null, view: def.view || null, data: {}, from: { x: p.position.x, y: p.position.y, z: p.position.z, rotY: p.rotY } };
      s.done = new Promise((res) => { s.resolve = res; });
      cur = s;
      if (def.spot) R.place(def.spot);
      p.lockControls?.('act'); p.anchored = true; p.poseOverride = !!ctx.pixel && !!(s.pose || def.hidePlayer);
      if (def.bar) { label.textContent = typeof def.bar === 'string' ? def.bar : ''; fill.style.width = '0%'; bar.style.display = 'flex'; }
      hint.textContent = def.hint || (def.cancel === false ? '' : 'Move to stop'); hint.style.display = hint.textContent ? 'block' : 'none';
      try { def.onStart?.(s); } catch (e) { console.warn('[activities] start', def.id, e); }
      ctx.bus.emit('activity:start', { id: def.id });
      return s;
    },
    place(spot) {
      const p = pl(), P = p.position; P.x = spot.x; P.z = spot.z;
      const gy = spot.y ?? ctx.world?.groundHeight?.(spot.x, spot.z, P.y);
      if (Number.isFinite(gy)) P.y = gy;
      const f = spot.face; if (f != null) p.rotY = f === 'down' ? 0 : f === 'up' ? Math.PI : f === 'right' ? Math.PI / 2 : f === 'left' ? -Math.PI / 2 : f;
      p.object3D?.position?.set(P.x, P.y, P.z); if (p.object3D) p.object3D.rotation.y = p.rotY;
      if (p.forward) p.forward.set(Math.sin(p.rotY), 0, Math.cos(p.rotY));
      p.vx = p.vz = 0;
    },
    stop(reason = 'stop') {
      const s = cur; if (!s) return; cur = null;
      const p = pl(); let val;
      try { val = s.def.onEnd?.(s, reason); } catch (e) { console.warn('[activities] end', s.def.id, e); }
      if (s.def.exit && p) R.place({ ...s.def.exit, face: s.def.exit.face ?? s.from.rotY });
      if (p) { p.unlockControls?.('act'); p.anchored = false; p.poseOverride = false; }
      bar.style.display = 'none'; hint.style.display = 'none';
      ctx.bus.emit('activity:end', { id: s.def.id, reason });
      s.resolve({ reason, value: val });
    },
    update(dt) {
      const s = cur; if (!s) return;
      if (ctx.time.hold || ctx.ui?.creatorOpen) return;
      s.t += dt; if (s.def.dur) s.k = Math.min(1, s.t / s.def.dur);
      try { s.def.tick?.(dt, s); } catch (e) { console.warn('[activities] tick', s.def.id, e); }
      if (cur !== s) return;
      if (s.def.bar) {
        const P = pl().position, q = project(P.x, P.y + 2.3, P.z);
        bar.style.left = `${q.x}px`; bar.style.top = `${q.y}px`; fill.style.width = `${Math.round((s.def.dur ? s.k : s.data.k ?? 0) * 100)}%`;
        bar.classList.toggle('paused', !!ctx.time.paused);
      }
      if (s.def.dur && s.t >= s.def.dur) R.stop('done');
    },
  };
  return R;
}
