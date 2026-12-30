// Keyboard and touch (virtual stick + buttons). The pixel view adds wheel / +/- zoom and X-ray (pixel/controls.js).
const isTyping = (t) => t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable);

export const TOUCH_CSS = `
.sp-touch{position:absolute;inset:0;pointer-events:none;z-index:2;display:none}
.sp-touch.on{display:block}
.sp-stick{position:absolute;left:28px;bottom:30px;width:128px;height:128px;border-radius:50%;pointer-events:auto;touch-action:none;
  background:radial-gradient(circle,rgba(207,227,255,.10),rgba(207,227,255,.03));border:1px solid rgba(207,227,255,.22);backdrop-filter:blur(6px)}
.sp-stick i{position:absolute;left:50%;top:50%;width:52px;height:52px;margin:-26px;border-radius:50%;background:rgba(233,201,143,.35);border:1px solid rgba(233,201,143,.7)}
.sp-tbtn{position:absolute;pointer-events:auto;touch-action:none;width:58px;height:58px;border-radius:50%;display:flex;align-items:center;justify-content:center;
  font:600 14px Inter,sans-serif;color:#f3ede2;background:rgba(20,24,31,.5);border:1px solid rgba(207,227,255,.28);backdrop-filter:blur(8px);user-select:none}
.sp-tbtn.act{background:rgba(233,201,143,.28);border-color:rgba(233,201,143,.8)}
.sp-tbtn:active{transform:scale(.94)}

/* Touch prompts are clickable too. Dock them between the thumbs so a moving
   world anchor cannot put a different action over a button or the stick. */
#ui-root:has(.sp-touch.on){--map-scale:1}
#ui-root:has(.sp-touch.on) .sp-hints{display:none}
#ui-root:has(.sp-touch.on) .sp-prompt{transform:none!important;top:auto;bottom:18px;left:168px;right:168px;align-items:center}
#ui-root:has(.sp-touch.on) .sp-act{max-width:100%;overflow-wrap:anywhere}
#ui-root:has(.sp-touch.on) .sp-act kbd{flex:none}
#ui-root:has(.sp-touch.on) .sp-mm{zoom:var(--map-scale);bottom:calc(184px / var(--map-scale))}
#ui-root:has(.sp-touch.on) .sp-mm-btn{width:calc(34px / var(--map-scale));height:calc(34px / var(--map-scale));font-size:calc(13px / var(--map-scale))}
#ui-root:has(.sp-touch.on) .sp-tip{bottom:calc((210px + 176px * var(--map-scale)) / var(--sp-z,1))}
@media(max-height:600px),(max-width:529px){
  #ui-root:has(.sp-touch.on){--map-scale:.72}
}
@media(min-width:530px) and (max-width:880px){
  #ui-root:has(.sp-touch.on) .sp-clocks{left:50%;top:8px}
}
@media(max-height:535px){
  #ui-root:has(.sp-touch.on){--map-scale:.55}
  #ui-root:has(.sp-touch.on) .sp-tip{left:50%;transform:translateX(-50%);top:104px;bottom:auto;max-width:calc((100vw - 344px) / var(--sp-z,1));max-height:calc((100vh - 260px) / var(--sp-z,1));overflow:auto}
}
@media(max-height:455px){
  #ui-root:has(.sp-touch.on) .sp-village{zoom:.7}
  .sp-touch .sp-tbtn{zoom:.8}
}
@media(max-width:529px){
  #ui-root:has(.sp-touch.on) .sp-prompt{left:160px;right:6px;bottom:250px}
  #ui-root:has(.sp-touch.on) .sp-tip{top:calc(210px / var(--sp-z,1));bottom:auto;max-height:calc((100vh - 590px) / var(--sp-z,1));overflow:auto}
}
@media(max-width:529px) and (max-height:730px){
  .sp-touch .sp-tbtn{zoom:.8}
  #ui-root:has(.sp-touch.on) .sp-prompt{bottom:200px}
  #ui-root:has(.sp-touch.on) .sp-tip{left:12px;width:calc((100vw - 24px) / var(--sp-z,1));max-height:calc((100vh - 540px) / var(--sp-z,1))}
}
@media(max-height:455px),(max-width:529px) and (max-height:730px){
  #ui-root:has(.sp-touch.on) .sp-tip{padding:5px 26px 5px 8px;gap:7px}
  #ui-root:has(.sp-touch.on) .sp-tip p{line-height:1.2}
}
`;

export function createInput(ctx, player) {
  const keys = new Set();
  const pressed = new Set();
  const canvas = ctx.renderer.domElement;
  const root = document.getElementById('ui-root');
  const st = { stickX: 0, stickY: 0, jump: false, sprintToggle: false };
  const off = [];
  const on = (t, e, f, o) => { t.addEventListener(e, f, o); off.push(() => t.removeEventListener(e, f, o)); };
  const uiBlocks = () => ctx.ui?.modalOpen || ctx.voyage?.active;
  const hardBlocks = () => ctx.ui && ctx.ui.hardModal;

  on(window, 'keydown', (e) => {
    if (isTyping(e.target) || e.ctrlKey || e.metaKey || e.altKey || ctx.ui?.keyCapture) return; // keyCapture: the Controls page is waiting for a key to bind
    const code = e.code;
    if (e.repeat) { if (code === 'Space' || code.startsWith('Arrow')) e.preventDefault(); return; }
    if (ctx.keys?.match('pause', e) ?? code === 'KeyQ') { if (!hardBlocks()) player.togglePause(); return; }
    if (uiBlocks()) { return; }
    keys.add(code); pressed.add(code); downAt.set(code, performance.now());
    if (code === 'Space' || code.startsWith('Arrow')) e.preventDefault();
    if (code === 'KeyE' || code === 'KeyF' || code === 'KeyG') player.pressAction(code.slice(3));
  });
  // a quick tap on a movement key still counts as ~0.13 s of holding, so taps always take a small step
  const MOVE = /^(Key[WASD]|Arrow)/, downAt = new Map();
  on(window, 'keyup', (e) => {
    const code = e.code, held = performance.now() - (downAt.get(code) ?? -1e9);
    if (MOVE.test(code) && held < 130) { const t0 = downAt.get(code); setTimeout(() => { if (downAt.get(code) === t0) keys.delete(code); }, 130 - held); }
    else keys.delete(code);
  });
  function clear() {
    keys.clear();pressed.clear();downAt.clear();st.jump=false;
    releaseStick?.();
  }
  on(window, 'blur', clear);

  // the page never scrolls or zooms under the game; the pixel view handles wheel zoom (pixel/controls.js)
  on(canvas, 'wheel', (e) => { if (!uiBlocks()) e.preventDefault(); }, { passive: false });
  on(canvas, 'contextmenu', (e) => e.preventDefault());

  // touch controls
  const touchOn = ctx.params.get('touch') === '1' || (window.matchMedia && matchMedia('(pointer: coarse)').matches);
  let touchEl = null, actBtns = {}, releaseStick;
  if (touchOn && root) {
    touchEl = document.createElement('div'); touchEl.className = 'sp-touch on';
    touchEl.innerHTML = `<div class="sp-stick"><i></i></div>
      <div class="sp-tbtn" data-b="jump" style="right:26px;bottom:34px">Jump</div>
      <div class="sp-tbtn" data-b="sprint" style="right:96px;bottom:84px;width:50px;height:50px">Run</div>
      <div class="sp-tbtn act" data-b="E" style="right:30px;bottom:112px;display:none">E</div>
      <div class="sp-tbtn act" data-b="F" style="right:30px;bottom:182px;display:none">F</div>
      <div class="sp-tbtn act" data-b="G" style="right:100px;bottom:152px;display:none">G</div>`;
    root.appendChild(touchEl);
    const stick = touchEl.querySelector('.sp-stick'), knob = stick.querySelector('i');
    let sid = null;
    releaseStick=()=>{
      if(sid===null)return;
      const id=sid;sid=null;st.stickX=st.stickY=0;knob.style.transform='';
      if(stick.hasPointerCapture(id))stick.releasePointerCapture(id);
    };
    const setStick = (e) => {
      const r = stick.getBoundingClientRect(); let dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
      const L = Math.hypot(dx, dy), max = 52; if (L > max) { dx = dx / L * max; dy = dy / L * max; }
      knob.style.transform = `translate(${dx}px,${dy}px)`; st.stickX = dx / max; st.stickY = dy / max;
    };
    stick.addEventListener('pointerdown', (e) => {
      if(uiBlocks()||sid!==null)return;
      sid = e.pointerId; stick.setPointerCapture(sid); setStick(e); e.stopPropagation();
    });
    stick.addEventListener('pointermove', (e) => { if (e.pointerId === sid) setStick(e); });
    const end = (e) => { if (e.pointerId === sid) releaseStick(); };
    for(const event of ['pointerup','pointercancel','lostpointercapture'])stick.addEventListener(event,end);
    for (const b of touchEl.querySelectorAll('.sp-tbtn')) {
      actBtns[b.dataset.b] = b;
      b.addEventListener('pointerdown', (e) => {
        e.stopPropagation(); if(uiBlocks())return;
        const k = b.dataset.b;
        if (k === 'jump') st.jump = true; else if (k === 'sprint') { st.sprintToggle = !st.sprintToggle; b.style.opacity = st.sprintToggle ? 1 : 0.7; }
        else player.pressAction(k);
      });
    }
  }

  // is a bound action held? (ctx.keys is made by the ui module, which starts after the player; defaults until then)
  const down = (id, ...def) => { for (const c of ctx.keys?.codes(id) ?? def) if (keys.has(c)) return true; return false; };

  return {
    st, touchOn, keys, pressed,
    setTouchActions(actions) { if (!touchOn) return; const have = new Set(actions.map((a) => a.key)); for (const k of ['E', 'F', 'G']) actBtns[k].style.display = have.has(k) ? 'flex' : 'none'; },
    // movement vector in input space: x = right, y = forward
    axes() {
      let x = 0, y = 0;
      if (down('moveUp', 'KeyW', 'ArrowUp')) y += 1; if (down('moveDown', 'KeyS', 'ArrowDown')) y -= 1;
      if (down('moveRight', 'KeyD', 'ArrowRight')) x += 1; if (down('moveLeft', 'KeyA', 'ArrowLeft')) x -= 1;
      if (st.stickX || st.stickY) { x += st.stickX; y -= st.stickY; }
      const L = Math.hypot(x, y); if (L > 1) { x /= L; y /= L; }
      return { x, y, sprint: down('sprint', 'ShiftLeft', 'ShiftRight') || st.sprintToggle };
    },
    consumeJump() { const j = pressed.has('Space') || st.jump; pressed.delete('Space'); st.jump = false; return j; },
    endFrame() { pressed.clear(); },
    clear,
    dispose() { for (const f of off) f(); touchEl?.remove(); },
  };
}
