import { portrait } from '../pixel/art/villager.js';
import { expression } from '../pixel/art/expressions.js';
import { aboveUmbrella } from '../npc/umbrella.js';
// Dialogue panel: portrait, typing indicator, typewriter reply, free text, suggestion chips, "Pause to think".
const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const hashHue = (s) => { let h = 0; for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h % 360; };
const MOOD_NUM = (m) => (m > 0.55 ? 'warm' : m > 0.15 ? 'open' : m < -0.55 ? 'cold' : m < -0.15 ? 'guarded' : '');
const PAUSE_SVG = '<svg viewBox="0 0 16 16"><rect x="3" y="2" width="3.5" height="12" rx="1"/><rect x="9.5" y="2" width="3.5" height="12" rx="1"/></svg>';

export function createDialogue(ctx, ui, root, frostURL) {
  const dlg = el('div', 'sp-dlg sp-glass');
  dlg.style.setProperty('--frost-img', `url(${frostURL})`);
  dlg.innerHTML = `
    <button class="x" title="End conversation (Esc)">×</button>
    <div class="head"><div class="sp-portrait" style="width:72px;height:72px" data-f="portrait"></div>
      <div class="who"><b data-f="name"></b><small data-f="job"></small></div>
      <div class="tags"><span class="sp-tag mood sp-hide" data-f="mood"></span><span class="sp-tag cons sp-hide" data-f="cons">time stopped</span></div></div>
    <div class="body"><div class="you" data-f="you"></div><div class="sp-typing" data-f="typing"><i></i><i></i><i></i></div><div class="said" data-f="said"></div></div>
    <div class="sp-chips" data-f="chips"></div>
    <form class="sp-inp" data-f="form"><input data-f="input" type="text" maxlength="400" autocomplete="off" spellcheck="false" placeholder="Say something…"><button type="submit" class="sp-btn gold">Say</button><button type="button" class="sp-btn think" data-f="think">${PAUSE_SVG}Pause to think</button></form>`;
  root.appendChild(dlg);
  const marker = el('span', 'sp-speaker');
  marker.setAttribute('aria-hidden', 'true');
  marker.style.cssText = 'position:fixed;left:0;top:0;pointer-events:none;padding:2px 7px;border:1px solid #efd198;border-radius:6px;background:#242435ed;color:#ffedc8;font:600 12px/16px system-ui;white-space:nowrap;box-shadow:0 2px 4px #19152845';
  marker.hidden = true;
  root.insertBefore(marker, dlg);
  const F = {}; dlg.querySelectorAll('[data-f]').forEach((n) => { F[n.dataset.f] = n; });

  // Held movement/action keys can auto-repeat after the input takes focus.
  const beforeFocus=new Set();
  window.addEventListener('keydown',e=>{
    if(!cur&&!e.repeat)beforeFocus.add(e.code);
    if(cur&&e.repeat&&beforeFocus.has(e.code)){e.preventDefault();e.stopImmediatePropagation();}
  },true);
  window.addEventListener('keyup',e=>beforeFocus.delete(e.code),true);
  window.addEventListener('blur',()=>beforeFocus.clear());
  let cur = null; let typeTimer = 0;
  ui.dialogueOpen = false; ui.dialogueNpc = null;

  const setChips = (list) => {
    F.chips.innerHTML = '';
    for (const s of (list || []).slice(0, 3)) {
      const txt = typeof s === 'string' ? s : (s.text || s.label); const label = typeof s === 'string' ? s : (s.label || s.text);
      const b = el('button', 'sp-chip', esc(label)); b.type = 'button'; b.addEventListener('click', () => { ctx.audio?.play('click'); send(txt); }); F.chips.appendChild(b);
    }
  };
  const showTyping = (on) => { F.typing.classList.toggle('on', on); if (on) { F.said.textContent = ''; } };

  function typeOut(text) {
    clearInterval(typeTimer); let i = 0; const full = String(text);
    cur.fullText = full; cur.typing = true; F.said.innerHTML = '';
    const caret = '<span class="caret"></span>';
    const step = () => {
      i = Math.min(full.length, i + 1 + (i > 30 ? 1 : 0));
      F.said.innerHTML = esc(full.slice(0, i)) + (i < full.length ? caret : '');
      if (i % 3 === 0) ctx.audio?.play('type');
      if (i >= full.length) { clearInterval(typeTimer); cur.typing = false; revealChips(); }
    };
    typeTimer = setInterval(step, 26);
  }
  const finishTyping = () => { if (cur?.typing) { clearInterval(typeTimer); cur.typing = false; F.said.textContent = cur.fullText; revealChips(); } };
  F.said.addEventListener('click', finishTyping);
  function revealChips() { F.chips.style.visibility = 'visible'; }

  function say(text, mood) {
    if (!cur) return;
    showTyping(false); cur.busy = false; F.input.readOnly = false; F.form.querySelector('button[type=submit]').disabled = false;
    const t = typeof text === 'string' ? text : (text?.text ?? '…');
    const m = mood ?? text?.mood;
    const label = typeof m === 'number' ? MOOD_NUM(m) : (m || '');
    portrait(F.portrait,cur.npc,expression(cur.npc,label||cur.npc?.mood));
    F.mood.textContent = label; F.mood.classList.toggle('sp-hide', !label);
    cur.transcript.push({ who: 'npc', text: t, mood: m });
    F.chips.style.visibility = 'hidden'; typeOut(t);
    setTimeout(() => { if (cur && !F.input.readOnly) F.input.focus(); }, 60);
  }

  async function send(text) {
    text = (text || '').trim(); if (!cur || cur.busy || !text) return;
    const considered = cur.considered || ctx.time.paused;
    cur.transcript.push({ who: 'player', text, considered });
    F.you.textContent = `“${text}”`; F.input.value = ''; F.input.readOnly = true; F.form.querySelector('button[type=submit]').disabled = true;
    cur.busy = true; cur.considered = false; F.cons.classList.toggle('sp-hide', !ctx.time.paused);
    F.chips.innerHTML = ''; clearInterval(typeTimer); showTyping(true); ctx.audio?.play('send');
    const myCur = cur;
    let res = null;
    try {
      const p = myCur.opts.onPlayerSay?.(text, { considered, paused: ctx.time.paused, driftSeconds: ctx.time.driftSeconds, thoughtSeconds: ctx.time.paused ? ctx.time.currentPauseReal : 0 });
      res = await Promise.race([Promise.resolve(p), new Promise((r) => setTimeout(() => r(null), 40000))]);
    } catch (e) { console.warn('onPlayerSay failed', e); }
    if (cur !== myCur) return; // closed while thinking
    if (res == null || res === '') res = '…';
    if (res && typeof res === 'object' && res.suggestions) setChips(res.suggestions); else setChips(myCur.opts.suggestions);
    say(res, res?.mood);
  }

  function think() {
    if (!cur) return;
    const t = ctx.time;
    if (t.paused) { if (cur.pausedByThink) { t.setPaused(false, 'think'); cur.pausedByThink = false; ctx.bus.emit('dialogue:resume', { npc: cur.opts.npc }); } return; }
    if (!t.canPause) { ctx.bus.emit('time:pauseDenied', {}); return; }
    if (t.setPaused(true, 'player')) { cur.pausedByThink = true; cur.considered = true; ctx.bus.emit('dialogue:think', { npc: cur.opts.npc }); }
    F.input.focus();
  }
  F.think.addEventListener('click', think);
  F.form.addEventListener('submit', (e) => { e.preventDefault(); send(F.input.value); });
  dlg.querySelector('.x').addEventListener('click', () => ui.closeDialogue());
  F.input.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Escape') { ui.closeDialogue(); } });

  ui.openDialogue = (opts = {}) => {
    if (cur) ui.closeDialogue();
    const npc = opts.npc || null;
    const name = opts.name ?? npc?.name ?? opts.title ?? 'Someone';
    const job = opts.job ?? npc?.job ?? (opts.title && opts.title !== name ? opts.title : '');
    cur = { opts, npc, transcript: [], busy: false, considered: false, pausedByThink: false }; lastP = null;
    const color = opts.portraitColor || npc?.portraitColor || `hsl(${hashHue(name)} 46% 46%)`;
    F.portrait.style.setProperty('--c', color); F.portrait.textContent = name.split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase();
    portrait(F.portrait,npc,expression(npc));
    F.name.textContent = name; F.job.textContent = job || ''; F.job.style.display = job ? '' : 'none';
    marker.textContent = name;
    F.mood.classList.add('sp-hide'); F.you.textContent = ''; F.said.textContent = ''; showTyping(false);
    const free = opts.allowFreeText !== false; F.form.style.display = free ? '' : 'none';
    F.input.disabled = false; F.input.readOnly = false; F.input.value = ''; F.form.querySelector('button[type=submit]').disabled = false;
    F.cons.classList.toggle('sp-hide', !ctx.time.paused);
    setChips(opts.suggestions); F.chips.style.visibility = 'visible';
    F.think.classList.toggle('sp-hide', !free);
    ui.dialogueOpen = true; ui.dialogueNpc = npc; ui.pushModal('dialogue', false);
    dlg.classList.add('on'); ctx.audio?.play('open');
    const opening = opts.opening ?? opts.line ?? opts.greeting;
    if (opening) say(opening, opts.mood);
    setTimeout(() => { if (cur && free) F.input.focus(); }, 140);
    ctx.bus.emit('ui:dialogueOpen', { npc });
    return {
      say: (t, m) => say(t, m), thinking: (on) => { if (cur) { showTyping(on); if (on) { cur.busy = true; F.chips.innerHTML = ''; } } },
      setSuggestions: setChips, close: () => ui.closeDialogue(), get transcript() { return cur?.transcript || []; },
    };
  };

  ui.closeDialogue = () => {
    if (!cur) return; const c = cur; cur = null; clearInterval(typeTimer);
    marker.hidden = true;
    dlg.classList.remove('on'); dlg.classList.remove('frosted'); ui.dialogueOpen = false; ui.dialogueNpc = null; ui.popModal('dialogue');
    if (c.pausedByThink && ctx.time.paused) ctx.time.setPaused(false, 'think');
    ctx.audio?.play('close'); document.activeElement?.blur?.();
    try { c.opts.onClose?.(c.transcript); } catch (e) { console.warn('dialogue onClose failed', e); }
    ctx.bus.emit('ui:dialogueClose', { npc: c.npc, transcript: c.transcript });
  };

  window.addEventListener('keydown', (e) => { if (cur && e.code === 'Escape') { ui.closeDialogue(); e.stopImmediatePropagation(); e.preventDefault(); } }, true);

  let lastP = null;
  function positionMarker(n) {
    if (!n?.talkingToPlayer || n.despawned) return false;
    const room = ctx.rooms?.position(n);
    if (room ? room.private || !ctx.rooms.visible(n) : n.hidden || n.extHidden || ctx.rooms?.obscured(n)) return false;
    const p = room || n.position;
    const head = (n.rig?.d?.H ?? 1.7) + ((room?.pose || n.animMode) === 'sit' ? .06 : .25);
    const top = room ? head : aboveUmbrella(n, ctx.world?.weather, head);
    const screen = ctx.pixel?.project(p.x, (p.y || 0) + top, p.z);
    if (!screen?.visible) return false;
    marker.style.transform = `translate(${Math.round(screen.x)}px,${Math.round(screen.y)-5}px) translate(-50%,-100%)`;
    return true;
  }
  function update() {
    if (!cur) return;
    marker.hidden = !positionMarker(cur.npc);
    const p = ctx.time.paused;
    if (p !== lastP) {
      lastP = p; dlg.classList.toggle('frosted', p); F.think.classList.toggle('active', p && cur.pausedByThink);
      F.think.innerHTML = `${PAUSE_SVG}${p ? (cur.pausedByThink ? 'Let time flow' : 'Time is stopped') : 'Pause to think'}`;
      F.think.disabled = p && !cur.pausedByThink; F.cons.classList.toggle('sp-hide', !p);
    }
  }
  return { update };
}
