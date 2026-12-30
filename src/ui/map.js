import { villageName, villageText } from '../core/village-name.js';
// The big map (M) and the shared map view used by the map picker. Drawn live from layout data:
// pan with drag, zoom with the wheel, enterable buildings with icons, bus stops, home, quests, legend.
// Click a place to set a waypoint (minimap + HUD marker). In 'pick' mode it chooses one of `points`.
// Every 3 m square has a map code (core/gridcode.js, ///gull.anchor.toffee): the tooltip shows it under the cursor, a
// click shows it with Copy and "Text it…" (the phone's messages with the code in the box), so you can send anyone a spot.
// Round 5: controls live in a bar above the canvas; labels avoid each other (map-labels.js); a search box finds places
// and people (map-search.js); the legend filters pins (ctx.settings 'mapHidden'); hovering a venue shows open/closed
// (map-info.js); planned meets (ui.planMarkers) show as gold dots; 'colourblind' swaps the palette (mapicons.js).
import { countryKey, visiblePin } from './map-country.js';
import { paintBase, paintSea, mapPlaces, landmarkResults } from './mapart.js';
import { CATS, catFor, drawPin, pinCanvas, setColourblind, pal } from './mapicons.js';
import { encode } from '../core/gridcode.js';
import { MAP_CSS } from './map-css.js';
import { layoutLabels, drawLabels } from './map-labels.js';
import { placeInfo } from './map-info.js';
import { pathControl, walkingLine } from './map-paths.js';
import { searchBox, searchPlaces, searchPeople } from './map-search.js';
import { renderQuestList, questSig, QUEST_CSS } from './map-quests.js';
import { planMarkers, drawMeets, drawQuests, drawWaypoint, drawPlayer, drawFrame, drawTip, FRAME_AVOID } from './map-draw.js';

const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const LEGEND_ORDER = ['home', 'cafe', 'bakery', 'takeaway', 'shop', 'market', 'country', 'woods', 'pub', 'bank', 'library', 'school', 'church', 'gym', 'vet', 'tram', 'bus'];
const ruralPin=it=>it.cat==='country'||it.cat==='woods';
const PRI = { bus: 1, home: 2 };
let cssDone = false;

export function createMapView(ctx, ui, o = {}) {
  const L = ctx.layout, pick = o.mode === 'pick';
  let cv, g, wrap, listEl, search = null, dpr = 1, W = 0, H = 0, running = false, t = 0, drag = null, mouse = null, hover = null, moved = 0, hotId = null, codeSel = null, rows = [], minKey = '', hotShown = null, tab = 'places', tabsEl = null, hotQuest = null, hoverQuest = null, qSig = '', qT = 0;
  const view = { cx: 0, cz: 0, s: 1 };
  let paths = false;
  const route=walkingLine(ctx);
  const allItems = () => (pick ? (o.points || []).map((p) => ({ id: p.id, name: p.label || p.id, cat: p.cat || 'bus', x: p.x, z: p.z, door: { x: p.x, z: p.z }, kind: 'point' })) : mapPlaces(ctx));
  const hiddenSet = () => (pick ? new Set() : new Set(ctx.settings?.get?.('mapHidden') || []));
  const items = () => { const h = hiddenSet(); return h.size ? allItems().filter((i) => !h.has(i.cat)) : allItems(); }; // what the map shows
  const fitView = () => {
    const x0 = L.BOUNDS.x0-18, x1 = L.BOUNDS.x1+18, z0 = L.RAIL_Z - 25, z1 = L.SEA_Z + L.PIER_LENGTH + 52;
    view.cx = (x0 + x1) / 2; view.cz = (z0 + z1) / 2; view.s = Math.min(W / (x1 - x0), H / (z1 - z0));
  };
  const resize = () => { if (!cv) return; dpr = Math.min(2, window.devicePixelRatio || 1); W = cv.clientWidth; H = cv.clientHeight; cv.width = W * dpr; cv.height = H * dpr; };
  const X = (x) => (x - view.cx) * view.s + W / 2, Z = (z) => (z - view.cz) * view.s + H / 2;
  const toWorld = (px, py) => ({ x: (px - W / 2) / view.s + view.cx, z: (py - H / 2) / view.s + view.cz });
  const pinR = () => Math.max(8, Math.min(12, 7 + view.s * 1.6));
  const syncPal = () => { if (setColourblind(ctx.settings?.get?.('colourblind'))) { ctx.bus?.emit?.('ui:mapPalette', { colourblind: !!ctx.settings.get('colourblind') }); if (wrap) { refreshList(); updateBar(); } } };

  const pins=()=>items().filter(it=>visiblePin(it,view.s,it.id===hotId||it.id===ui.waypoint?.id));
  function hit(px, py) {
    if (paths) return null;
    const r = pinR() + 4; let best = null, bd = r * r;
    for (const it of pins()) { const dx = X(it.x) - px, dy = Z(it.z) - py, d = dx * dx + dy * dy; if (d < bd) { bd = d; best = it; } }
    return best;
  }
  function buildingAt(w) {
    const b = L.PLACES.find((p) => Math.abs(w.x - p.x) < p.w / 2 && Math.abs(w.z - p.z) < p.d / 2) || L.RESIDENCES.find((p) => Math.abs(w.x - p.x) < p.w / 2 && Math.abs(w.z - p.z) < p.d / 2);
    return b && { ...b, name: villageText(b.name) };
  }
  function focusOn(it, zoom = 1.8) { view.cx = it.x; view.cz = it.z; view.s = Math.max(view.s, zoom); }

  const pickCode = (x, z, name) => { const code = encode(x, z); codeSel = code ? { code, name } : null; };
  function choose(it) {
    if (pick) { o.onPick?.(it.id); return; }
    pickCode(it.door.x, it.door.z, it.name);
    ui.setWaypoint?.({ x: it.door.x, z: it.door.z, name: it.name, id: it.id });
    const service=it.kind==='bus'&&ctx.life?.bus?.etaText?.(it.id);
    ui.toast?.('Waypoint set for '+it.name+'.'+(service?' The 7 is '+service+'.':''),{kind:'good',icon:'◆',secs:service?6:2.4});
    refreshList(); updateBar();
    if(paths&&ui.waypoint){resize();route.fit(view,ui.waypoint,W,H);}
  }
  // ── quests: the list on the Quests tab, and the markers on the map itself ──
  const markedQuests = () => (pick || !ui.quests ? [] : ui.quests().filter((q) => q.state === 'active' && q.marker));
  function questAt(px, py) { if(paths)return null; let best = null, bd = 15 * 15; for (const q of markedQuests()) { const d = (X(q.marker.x) - px) ** 2 + (Z(q.marker.z) - py) ** 2; if (d < bd) { bd = d; best = q; } } return best; }
  function follow(q) {
    ctx.audio?.play('click'); ui.setTrackedQuest?.(q.id); if (q.marker) focusOn({ x: q.marker.x, z: q.marker.z }, 1.2);
    ui.toast?.(`Following: ${q.title}.`, { kind: 'good', icon: '★', secs: 2.4 }); refreshList(); updateBar();
  }
  function setTab(name) { tab = ui.storyQuests ? name : 'places'; refreshList(); updateTabs(); }
  function updateTabs() {
    if (!tabsEl) return; const n = ui.questUnseen?.() || 0;
    tabsEl.children[0].classList.toggle('on', tab === 'places'); tabsEl.children[1].classList.toggle('on', tab === 'quests'); tabsEl.children[1].innerHTML = `Quests${n ? `<span class="n">${n}</span>` : ''}`;
    if (search) search.el.style.display = tab === 'places' ? '' : 'none';
  }
  function click(px, py) {
    const qh = questAt(px, py); if (qh) { follow(qh); setTab('quests'); return; }
    const it = hit(px, py); if (it) { choose(it); return; }
    if (pick) return;
    const w = toWorld(px, py); const b = paths ? null : buildingAt(w);
    pickCode(w.x, w.z, b ? b.name : null);
    if (b) { const d = b.entrance || { x: b.x, z: b.z }; ui.setWaypoint?.({ x: d.x, z: d.z, name: b.name }); ui.toast?.(`Waypoint set: ${b.name}.`, { kind: 'good', icon: '◆', secs: 2.4 }); }
    else if (w.x > L.BOUNDS.x0 && w.x < L.BOUNDS.x1 && w.z > L.BOUNDS.z0 && w.z < L.SEA_Z) { ui.setWaypoint?.({ x: w.x, z: w.z, name: 'Marker' }); ui.toast?.('Waypoint set.', { kind: 'good', icon: '◆', secs: 2 }); }
    refreshList(); updateBar();
  }

  function mount(container) {
    if (!cssDone) { const st = document.createElement('style'); st.id = 'sp-map-css'; st.textContent = MAP_CSS + QUEST_CSS; document.head.appendChild(st); cssDone = true; }
    wrap = container; container.innerHTML = '';
    const row = el('div', 'sp-maprow'); container.appendChild(row);
    const col = el('div', 'mapcol'); row.appendChild(col);
    const top = el('div', 'sp-maptop'); col.appendChild(top);
    const tools = el('div', 'sp-maptools'), codeEl = el('div', 'sp-mapcode'); top.append(tools, codeEl); wrap._tools = tools; wrap._code = codeEl;
    cv = el('canvas', 'sp-map'); col.appendChild(cv);
    const bar = el('div', 'sp-mapbar'); col.appendChild(bar); wrap._bar = bar;
    if (!pick) col.appendChild(el('div', 'sp-hint', matchMedia('(pointer:coarse)').matches
      ? 'Tap a place for a waypoint and map code. Drag to pan. Use Clear waypoint to remove it.'
      : 'Click a place to set a waypoint and get its map code. Right-click clears it. Drag to pan, wheel to zoom.'));
    const side = el('div', 'sp-mapside'); row.appendChild(side);
    if (!pick && ui.storyQuests) { tabsEl = el('div', 'sp-maptabs', '<button>Places</button><button>Quests</button>'); side.appendChild(tabsEl); tabsEl.children[0].addEventListener('click', () => { ctx.audio?.play('click'); setTab('places'); }); tabsEl.children[1].addEventListener('click', () => { ctx.audio?.play('click'); setTab('quests'); }); }
    if (!pick) {
      search = searchBox({ onInput: () => refreshList(), onEnter: () => {
        const f = results().find(r => r.ok !== false);
        // Once a waypoint is set, Escape belongs to the map again.
        if (f) { selectResult(f); search.input.blur(); }
      } });
      side.appendChild(search.el);
    }
    listEl = el('div', 'sp-maplist'); side.appendChild(listEl);
    cv.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY, cx: view.cx, cz: view.cz }; moved = 0; cv.setPointerCapture(e.pointerId); });
    cv.addEventListener('pointermove', (e) => {
      const r = cv.getBoundingClientRect(); mouse = { x: e.clientX - r.left, y: e.clientY - r.top };
      if (drag) { moved = Math.max(moved, Math.hypot(e.clientX - drag.x, e.clientY - drag.y)); if (moved > 4) { view.cx = drag.cx - (e.clientX - drag.x) / view.s; view.cz = drag.cz - (e.clientY - drag.y) / view.s; } }
      hoverQuest = drag && moved > 4 ? null : questAt(mouse.x, mouse.y); hover = (drag && moved > 4) || hoverQuest ? null : hit(mouse.x, mouse.y); cv.style.cursor = hover || hoverQuest ? 'pointer' : drag && moved > 4 ? 'grabbing' : 'crosshair';
    });
    cv.addEventListener('pointerup', (e) => { const was = drag; drag = null; if (was && moved <= 4 && e.button === 0) { const r = cv.getBoundingClientRect(); click(e.clientX - r.left, e.clientY - r.top); } });
    cv.addEventListener('pointerleave', () => { mouse = null; hover = null; hoverQuest = null; });
    cv.addEventListener('contextmenu', (e) => { e.preventDefault(); if (!pick && ui.waypoint) { ui.clearWaypoint(); refreshList(); updateBar(); } });
    cv.addEventListener('wheel', (e) => {
      e.preventDefault(); const r = cv.getBoundingClientRect(); const px = e.clientX - r.left, py = e.clientY - r.top;
      const before = toWorld(px, py); view.s = Math.max(0.45, Math.min(7, view.s * Math.exp(-e.deltaY * 0.0015)));
      const after = toWorld(px, py); view.cx += before.x - after.x; view.cz += before.z - after.z;
    }, { passive: false });
    ctx.onResize.push(onResize);
    refreshList(); updateBar();
  }

  // ── the list: places and bus stops, or search results ──
  function results() {
    const q = search?.value || ''; if (!q.trim()) return [];
    const its = pick ? allItems() : [...allItems(),...landmarkResults(ctx)]; return [...searchPlaces(its, q, (c) => CATS[c]?.label || ''), ...searchPeople(ctx, its, q)];
  }
  function selectResult(it) {
    ctx.audio?.play('click');
    if (it.kind === 'person') {
      if (!it.ok) return; focusOn(it); pickCode(it.door.x, it.door.z, it.name);
      ui.setWaypoint?.({ x: it.door.x, z: it.door.z, name: it.name, id: it.id }); ui.toast?.(`Waypoint set: ${it.name}. ${it.sub}.`, { kind: 'good', icon: '◆', secs: 2.8 }); refreshList(); updateBar();
    } else { if(hiddenSet().has(it.cat))toggleCat(it.cat);focusOn(it,ruralPin(it)?3:1.8); choose(it); }
  }
  function addRow(it) {
    const person = it.kind === 'person', on = ui.waypoint?.id === it.id || (pick && o.current === it.id);
    const b = el('button', 'sp-mapitem' + (on ? ' on' : '') + (person ? ' person' : '') + (person && !it.ok ? ' nowhere' : ''));
    b.appendChild(person ? el('span', 'pi', esc(it.initial)) : pinCanvas(it.cat, 22));
    const nm = el('span', 'nm', `<b>${esc(it.name)}</b>${person ? `<small>${esc(it.sub)}</small>` : pick && o.current === it.id ? '<small>You are here</small>' : ''}`); b.appendChild(nm);
    if(!person&&it.name.startsWith(villageName()+' ')){
      const line=nm.querySelector('b');
      const prefix=document.createElement('bdi');
      prefix.textContent=villageName();
      line.className='local-place';
      line.replaceChildren(prefix,document.createTextNode(it.name.slice(villageName().length)));
      b.title=it.name;
    }
    const row = { it, b, dot: null, st: null };
    if (!pick && it.kind === 'place' && it.cat !== 'home') { row.dot = el('span', 'dot'); row.st = el('small', 'st'); nm.appendChild(row.st); b.appendChild(row.dot); }
    b.addEventListener('mouseenter', () => { hotId = it.id; }); b.addEventListener('mouseleave', () => { hotId = null; });
    b.addEventListener('click', () => { if (pick) { ctx.audio?.play('click'); choose(it); } else selectResult(it); });
    rows.push(row); listEl.appendChild(b);
  }
  function refreshList() {
    if (!listEl) return; listEl.innerHTML = ''; rows = []; hotShown = null;
    if (tab === 'quests' && !pick) { ui.markQuestsSeen?.(); qSig = questSig(ui); renderQuestList(listEl, ui, { onPick: follow, onHot: (id) => { hotQuest = id; } }); updateTabs(); return; }
    const p = pal(); listEl.style.setProperty('--mp-open', p.open); listEl.style.setProperty('--mp-shut', p.shut); listEl.style.setProperty('--mp-maybe', p.maybe);
    const q = (search?.value || '').trim();
    let groups;
    if (q) { const r = results(); groups = [['Places', r.filter((i) => i.kind !== 'person')], ['People', r.filter((i) => i.kind === 'person')]]; if (!r.length) listEl.appendChild(el('div', 'none', `Nothing called "${esc(q)}" yet.`)); }
    else { const its = items(); groups = pick ? [['Choose a stop', its]] : [['Places', its.filter(i=>i.kind==='place'&&!ruralPin(i))], ['West Lane & farms', its.filter(i=>i.cat==='country')], ['Woodland trails',its.filter(i=>i.cat==='woods')], ['Tram stops',its.filter(i=>i.kind==='tram')], ['Bus stops', its.filter((i) => i.kind === 'bus')]]; }
    for (const [title, list] of groups) { if (!list.length) continue; listEl.appendChild(el('h5', null, title)); for (const it of list) addRow(it); }
    updateDots(true);
  }
  function updateDots(force) {
    const key = `${ctx.time.day}|${Math.floor(ctx.time.hour * 60)}`; if (!force && key === minKey) return; minKey = key;
    for (const r of rows) { if (!r.dot) continue; const info = placeInfo(ctx, r.it); r.dot.className = 'dot' + (info ? ' ' + info.state : ''); r.dot.title = info ? info.text : ''; r.st.textContent = info ? `${info.text}${info.hours ? ' · ' + info.hours : ''}` : ''; }
  }

  // ── the bar under the map (legend = filters) and the controls above it ──
  function toggleCat(c) {
    const h = hiddenSet(); h.has(c) ? h.delete(c) : h.add(c); ctx.settings?.set?.('mapHidden', [...h]); ctx.audio?.play('click'); refreshList(); updateBar();
  }
  function updateBar() {
    const bar = wrap?._bar; if (!bar) return; bar.innerHTML = '';
    if (!pick) {
      const hid = hiddenSet(), have = new Set(allItems().map((i) => i.cat));
      for (const c of LEGEND_ORDER.filter((c) => have.has(c))) {
        const s = el('button', 'lg' + (hid.has(c) ? ' off' : '')); s.type = 'button'; s.title = hid.has(c) ? `Show ${CATS[c].label}` : `Hide ${CATS[c].label}`; s.setAttribute('aria-pressed', String(!hid.has(c))); s.dataset.cat = c;
        s.appendChild(pinCanvas(c, 18)); s.appendChild(document.createTextNode(CATS[c].label)); s.addEventListener('click', () => toggleCat(c)); bar.appendChild(s);
      }
      const p = pal();
      if (ui.storyQuests) {
        bar.appendChild(el('span', 'lg', `<i style="font-style:normal;font-size:14px;line-height:1;color:${p.questOn};margin:0 3px;text-shadow:0 0 2px #000">★</i>Quest you're following`));
        bar.appendChild(el('span', 'lg', `<i style="display:inline-block;width:9px;height:9px;background:${p.quest};transform:rotate(45deg);margin:0 5px"></i>Other quests`));
      }
      bar.appendChild(el('span', 'lg', `<i style="display:inline-block;width:9px;height:9px;background:${p.wp};transform:rotate(45deg);margin:0 5px"></i>Waypoint`));
      if (hid.size) { const sa = el('button', 'sp-btn showall', 'Show all'); sa.addEventListener('click', () => { ctx.settings?.set?.('mapHidden', []); refreshList(); updateBar(); }); bar.appendChild(sa); }
    }
    const tools = wrap._tools; tools.innerHTML = '';
    if (!pick && ui.waypoint) { tools.appendChild(el('span', 'wp', '◆ ' + esc(ui.waypoint.name))); const b = el('button', 'sp-btn', 'Clear waypoint'); b.addEventListener('click', () => { ui.clearWaypoint(); refreshList(); updateBar(); }); tools.appendChild(b); }
    const c = el('button', 'sp-btn', 'Centre on me'), f = el('button', 'sp-btn', 'Whole village');
    c.addEventListener('click', () => { const p = ctx.player?.position; if (p) { view.cx = p.x; view.cz = p.z; view.s = Math.max(view.s, 1.8); } }); f.addEventListener('click', fitView);
    tools.appendChild(c); tools.appendChild(f);
    if(!pick){
      tools.appendChild(pathControl(paths, active => {
        const saved = {...view};
        fitView();
        const whole = view.cx===saved.cx && view.cz===saved.cz && view.s===saved.s;
        paths = active;
        hover = hoverQuest = mouse = hotId = null;
        cv.parentElement.classList.toggle('paths', paths);
        resize();
        if (whole) fitView(); else Object.assign(view, saved);
        ctx.audio?.play('click');
        draw();
      }));
      for(const [cat,label,title] of [['country','West Lane','Find farms, fields and workshops'],
        ['woods','Woodland','Cycle through the north, east and west woodland trails']]){
        const b=el('button','sp-btn',label);b.title=title;
        b.addEventListener('click',()=>{
          if(hiddenSet().has(cat))toggleCat(cat);
          if(tab!=='places')setTab('places');
          search?.clear();
          const trail=view.cz< -100?'East':view.cx>150?'West':'North';
          if(cat==='woods'){
            const [cx,cz,zoom]=trail==='West'?[-220,120,H/88]:trail==='East'?[184,-65,H/170]:[-93,-137,W/240];
            view.s=Math.max(2.1,Math.min(4,zoom));
            view.cx=cx;view.cz=cz;
          }else{
            view.s=Math.max(1.55,Math.min(4,H/265));
            view.cx=-220+Math.max(0,W*.5-Math.max(160,W*.24))/view.s;view.cz=-22;
          }
          const pin=rows.find(r=>r.it.cat===cat&&(!r.it.trail||r.it.trail===trail))?.b;
          if(pin)listEl.scrollTop+=pin.getBoundingClientRect().top-listEl.getBoundingClientRect().top-32;
        });
        tools.appendChild(b);
      }
    }
    // the map code of the spot you clicked: copy it, or text it to someone
    const cd = wrap._code; if (!cd) return;
    if (paths && running && Boolean(cd.children.length) !== Boolean(codeSel)) requestAnimationFrame(onResize);
    cd.innerHTML = ''; if (pick || !codeSel) return;
    cd.appendChild(el('span', 'code', `<small>${esc(codeSel.name || 'Map code')}</small>${esc(codeSel.code).replaceAll('.', '.<wbr>')}`));
    const cp = el('button', 'sp-btn', 'Copy'), tx = el('button', 'sp-btn gold', 'Text it…');
    cp.addEventListener('click', () => { ctx.audio?.play('click'); copyText(codeSel.code).then((ok) => ui.toast?.(ok ? `Copied ${codeSel.code}` : codeSel.code, { icon: '◆', secs: 2.2 })); });
    tx.addEventListener('click', () => { const code = codeSel.code; ctx.audio?.play('click'); const P = ctx.phones?.ui; if (!P?.compose) { ui.toast?.('No phone to text from.', { kind: 'warn' }); return; } ui.closePanel?.(); P.compose(code); });
    cd.appendChild(cp); cd.appendChild(tx);
  }
  function copyText(t) {
    try { if (navigator.clipboard?.writeText) return navigator.clipboard.writeText(t).then(() => true, () => fallback(t)); } catch {}
    return Promise.resolve(fallback(t));
  }
  function fallback(t) { try { const a = document.createElement('textarea'); a.value = t; a.style.cssText = 'position:fixed;opacity:0'; document.body.appendChild(a); a.select(); const ok = document.execCommand('copy'); a.remove(); return ok; } catch { return false; } }

  function open(opts = {}) { running = true; codeSel = null; if (opts.tab && ui.storyQuests) tab = opts.tab; syncPal(); requestAnimationFrame(() => { resize(); fitView(); const f = opts.focus && markedQuests().find((q) => q.id === opts.focus); if (f) focusOn({ x: f.marker.x, z: f.marker.z }, 1.2); refreshList(); updateBar(); updateTabs(); draw(); }); }
  let terrain, terrainKey;
  function close() { running = false; terrain = null; }
  const onResize = () => {
    if (!running) return;
    // A reflow changes the available canvas. Preserve a chosen zoom, but
    // keep the whole village in view when that was the selected framing.
    const saved={...view};
    fitView();
    const whole=view.cx===saved.cx&&view.cz===saved.cz&&view.s===saved.s;
    resize();
    if (whole) fitView(); else Object.assign(view,saved);
  };
  function dispose() { close(); const i = ctx.onResize.indexOf(onResize); if (i >= 0) ctx.onResize.splice(i, 1); } // a view you're done with (the picker makes one per use)

  // The item whose card is showing: the pin under the mouse, or the list row under it.
  const hotItem = () => hover || (hotId ? allItems().find((i) => i.id === hotId) : null);

  function draw() {
    if (!cv) return; if (!W || !H) resize(); if (!W) return;
    syncPal(); g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const tf={X,Z,s:view.s};
    const key=[W,H,dpr,view.cx,view.cz,view.s,countryKey(ctx),...L.HOUSING_SITES.map(a=>ctx.town?.council?.stage?.(a.id))].join('/');
    if(!terrain||key!==terrainKey){
      terrain??=document.createElement('canvas');
      if(terrain.width!==cv.width||terrain.height!==cv.height){terrain.width=cv.width;terrain.height=cv.height;}
      const bg=terrain.getContext('2d');
      bg.setTransform(dpr,0,0,dpr,0,0);
      paintBase(bg,L,tf,W,H,{ctx});
      terrainKey=key;
    }
    g.drawImage(terrain,0,0,W,H);
    paintSea(g,L,tf,W,H,t);
    if (paths) {
      const env={g,ctx,ui,X,Z,W,H,t,pick,pal:pal()};
      if(ui.waypoint) { route(g,ui.waypoint,X,Z); drawWaypoint(env,ui.waypoint); }
      drawPlayer(env); drawFrame(env);
      return;
    }
    const fontPx = Math.max(10, Math.min(13, 10 + view.s * 1.4)), its = pins(), pr = pinR(), P = pal();
    const hot = hotItem(), wpId = !pick && ui.waypoint?.id, pl = ctx.player;
    const env = { g, ctx, ui, X, Z, W, H, t, pick, pal: P };
    const meets = pick ? [] : planMarkers(env);
    const quests = markedQuests(), followed = !pick && ui.trackedQuest?.()?.id;
    const pinRad = (it) => (pick ? 11 : ruralPin(it)?Math.max(5,Math.min(pr,view.s*5)):it.kind === 'bus' ? Math.max(5, pr - 2) : it.cat === 'home' ? pr + 1.5 : pr);
    // things labels must not cover: pins, you, markers, the compass and the clock line
    const avoid = [...FRAME_AVOID(W, H)], box = (x, y, r) => avoid.push([x - r, y - r, x + r, y + r]);
    for (const it of its) { const sx = X(it.x), sy = Z(it.z); if (sx > -20 && sy > -20 && sx < W + 20 && sy < H + 20) box(sx, sy, pinRad(it) + 1); }
    const me = pl ? { x: X(pl.position.x), y: Z(pl.position.z) } : null; if (me) box(me.x, me.y, 14);
    for (const m of meets) box(X(m.x), Z(m.z), 12);
    for (const q of quests) box(X(q.marker.x), Z(q.marker.z), 9);
    if (!pick && ui.waypoint) box(X(ui.waypoint.x), Z(ui.waypoint.z), 9);
    // label candidates
    const cands = [];
    for (const it of its) {
      if (!pick && it.kind === 'bus' && it !== hot && view.s < 1.5) continue;
      const strong = it === hot || it.id === wpId || (pick && it.id === o.current);
      if (!strong && quests.some(q=>q.title===it.name)) continue;
      cands.push({ text: it.name, x: X(it.x), y: Z(it.z), r: pinRad(it) + 2, pri: strong ? 5 : pick ? 4 : it.kind === 'bus' ? PRI.bus : it.cat === 'home' ? PRI.home : 3, force: strong, col: pick && it.id === o.current ? '#e9c98f' : it.cat === 'home' ? '#f3d9a6' : '#f3ede2' });
    }
    const names = new Set(allItems().map((i) => i.name.toLowerCase()));
    for (const p of L.PLACES) if (!names.has(villageText(p.name).toLowerCase())) { names.add(villageText(p.name).toLowerCase()); cands.push({ text: villageText(p.name), x: X(p.x), y: Z(p.z + p.d / 2), r: 1, pri: 1.5, col: pick ? 'rgba(243,237,226,.5)' : 'rgba(243,237,226,.8)' }); }
    for (const p of L.OUTDOOR_PLACES) if(p.type!=='countryside'&&p.type!=='woodland')cands.push({ text: villageText(p.name), x: X(p.center.x), y: Z(p.center.z + (p.id === 'pier' ? 20 : 0)), r: 2, pri: 3, col: 'rgba(223,238,215,.95)', font: `italic 300 ${fontPx + 3}px Fraunces,Georgia,serif` });
    for (const m of meets) if (m.first || m.name) cands.push({ text: String(m.first || m.name), x: X(m.x), y: Z(m.z), r: 14, pri: 4, col: '#f3d9a6' });
    for (const q of quests) { const on = q.id === followed || q.id === hotQuest; cands.push({ text: q.id === followed ? '★ ' + q.title : 'Quest: ' + q.title, x: X(q.marker.x), y: Z(q.marker.z), r: on ? 18 : 14, pri: on ? 5 : 4, force: on, col: on ? P.questOn : '#ffd8c9' }); }
    if (me && !pick) cands.push({ text: 'You', x: me.x, y: me.y, r: 15, pri: 6, force: true, col: '#e9c98f' });
    drawLabels(g, layoutLabels(g, cands, { W, H, s: view.s, fontPx, avoid }));
    // pins
    for (const it of its) {
      const sx = X(it.x), sy = Z(it.z); if (sx < -20 || sy < -20 || sx > W + 20 || sy > H + 20) continue;
      const isHot = it === hot || (!pick && it.id === wpId), r = pinRad(it);
      drawPin(g, it.cat, sx, sy, r + (isHot ? 2 : 0), { hot: isHot });
      if (pick && it.id === o.current) { g.strokeStyle = '#e9c98f'; g.lineWidth = 2; g.beginPath(); g.arc(sx, sy, r + 7 + Math.sin(t * 3) * 2, 0, 7); g.stroke(); }
    }
    if (!pick) { drawQuests(env, quests, followed); drawMeets(env, meets); if (ui.waypoint) drawWaypoint(env, ui.waypoint); }
    drawPlayer(env); drawFrame(env);
    // hover card: a quest marker, a pin or list row (with its open/closed state), else the building or spot under the mouse
    const hq = hoverQuest || (hotQuest && quests.find((q) => q.id === hotQuest));
    if (hq) drawTip(env, { title: hq.title, note: (ui.questStep?.(hq) || '').slice(0, 64), sub: hq.id === followed ? 'You are following this' : 'Click to follow this quest', ax: hoverQuest && mouse ? mouse.x : X(hq.marker.x), ay: hoverQuest && mouse ? mouse.y : Z(hq.marker.z), pin: !hoverQuest });
    else if (hot) {
      const it = hot, a = hover && mouse ? mouse : { x: X(it.x), y: Z(it.z) };
      if (!(drag && moved > 4) && a.x > -20 && a.x < W + 20) drawTip(env, { title: `${it.name}${it.kind === 'place' ? ' · ' + (CATS[it.cat]?.label || '') : ''}`, info: pick ? null : placeInfo(ctx, it), sub: pick ? 'Click to choose' : 'Click to set waypoint', code: pick ? null : encode(it.door.x, it.door.z), ax: a.x, ay: a.y, pin: !hover });
    } else if (mouse && !(drag && moved > 4)) {
      const mw = toWorld(mouse.x, mouse.y), b = pick ? null : buildingAt(mw), code = pick ? null : encode(mw.x, mw.z);
      if (b || code) drawTip(env, { title: b ? b.name : null, sub: code ? 'Click for this spot' : '', code, ax: mouse.x, ay: mouse.y });
    }
    if (hot?.id !== hotShown) { hotShown = hot?.id; for (const r of rows) r.b.classList.toggle('hot', r.it.id === hotShown); }
  }
  return { mount, open, close, dispose, draw, tick: (dt) => { t += dt; draw(); if (running) { updateDots(); qT -= dt; if (qT <= 0) { qT = 0.5;
    if(!pick&&tab==='places'&&rows.some(r=>ruralPin(r.it)&&!allItems().includes(r.it)))refreshList();
    if (tab === 'quests' && questSig(ui) !== qSig) refreshList(); updateTabs(); } } }, view, refresh: () => { refreshList(); updateBar(); }, hit, catFor, syncPal, items, all: allItems, setTab, questAt, get tab() { return tab; }, search: (q) => { search?.input && (search.input.value = q, search.input.dispatchEvent(new Event('input'))); return results(); }, hotShow: (id) => { hotId = id; }, info: (it) => placeInfo(ctx, it) };
}

// The map panel (registered in panels.js).
export function createMap(ctx, ui) {
  const v = createMapView(ctx, ui, { mode: 'map' }); ctx.debug.mapView = v;
  v.syncPal(); ctx.settings?.onChange?.((k) => { if (k === 'colourblind' || k == null) v.syncPal(); });
  return v;
}
