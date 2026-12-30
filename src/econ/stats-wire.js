import { villageName } from '../core/village-name.js';
// The Ledger's wire: turns real bus events into short lines for the ticker (newspaper voice), and keeps the
// player's footprint (comps, money left on counters in the stillness, donations). Fast-forward events are skipped.
import { fmtH } from './catalog.js';

export function wireListeners(M) {
  const E = M.E, bus = E.ctx.bus;
  const on = (ev, fn) => bus.on(ev, (e) => { if (!e || e.sim) return; try { fn(e); } catch (er) { console.warn('[econ wire]', ev, er); } });
  const shop = (id) => E.orgName(id);
  const short = (id) => E.itemShort(id);
  on('econ:trade',e=>M.post(e.text,{kind:'trade',tone:['hours','closure','jobLoss','refusal','strike','notice'].includes(e.kind)?'bad':'good',placeId:e.placeId}));
  on('econ:shortage', (e) => M.post(`${shop(e.placeId)} sold out of ${short(e.item)} by ${fmtH(e.hour)}`, { kind: 'shortage', tone: 'bad', placeId: e.placeId }));
  on('econ:restock', (e) => { if (e.short?.length) M.post(`Short delivery at ${shop(e.placeId)}: no ${e.short.map(short).join(' or ')}`, { kind: 'supply', tone: 'bad', placeId: e.placeId }); });
  on('econ:price', (e) => {
    if (e.item === 'power') { M.post(`${villageName()} Power Co-op ${e.to > e.from ? 'raises' : 'cuts'} its tariff to ${Math.round(e.to * 100)}% of the usual`, { kind: 'price', tone: e.to > e.from ? 'bad' : 'good' }); return; }
    const ch = (e.to - e.from) / (e.from || 1); if (Math.abs(ch) < 0.08) return;
    M.post(`${short(e.item).replace(/^./, (c) => c.toUpperCase())} ${ch > 0 ? 'up' : 'down'} ${Math.round(Math.abs(e.to - e.from) * 100)}p at ${shop(e.placeId)}, now £${e.to.toFixed(2)}`, { kind: 'price', tone: ch > 0 ? 'bad' : 'good', placeId: e.placeId });
  });
  on('econ:struggling', (e) => M.post(e.how === 'owner' ? `${E.npc(e.npc)?.name || 'The owner'} put £${e.amount} of their own savings into ${shop(e.placeId)}` : e.how === 'loan' ? `${shop(e.placeId)} borrows £${e.amount} from the Savings Bank to stay open` : `${shop(e.placeId)} has run out of money: wages and deliveries at risk`, { kind: 'business', tone: 'bad', placeId: e.placeId }));
  on('econ:arrears', (e) => { const n = E.npc(e.members?.find((id) => (E.npc(id)?.age || 0) >= 18)); M.post(`The ${n?.persona?.surname || n?.name?.split(' ').slice(-1)[0] || ''} household has fallen behind on its bills`.replace('The  ', 'A '), { kind: 'household', tone: 'bad' }); });
  on('econ:shock', (e) => M.post(e.text, { kind: 'shock', tone: 'bad' }));
  on('econ:wagesShort', (e) => M.post(`${shop(e.payer)} couldn't cover a full day's wages`, { kind: 'business', tone: 'bad', placeId: e.payer }));
  on('econ:comp', (e) => { const f = M.foot; f.comps++; f.compValue += Math.round((e.value || 0) * 100); M.post(`${E.npc(e.staffId)?.name?.split(' ')[0] || 'Staff'} at ${shop(e.placeId)} gave you a ${short(e.item)} on the house`, { kind: 'player', tone: 'player', placeId: e.placeId }); });
  on('econ:tillOver', (e) => M.post(`${shop(e.placeId)} cashed up £${(+e.amount).toFixed(2)} over. Nobody can explain it`, { kind: 'uncanny', tone: 'player', placeId: e.placeId }));
  on('econ:sale', (e) => { if (e.buyer === 'player' && e.paused) M.foot.tillLeft += Math.round((e.price || 0) * 100); });
  on('econ:remark', (e) => { const n = E.npc(e.npc); if (!n || !e.text) return; M.remarks.push({ day: E.clock.day, t: E.ledger.now().time, npc: e.npc, name: n.name, kind: e.kind, text: e.text, placeId: e.placeId || null }); if (M.remarks.length > 40) M.remarks.shift(); });
  // donations (charity shops: donate.js emits econ:donation { from, placeId, items, count, price? })
  const don = (e) => {
    const pid = e.placeId || e.shop; if (!pid) return; const k = e.count || e.qty || 1, d = M.today.donations; d[pid] = (d[pid] || 0) + k;
    const who = e.from || e.buyer || e.who || e.donor || e.npc;
    if (who === 'player') { M.foot.donations += k; M.foot.donated += Math.round((e.price || e.value || e.amount || 0) * 100); M.post(`You handed in ${k > 1 ? `${k} things` : 'a donation'} at ${shop(pid)}`, { kind: 'charity', tone: 'player', placeId: pid }); }
  };
  on('econ:charity', (e) => M.post(e.text, { kind: 'charity', tone: 'good', placeId: e.placeId }));
  on('econ:donatedWorn', (e) => M.post(e.text, { kind: 'charity', tone: 'player', placeId: e.placeId }));
  for (const ev of ['econ:donation', 'econ:donate', 'econ:donated']) bus.on(ev, (e) => { if (e) try { don(e); } catch (er) { console.warn('[econ wire] donation', er); } }); // counted in fast-forward too
}
