// Overlays of the big map drawn on top of the pins: quest markers, planned-meet dots, the waypoint, you, the compass,
// the clock line and the hover card. Split out of map.js; all take the view's `env` ({g, ctx, ui, X, Z, W, H, t, pick, pal}).
import { drawTram, drawMe, drawStar } from './mapicons.js';
import { encode } from '../core/gridcode.js';
import { stateColour } from './map-info.js';

const diamond = (g, x, y, r, fill, ink) => { g.fillStyle = fill; g.strokeStyle = ink; g.lineWidth = 2; g.save(); g.translate(x, y); g.rotate(Math.PI / 4); g.fillRect(-r, -r, r * 2, r * 2); g.strokeRect(-r, -r, r * 2, r * 2); g.restore(); };

// Planned meet markers from the HUD (ctx.ui.planMarkers?.(): [{x, z, first, state}]); nothing breaks without it.
export function planMarkers(env) {
  const owner = env.ui?.planMarkers ? env.ui : env.ctx.ui?.planMarkers ? env.ctx.ui : null; let list = []; try { list = owner?.planMarkers() || []; } catch { list = []; }
  return Array.isArray(list) ? list.filter((m) => m && Number.isFinite(m.x) && Number.isFinite(m.z)) : [];
}
export function drawMeets(env, list) {
  const { g, X, Z, t } = env; g.textAlign = 'center'; g.textBaseline = 'middle';
  for (const m of list) {
    const x = X(m.x), y = Z(m.z), ini = String(m.first || m.name || '?')[0].toUpperCase();
    const here = m.state === 'here' || m.state === 'arrived' || m.state === 'waiting';
    g.fillStyle = here ? '#e9c98f' : '#1d1810'; g.strokeStyle = '#e9c98f'; g.lineWidth = 2.6; g.beginPath(); g.arc(x, y, 10, 0, 7); g.fill(); g.stroke();
    g.strokeStyle = 'rgba(233,201,143,.45)'; g.lineWidth = 1.5; g.beginPath(); g.arc(x, y, 14.5 + Math.sin(t * 2.4) * 1.2, 0, 7); g.stroke();
    g.font = '700 11px Inter,sans-serif'; g.fillStyle = here ? '#251c0d' : '#f3d9a6'; g.fillText(ini, x, y + 0.5);
  }
}

// red diamonds, and the one you're following as a bigger gold star on top
export function drawQuests(env, quests, followed) {
  const { g, X, Z, t, pal } = env;
  for (const q of quests) {
    if (q.id === followed) continue;
    const mx = X(q.marker.x), my = Z(q.marker.z), pulse = 1 + 0.25 * Math.sin(t * 3);
    g.strokeStyle = pal.quest + '8c'; g.lineWidth = 2; g.beginPath(); g.arc(mx, my, 13 * pulse, 0, 7); g.stroke();
    diamond(g, mx, my, 6, pal.quest, '#14181f');
  }
  const f = quests.find((q) => q.id === followed); if (!f) return;
  const fx = X(f.marker.x), fy = Z(f.marker.z), wave = (t * 0.8) % 1;
  g.strokeStyle = pal.questOn + 'cc'; g.lineWidth = 2.4; g.beginPath(); g.arc(fx, fy, 15 + Math.sin(t * 3) * 1.5, 0, 7); g.stroke();
  g.strokeStyle = pal.questOn + Math.round((1 - wave) * 140).toString(16).padStart(2, '0'); g.lineWidth = 2; g.beginPath(); g.arc(fx, fy, 16 + wave * 22, 0, 7); g.stroke();
  drawStar(g, fx, fy, 11, pal.questOn, '#14181f');
}

export function drawWaypoint(env, wp) {
  const { g, X, Z, t, pal } = env, mx = X(wp.x), my = Z(wp.z), pulse = 1 + 0.2 * Math.sin(t * 3.4);
  g.strokeStyle = pal.wp + '99'; g.lineWidth = 2; g.beginPath(); g.arc(mx, my, 15 * pulse, 0, 7); g.stroke(); diamond(g, mx, my, 6, pal.wp, pal.wpInk);
}

export function drawPlayer(env) {
  const { g, ctx, X, Z, t } = env, pl = ctx.player; if (!pl) return null;
  drawTram(g,ctx,(x,z)=>[X(x),Z(z)]);
  const px = X(pl.position.x), py = Z(pl.position.z), pulse = (t * 0.9) % 1;
  const veh = pl.riding || pl.driving, h = veh ? (veh.yaw ?? veh.object3D?.rotation?.y ?? pl.rotY ?? 0) : (pl.rotY || 0);
  g.strokeStyle = `rgba(233,201,143,${0.6 * (1 - pulse)})`; g.lineWidth = 2; g.beginPath(); g.arc(px, py, 6 + pulse * 20, 0, 7); g.stroke();
  g.save(); g.translate(px, py); g.rotate(Math.PI - h); drawMe(g, ['bus','train'].includes(pl.riding?.kind) ? pl.riding.kind : pl.riding || pl.driving ? 'car' : 'me', 1.15); g.restore();
  return { x: px, y: py };
}

export function drawFrame(env) { // compass + the clock/location line
  const { g, ctx, W, H, pick } = env, pl = ctx.player;
  g.save(); g.translate(W - 34, 38); g.strokeStyle = 'rgba(243,237,226,.55)'; g.lineWidth = 1.2; g.beginPath(); g.arc(0, 0, 15, 0, 7); g.stroke();
  g.fillStyle = '#f3ede2'; g.beginPath(); g.moveTo(0, -12); g.lineTo(4, 3); g.lineTo(0, 0); g.lineTo(-4, 3); g.closePath(); g.fill(); g.textAlign = 'center'; g.font = '600 10px Inter,sans-serif'; g.fillText('N', 0, -22); g.restore();
  g.textAlign = 'left'; g.textBaseline = 'middle'; g.font = '600 11px "JetBrains Mono",monospace'; g.fillStyle = 'rgba(243,237,226,.7)';
  g.lineWidth = 3; g.strokeStyle = 'rgba(12,15,19,.85)';
  const clock = `${ctx.time.weekday.toUpperCase()} ${ctx.time.clockString()}${ctx.time.paused ? '  ·  TIME STOPPED' : ''}`;
  const at = !pick && pl ? 'YOU ARE AT ' + (encode(pl.position.x, pl.position.z) || '—') : '';
  const width = W-28, line = at ? clock + '  ·  ' + at : clock;
  const caption = at && g.measureText(line).width>width ? at : line;
  g.strokeText(caption,14,H-14,width); g.fillText(caption,14,H-14,width);
}
export const FRAME_AVOID = (W, H) => [[0, H - 28, 400, H], [W - 56, 8, W - 8, 62]];

// The hover card: name, open/closed state with today's hours, what a click does, and the map code.
export function drawTip(env, { title, info, note, sub, code, ax, ay, pin }) {
  const { g, W, H, pal } = env;
  const rows = title ? [[title, '600 12px Inter,sans-serif', '#f3ede2', 17]] : [];
  if (info) { rows.push([`● ${info.text}`, '600 11px Inter,sans-serif', stateColour(info.state, pal), 15]); if (info.hours) rows.push([info.hours, '500 10.5px Inter,sans-serif', 'rgba(243,237,226,.72)', 14]); }
  if (note) rows.push([note, '400 11px Inter,sans-serif', 'rgba(243,237,226,.85)', 15]);
  if (sub) rows.push([sub, '500 10.5px Inter,sans-serif', '#e9c98f', 15]);
  if (code) rows.push([code, '600 11px "JetBrains Mono",monospace', '#cfe3ff', 16]);
  if (!title && !code) return;
  g.textAlign = 'left'; g.textBaseline = 'middle';
  let tw = 0; for (const r of rows) { g.font = r[1]; tw = Math.max(tw, g.measureText(r[0]).width); } tw += 20;
  const th = 9 + rows.reduce((a, r) => a + r[3], 0), bx = Math.max(6, Math.min(W - tw - 6, ax + (pin ? 16 : 14))), by = Math.max(6, Math.min(H - th - 6, ay - (pin ? 16 : 14)));
  g.fillStyle = 'rgba(12,15,19,.94)'; g.beginPath(); g.roundRect(bx, by, tw, th, 8); g.fill(); g.strokeStyle = 'rgba(233,201,143,.45)'; g.lineWidth = 1; g.stroke();
  let y = by + 5; for (const r of rows) { g.font = r[1]; g.fillStyle = r[2]; g.fillText(r[0], bx + 10, y + r[3] / 2); y += r[3]; }
}
