// ui.openShop({title, subtitle, items:[{id,name,icon,price,desc}], paused, onBuy(item) -> true|string}) -> Promise.
// A tidy counter popup. Stays open for several purchases; the Promise resolves with the list of ids bought on close.
// Shops round: the list is grouped (Clothing apart from the rest), and in a charity shop (the place you are standing
// in, world.playerIndoors) a "Donate" tab lists the clothes in your bag (econ.donate) and what you're wearing, which
// they won't take off your back: take it off first.
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const gbp = (n) => '£' + Number(n).toFixed(2);

export function createShop(ctx, ui, root) {
  ui.shopOpen = false; let S = null;
  const money = () => ctx.player?.stats?.money ?? 0;
  function close() {
    if (!S) return; const s = S; S = null;
    window.removeEventListener('keydown', s.onKey, true); s.el.classList.remove('on');
    ctx.time.holdBy('shop', false); ui.popModal('shop'); ui.shopOpen = false; ctx.audio?.play('close');
    setTimeout(() => s.el.remove(), 350); s.resolve(s.bought);
  }
  ui.closeShop = close;
  ui.openShop = ({ title = 'Shop', subtitle = '', items = [], paused = !!ctx.time.paused, onBuy } = {}) => {
    if (S) close();
    const place = ctx.world?.playerIndoors || null;
    const charity = !!(place && ctx.econ?.shops?.[place]?.charity && ctx.econ.donate);
    return new Promise((resolve) => {
      const el = document.createElement('div'); el.className = 'sh-scrim';
      const tabs = charity ? `<div class="sh-tabs" style="display:flex;gap:8px;margin:0 0 10px"><button class="sp-btn gold" data-tab="buy">Buy</button><button class="sp-btn" data-tab="give">Donate</button></div>` : '';
      el.innerHTML = `<div class="sh-box sp-glass${paused ? ' frozen' : ''}"><div class="sh-top"><div><h2>${esc(title)}</h2>${subtitle ? `<p>${esc(subtitle)}</p>` : ''}</div><span class="sp"></span><div class="sh-money"><small>YOU HAVE</small><b></b></div></div>${tabs}<div class="sh-list"></div><div class="sh-msg info">${paused ? 'Time is stopped. Nobody will see you take it, so leave the money on the counter.' : ''}</div><div class="sh-foot"><span>Esc to leave</span><span class="sp"></span><button class="sp-btn" data-x>Leave</button></div></div>`;
      root.appendChild(el);
      const list = el.querySelector('.sh-list'), msg = el.querySelector('.sh-msg'), mon = el.querySelector('.sh-money b');
      S = { el, resolve, bought: [], tab: 'buy' };
      const head = (t) => { const h = document.createElement('div'); h.className = 'sp-hint'; h.style.cssText = 'margin:10px 2px 4px;font:600 10px var(--sans);letter-spacing:.12em;text-transform:uppercase;opacity:.75'; h.textContent = t; list.appendChild(h); };
      const ok = (t) => { msg.className = 'sh-msg ok'; msg.textContent = t; ctx.audio?.play('pickup'); };
      const no = (t) => { msg.className = 'sh-msg'; msg.textContent = t; ctx.audio?.play('deny'); };
      const row = (it) => {
        const m = money(); const r = document.createElement('div'); r.className = 'sh-item';
        const poor = m + 1e-9 < it.price || it.soldOut; // econ (round 4): soldOut / was / note
        const tag = it.note || it.was ? `<em style="display:block;font-style:normal;font:600 10px var(--sans);letter-spacing:.08em;color:${it.soldOut ? '#e08a6c' : 'var(--gold)'}">${esc(it.note || '')}${it.was ? `${it.note ? ' · ' : ''}was ${gbp(it.was)}` : ''}</em>` : '';
        r.innerHTML = `<div class="sh-ic"${it.soldOut ? ' style="opacity:.4"' : ''}>${esc(it.icon || '◆')}</div><div class="sh-tx"><b>${esc(it.name)}</b>${tag}<span>${esc(it.desc || '')}</span></div><button class="sp-btn gold sh-buy${poor ? ' poor' : ''}">${it.soldOut ? 'Sold out' : paused ? `Take · leave ${gbp(it.price)}` : `Buy · ${gbp(it.price)}`}</button>`;
        r.querySelector('button').disabled = !!it.soldOut;
        r.querySelector('button').addEventListener('click', async () => {
          let res; try { res = await onBuy?.(it); } catch (e) { res = 'Something went wrong at the till.'; }
          if (res === true || res === undefined || res?.ok) { S?.bought.push(it.id); ok(res?.msg || (paused ? `You leave ${gbp(it.price)} on the counter and take the ${it.name.toLowerCase()}.` : `Bought: ${it.name}.${it.def?.wear ? ' It is in your bag (Wear it from the bag or your wardrobe).' : ''}`)); mon.classList.add('bump'); setTimeout(() => mon.classList.remove('bump'), 300); }
          else no(typeof res === 'string' ? res : 'Not enough money.');
          if (S) repaint();
        });
        list.appendChild(r);
      };
      const paintBuy = () => {
        if (!items.length) { list.innerHTML = '<div class="sp-empty">Nothing on the shelves today.</div>'; return; }
        const clothes = items.filter((it) => it.def?.wear), rest = items.filter((it) => !it.def?.wear);
        if (clothes.length && rest.length) head(charity ? 'Books and bric-a-brac' : 'Food and everyday');
        for (const it of rest) row(it);
        if (clothes.length) { if (rest.length) head(charity ? 'Second-hand clothes' : 'Clothing'); for (const it of clothes) row(it); }
      };
      const paintGive = () => {
        const d = ctx.econ.donations?.() || { bag: [], worn: [] };
        head('In your bag');
        if (!d.bag.length) { const e = document.createElement('div'); e.className = 'sp-empty'; e.textContent = 'No clothes in your bag to give. What you are wearing is listed below.'; list.appendChild(e); }
        for (const it of d.bag) {
          const r = document.createElement('div'); r.className = 'sh-item';
          r.innerHTML = `<div class="sh-ic">${esc(it.icon)}</div><div class="sh-tx"><b>${esc(it.name)}${it.qty > 1 ? ` ×${it.qty}` : ''}</b><span>On the rail at about ${gbp(it.price)}. Someone in town will wear it.</span></div><button class="sp-btn gold">Donate</button>`;
          r.querySelector('button').addEventListener('click', () => { const res = ctx.econ.donate(place, it.id); if (res?.ok) ok(res.msg); else no(res?.msg || 'They cannot take that.'); if (S) repaint(); });
          list.appendChild(r);
        }
        head('Wearing');
        for (const w of d.worn) {
          const r = document.createElement('div'); r.className = 'sh-item';
          r.innerHTML = `<div class="sh-ic" style="opacity:.6">${esc(w.icon)}</div><div class="sh-tx"><b>${esc(w.name)}</b><span>${w.canOff ? 'You are wearing it. Take it off first if you want to give it.' : 'You are wearing it. Change into something else first.'}</span></div><button class="sp-btn${w.canOff ? '' : ' poor'}">${w.canOff ? 'Take off' : 'Wearing'}</button>`;
          r.querySelector('button').addEventListener('click', () => {
            if (!w.canOff) { no('They will not take it off your back. Change into something else first.'); return; }
            const res = ctx.player?.takeOff?.(w.slot); if (res?.ok) ok(`You take off the ${w.name.toLowerCase()} and fold it over your arm.`); else no(res?.msg || 'You cannot take that off here.'); if (S) repaint();
          });
          list.appendChild(r);
        }
      };
      const paint = () => { mon.textContent = gbp(money()); list.innerHTML = ''; if (S.tab === 'give') paintGive(); else paintBuy(); };
      const repaint = () => { const keep = msg.textContent, cls = msg.className; paint(); msg.textContent = keep; msg.className = cls; };
      el.querySelectorAll('[data-tab]').forEach((b) => b.addEventListener('click', () => { S.tab = b.dataset.tab; el.querySelectorAll('[data-tab]').forEach((x) => x.classList.toggle('gold', x === b)); msg.className = 'sh-msg info'; msg.textContent = S.tab === 'give' ? 'Clothes only, please. The volunteers price them and put them out.' : ''; paint(); }));
      paint();
      S.onKey = (e) => { if (e.code === 'Escape') { close(); e.preventDefault(); } e.stopPropagation(); };
      window.addEventListener('keydown', S.onKey, true);
      el.querySelector('[data-x]').addEventListener('click', close); el.addEventListener('pointerdown', (e) => { if (e.target === el) close(); });
      ctx.time.holdBy('shop', true); ui.pushModal('shop', true); ui.shopOpen = true; ctx.audio?.play('open');
      void el.offsetWidth; el.classList.add('on');
    });
  };
  ui.shopTab = (t) => { if (!S) return false; const b = S.el.querySelector(`[data-tab="${t}"]`); if (b) b.click(); return !!b; }; // test hook
}
