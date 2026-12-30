import { villageText } from '../core/village-name.js';
// "Things to try": a checklist of what the game can do, ticked off as you do it. Tracking lives here (bus events and a few
// cheap wraps of ui/player functions); progress is stored in ctx.settings 'tried'. ui.tried(id) / ui.markTried(id).
import { TRY } from './tips-data.js';
import { find as findCode } from '../core/gridcode.js';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export const fmtKeys = (ctx, s) => String(s).replace(/\{(\w+)\}/g, (m, id) => ctx.keys?.label?.(id) || m);

const VALID = new Set([...TRY.map((t) => t.id), 'standup']);
export function createTry(ctx, ui) {
  const S = ctx.settings;
  ui.tried = (id) => !!S.get('tried')?.[id];
  ui.markTried = (id) => {
    if (ui.tried(id) || !VALID.has(id)) return false;
    S.set('tried', { ...S.get('tried'), [id]: Date.now() }); ctx.bus.emit('tried', { id }); return true;
  };
  const mark = ui.markTried, on = (ev, fn) => ctx.bus.on(ev, (e) => { try { fn(e || {}); } catch {} });

  on('time:pause', (e) => {
    if (e.reason !== 'player') return; mark('stop');
    const P = ctx.player?.position; if (!P) return;
    let n = 0; for (const p of ctx.npcs?.list || []) { const q = p.position; if (q && Math.hypot(q.x - P.x, q.z - P.z) < 14 && !p.inside) n++; }
    if (n >= 6) mark('crowd');
  });
  on('phones:ui', (e) => { if (e.open) mark('phone'); });
  on('phones:text', (e) => {
    if (e.from !== 'player') return; mark('text');
    if (findCode(e.text)) mark('mapcode');
  });
  on('phones:plan', (e) => { if (e.state === 'met') mark('meet'); if (e.state === 'done' && e.result === 'met') mark('meet'); if (e.state === 'done' && e.result === 'stoodup') mark('standup'); });
  on('ui:panel', (e) => { if (e.name === 'map') mark('map'); if (e.name === 'ledger') mark('ledger'); if (e.name === 'diary') mark('diary'); });
  on('ui:waypoint', (e) => { if (e.waypoint) mark('waypoint'); });
  on('shop:bought', (e) => { if (e.placeId === 'bakery') mark('bakery'); if (e.id === 'pint') mark('pint'); });
  on('player:donated', () => mark('donate'));
  on('activity:start', (e) => { if (e.id === 'phonebox') mark('phonebox'); });
  on('activity:slept', () => mark('sleep'));
  on('player:rested', (e) => { if (e.sleep) mark('sleep'); });
  on('activity:cooked', () => mark('cook'));
  on('activity:piano', () => mark('piano'));
  on('player:enterVehicle', (e) => { if (e.riding && e.vehicle?.kind !== 'train' && !e.ambulance && !e.taxi) mark('bus'); });
  // things with no event: wrap the call that does them
  const wrap = (obj, fn, after) => { const f = obj?.[fn]; if (typeof f !== 'function' || f.__tried) return; const w = function (...a) { try { after(a); } catch {} return f.apply(this, a); }; w.__tried = true; obj[fn] = w; };
  wrap(ui, 'toast', ([t]) => { if (/You ring the bell/.test(String(t))) mark('bell'); });
  wrap(ui, 'showChoice', ([o]) => { if ((o?.title || '').startsWith(villageText('The Merrowby Gazette'))) mark('gazette'); });
  wrap(ctx.player, 'wearItem', () => mark('wear'));
  on('ui:wait', (e) => { if (e.state === 'start') mark('wait'); });
  on('minds:rumour', (e) => { if ((e.state === 'corrected' || e.state === 'debunked') && (e.by === 'player' || e.by === 'you')) mark('debunk'); });
  // late-created things (town, the thought card): wrapped once they exist; polled for state with no event
  setInterval(() => {
    if (ctx.player?.sitting) mark('bench');
    const T = ctx.town, P = T?.projects;
    wrap(P, 'chipIn', () => mark('chip')); wrap(P, 'donate', () => mark('chip')); wrap(P, 'volunteer', () => mark('volunteer'));
    wrap(ui, 'showThought', ([p]) => { if (p?.deep) ctx.bus.emit('thought:shown', { npc: p.npc }); });
    try { const e = T?.election?.current?.(); if (e?.playerVoted) mark('vote'); if (e?.candidates?.some((k) => k.npcId === 'player')) mark('stand'); } catch {}
    if (document.querySelector('.th-deep.on')) mark('deeper');
  }, 1000);
}

export function registerTry(ctx, ui, reg, panels) {
  reg('tryit', {
    title: 'Things to try', narrow: true, hard: true,
    render() {
      const d = panels.tryit; d.body.className = 'sp-pb sp-try';
      const done = TRY.filter((t) => ui.tried(t.id)).length;
      let html = `<div class="sp-hint" style="margin:0 0 4px">${done} of ${TRY.length} ticked off. These tick themselves as you do them.</div><div class="try-bar"><i style="width:${Math.round(100 * done / TRY.length)}%"></i></div>`;
      let g = '';
      for (const t of TRY) {
        if (t.group !== g) { g = t.group; html += `<h4>${esc(g)}</h4>`; }
        const ok = ui.tried(t.id);
        html += `<div class="try-row${ok ? ' ok' : ''}" data-id="${t.id}"><span class="try-box">${ok ? '✓' : ''}</span><div><b>${esc(t.label)}</b><small>${esc(villageText(fmtKeys(ctx, t.how)))}</small></div></div>`;
      }
      d.body.innerHTML = html;
    },
  });
  ctx.bus.on('tried', () => { if (ui.openPanelName === 'tryit') panels.tryit.render(); });
}
