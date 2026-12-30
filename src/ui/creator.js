// Character creator / wardrobe: a full-screen screen with a live view of the current character
// and tabs for Hair, Coat, Top, Legs, Shoes and Extras. ui.openCreator({initial, mode}) -> Promise<look|null>.
import { OPTIONS, PALETTE, LEGS_DEFAULT, DEFAULT_LOOK, legsPalette, sanitizeLook, randomLook } from '../player/appearance.js';
import { createWardrobe } from './wardrobe.js'; // shops round: the clothes you own

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const TABS = [['face','Face','head'],['hair', 'Hair', 'head'], ['coat', 'Coat', 'torso'], ['top', 'Top', 'torso'], ['legs', 'Legs', 'legs'], ['shoes', 'Shoes', 'feet'], ['extras', 'Extras', 'head']];
const FACE_KEYS=['body','skin','face','eyeColor','detail','brows','beard','hair','hairColor'];
const LOOK_KEY = 'stillpoint.look';

export function createCreator(ctx, ui, root) {
  ui.creatorOpen = false;
  let S = null; // open session

  const chips = (key, list, val) => `<div class="cr-chips count-${list.length}">${list.map((o) => `<button class="cr-chip${o.id === val ? ' on' : ''}" data-k="${key}" data-v="${o.id}">${esc(o.label)}</button>`).join('')}</div>`;
  const swatches = (key, pal, val, label) => `<div class="cr-lab">${label}</div><div class="cr-sw">${pal.map((c) => `<button class="cr-s${c.toLowerCase() === String(val).toLowerCase() ? ' on' : ''}" data-k="${key}" data-v="${c}" style="--c:${c}" aria-label="${label} ${c}" title="${c}"></button>`).join('')}<label class="cr-s cr-custom${pal.some((c) => c.toLowerCase() === String(val).toLowerCase()) ? '' : ' on'}" title="Custom colour"><input type="color" data-k="${key}" value="${val}"></label></div>`;

  function tabHtml(l) {
    switch (S.tab) {
      case 'face': return `<div class="cr-lab">Face shape</div>${chips('face',OPTIONS.face,l.face)}${swatches('eyeColor',PALETTE.eyes,l.eyeColor,'Eyes')}<div class="cr-lab">Eyebrows</div>${chips('brows',OPTIONS.brows,l.brows)}<div class="cr-lab">Features</div>${chips('detail',OPTIONS.detail,l.detail)}`;
      case 'hair': return `<div class="cr-lab">Style</div>${chips('hair', OPTIONS.hair[l.body], l.hair)}${l.hair === 'bald' ? '' : swatches('hairColor', PALETTE.hair, l.hairColor, 'Colour')}<div class="cr-lab">Facial hair</div>${chips('beard',OPTIONS.beard,l.beard)}${l.accessory==='beanie'?'<div class="cr-note">Hat removed for this preview.</div>':''}`;
      case 'coat': return `<div class="cr-lab">Style</div>${chips('coat', OPTIONS.coat, l.coat)}${l.coat === 'none' ? `<div class="cr-note">No coat. Brave, for ${esc(ui.previewVillageName || ctx.villageName)} in autumn.</div>` : swatches('coatColor', PALETTE.coat, l.coatColor, 'Colour')}${l.coat === 'long' ? '<div class="cr-note">The long coat is the one people remember.</div>' : ''}`;
      case 'top': return `<div class="cr-lab">Style</div>${chips('top', OPTIONS.top, l.top)}<div class="cr-lab">Fabric</div>${chips('pattern', OPTIONS.pattern, l.pattern)}${swatches('topColor', PALETTE.top, l.topColor, 'Colour')}${l.coat !== 'none' ? '<div class="cr-note">Your coat and accessories are set aside for this preview.</div>' : ''}`;
      case 'legs': return `<div class="cr-lab">Style</div>${chips('legs', OPTIONS.legs, l.legs)}${swatches('legsColor', legsPalette(l.legs), l.legsColor, l.legs === 'skirt' ? 'Skirt colour' : 'Colour')}${l.legs === 'skirt' ? swatches('tightsColor', PALETTE.tights, l.tightsColor, 'Tights') : ''}`;
      case 'shoes': return `<div class="cr-lab">Style</div>${chips('shoes', OPTIONS.shoes, l.shoes)}${swatches('shoesColor', PALETTE.shoes, l.shoesColor, 'Colour')}`;
      default: return `<div class="cr-lab">Accessory</div>${chips('accessory', OPTIONS.accessory, l.accessory)}${l.accessory === 'none' ? '' : swatches('accessoryColor', PALETTE.accessory, l.accessoryColor, l.accessory === 'glasses' ? 'Frames' : 'Colour')}<div class="cr-lab" style="margin-top:18px">Bag</div>${chips('bag', OPTIONS.bag, l.bag)}`;
    }
  }

  function paint() {
    const l = S.look, e = S.el;
    e.querySelectorAll('[data-body]').forEach((b) => b.classList.toggle('on', b.dataset.body === l.body));
    e.querySelector('.cr-skin').innerHTML = PALETTE.skin.map((c) => `<button class="cr-s${c === l.skin ? ' on' : ''}" data-k="skin" aria-label="Skin tone ${c}" data-v="${c}" style="--c:${c}"></button>`).join('');
    e.querySelectorAll('.cr-tabs button').forEach((b) => b.classList.toggle('on', b.dataset.tab === S.tab));
    e.querySelector('.cr-body').innerHTML = tabHtml(l);
  }

  function set(k, v) {
    const l = { ...S.look };
    if (k === 'body') {
      if (l.body === v) return;
      l.body = v;
    } else if (k === 'legs') { if (l.legs === v) return; l.legs = v; l.legsColor = LEGS_DEFAULT[v]; }
    else l[k] = v;
    S.look = sanitizeLook(l); S.preview.setLook(S.look); ctx.audio?.play('click'); paint();
  }
  function randomise() {
    const r = randomLook(Math.random, S.look.body); r.name = S.look.name; S.look = sanitizeLook(r);
    if(S.mode==='wardrobe')S.look={...S.initial,...Object.fromEntries(FACE_KEYS.map(k=>[k,r[k]]))};
    S.preview.setLook(S.look); ctx.audio?.play('click'); paint();
    S.el.querySelector('.cr-rand svg')?.animate([{ transform: 'rotate(0)' }, { transform: 'rotate(360deg)' }], { duration: 520, easing: 'ease-out' });
  }
  function selectTab(t) { S.tab = t; S.el.querySelector('.cr-body').scrollTop=0; S.preview.focus(t); ctx.audio?.play('click'); paint(); }

  function finish(result) {
    if (!S || S.closing) return; S.closing = true;
    const s = S; s.el.classList.remove('on');
    window.removeEventListener('keydown', s.onKey, true);
    if (ctx.renderFrame === s.wrapped) ctx.renderFrame = s.origRender;
    ctx.time.holdBy('creator', false); ui.popModal('creator'); ui.creatorOpen = false; ctx.audio?.play(result ? 'chime' : 'close');
    if (result && s.mode === 'new') { try { localStorage.setItem(LOOK_KEY, JSON.stringify(result)); } catch {} }
    setTimeout(() => { s.preview.dispose(); s.el.remove(); }, 450);
    S = null; s.resolve(result);
  }

  ui.lastLook = () => { try { const v = JSON.parse(localStorage.getItem(LOOK_KEY) || 'null'); return v ? sanitizeLook(v) : null; } catch { return null; } };

  ui.openCreator = ({ initial, mode = 'new' } = {}) => {
    if (S) finish(null);
    return new Promise((resolve) => {
      const wardrobe = mode === 'wardrobe';
      const look = sanitizeLook(initial || ctx.player?.appearance || DEFAULT_LOOK);
      const el = document.createElement('div'); el.className = 'cr-root' + (wardrobe ? ' wardrobe' : '');
      el.innerHTML = `
        <div class="cr-bg"></div><div class="cr-vig"></div>
        <div class="cr-head"><div class="cr-kick">${wardrobe ? 'FLAT 3 · ALMA TERRACE' : `NEW GAME · <bdi>${esc(ui.previewVillageName || ctx.villageName)}</bdi>`}</div><h1>${wardrobe ? 'Hair & face' : 'Who are you?'}</h1>
          <p>${wardrobe ? 'Your clothes stay as they are.' : 'Choose a look for your first day in the village.'}</p></div>
        <div class="cr-stage"><div class="cr-view"></div>
          <div class="cr-viewbtns"><button data-a="closeup" aria-pressed="false">Close-up</button><button data-a="mood" title="Try another expression">Expression</button><button data-a="walk" title="Preview the walk cycle">Walk</button><button data-a="left" title="Turn left">⟲</button><button data-a="right" title="Turn right">⟳</button></div>
          <div class="cr-drag">Drag or use the arrows to turn · scroll to zoom</div></div>
        <div class="cr-panel sp-glass">
          <div class="cr-sec"><div class="cr-lab">Body</div>
            <div class="cr-bodies"><button data-body="male"><svg viewBox="0 0 24 24"><circle cx="12" cy="5" r="3"/><path d="M6 21v-8a6 6 0 0 1 12 0v8z"/></svg>Male</button><button data-body="female"><svg viewBox="0 0 24 24"><circle cx="12" cy="5" r="3"/><path d="M9 21v-5H6.5L9 11.5a3 3 0 0 1 6 0L17.5 16H15v5z"/></svg>Female</button></div>
            <div class="cr-lab" style="margin-top:14px">Skin</div><div class="cr-sw cr-skin"></div></div>
          <div class="cr-tabs">${TABS.slice(0,wardrobe?2:TABS.length).map(([id, label]) => `<button data-tab="${id}">${label}</button>`).join('')}</div>
          <div class="cr-body"></div>
          <div class="cr-foot">
            ${wardrobe ? '' : `<label class="cr-name"><span>Name</span><input type="text" maxlength="18" placeholder="You" value="${look.name === 'You' ? '' : esc(look.name)}" spellcheck="false" autocomplete="off"></label>`}
            <button class="sp-btn cr-rand" data-a="rand"><svg viewBox="0 0 24 24"><path d="M4 7h3.5c3 0 4 2 5.5 5s2.5 5 5.5 5H21M4 17h3.5c1.4 0 2.4-.4 3.2-1M21 7h-2.5c-1.6 0-2.7.6-3.5 1.5M18 4l3 3-3 3M18 14l3 3-3 3" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>Randomise</button>
            <span class="sp"></span>
            <button class="sp-btn" data-a="cancel">${wardrobe ? 'Cancel' : 'Back'}</button>
            <button class="sp-btn gold cr-go" data-a="ok">${wardrobe ? 'Save look' : 'Begin'}</button></div>
        </div>`;
      root.appendChild(el);
      // Use the same character drawing as the village.
      const host = el.querySelector('.cr-view'), preview = ctx.pixel.creatorPreview(host, look);
      if(wardrobe)preview.history?.(ctx.wellbeing?.appearance?.details()?.features);
      S = { el, look, initial:look, tab: 'face', mode, preview, resolve, closing: false, origRender: ctx.renderFrame, wrapped: null };
      // The creator is opaque, so skip the main scene's render while it is open (cheap on integrated GPUs).
      S.wrapped = () => {}; if (ctx.renderFrame) ctx.renderFrame = S.wrapped;
      ctx.time.holdBy('creator', true); ui.pushModal('creator', true); ui.creatorOpen = true; ctx.audio?.play('open');
      el.addEventListener('click', (e) => {
        const b = e.target.closest('button'); if (!b || !S) return;
        if (b.dataset.body) set('body', b.dataset.body);
        else if (b.dataset.tab) selectTab(b.dataset.tab);
        else if (b.dataset.k) set(b.dataset.k, b.dataset.v);
        else if (b.dataset.a === 'rand') randomise();
        else if (b.dataset.a === 'ok') confirm();
        else if (b.dataset.a === 'cancel') finish(null);
        else if(b.dataset.a==='closeup'){
          const on=preview.closeUp();b.textContent=on?'Full length':'Close-up';b.setAttribute('aria-pressed',String(on));
        } else if(b.dataset.a==='mood')b.textContent=preview.emote();
        else if (b.dataset.a === 'walk') { preview.setWalk(!preview.walking); b.classList.toggle('on', preview.walking); }
        else if (b.dataset.a === 'left') preview.turn(-0.7); else if (b.dataset.a === 'right') preview.turn(0.7);
      });
      el.addEventListener('input', (e) => { const i = e.target; if (i.type === 'color' && i.dataset.k) { S.look = sanitizeLook({ ...S.look, [i.dataset.k]: i.value }); S.preview.setLook(S.look); } });
      el.addEventListener('change', (e) => { if (e.target.type === 'color') paint(); });
      const nameIn = el.querySelector('.cr-name input');
      const confirm = () => { const name = nameIn ? nameIn.value.trim() : S.look.name; finish(sanitizeLook({ ...S.look, name: name || (wardrobe ? S.look.name : 'You') })); };
      S.onKey = (e) => {
        if (!S) return;
        if (e.code === 'Escape') { finish(null); e.preventDefault(); e.stopPropagation(); return; }
        if (e.target?.tagName === 'INPUT' && e.target.type === 'text') { if (e.code === 'Enter') { confirm(); e.preventDefault(); } e.stopPropagation(); return; }
        if (e.code === 'Enter' && e.target?.tagName !== 'BUTTON') { confirm(); e.preventDefault(); }
        else if (e.code === 'ArrowLeft') preview.turn(-0.5); else if (e.code === 'ArrowRight') preview.turn(0.5);
        else if (e.code === 'KeyR' && !e.ctrlKey && !e.metaKey) randomise();
        e.stopPropagation();
      };
      window.addEventListener('keydown', S.onKey, true);
      paint(); preview.focus('face'); void el.offsetWidth; el.classList.add('on');
      setTimeout(() => (nameIn || el.querySelector('.cr-go'))?.focus?.({ preventScroll: true }), 500);
    });
  };
  ctx.debug.creatorPreview = () => S?.preview;
  ui.creatorTick = (dt) => { if (S && !S.closing) S.preview.tick(dt); };

  // shops round: the wardrobe lists the clothes you own (ui/wardrobe.js); hair & face go through the creator from there
  const owned = { openCreator: (o) => ui.openCreator(o), pushModal: (...a) => ui.pushModal?.(...a), popModal: (...a) => ui.popModal?.(...a), toast: (...a) => ui.toast?.(...a) };
  createWardrobe(ctx, owned, root); ui.closeWardrobe = () => owned.closeWardrobe?.();
  ui.openWardrobe = async (opts) => {
    const p = ctx.player; if (!p?.setAppearance) return null;
    if (p.wornItems) return owned.openWardrobe(opts);
    const look = await ui.openCreator({ initial: p.appearance, mode: 'wardrobe' });
    if (look) { p.setAppearance(look); ui.toast?.('Changed. Much better.', { kind: 'good', secs: 2.4 }); }
    return look;
  };
}
