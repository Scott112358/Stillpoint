import { villageText } from '../core/village-name.js';
// Circular corner minimap. The static plan is baked once to an offscreen canvas; each frame only blits a
// window of it and draws pins, NPC dots, quest/waypoint markers and the player on top (30 Hz).
import { nearbyLabel } from './location.js';
import { countryKey,visiblePin } from './map-country.js';
import { paintBase, mapPlaces, WORLD_RECT } from './mapart.js';
import { drawTram, drawPin, drawMe, drawStar, pal, paletteVersion } from './mapicons.js';

const SIZE = 176, R = SIZE / 2, BAKE = 1.5; // css px, px per metre in the baked layer
const ZOOMS = [0.5, 0.8, 1.25];

export function createMinimap(ctx, ui, root) {
  const L = ctx.layout, S = ctx.settings;
  const landmarks=(L.OUTDOOR_PLACES||[]).filter(p=>p.center&&p.type!=='woodland'&&p.type!=='countryside');
  const el = document.createElement('div'); el.className = 'sp-mm off';
  el.innerHTML = `<canvas></canvas><div class="sp-mm-n" title="North">N</div><div class="sp-mm-lab sp-hide"></div><button class="sp-mm-btn" title="Open the map (M)">M</button>`;
  root.appendChild(el);
  const cv = el.querySelector('canvas'), nB = el.querySelector('.sp-mm-n'), lab = el.querySelector('.sp-mm-lab');
  const dpr = Math.min(2, window.devicePixelRatio || 1); cv.width = cv.height = Math.round(SIZE * dpr);
  const g = cv.getContext('2d');
  nB.style.left='calc(50% - 9px)';
  nB.style.top='-9px';
  let still,layer;
  let lastMap='',base = null, rect = null, zoomIdx = Math.max(0, Math.min(2, S.get('minimapZoom') ?? 1)), acc = 0, t = 0, labTxt = '';

  function bake() {
    rect = WORLD_RECT(L); const w = Math.round((rect.x1 - rect.x0) * BAKE), h = Math.round((rect.z1 - rect.z0) * BAKE);
    base = document.createElement('canvas'); base.width = w; base.height = h;
    const bg = base.getContext('2d');
    paintBase(bg, L, { X: (x) => (x - rect.x0) * BAKE, Z: (z) => (z - rect.z0) * BAKE, s: BAKE }, w, h, { mini: true,ctx });
  }
  const names = new Map();
  const nameOf = (id) => { if (names.has(id)) return names.get(id); const e = mapPlaces(ctx).find((p) => p.id === id); const n = e?.name || villageText(L.place?.(id)?.name) || id; names.set(id, n); return n; };

  function draw() {
    const stamp=countryKey(ctx)+(L.HOUSING_SITES||[]).map(s=>ctx.town?.council?.stage?.(s.id)||0).join('');
    if (!base||lastMap!==stamp){lastMap=stamp;still=null;names.clear();bake();}
    const pl = ctx.player; if (!pl) return;
    const veh = pl.riding || pl.driving || null;
    const px = pl.position.x, pz = pl.position.z, zoom = ZOOMS[zoomIdx];
    // north-up, like the view (the pinned camera always looks north, so the wedge follows the player's facing)
    const th = 0;
    const P = (x,z) => [R+(x-px)*zoom,R+(z-pz)*zoom];
    const indoors = ctx.world?.isIndoors ? ctx.world.isIndoors(px, pz, pl.position.y) : null;
    const places = mapPlaces(ctx), wp = ui.waypoint, palette=paletteVersion();
    // Once stationary, keep only the local plan and pins. The train,
    // moving people, quest pulses, orientation and labels remain live.
    const same=still && still.x===px && still.z===pz && still.zoom===zoom &&
      still.indoors===indoors && still.wp===wp?.id && still.palette===palette && still.places===places;
    if(!same)still={x:px,z:pz,zoom,indoors,wp:wp?.id,palette,places,ready:false};

    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, SIZE, SIZE);
    if(still.ready){
      g.setTransform(1,0,0,1,0,0);g.drawImage(layer,0,0);g.setTransform(dpr,0,0,dpr,0,0);
    }
    g.save(); g.beginPath(); g.arc(R, R, R, 0, 7); g.clip();
    if(!still.ready){
    g.fillStyle = '#284536'; g.fillRect(0, 0, SIZE, SIZE);
    const shore = R + (L.SEA_Z - pz) * zoom;
    if (shore < SIZE) { g.fillStyle = '#163743'; g.fillRect(0, shore, SIZE, SIZE - shore); }
    g.save(); g.translate(R, R); g.rotate(th); g.scale(zoom, zoom); g.translate(-px, -pz);
    g.imageSmoothingQuality = 'high'; g.drawImage(base, rect.x0, rect.z0, rect.x1 - rect.x0, rect.z1 - rect.z0); g.restore();

    // places & bus stops
    for (const p of places) {
      if(!visiblePin(p,zoom*1.3,wp?.id===p.id||indoors===p.id))continue;
      const dx=(p.x-px)*zoom,dz=(p.z-pz)*zoom;
      if(dx*dx+dz*dz>(R+8)**2)continue;
      const sx=R+dx,sy=R+dz;
      const bus = p.kind === 'bus'; if (bus && zoomIdx === 0) continue;
      drawPin(g, p.cat, sx, sy, bus ? 5 : p.cat==='country'||p.cat==='woods'?5:p.cat === 'home' ? 8.5 : 7.5, { hot: !!indoors && p.id === indoors });
    }
      if(same){
        if(!layer){layer=document.createElement('canvas');layer.width=cv.width;layer.height=cv.height}
        const bg=layer.getContext('2d');
        bg.clearRect(0,0,layer.width,layer.height);
        bg.drawImage(cv,0,0);
        still.ready=true;
      }
    }
    drawTram(g,ctx,P,th);
    // NPC dots (near only)
    const list = ctx.npcs?.list;
    if (list && zoomIdx > 0) {
      g.fillStyle = 'rgba(207,227,255,.85)'; const lim = (R - 6) * (R - 6);
      for (let i = 0; i < list.length; i++) {
        const n = list[i], np = n.position; if (!np || n.hidden || n.object3D?.visible === false) continue;
        const dx = np.x - px, dz = np.z - pz; if (Math.abs(dx) > 150 || Math.abs(dz) > 150) continue;
        const ex=dx*zoom,ey=dz*zoom;
        if (ex * ex + ey * ey > lim) continue;
        g.fillRect(R+ex-1,R+ey-1,2.2,2.2);
      }
    }
    // quest markers + waypoint (clamped to the rim when off the map)
    const marker = (x, z, fill, ring, pulse) => {
      let [sx, sy] = P(x, z); let ex = sx - R, ey = sy - R; const d = Math.hypot(ex, ey), lim = R - 9; let edge = false;
      if (d > lim) { sx = R + (ex / d) * lim; sy = R + (ey / d) * lim; edge = true; }
      g.save(); g.translate(sx, sy);
      if (!edge && pulse) { g.strokeStyle = ring; g.lineWidth = 1.6; g.beginPath(); g.arc(0, 0, 8 + 3 * Math.sin(t * 3), 0, 7); g.stroke(); }
      if (edge) g.rotate(Math.atan2(ey, ex) + Math.PI / 2);
      g.fillStyle = fill; g.strokeStyle = 'rgba(12,15,19,.95)'; g.lineWidth = 1.8;
      if (edge) { g.beginPath(); g.moveTo(0, -6); g.lineTo(6, 5); g.lineTo(0, 2); g.lineTo(-6, 5); g.closePath(); } else { g.rotate(Math.PI / 4); g.beginPath(); g.rect(-5, -5, 10, 10); }
      g.fill(); g.stroke(); g.restore();
    };
    // other quests are red diamonds while they're in range; the one you're following is a gold star, or an arrow on the rim
    const quests = ui.quests ? ui.quests() : [], followed = ui.trackedQuest?.()?.id, Q = pal();
    for (const q of quests) { if (q.state !== 'active' || !q.marker || q.id === followed) continue; const [sx, sy] = P(q.marker.x, q.marker.z); if (Math.hypot(sx - R, sy - R) < R - 9) marker(q.marker.x, q.marker.z, Q.quest, Q.quest + 'b3', false); }
    const fq = quests.find((q) => q.id === followed && q.marker);
    if (fq) { const [sx, sy] = P(fq.marker.x, fq.marker.z); if (Math.hypot(sx - R, sy - R) < R - 9) { g.strokeStyle = Q.questOn + 'cc'; g.lineWidth = 1.8; g.beginPath(); g.arc(sx, sy, 10 + 2 * Math.sin(t * 3), 0, 7); g.stroke(); drawStar(g, sx, sy, 8, Q.questOn, 'rgba(12,15,19,.95)'); } else marker(fq.marker.x, fq.marker.z, Q.questOn, Q.questOn, false); }
    if (wp) marker(wp.x, wp.z, '#e9c98f', 'rgba(233,201,143,.8)', true);

    // the player: view wedge (along the player's / vehicle's facing), then arrow / car / bus
    const h = veh ? (veh.yaw ?? veh.object3D?.rotation?.y ?? pl.rotY ?? 0) : (pl.rotY ?? 0);
    g.save(); g.translate(R, R); g.rotate(Math.PI - h + th);
    const gr = g.createRadialGradient(0, 0, 0, 0, 0, 44); gr.addColorStop(0, 'rgba(233,201,143,.38)'); gr.addColorStop(1, 'rgba(233,201,143,0)');
    g.fillStyle = gr; g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, 44, -Math.PI / 2 - 0.55, -Math.PI / 2 + 0.55); g.closePath(); g.fill(); g.restore();
    g.save(); g.translate(R, R); g.rotate(Math.PI - h + th);
    drawMe(g, ['bus','train'].includes(pl.riding?.kind) ? pl.riding.kind : pl.riding || pl.driving ? 'car' : 'me');
    g.restore();
    if (indoors) { g.fillStyle = 'rgba(10,12,16,.28)'; g.fillRect(0, 0, SIZE, SIZE); }
    // soft rim shading
    const rg = g.createRadialGradient(R, R, R * 0.7, R, R, R); rg.addColorStop(0, 'rgba(8,10,14,0)'); rg.addColorStop(1, 'rgba(8,10,14,.5)'); g.fillStyle = rg; g.fillRect(0, 0, SIZE, SIZE);
    // (after the rim shading, so it stays crisp) the person on their way to meet you (or waiting there): gold ring + initial; on the rim with an arrow when off it
    const pm = ui.planMarkers ? ui.planMarkers() : null;
    if (pm) for (let i = 0; i < pm.length; i++) {
      const m = pm[i]; let [sx, sy] = P(m.x, m.z); const ex = sx - R, ey = sy - R, d = Math.hypot(ex, ey), lim = R - 15, edge = d > lim;
      if (edge) { sx = R + (ex / d) * lim; sy = R + (ey / d) * lim; }
      g.save(); g.translate(sx, sy);
      if (edge) { g.save(); g.rotate(Math.atan2(ey, ex)); g.fillStyle = '#e9c98f'; g.beginPath(); g.moveTo(12.5, 0); g.lineTo(7.5, -4.5); g.lineTo(7.5, 4.5); g.closePath(); g.fill(); g.restore(); }
      else if (m.state === 'waiting') { g.strokeStyle = 'rgba(233,201,143,.55)'; g.lineWidth = 1.4; g.beginPath(); g.arc(0, 0, 9 + 2.5 * Math.sin(t * 3.4), 0, 7); g.stroke(); }
      g.fillStyle = 'rgba(20,24,31,.95)'; g.strokeStyle = '#e9c98f'; g.lineWidth = 2; g.beginPath(); g.arc(0, 0, 6.2, 0, 7); g.fill(); g.stroke();
      g.fillStyle = '#f3ede2'; g.font = '700 8px Inter,system-ui,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText((m.first || '?')[0].toUpperCase(), 0, 0.5);
      g.restore();
    }
    g.restore();

    // label
    let txt = '', cls = false;
    if (indoors) { txt = 'Indoors · ' + nameOf(indoors); cls = true; }
    else if (pl.riding?.kind === 'taxi') txt = 'Taxi · '+pl.riding.label;
    else if(pl.riding?.kind==='train')txt='On the tram';
    else if (pl.riding) txt = pl.riding.kind === 'ambulance' ? 'Ambulance · St Agnes' : 'On the bus'; else if (pl.driving) txt = 'Driving';
    else txt=still.nearby??=nearbyLabel(places,landmarks,px,pz);
    if (txt !== labTxt) { labTxt = txt; lab.textContent = txt; lab.classList.toggle('sp-hide', !txt); lab.classList.toggle('in', cls); }
  }

  const api = {
    el, canvas: cv, draw,
    setZoom(i) { zoomIdx = Math.max(0, Math.min(ZOOMS.length - 1, i | 0)); S.set('minimapZoom', zoomIdx); },
    show(v) { S.set('minimap', !!v); },
    get zoomIndex() { return zoomIdx; },
  };
  cv.addEventListener('click', () => { api.setZoom((zoomIdx + 1) % ZOOMS.length); ctx.audio?.play('click'); });
  const mmBtn = el.querySelector('.sp-mm-btn'), mmKey = () => { const k = ctx.keys?.label('map') ?? 'M'; mmBtn.textContent = k.length > 2 ? '⌖' : k; mmBtn.title = `Open the map (${k})`; };
  mmKey(); ctx.bus.on('keys:changed', mmKey);
  mmBtn.addEventListener('click', (e) => { e.stopPropagation(); ui.openPanel?.('map'); });

  let hudOn = false; const prevHud = ui.setHudVisible; ui.setHudVisible = (v) => { hudOn = !!v; prevHud?.(v); };
  let shown=false;
  function update(dt) {
    t += dt;
    const vis = hudOn && S.get('minimap') !== false && !ui.dialogueOpen && !ui.modalOpen && !ui.creatorOpen && !ui.titleOpen && !!ctx.player?.position && ctx.player.cameraMode === 'follow';
    if(shown!==vis){shown=vis;el.classList.toggle('off',!vis)}
    if (!vis) return;
    acc += dt; if (acc < 1 / 30) return; acc = 0;
    try { draw(); } catch (e) { if (!api._err) { api._err = 1; console.warn('minimap', e); } }
  }
  return { api, update };
}
