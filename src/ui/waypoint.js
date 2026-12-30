// Waypoint: set from the big map, shown on the minimap and as a HUD marker (on-screen diamond with
// distance, or an edge arrow pointing the way when it is off-screen).
import * as THREE from 'three';
import {deferredPub} from '../phones/meeting-hazards.js';

// The meeting point is usually on the pavement. Do not send somebody
// already inside back and forth between an outdoor marker and the counter.
export function questLabel(ctx,q) {
  const room=ctx.world?.playerIndoors;
  if((room!=='cafe'&&room!=='pub') || q.id!=='nell_'+room || !q.marker)return q.title;
  const n=ctx.npcs?.get?.('nell'),p=n?.position;
  if(n?.inside&&n.at===room)return q.title;
  if(p&&!n.hidden&&!n.inside&&Math.hypot(p.x-q.marker.x,p.z-q.marker.z)<1.5)return 'Nell · outside';
  return 'Front entrance';
}

export function sameDestination(q,wp) {
  const m=q?.marker;
  if(!m||!wp)return false;
  const d=Math.hypot(m.x-wp.x,m.z-wp.z);
  return d<1||(d<14&&(q.title===wp.name||q.id==='nell_'+wp.id));
}

export function createWaypoint(ctx, ui, root) {
  ui.waypoint = null;
  const el = document.createElement('div'); el.className = 'sp-wp';
  el.innerHTML = '<div class="d"></div><div class="ar"><svg viewBox="0 0 24 24"><path d="M12 3l8 17-8-4-8 4z"/></svg></div><div class="t"><span class="n"></span><small></small></div>';
  root.appendChild(el);
  const nm = el.querySelector('.n'), dist = el.querySelector('small'), arrow = el.querySelector('.ar');
  // the quest you're following gets the same pointer, as a gold star
  const qel = el.cloneNode(true); qel.classList.add('quest'); root.appendChild(qel);
  const qnm = qel.querySelector('.n'), qdist = qel.querySelector('small'), qarrow = qel.querySelector('.ar');
  ui.setWaypoint = (wp) => {
    ui.waypoint = wp ? { x: wp.x, z: wp.z, name: wp.name || 'Waypoint', id: wp.id || null } : null;
    if (ui.waypoint) { nm.textContent = ui.waypoint.name; ctx.audio?.play('chime'); }
    ctx.bus.emit('ui:waypoint', { waypoint: ui.waypoint });
  };
  ui.clearWaypoint = () => ui.setWaypoint(null);
  const v = new THREE.Vector3(), fwd = new THREE.Vector3();
  let shownDistance = -1, questDistance = -1, qx=0, qy=0;
  // on-screen at the target, or pushed to the screen edge with an arrow pointing the way
  function place(e, ar, x0, z0) {
    const W = window.innerWidth, H = window.innerHeight, cam = ctx.camera;
    v.set(x0, (ctx.world?.groundHeight?.(x0, z0) ?? 0) + 5, z0);
    const toP = v.clone().sub(cam.position); cam.getWorldDirection(fwd);
    // The pixel map is top down. A marker still points south for a target behind the 3D rig.
    const front = !!ctx.pixel || toP.dot(fwd) > 0;
    const o = ctx.pixel?.project(v.x, v.y - 5 + 1.5, v.z) ?? { x: W / 2, y: H / 2 }; let x = o.x, y = o.y; // the pixel view's projection
    const m = 46; const inside = front && x > m && x < W - m && y > 96 && y < H - 102;
    if (!inside) {
      // push to the screen edge along the direction from the centre (mirrored when the target is behind us)
      let sx = x - W / 2, sy = y - H / 2; if (!front) { sx = -sx; sy = -sy; if (Math.abs(sx) < 1 && Math.abs(sy) < 1) sy = 1; }
      const k = Math.min((W / 2 - m) / Math.max(Math.abs(sx), 1e-3), (H / 2 - m) / Math.max(Math.abs(sy), 1e-3));
      x = W / 2 + sx * k; y = Math.max(104, H / 2 + sy * k);
      ar.style.transform = `rotate(${Math.atan2(sx, -sy)}rad)`;
    }
    // Keep quest badges above the destination rather than over someone's head.
    y = Math.min(H - 104, Math.max(104,y-(e===qel && inside ? 78 : 0)));
    if(e===qel){qx=x;qy=y;}
    else if(qel.classList.contains('on') && Math.abs(qx-x)<165 && Math.abs(qy-y)<62){
      y=qy+(qy>H/2?-66:66);
    }
    e.style.setProperty('--pin-x', (x | 0)+'px');
    e.classList.toggle('edge', !inside); e.classList.add('on');
    e.style.transform = `translate(${x | 0}px,${y | 0}px)`;
  }
  function updateQuest(dt, hudOn) {
    const p = ctx.player?.position, q = hudOn && p && ui.trackedQuest?.(), mk = q?.marker;
    const metres=mk ? Math.hypot(mk.x-p.x,mk.z-p.z) : 0;
    if (!mk || ui.modalOpen || metres < 4 || q.id==='nell_pub'&&deferredPub(ctx)) { qel.classList.remove('on'); return; }
    const title=questLabel(ctx,q);
    if (questDistance!==Math.round(metres) || qnm.textContent !== title) { const d=metres;questDistance=Math.round(d); qnm.textContent = title; qdist.textContent = d >= 1000 ? (d / 1000).toFixed(1) + ' km' : Math.round(d) + ' m'; }
    place(qel, qarrow, mk.x, mk.z);
    return q;
  }
  function update(dt) {
    const wp = ui.waypoint, hudOn = !ui.titleOpen && !ui.creatorOpen && !ui.dialogueOpen && ui.gameStarted;
    const q=updateQuest(dt, hudOn);
    if (!wp || !hudOn || ui.modalOpen) { el.classList.remove('on'); return; }
    const p = ctx.player?.position; if (!p) { el.classList.remove('on'); return; }
    const dx = wp.x - p.x, dz = wp.z - p.z, d = Math.hypot(dx, dz);
    const arrive = wp.id==='parish' ? 1.25 : wp.id==='stop_taxi' ? 1.8 : /^stop_/.test(wp.id) ? 3.5 : /^tram_/.test(wp.id) ? 4.6 : 7;
    if (d < arrive) { ui.toast?.(`You have arrived: ${wp.name}.`, { kind: 'good', secs: 3 }); ui.clearWaypoint(); el.classList.remove('on'); return; }
    if(sameDestination(q,wp)){el.classList.remove('on');return;}
    if (shownDistance!==Math.round(d)) { shownDistance=Math.round(d); dist.textContent = d >= 1000 ? (d / 1000).toFixed(1) + ' km' : Math.round(d) + ' m'; }
    place(el, arrow, wp.x, wp.z);
  }
  return { update };
}
