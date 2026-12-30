// Small overlay systems: prompt, subtitles, toasts, choice, fade, letterbox, title cards.
import * as THREE from 'three';

const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

export const TOAST_KINDS = {
  info: { c: '#e9c98f', icon: '◆', label: '' },
  good: { c: '#8fa58a', icon: '✓', label: '' },
  warn: { c: '#c2593b', icon: '!', label: '' },
  bad: { c: '#e0645a', icon: '✕', label: '' },
  quest: { c: '#cfe3ff', icon: '✦', label: 'QUEST' },
  memory: { c: '#b79cd8', icon: '◌', label: 'MEMORY' },
  note: { c: '#e9c98f', icon: '✎', label: 'NOTE' },
};

export function createOverlays(ctx, ui, root) {
  // ── prompt ──
  const prompt = el('div', 'sp-prompt'); root.appendChild(prompt);
  // A single quiet line stays with the animal's controls, even as the keys change.
  const response=el('div','sp-response');
  response.setAttribute('role','status');
  let subject,timeout;
  ui.animalResponse=(animal,text)=>{
    if(animal!==subject||!subject)return false;
    response.textContent=text;
    clearTimeout(timeout);
    timeout=setTimeout(()=>response.textContent='',3200);
    return true;
  };
  const anchor = new THREE.Vector3(); let hasAnchor = false, promptActs = null;
  // ui.prompt(actions, at, { dock }): `dock` pins it to a calm spot on the right instead of following `at`
  // (used while driving or riding, where a world anchor on a moving vehicle would shimmer).
  ui.prompt = (actions, at, opts) => {
    prompt.innerHTML = ''; promptDock = !!opts?.dock;
    const next=actions&&opts?.animal;
    if(next!==subject)response.textContent='';
    subject=next;
    prompt.classList.toggle('care',!!subject);
    if(subject)prompt.appendChild(response);
    promptActs = actions && actions.length ? actions : null;
    if (!promptActs) { prompt.classList.remove('on'); hasAnchor = false; return; }
    for (const a of promptActs) {
      const row = el('div', 'sp-act', `<kbd>${esc(a.key)}</kbd><span>${esc(a.label)}</span>`);
      row.addEventListener('click', () => ctx.player?.pressAction?.(a.key));
      prompt.appendChild(row);
    }
    hasAnchor = !!at; if (at) anchor.copy(at); promptAt = at || null;
    prompt.classList.add('on');
  };
  let promptAt = null, promptDock = false;
  function updatePrompt() {
    if (!promptActs || subject) return;
    const W = window.innerWidth, H = window.innerHeight;
    if (promptAt) anchor.copy(promptAt);
    let x = W / 2 - 80, y = H * 0.7;
    if (promptDock) { x = W - 250; y = Math.min(H * 0.66, H - promptActs.length * 45 - 68); }
    else if (hasAnchor) {
      const o = ctx.pixel?.project(anchor.x, anchor.y, anchor.z); if (o?.visible) { x = o.x + 20; y = o.y - 18; } // the pixel view's projection
    }
    x = Math.max(8, Math.min(W - 240, x)); y = Math.max(70, Math.min(H - 60, y));
    prompt.style.transform = `translate(${x | 0}px,${y | 0}px)`;
  }

  // ── subtitles ──
  const subs = el('div', 'sp-subs'); const subEl = el('div', 'sp-sub'); subs.appendChild(subEl); root.appendChild(subs);
  const subQ = []; let subBusy = false;
  async function runSubs() {
    if (subBusy) return; subBusy = true;
    while (subQ.length) {
      const it = subQ.shift();
      if (it.cancelled) { it.resolve(); continue; }
      if (ctx.settings.get('subtitles') === false) { await wait(Math.min(it.secs, 1.2) * 1000); it.resolve(); continue; }
      subEl.style.transition='';
      subEl.textContent = it.text; void subEl.offsetWidth; subEl.classList.add('on');
      it.t0 = performance.now(); ui._curSub = it;
      await new Promise((r) => { it.end = r; setTimeout(r, it.secs * 1000); });
      subEl.classList.remove('on'); ui._curSub = null;
      await wait(subQ.length ? 350 : 700); it.resolve();
    }
    subBusy = false;
  }
  ui.subtitle = (text, secs, opts = {}) => {
    if (!text) return Promise.resolve();
    const s = secs ?? Math.max(2.8, text.length * 0.06 + 1.6);
    if (opts.note !== false) ui.addNote?.(text, 'narration');
    return new Promise((resolve) => {
      if (opts.interrupt) { for (const q of subQ) { q.cancelled = true; } if (ui._curSub?.end) ui._curSub.end(); }
      subQ.push({ text, secs: s, resolve, pauseOnly:opts.pauseOnly }); runSubs();
    });
  };
  ui.clearSubtitles = (opts) => {
    const matches=item=>!opts?.pauseOnly||item.pauseOnly;
    for(const q of subQ)if(matches(q))q.cancelled=true;
    if(ui._curSub&&matches(ui._curSub)){
      if(opts?.pauseOnly)subEl.style.transition='none';
      ui._curSub.end();
    }
  };

  // ── toasts ──
  // top right normally; bottom centre (above the hint bar) while a panel, the phone or a dialog is open, so they never
  // sit over a panel's lists. The same text twice within 2 s is shown once.
  const toasts = el('div', 'sp-toasts'); root.appendChild(toasts);
  let toastLow = false, lastToast = '', lastToastT = 0;
  ui.toast = (text, opts = {}) => {
    if (typeof opts === 'number') opts = { secs: opts };
    const nowT = performance.now(); if (text === lastToast && nowT - lastToastT < 2000) return toasts.lastChild; lastToast = text; lastToastT = nowT;
    const k = TOAST_KINDS[opts.kind || 'info'] || TOAST_KINDS.info;
    const lab = opts.label ?? k.label;
    const t = el('div', 'sp-toast', `<span class="ic">${esc(opts.icon || k.icon)}</span><div>${lab ? `<span class="lb">${esc(lab)}</span>` : ''}${esc(text)}</div>`);
    t.style.setProperty('--tc', k.c);
    if (opts.kind === 'quest' && ui.openQuests) { t.classList.add('click'); t.lastChild.insertAdjacentHTML('beforeend', '<span class="hint">Click to see your quests and choose which to follow</span>'); t.addEventListener('click', () => ui.openQuests()); opts = { ...opts, secs: opts.secs ?? 8 }; }
    if (ctx.time.travelRun?.kind === 'rest' && !['warn','bad','quest'].includes(opts.kind)) return t;
    toasts.appendChild(t);
    while (toasts.children.length > 4) toasts.firstChild.remove();
    ctx.audio?.play(opts.kind === 'warn' || opts.kind === 'bad' ? 'warn' : opts.kind === 'quest' ? 'quest' : 'toast');
    const secs = opts.secs ?? Math.max(3, text.length * 0.05 + 1.5);
    setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 550); }, secs * 1000);
    return t;
  };
  ui.notify = (kind, text, opts = {}) => ui.toast(text, { ...opts, kind: TOAST_KINDS[kind] ? kind : 'info' });

  // ── fade ──
  const fadeEl = el('div', 'sp-fade'); root.appendChild(fadeEl);
  const nap = el('div', 'sp-rest-clock','<span></span><button type="button"></button><progress max="1"></progress>');
  nap.hidden = true; root.appendChild(nap);
  const wake = nap.querySelector('button');
  function wakeEarly(e) {
    const run = ctx.time.travelRun;
    if (run?.kind !== 'rest' || !run.wakeable || ctx.time.hold) return;
    run.interrupted = true; e.preventDefault(); e.stopImmediatePropagation();
  }
  wake.addEventListener('click',wakeEarly);
  window.addEventListener('keydown', e => { if (e.code === 'Escape' && !e.repeat) wakeEarly(e); }, true);
  function restProgress() {
    const t = ctx.time, r = t.travelRun;
    nap.hidden = r?.kind !== 'rest';
    if (nap.hidden) return;
    wake.hidden = !r.wakeable;
    wake.textContent = ctx.player.sleeping ? 'Wake · Esc' : 'Get up · Esc';
    const m = Math.floor(r.target / 60);
    const until = [Math.floor(m / 60) % 24, m % 60].map(v => String(v).padStart(2, '0')).join(':');
    nap.firstChild.textContent = (ctx.player.sleeping ? 'Sleeping' : 'Resting') + ' until ' + until + ' · ' + t.clockString();
    nap.lastChild.value = Math.min(1, (t.worldSeconds-r.start)/(r.target-r.start));
  }
  let fadeRes = null, fadeTimer = 0;
  ui.fade = (toBlack = true, secs = 1) => {
    if (fadeRes) { clearTimeout(fadeTimer); fadeRes(); fadeRes = null; }
    fadeEl.style.transition = `opacity ${Math.max(0, secs)}s ease`;
    fadeEl.style.opacity = toBlack ? '1' : '0';
    return new Promise((res) => { fadeRes = res; fadeTimer = setTimeout(() => { fadeRes = null; res(); }, secs * 1000 + 30); });
  };
  Object.defineProperty(ui, 'faded', { get: () => +fadeEl.style.opacity > 0.5 });

  // ── letterbox & title cards ──
  const lbT = el('div', 'sp-lb t'), lbB = el('div', 'sp-lb b'); root.appendChild(lbT); root.appendChild(lbB);
  let bars;
  ui.letterbox = (on) => {
    clearTimeout(bars);
    if (on) root.classList.add('sp-framed');
    else if (lbT.classList.contains('on')) bars = setTimeout(() => root.classList.remove('sp-framed'), 850);
    else root.classList.remove('sp-framed');
    lbT.classList.toggle('on', !!on); lbB.classList.toggle('on', !!on);
  };
  const card = el('div', 'sp-card'); root.appendChild(card);
  ui.titleCard = async (title, sub = '', secs = 4) => {
    card.classList.toggle('chapter',!sub);
    card.innerHTML = `<h1>${esc(title)}</h1>${sub ? `<p>${esc(sub)}</p>` : ''}`; void card.offsetWidth; card.classList.add('on');
    await wait(secs * 1000); card.classList.remove('on'); await wait(1200);
  };

  // ── choice ──
  const scrim = el('div', 'sp-scrim'); root.appendChild(scrim);
  let choiceRes = null, choiceOpts = null, sel = 0;
  function closeChoice(v) {
    if (!choiceRes) return; const r = choiceRes; choiceRes = null; scrim.classList.remove('on'); ui.popModal('choice'); ctx.audio?.play('close');
    setTimeout(() => { if (!choiceRes) scrim.innerHTML = ''; }, 400); r(v);
  }
  ui.showChoice = ({ title = '', text = '', options = [], cancelable = false } = {}) => {
    if (choiceRes) closeChoice(null);
    return new Promise((resolve) => {
      choiceRes = resolve; choiceOpts = { options, cancelable }; sel = 0;
      scrim.innerHTML = `<div class="sp-choice sp-glass"><h3>${esc(title)}</h3>${text ? `<p>${esc(text)}</p>` : ''}<div class="opts"></div></div>`;
      const box = scrim.querySelector('.opts');
      options.forEach((o, i) => {
        const b = el('button', 'sp-opt' + (i === 0 ? ' sel' : ''), `<kbd>${i + 1}</kbd><span>${esc(o.label)}${o.hint ? `<small>${esc(o.hint)}</small>` : ''}</span>`);
        b.addEventListener('click', () => closeChoice(o.value)); b.addEventListener('mouseenter', () => { sel = i; mark(); });
        box.appendChild(b);
      });
      scrim.classList.add('on'); ui.pushModal('choice', true); ctx.audio?.play('open');
    });
  };
  const mark = () => { scrim.querySelectorAll('.sp-opt').forEach((b, i) => b.classList.toggle('sel', i === sel)); scrim.querySelector('.sp-opt.sel')?.scrollIntoView({block:'nearest'}); };
  window.addEventListener('keydown', (e) => {
    if (!choiceRes) return;
    const n = choiceOpts.options.length;
    if (/^Digit[1-9]$/.test(e.code)) { const i = +e.code.slice(5) - 1; if (i < n) { closeChoice(choiceOpts.options[i].value); e.preventDefault(); e.stopPropagation(); } }
    else if (ctx.keys?.match('moveDown', e)) { sel = (sel + 1) % n; mark(); e.preventDefault(); }
    else if (ctx.keys?.match('moveUp', e)) { sel = (sel + n - 1) % n; mark(); e.preventDefault(); }
    else if (e.code === 'Enter' || e.code === 'Space') { closeChoice(choiceOpts.options[sel].value); e.preventDefault(); e.stopPropagation(); }
    else if (e.code === 'Escape' && choiceOpts.cancelable) { closeChoice(null); e.stopPropagation(); }
  }, true);

  return { update() {
    updatePrompt(); restProgress();
    subs.hidden=!!ui.dialogueOpen;
    toasts.classList.toggle('talking',!!ui.dialogueOpen);
    const low = !!ui.modalOpen && !ui.dialogueOpen && !ui.titleOpen && !ui.creatorOpen; if (low !== toastLow) { toastLow = low; toasts.classList.toggle('low', low); }
  } };
}
