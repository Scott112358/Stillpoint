import { villageNews } from './word-of-mouth.js';
import { jarActions, droplets } from './jar-actions.js';
import { paintBottle, tinyX, tinyY } from '../pixel/art/under-glass.js';
import { paintSill } from '../pixel/art/windowsill.js';
import { outside } from './terrarium/outside.js';
import { villageText } from '../core/village-name.js';

// A single cached diorama serves the title and the in-game, pickable village view.
// Refresh only the small foreground canvas. Never keep a second animation loop running.
export function createBottle(ctx, ui, root, title) {
  const panel = document.createElement('section');
  panel.className = 'sp-bottle sp-hide';
  panel.setAttribute('aria-label', 'Village under glass');
  panel.innerHTML = `<div class="glass-copy">
    <div class="glass-label">Under glass</div><h2 dir="auto"></h2>
    <div class="glass-time"></div>
    <div class="jar-nav"><button class="jar-watch">Observe villagers</button><button class="jar-tend">Tend the jar</button></div>
    <button class="glass-news" aria-controls="village-feed"></button>
    <div class="jar-tools" hidden><p class="jar-status" role="status"></p></div>
    <div id="village-feed" class="glass-feed" hidden></div><div class="glass-places"><p>Choose a place in the jar to mark the way.</p>
    <div class="glass-list"></div></div><button class="glass-back">Back to the village</button>
    </div><div class="glass-tip"></div>`;
  root.appendChild(panel);
  const art = document.createElement('div');
  art.className = 'glass-art';
  const cv = document.createElement('canvas');
  cv.width = 360; cv.height = 400;
  const g = cv.getContext('2d'); g.imageSmoothingEnabled = false;
  const tip = panel.querySelector('.glass-tip');
  const back = panel.querySelector('.glass-back');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const cache = new Map();
  let active = false, image, hot, focus, frame = 0, last = -1;
  const globe = outside(ctx,ui,art,panel,title,mark,reduce,el=>display(el));
  const display = (el) => {
    if(globe.show(el))return;
    el.classList.remove('glass3d');
    const night = active && (ctx.time.hour < 6 || ctx.time.hour >= 19);
    if (!cache.has(night)) cache.set(night, paintBottle(ctx.layout, night));
    image = cache.get(night);
    const W = innerWidth, H = innerHeight, portrait = W < H * 0.93;
    const scale = Math.min(1, 460 / H), w = Math.round(W * scale), h = Math.round(H * scale);
    const size = Math.round(Math.min(h * (portrait ? 0.57 : 0.93), w * (portrait ? 1 : 0.594)));
    const x = Math.round(w * (portrait ? 0.5 : 0.721)), y = Math.round(h * (portrait ? 0.28 : 0.488));
    const sill = paintSill(w, h, x, Math.round(y + size * 0.356), size, night);
    art.replaceChildren(sill, cv);
    Object.assign(cv.style, { width: 90 * size / w + '%', height: 100 * size / h + '%',
      left: 100 * (x - size * 0.45) / w + '%', top: 100 * (y - size / 2) / h + '%' });
    el.prepend(art); last = -1; draw();
  };
  function draw() {
    if (!image) return;
    g.clearRect(0, 0, 360, 400); g.drawImage(image.canvas, 0, 0);
    const t = active || reduce.matches ? 0 : frame;
    // Fireflies in the foliage and thin trails of chimney smoke.
    for (let i = 0; i < 35; i++) {
      const x = 180 + (i % 2 ? -1 : 1) * (93 + (i * 7 % 41)) + Math.sin(t * 0.05 + i) * 5;
      const y = 142 + i * 11 % 175 + Math.sin(t * 0.03 + i) * 5;
      if (Math.sin(t * 0.09 + i * 313) < -0.1) continue;
      g.fillStyle = '#fff79744'; g.fillRect(Math.round(x) - 1, Math.round(y) - 1, 4, 4);
      g.fillStyle = '#fff7ac'; g.fillRect(Math.round(x), Math.round(y), 2, 2);
    }
    for (const {x, y, p} of image.points) {
      if (!['home', 'pub', 'bakery', 'station'].includes(p.id)) continue;
      for (let j = 0; j < 3; j++) {
        const k = (t * 0.5 + 7 * j + x) % 21;
        g.fillStyle = 'rgba(250,235,198,' + (0.6 - k * 0.027) + ')';
        g.fillRect(Math.round(x - 3 + Math.sin(k * 0.34) * 2 + k * 0.22), Math.round(y - 13 - k), 2 + (k >> 2), 2);
      }
    }
    // The double-decker follows the actual village loop in play. On the title, trace the same four legs.
    const bus = ctx.life?.getBus?.();
    const distance = (t * 1.45 + 197) % 1080;
    const bx = active && bus ? bus.x : distance < 360 ? distance - 180 : distance < 540 ? 180 : distance < 900 ? 720 - distance : -180;
    const bz = active && bus ? bus.z : distance < 360 ? 135 : distance < 540 ? 495 - distance : distance < 900 ? -45 : distance - 945;
    const X = tinyX(bx), Y = tinyY(bz);
    g.fillStyle = '#552431'; g.fillRect(X - 6, Y - 7, 13, 8);
    g.fillStyle = '#d9492b'; g.fillRect(X - 5, Y - 6, 11, 6);
    g.fillStyle = '#ffebb0'; for (let j = -4; j <= 4; j += 3) { g.fillRect(X + j, Y - 5, 2, 2); g.fillRect(X + j, Y - 2, 2, 1); }
    if (!active) return;
    droplets(g,ctx.glass?.moisture || 0,frame);
    const pin = (x, y, colour) => {
      g.fillStyle = '#222333'; g.fillRect(x - 4, y - 10, 9, 9); g.fillRect(x - 1, y - 4, 3, 6);
      g.fillStyle = colour; g.fillRect(x - 3, y - 9, 7, 7); g.fillRect(x, y - 5, 1, 6);
    };
    const player = ctx.player.position;
    pin(tinyX(player.x), tinyY(player.z), '#fff7e6');
    g.fillStyle = '#c64331'; g.fillRect(tinyX(player.x) - 2, tinyY(player.z) - 8, 5, 5);
    if (hot != null) pin(hot.x, hot.y, '#ffe56a');
  }
  function highlight(point) {
    if(globe.active){globe.hover(point);return}
    hot = point; draw();
    tip.hidden = !point;
    if (!point) return;
    const b = cv.getBoundingClientRect();
    tip.textContent = villageText(point.p.name);
    tip.style.left = Math.min(innerWidth - 120, Math.max(120, b.left + point.x * b.width / 360)) + 'px';
    tip.style.top = b.top + (point.y - 16) * b.height / 400 + 'px';
  }
  function pick(e) {
    const b = cv.getBoundingClientRect();
    const x = (e.clientX - b.left) * 360 / b.width, y = (e.clientY - b.top) * 400 / b.height;
    let best, distance = 13;
    for (const p of image.points) {
      const d = Math.hypot(x - p.x, y - p.y);
      if (d < distance) { best = p; distance = d; }
    }
    return best;
  }
  let resume;
  function close() {
    globe.hide();
    active = false; hot = null;
    panel.classList.add('sp-hide'); ui.popModal('bottle');
    focus?.focus?.({preventScroll: true});
    resume?.(); resume=undefined;
  }
  function mark(point) {
    if (!point) return;
    resume=undefined;
    const p = point.p;
    ui.setWaypoint({ ...(p.entrance || p.center), name: villageText(p.name), id: p.id });
    close();
  }
  const refreshNews = villageNews(ctx, panel, p => mark({ p }));
  function leave(){resume=undefined;close()}
  const refreshTools = jarActions(ctx,ui,panel,leave);
  function open() {
    if (ui.modalOpen || !ui.gameStarted || ui.inCutscene?.()) return;
    resume=ctx.voyage?.bookmark();
    active = true; focus = document.activeElement;
    panel.querySelector('h2').textContent=ctx.villageName;
    for(const btn of panel.querySelectorAll('[data-place]'))btn.textContent=villageText(ctx.layout.place(btn.dataset.place).name);
    ui.pushModal('bottle', true); ctx.time.holdBy('bottle', true);
    panel.classList.remove('sp-hide'); display(panel); highlight(null); refreshNews(); refreshTools();
    panel.querySelector('.glass-time').textContent = ctx.time.clockString() + '   ·   Day ' + ctx.time.day + '   ·   ' + ctx.glass.temperature + '°C';
    back.textContent = 'Return  ·  ' + ctx.keys.label('bottle');
    back.focus({preventScroll: true});
  }
  for (const id of ['home','cafe','park','townhall','pier','pub']) {
    const p = ctx.layout.place(id), btn = document.createElement('button');
    const point = () => globe.active?{p}:image.points.find(q => q.p.id === id);
    btn.dataset.place=id;btn.textContent = villageText(p.name);
    btn.onpointerenter = btn.onfocus = () => highlight(point());
    btn.onpointerleave = btn.onblur = () => highlight(null);
    btn.onclick = () => mark(point());
    panel.querySelector('.glass-list').appendChild(btn);
  }
  cv.onpointermove = e => { if (active) { highlight(pick(e)); cv.style.cursor = hot ? 'pointer' : 'default'; } };
  cv.onpointerleave = () => { if (active) highlight(null); };
  cv.onclick = e => { if (active) mark(pick(e)); };
  back.onclick = close;
  panel.querySelector('.jar-quit').onclick=close;
  panel.querySelector('.jar-leave').onclick=close;
  ui.openBottle = open;
  ctx.bus.on('game:loaded',()=>{if(active)leave()});
  window.addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey || ui.keyCapture || e.target.closest?.('input,textarea,select,[contenteditable]')) return;
    if(active&&globe.active&&!ctx.keys.match('bottle',e)&&globe.key(e)){
      e.stopImmediatePropagation();e.preventDefault();return;
    }
    if (active && e.key === 'Tab') {
      const items = Array.from(panel.querySelectorAll('button, [tabindex]')).filter(el => el.getClientRects().length);
      const i = items.indexOf(document.activeElement);
      items[(i + (e.shiftKey ? -1 : 1) + items.length) % items.length].focus();
      e.preventDefault(); return;
    }
    if (ctx.keys.match('bottle', e) || (active && e.code === 'Escape')) {
      if (!active && (!ui.gameStarted || ui.modalOpen)) return;
      e.stopImmediatePropagation(); e.preventDefault();
      if (!e.repeat) active ? close() : open();
    }
  }, true);
  ctx.onResize.push(() => { if (active || ui.titleOpen) display(active ? panel : title); });
  return {
    show: () => display(title),
    tick() {
      if(globe.active){globe.tick();return}
      if ((!ui.titleOpen && !active) || reduce.matches) return;
      frame = Math.floor(performance.now() / 110);
      if (frame !== last) { last = frame; draw(); }
    },
  };
}
