import { villageText } from '../core/village-name.js';
// The Merrowby Ledger's pages: The Pulse (front page), The High Street (a column per business, and a business's
// own page), Households, and Your Mark (the player's footprint). Each page returns HTML and then draws its charts.
// Data: ctx.econ.monitor() (econ/stats-view.js). Charts: ledger-charts.js.
import { line, bars, spark, hbars, INK, RUST, SEA } from './ledger-charts.js';

export const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export const gbp = (v, dp) => { const a = Math.abs(v), d = dp ?? (a < 100 ? 2 : 0); return `${v < 0 ? '−' : ''}£${a.toLocaleString('en-GB', { minimumFractionDigits: d, maximumFractionDigits: d })}`; };
const pct = (v) => `${v >= 0 ? '+' : '−'}${Math.abs(Math.round(v * 100))}%`;
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const CHAN = { window: 'In the window', board: 'On the pavement', noticeboard: 'On the noticeboards', paper: 'In the Gazette', offer: 'Chalked up outside' };
const ACT = { stock_up: 'Ordered more', cut_back: 'Ordered less', price_up: 'Put a price up', price_down: 'Cut a price', offer: 'Ran an offer', advertise: 'Advertised', new_line: 'Tried a new line', hold: 'Changed nothing', player: 'Noticed you' };
const RAMP = ['#d8c6a3', '#b69a6c', '#8a7049', '#5b4831', '#2c2419'];
const sec = (t, s) => `<div class="ldg-sec">${t}${s ? ` <span>${s}</span>` : ''}</div>`;
const col = (a, b, inner, rule) => `<div class="ldg-c${rule ? ' ldg-rule' : ''}" style="grid-column:${a}/${b}">${inner}</div>`;
const arrow = (v, good) => (Math.abs(v) < 0.05 ? '' : `<small class="${(v > 0) === !!good ? 'gd' : 'bd'}">${v > 0 ? '▲' : '▼'} ${Math.abs(v).toFixed(1)}</small>`);
export function adBox(a) { return `<div class="ldg-ad"><small>${esc(a.kind === 'offer' ? 'Offer' : CHAN[a.channel] || a.short)} · ${esc(a.shop)}</small><b>${esc(a.text || a.itemName || a.shop)}</b><small>until day ${a.until}${a.cost ? ` · paid ${gbp(a.cost)}` : ''}</small></div>`; }
function wireList(w, n) { return w.length ? `<ul class="ldg-wire">${w.slice(0, n).map((e) => `<li class="${e.tone}"><small>${e.day !== undefined ? `D${e.day} ` : ''}${esc(e.t || '')}</small><span>${esc(e.text)}</span></li>`).join('')}</ul>` : '<div class="ldg-empty">The wire is quiet. Give the town a morning.</div>'; }
function quote(d) { return `<div class="ldg-q">“${esc(d.text)}”<small>${esc(d.name?.split(' ')[0] || 'The owner')} · day ${d.day} ${esc(d.t)} · ${ACT[d.action] || d.action} <span class="ldg-chip ${d.via === 'ai' ? 'ai' : 'rules'}" style="margin:0 0 0 4px;padding:1px 4px 0">${d.via === 'ai' ? 'thought it over' : 'rule of thumb'}</span></small></div>`; }
const bandsFrom = (series, ads) => { const out = []; for (const a of ads || []) { const i0 = series.findIndex((p) => p.d >= a.from), i1 = series.findLastIndex?.((p) => p.d <= a.until) ?? series.length - 1; if (i0 >= 0 && i1 >= i0) out.push([i0, i1]); } return out; };

// ── The Pulse ──────────────────────────────────────────────────────────────
function status(b){
  if(!b)return '';
  const phase=b.stage==='closed'?'Ceased trading · premises for sale':b.stage==='short'?'Reduced hours · '+b.hours:'';
  return [phase,b.wages?gbp(b.wages,2)+' unpaid wages':''].filter(Boolean).join(' · ');
}
export function exchangePayments(cash,open=false){
  const journal = cash.exchange;
  const check = cash.drift===0
    ? '<b class="gd">Balanced to the penny</b>'
    : '<b class="bd">Difference from the fixed total '+gbp(cash.drift,2)+'</b>';
  if(!journal?.count)return '<div class="ldg-by">'+check+'</div>';
  const transfer = e => 'Day '+esc(e.day)+' · '+esc(e.from)+' → '+esc(e.to)+' · <b>'+gbp(e.pence/100,2)+'</b>';
  const trades = journal.trades.map(e=>{
    const delta=e.pence-e.cost;
    const result=e.cost==null?'':'. Seller paid '+gbp(e.cost/100,2)+' for this stake and '+
      (delta===0?'broke even':(delta<0?'lost ':'gained ')+gbp(Math.abs(delta)/100,2))+' on resale';
    return '<p class="ldg-say">'+transfer(e)+' for 30% of '+esc(e.firm)+result+'.</p>';
  });
  const rows=journal.payments.map(e=>'<tr><td>'+esc(e.day)+'</td><td>'+esc(e.from)+' → '+esc(e.to)+
    '</td><td>'+esc(e.reason)+'</td><td class="n">'+gbp(e.pence/100,2)+'</td></tr>');
  return '<div class="ldg-by">'+check+'</div><details data-exchange'+(open?' open':'')+'>'+
    '<summary class="ldg-say" style="cursor:pointer;margin-top:8px">Village Exchange payments</summary>'+
    (trades.length?sec('Share sales','before dividends')+trades.join(''):'')+
    (rows.length?'<table class="ldg-board"><thead><tr><th>Day</th><th>From → To</th><th>For</th>'+
      '<th style="text-align:right">Paid</th></tr></thead><tbody>'+rows.join('')+'</tbody></table>':'')+'</details>';
}

function bulletin(S){
  const notices=S.shops.filter(s=>status(s.business));
  const stall=S.stall;
  return '<div class="ldg-by">'+[...notices.map(s=>esc(s.title)+' · '+status(s.business)),
    stall?esc(stall.name)+' · Clock Square · '+(stall.open?(stall.stock?stall.stock+' pastries left':'sold out'):'closed')+' · '+stall.sold+' sold so far':''
    ].filter(Boolean).join('<br>')+'</div>';
}
export function pulse(S, el, tip) {
  const c = S.cpi, t = S.takings, j = S.jobs, h = S.households, y = t.yesterday;
  const vsAvg = y != null && t.avg ? y / t.avg - 1 : null;
  el.innerHTML = `<div class="ldg-grid">
    ${col(1, 9, `<div class="ldg-k">${esc(S.headline.kicker)}</div><h2 class="ldg-h">${esc(S.headline.h)}</h2><p class="ldg-lede">${esc(S.headline.lede)}</p><div class="ldg-by">From the Ledger's trade desk · Day ${S.meta.day}, ${esc(S.meta.weekday)}</div>`)}
    ${col(9, 13, `<div class="ldg-idx">${sec('Cost of living', esc(villageText('the Merrowby basket')))}<div class="ldg-big">${c.now.toFixed(1)}${arrow(c.change, false)}</div><canvas class="ldg-chart" style="height:46px" data-c="cpis"></canvas><p>100 = prices on the first morning. Bread, milk, the big shop, tea, coffee, a pint, fish and chips, the paper, petrol and the electric.</p></div>`, true)}
    ${col(1, 13, `<div class="ldg-stats">
      <div class="ldg-stat"><label><span class="ldg-live"></span>Takings today</label><b data-live="tk">${gbp(t.today, 0)}</b><em>${t.foot} customers so far · ${gbp(t.vis, 0)} from day-trippers</em></div>
      <div class="ldg-stat"><label>Yesterday</label><b>${y != null ? gbp(y, 0) : '—'}</b><em>${vsAvg != null ? `${pct(vsAvg)} on the week's average` : 'the first page prints at midnight'}</em></div>
      <div class="ldg-stat"><label>Out of work</label><b>${j.jobless} <small style="font-size:13px">of ${j.lf}</small></b><em>${(j.rate * 100).toFixed(1)}% · ${gbp(j.wages, 0)} paid in wages ${y != null ? 'yesterday' : 'so far'}</em></div>
      <div class="ldg-stat"><label>Behind on bills</label><b class="${h.arrears ? 'bd' : ''}">${h.arrears} <small style="font-size:13px">homes</small></b><em>${h.struggling} of ${h.n} households struggling</em></div></div>`)}
    ${col(1, 13, `${sec('Money in circulation','fixed for this village')}<p class="ldg-say"><b>${gbp(S.cash.town,2)}</b> held locally and <b>${gbp(S.cash.outside,2)}</b> in the trade reserve. The total is <b>${gbp(S.cash.grand,2)}</b> against a fixed supply of <b>${gbp(S.cash.expected,2)}</b> for ${S.cash.capacity} founding resident places. Visitors spend from the reserve. Imports replenish it.</p>${exchangePayments(S.cash,el.querySelector('[data-exchange]')?.open)}${bulletin(S)}`)}
    ${col(1, 7, `${sec('The cost of living', 'index by day, 100 = the first morning')}<canvas class="ldg-chart" data-c="cpi"></canvas>`)}
    ${col(7, 13, `${sec('Takings', 'every till in town, £ a day')}<canvas class="ldg-chart" data-c="tk"></canvas>`, true)}
    ${col(1, 6, `${sec('Market prices', 'now, against the first morning')}${S.movers.length ? `<table class="ldg-board"><tr><th>Line</th><th>Where</th><th style="text-align:right">Was</th><th style="text-align:right">Now</th></tr>${S.movers.slice(0, 7).map((m) => `<tr><td>${esc(m.name)}</td><td>${esc(m.shop.replace(/: (?:front desk|reception)$/, ''))}</td><td class="n">${gbp(m.from)}</td><td class="n ${m.pct > 0 ? 'up' : 'dn'}">${gbp(m.to)} ${m.pct > 0 ? '▲' : '▼'}</td></tr>`).join('')}</table>` : '<div class="ldg-empty">Prices are where they started. Give it a day or two.</div>'}`)}
    ${col(6, 13, `${sec('From the wire', 'as it happens')}${wireList(S.wire, 8)}`, true)}
    ${col(1, 13, `${sec('Classifieds', `${S.adverts.length} running`)}${S.adverts.length ? `<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:12px">${S.adverts.map(adBox).join('')}</div>` : '<div class="ldg-empty">No shop is advertising this week. Owners decide at closing time; the bold ones will.</div>'}`)}
  </div>`;
  const q = (k) => el.querySelector(`[data-c="${k}"]`);
  spark(q('cpis'), c.series.map((p) => p.v), { color: SEA });
  line(q('cpi'), c.series.map((p) => ({ x: p.live ? 'now' : `D${p.d}`, v: p.v, live: p.live })), { fmt: (v) => v.toFixed(1), base: 100, baseLabel: '100', color: SEA, area: true, tip });
  bars(q('tk'), t.series.slice(-21).map((p) => ({ x: `${DAYS[p.wd] || ''}`.slice(0, 2) + p.d, v: p.v, w: p.w })), { fmt: (v) => gbp(v, 0), tip, tipHtml: (p) => `<b>Day ${p.x.replace(/\D/g, '')}</b> ${gbp(p.v, 0)}<br>${esc(p.w || '')}` });
}

// ── The High Street ────────────────────────────────────────────────────────
export function street(S, el, tip, open) {
  const order = [...S.shops].sort((a, b) => (b.owner?.engaged ? 1 : 0) - (a.owner?.engaged ? 1 : 0) || b.tk7 - a.tk7);
  el.innerHTML = `${sec('The High Street', esc(villageText('every till in Merrowby, this week · click a business for its page')))}<div class="ldg-cards">${order.map((s) => {
    const d = s.decisions.find((x) => x.action !== 'hold') || s.decisions[0];
    return `<div class="ldg-card" data-shop="${esc(s.id)}"><span class="dot ${s.open ? '' : 'shut'}" title="${s.open ? 'Open' : 'Closed'}"></span><h3>${esc(s.title.replace(/: (?:front desk|reception)$/, ''))}</h3>
      ${status(s.business)?'<div class="own bd">'+status(s.business)+'</div>':''}
      <div class="own">${s.owner ? `${esc(s.owner.name)} ${s.owner.engaged ? '· <span class="gd">watches the trade</span>' : '· minds the counter'}` : 'No one in charge on the books'}</div>
      <div class="fig">${gbp(s.today.tk, 0)} <small>today · ${s.today.foot} in</small><span style="flex:1"></span><small>${gbp(s.tk7, 0)} wk</small></div>
      <canvas class="sk" data-sk="${esc(s.id)}"></canvas>
      ${s.best.length ? `<ul class="ldg-best">${s.best.slice(0, 3).map((b) => `<li><span>${esc(b.name)}</span><b>${b.u7}</b><i style="width:${Math.round(100 * b.u7 / s.best[0].u7)}%"></i></li>`).join('')}</ul>` : ''}
      ${s.warn.slice(0, 2).map((w) => `<span class="ldg-chip ${w.kind}">${w.kind === 'out' ? 'Sold out' : `${w.stock} left`}: ${esc(w.name)}</span>`).join('')}${s.warn.length > 2 ? `<span class="ldg-chip low" style="border-style:dotted">+${s.warn.length - 2} more low</span>` : ''}
      ${d ? quote(d) : ''}${s.ads[0] ? adBox(s.ads[0]) : ''}</div>`;
  }).join('')}</div>`;
  for (const s of order) { const cv = el.querySelector(`[data-sk="${s.id}"]`); const ser = s.series.slice(-14); spark(cv, ser.map((p) => p.tk), { band: bandsFrom(ser, s.ads) }); }
  el.querySelectorAll('[data-shop]').forEach((c) => c.addEventListener('click', () => open(c.dataset.shop)));
  void tip;
}
export function shopPage(S, el, tip, id, back) {
  const s = S.shops.find((x) => x.id === id); if (!s) { back(); return; }
  const trend = s.trend;
  const ser = [...s.series, { d: S.meta.day, tk: s.today.tk, foot: s.today.foot, profit: null, live: true }];
  const items = [...s.items].filter((i) => !i.service || i.u7).sort((a, b) => b.u7 - a.u7), maxU = Math.max(1, ...items.map((i) => i.u7));
  const allAds = [...s.ads, ...S.adverts.filter((a) => a.placeId === id && !s.ads.some((b) => b.id === a.id))];
  el.innerHTML = `<button class="ldg-back" data-back>‹ The High Street</button><div class="ldg-grid">
    ${col(1, 9, `<div class="ldg-k">${s.open ? 'Open now' : 'Closed'}${s.owner?.engaged ? ' · owner watches the trade' : ''}</div><h2 class="ldg-h">${esc(s.title)}</h2><p class="ldg-say"><i>${esc(status(s.business)||s.sub)}</i></p>
      ${s.business?.investment?'<p class="ldg-say">Local backer · '+esc(s.business.investor||'Estate')+' · '+gbp(s.business.investment,2)+' still to recover</p>':''}
      <p class="ldg-say">${s.owner ? `Run by <b>${esc(s.owner.name)}</b>${s.owner.engaged ? ', who reviews the week at closing time and isn’t shy of changing things' : ', who keeps the place going and leaves the numbers to themselves'}.` : ''} ${trend != null ? `Takings are <b class="${trend >= 0 ? 'gd' : 'bd'}">${trend >= 0 ? 'up' : 'down'} ${Math.abs(Math.round(trend * 100))}%</b> on the week before${s.appeal > 1.001 ? (trend < 0 ? ', though' : ', and') : '.'}` : ''} ${s.appeal > 1.001 ? `${trend != null ? '' : 'Its '}advertising has brought <b>${s.drawn}</b> extra customer${s.drawn === 1 ? '' : 's'} through the door so far.` : ''}</p>`)}
    ${col(9, 13, `<div class="ldg-idx">${sec('In the till')}<div class="ldg-big" style="font-size:34px">${gbp(s.bal, 0)}</div><p>${s.loan ? `Owes the Savings Bank ${gbp(s.loan, 0)}. ` : ''}Profit this week ${gbp(s.profit7, 0)} after stock, wages and overheads. ${s.foot7} customers.</p></div>`, true)}
    ${col(1, 7, `${sec('Takings', '£ a day · gold = an advert running')}<canvas class="ldg-chart" data-c="tk"></canvas>`)}
    ${col(7, 13, `${sec('Customers', 'through the door a day')}<canvas class="ldg-chart" data-c="ft"></canvas>`, true)}
    ${col(1, 8, `${sec('On the shelves', 'last 7 days')}<table class="ldg-board"><tr><th>Line</th><th style="text-align:right">Price</th><th>Sold</th><th style="text-align:right">Missed</th><th style="text-align:right">Binned</th><th>Stock</th></tr>${items.map((i) => `<tr><td>${esc(i.name)}${i.pressure?'<small style="display:block;white-space:normal">'+esc(i.pressure)+'</small>':''}${i.adItem ? ' <span class="ldg-chip low" style="margin:0;padding:0 4px">ad</span>' : ''}</td><td class="n ${i.price > i.base0 * 1.04 ? 'up' : i.price < i.base0 * 0.96 ? 'dn' : ''}">${gbp(i.price)}</td><td><span class="ldg-meter"><i style="width:${Math.round(100 * i.u7 / maxU)}%"></i></span> <b style="font:500 11px var(--mono)">${i.u7}</b></td><td class="n">${i.unmet7 || ''}</td><td class="n">${i.waste7 || ''}</td><td>${i.service ? '—' : `<span class="ldg-meter ${i.stock <= i.cap * 0.15 ? 'low' : ''}"><i style="width:${Math.min(100, Math.round(100 * i.stock / Math.max(1, i.cap)))}%"></i></span> <small style="font:500 10px var(--mono)">${i.stock}/${i.cap}</small>`}</td></tr>`).join('')}</table>`)}
    ${col(8, 13, `${s.business?.history.length?sec('Trading history')+s.business.history.map(e=>'<p><b>Day '+e.day+'</b> · '+esc(e.text)+'</p>').join(''):''}${sec('The owner’s decisions')}${s.decisions.length ? s.decisions.map(quote).join('') : `<div class="ldg-empty">${s.owner?.engaged ? 'No review yet: it happens at closing time every few days.' : 'This one doesn’t go in for marketing.'}</div>`}${allAds.length ? `<div style="margin-top:10px">${sec('Advertising')}${allAds.map(adBox).join('')}</div>` : ''}`, true)}
  </div>`;
  el.querySelector('[data-back]').addEventListener('click', back);
  const band = bandsFrom(ser, allAds);
  bars(el.querySelector('[data-c="tk"]'), ser.map((p) => ({ x: p.live ? 'now' : `D${p.d}`, v: p.tk })), { fmt: (v) => gbp(v, 0), band, tip, tipHtml: (p, i) => { const r = ser[i]; return `<b>${p.x}</b> takings ${gbp(r.tk, 0)}${r.profit != null ? `<br>profit ${gbp(r.profit, 0)} · stock ${gbp(r.stock, 0)}<br>wages ${gbp(r.wages, 0)} · overheads ${gbp(r.over, 0)}` : ''}`; } });
  line(el.querySelector('[data-c="ft"]'), ser.map((p) => ({ x: p.live ? 'now' : `D${p.d}`, v: p.foot, live: p.live })), { fmt: (v) => v.toFixed(0), band, zero: true, tip });
}

// ── Households ─────────────────────────────────────────────────────────────
function living(v){
  if(!v)return '';
  const badge=e=>'<small class="ldg-chip '+(e.via==='ai'?'ai':'rules')+'">'+(e.via==='ai'?'AI':'Local')+'</small>';
  const notes=v.history.map(e=>'<p>'+badge(e)+' Day '+e.day+' · '+esc(e.text)+'</p>').join('');
  const buys=v.decisions.map(e=>'<p>'+badge(e)+' <b>'+esc(e.name)+'</b> '+
    (e.pick==='skip'?'passed on extras': 'bought '+(e.qty>1?e.qty+' × ':'')+esc(e.item)+' for '+gbp(e.cost,2))+
    ' · '+esc(e.reason)+' · day '+e.day+(e.plan?' <small>Next shop · '+esc(e.plan)+'</small>':'')+'</p>').join('');
  return col(1,13,sec('Who can afford what?', 'cash across occupied households')+
    '<p class="ldg-say">The top fifth holds <b>'+v.share.toFixed(1)+'%</b> of household cash. <b>'+v.below+
    '</b> homes have less than a day’s bills in hand. <b>'+v.assets.length+'</b> homes are locally owned.</p>')+
    col(1,7,sec('Pay &amp; petitions','essentials index '+v.index.toFixed(1))+
    '<p>For <b>'+v.lag+'</b> workers, the cost of food, water and power has outpaced hourly pay since day one. '+
    '<b>'+v.covered+'</b> have a negotiated pay rise.</p>'+
    (notes||'<div class="ldg-empty">No joint requests or property sales yet.</div>'))+
    col(7,13,sec('At the tills','recent personal choices')+(buys||'<div class="ldg-empty">Waiting for the first shoppers.</div>'),true)+
    (v.assets.length?col(1,13,sec('Local landlords','net rent received to date')+
    v.assets.map(d=>'<p><b>'+esc(d.name)+'</b> · '+esc(d.home)+' · bought for '+gbp(d.price)+' · received '+gbp(d.received,2)+'</p>').join('')):'');
}

export function homes(S, el, tip) {
  const h = S.households, j = S.jobs;
  el.innerHTML = `<div class="ldg-grid">
    ${col(1, 6, `<div class="ldg-k">Households</div><div class="ldg-hero">${h.struggling}<small style="font:400 18px var(--serif)"> of ${h.n}</small></div><p class="ldg-say">homes in ${esc(villageText("Merrowby"))} are struggling: behind on bills, short at the till, or down to their last £20. ${h.arrears ? `<b class="bd">${h.arrears}</b> ${h.arrears === 1 ? 'is' : 'are'} in arrears.` : 'None are in arrears.'} Townsfolk hold <b>${gbp(h.money, 0)}</b> between them.</p>`)}
    ${col(6, 13, `${sec('Savings', 'households by what they have put by')}<canvas class="ldg-chart" style="height:150px" data-c="bands"></canvas>`, true)}
    ${living(S.living)}
    ${col(1, 7, `${sec('Struggling households', 'by day')}<canvas class="ldg-chart" data-c="st"></canvas>`)}
    ${col(7, 13, `${sec('Wages paid', `£ a day · ${j.jobless} of ${j.lf} out of work`)}<canvas class="ldg-chart" data-c="wg"></canvas>`, true)}
    ${col(1, 13, `${sec('Overheard', 'at the till and on the pavement')}${h.remarks.length ? `<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:4px 22px">${h.remarks.map((r) => `<div class="ldg-q">“${esc(r.text)}”<small>${esc(r.name)} · ${esc(r.t)}</small></div>`).join('')}</div>` : '<div class="ldg-empty">Nobody has grumbled about prices yet today.</div>'}`)}
  </div>`;
  hbars(el.querySelector('[data-c="bands"]'), h.labels.map((l, i) => ({ label: l, v: h.bands[i] })), { ramp: RAMP, labelW: 86 });
  bars(el.querySelector('[data-c="st"]'), h.series.map((p) => ({ x: `D${p.d}`, v: p.st })), { color: RUST, tip, tipHtml: (p, i) => `<b>${p.x}</b> ${p.v} struggling · ${h.series[i].ar} in arrears` });
  bars(el.querySelector('[data-c="wg"]'), j.series.map((p) => ({ x: `D${p.d}`, v: p.v })), { fmt: (v) => gbp(v, 0), tip });
}

// ── Your Mark ──────────────────────────────────────────────────────────────
export function mark(S, el, tip) {
  const P = S.player;
  const did = [
    ...P.wages.slice(0, 4).map((w) => `Your custom at <b>${esc(w.title.replace(/: (?:front desk|reception)$/, ''))}</b> this week (${gbp(w.spend)}) paid for about <b>${w.hours} hour${w.hours === 1 ? '' : 's'}</b> of ${w.who ? `${esc(w.who)}’s` : 'staff'} wages.`),
    P.comps ? `Staff have given you <b>${P.comps}</b> thing${P.comps === 1 ? '' : 's'} on the house (${gbp(P.compValue)}). Word gets round.` : '',
    P.tillLeft ? `You have left <b>${gbp(P.tillLeft)}</b> on counters in the stillness. Tills have come up over, and nobody can say why.` : '',
    P.donations ? `You have handed in <b>${P.donations}</b> donation${P.donations === 1 ? '' : 's'}${P.donated ? ` worth about ${gbp(P.donated)}` : ''}.` : '',
  ].filter(Boolean);
  el.innerHTML = `<div class="ldg-grid">
    ${col(1, 6, `<div class="ldg-k">Your mark on ${esc(villageText("Merrowby"))}</div><div class="ldg-hero">${gbp(P.total)}</div><p class="ldg-say">spent in town since you arrived${P.week ? `, ${gbp(P.week)} of it this week: <b>${P.share * 100 >= 0.1 ? (P.share * 100).toFixed(1) : (P.share * 100).toFixed(2)}%</b> of everything ${esc(villageText("Merrowby"))}’s tills took` : ''}. In your pocket: <b>${gbp(P.balance)}</b>.</p>`)}
    ${col(6, 13, `${sec('Where your money went', '£ since you arrived')}${P.spend.length ? `<canvas class="ldg-chart" style="height:${Math.max(60, Math.min(6, P.spend.length) * 26)}px" data-c="sp"></canvas>` : '<div class="ldg-empty">You haven’t bought a thing yet. The bakery opens at half six.</div>'}`, true)}
    ${col(1, 7, `${sec('What your money did')}${did.length ? did.map((t) => `<p class="ldg-say">${t}</p>`).join('') : '<div class="ldg-empty">Every pound you spend here pays someone. Spend a few and this column fills up.</div>'}`)}
    ${col(7, 13, `${sec('The shops noticed', 'owners who changed their order for you')}${P.reactions.length ? P.reactions.map((r) => `<div class="ldg-q">“${esc(r.text)}”<small>${esc(r.name || 'The owner')} · day ${r.day}</small></div>`).join('') : '<div class="ldg-empty">Buy a lot of one thing and the owner will notice.</div>'}${P.items.length ? `<div style="margin-top:10px">${sec('Your usual')}<table class="ldg-board">${P.items.slice(0, 6).map((i) => `<tr><td>${esc(i.name)}</td><td class="n">×${i.n}</td></tr>`).join('')}</table></div>` : ''}`, true)}
  </div>`;
  const cv = el.querySelector('[data-c="sp"]'); if (cv) hbars(cv, P.spend.slice(0, 6).map((s) => ({ label: s.title.replace(/: (?:front desk|reception)$/, '').replace(/^The /, '').slice(0, 22), v: s.v })), { fmt: (v) => gbp(v), color: INK, labelW: 150 });
  void tip;
}
