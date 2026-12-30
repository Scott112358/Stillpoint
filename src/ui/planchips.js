// Plan chips: live meet-ups from ctx.phones.plans.view() as a small stack under the quest tracker (top left).
// Most urgent first (with you, waiting, on the way, then agreed by time), at most three. ~2 Hz, DOM only on change.
// Click a chip: waypoint to the meeting place (or to them, once they're there). The ⏩ button opens the wait dialog
// set to ten minutes before. Also ui.planMarkers() for the minimap / big map: [{x, z, first, state, id}].
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const SC = { agreed: 'rgba(243,237,226,.72)', travel: '#e9c98f', waiting: '#e0875f', met: '#8fa58a' };
const RANK = { met: 0, waiting: 1, travel: 2, agreed: 3 };
const FF = '<svg viewBox="0 0 16 16"><path d="M1 3l7 5-7 5zM8 3l7 5-7 5z"/></svg>';
const short = (n) => String(n || '').replace(/^(in|outside|on|at|near) (the )?/i, (m, a, b) => (b ? 'the ' : ''));

export function createPlanChips(ctx, ui, host) {
  const box = document.createElement('div'); box.className = 'sp-pchips'; host.appendChild(box);
  let acc = 0, sig = '', rows = [];
  const plans = () => ctx.phones?.plans || null;
  const npc = (id) => ctx.npcs?.get?.(id) || null;
  const pron = (n) => (n?.sex === 'm' ? 'his' : n?.sex === 'f' ? 'her' : 'their');

  function face(n) {
    const L = n?.look || {}, skin = L.skin || '#d9b48f', hair = L.hat ? (L.hatColor || '#5a4a3a') : (L.hair && L.hair !== 'balding' ? (L.hairColor || '#3a2a20') : skin);
    return `<span class="fc" style="background:linear-gradient(180deg,${hair} 0 34%,${skin} 34%)"><i></i><i></i></span>`;
  }
  function text(v, n) {
    const place = short(v.placeName);
    if (v.state === 'met') return { st: 'with you', eta: '' };
    if (v.state === 'waiting') return { st: v.kind === 'wait' ? 'waiting for you' : `${n?.inside ? 'inside' : 'waiting at'} ${place}`, eta: '' };
    if (v.state === 'travel') return { st: `on ${pron(n)} way`, eta: v.etaMin != null ? (v.etaMin < 1 ? 'any moment' : `~${v.etaMin} min`) : '' };
    return { st: place, eta: `${v.atClock}${v.dayLabel !== 'today' ? ` ${v.dayLabel === 'tomorrow' ? 'tmrw' : v.dayLabel.slice(0, 3)}` : ''}` };
  }
  function render() {
    const P = plans(); const list = P?.view ? P.view() : [];
    list.sort((a, b) => (RANK[a.state] - RANK[b.state]) || (a.at - b.at));
    rows = list.slice(0, 3);
    const now = ctx.time.worldSeconds;
    let h = '', s = '';
    for (const v of rows) {
      const n = npc(v.npcId), t = text(v, n), canWait = v.state === 'agreed' && v.at - 600 > now + 300;
      s += `${v.id}|${v.state}|${t.st}|${t.eta}|${canWait}|${n?.inside ? 1 : 0};`;
      h += `<div class="sp-pchip ${v.state}" data-id="${v.id}" style="--sc:${SC[v.state] || SC.agreed}" title="${esc(`${v.name} · ${v.placeName} · ${v.atClock} ${v.dayLabel}${v.code ? ` · ${v.code}` : ''}. Click to set a waypoint.`)}">${face(n)}`
        + `<span class="tx"><span class="nm">${esc(v.first)}</span><span class="dot">·</span><span class="st">${esc(t.st)}</span>${t.eta ? `<span class="dot">·</span><span class="eta">${esc(t.eta)}</span>` : ''}</span>`
        + (canWait ? `<span class="ff" data-wait="${v.id}" title="Wait until ten minutes before">${FF}</span>` : '') + '</div>';
    }
    if (s !== sig) { sig = s; box.innerHTML = h; }
  }
  box.addEventListener('click', (e) => {
    const ff = e.target.closest('[data-wait]'), chip = e.target.closest('.sp-pchip'); if (!chip) return;
    e.stopPropagation(); ctx.audio?.play('click');
    const v = rows.find((r) => r.id === chip.dataset.id); if (!v) return;
    if (ff) { ui.openWait?.({ plan: v.id }); return; }
    const n = npc(v.npcId), there = (v.state === 'waiting' || v.state === 'met') && n;
    ui.setWaypoint?.({ x: there ? n.position.x : v.x, z: there ? n.position.z : v.z, name: `${v.first} · ${short(v.placeName)}`, id: v.id });
  });

  // markers: travelling or waiting plan people (live positions; a few objects, reused)
  const marks = [];
  ui.planMarkers = () => {
    const P = plans(); let k = 0;
    if (P?.recs) for (const r of P.recs) {
      if (r.state !== 'travel' && r.state !== 'waiting') continue; const n = npc(r.npc); if (!n?.position) continue;
      const m = marks[k] || (marks[k] = {}); k++;
      m.x = n.position.x; m.z = n.position.z; m.first = n.first || r.name; m.state = r.state; m.id = r.id;
    }
    marks.length = k; return marks;
  };

  function update() { // 2 Hz on real time (dt is clamped, so a slow frame rate would stretch a dt-count)
    const t = performance.now(); if (t - acc < 500) return; acc = t;
    if (!ui.gameStarted) { if (sig) { sig = ''; box.innerHTML = ''; } return; }
    try { render(); } catch (e) { if (!update._e) { update._e = 1; console.warn('[planchips]', e); } }
  }
  ui.planChipsRefresh = () => { acc = 0; };
  ctx.bus.on('phones:plan', () => { acc = 0; }); // a state change shows on the next frame
  return { update, el: box };
}
