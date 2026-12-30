import { villageText } from '../core/village-name.js';
// The player's side of the economy: what the shop panel shows (econ prices, sold out, price moves),
// staff who comp or discount a famous, well-liked customer, and the bank's balance counter.
import * as THREE from 'three';
import { GOODS, SHOPS } from './catalog.js';

const COMPABLE = new Set(['tea', 'coffee', 'scone', 'pastry', 'water', 'chips']);
const TOASTS = [
  '"Put your money away. This one\'s on the house."', '"No, no. On us. Word gets round, you know."',
  '"Have it. After everything people are saying about you."', '"Don\'t be daft, it\'s on the house. Mind how you go."',
];

export class PlayerSide {
  constructor(E) { this.E = E; this.forced = null; this.compDay = {}; }
  reputation() {
    if (this.forced) return this.forced;
    try { return this.E.ctx.minds?.reputation?.('player') || null; } catch { return null; }
  }
  // A real quiz win is one entitlement. The pub supplies a pie from its stock.
  redeemQuiz(pie) {
    const E=this.E,ctx=E.ctx,inv=ctx.player?.inventory,flags=ctx.story?.flags;
    const bag=inv?.has?.('quiz_pie');
    if(!bag&&!(flags?.piesAtBar>0))return 'No voucher left to redeem.';
    if(ctx.time.paused||!E.atCounter('pub').length||E.trade.closed('pub')||
      ctx.town?.society?.isClosed('pub')||!E.supply.isOpen('pub',E.clock.hour,E.clock.wd))
      return 'Come back when the bar is open and staffed. Your voucher is safe.';
    if(E.supply.stockOf('pub','pie')<1)return 'Out of pies. Keep the voucher for another visit.';
    if(!inv?.add(pie))return 'Make room for a pie first. Your voucher is safe.';
    if(bag&&!inv.remove('quiz_pie',1)){inv.remove('pie',1);return 'Bring the voucher back to the bar.';}
    if(!bag)flags.piesAtBar--;
    if(E.supply.take('pub','pie',1,'player',0)!==1){
      inv.remove('pie',1); flags.piesAtBar=(flags.piesAtBar||0)+1;
      return 'Out of pies. Your voucher is behind the bar.';
    }
    E.ledger.note('prize','The Stopped Clock honoured one pub quiz voucher for a pie.');
    if(flags)flags.quizPiesRedeemed=(flags.quizPiesRedeemed||0)+1;
    return 'One steak and ale pie in your bag. Voucher redeemed.';
  }
  // Staff comp or discount. Only with someone actually behind the counter, and never inside a pause.
  deal(placeId, itemId, qty = 1) {
    const E = this.E; if (E.ctx.time.paused) return null;
    const rep = this.reputation(); if (!rep) return null;
    const fame = rep.fame ?? 0, warmth = rep.warmth ?? 0;
    const staff = E.atCounter(placeId); if (!staff.length) return null;
    const who = staff[0];
    const key = `${E.clock.day}:${placeId}`;
    if (qty === 1 && COMPABLE.has(itemId) && fame >= 0.55 && warmth >= 0.25 && !this.compDay[key]) return { free: true, staff: who };
    if (fame >= 0.35 && warmth >= 0.15) return { discount: Math.min(0.25, 0.1 + 0.3 * (fame - 0.35)), staff: who };
    return null;
  }
  noteComp(placeId, itemId, staff, value) {
    const E = this.E; this.compDay[`${E.clock.day}:${placeId}`] = true;
    const shop = SHOPS[placeId]?.title || placeId, name = E.itemLower(itemId);
    E.ledger.note('comp', `${staff?.name || 'Staff'} at ${shop} gave the player a free ${name} (£${value.toFixed(2)})`);
    E.emit('econ:comp', { placeId, item: itemId, staffId: staff?.id || null, buyer: 'player', value, text: `gave the famous stranger a ${name} on the house` });
    E.stats.comps++;
  }
  toastFor(staff, free, discount) {
    const ui = this.E.ctx.ui; if (!ui?.toast) return;
    const who = staff?.first || staff?.name?.split(' ')[0] || 'The woman at the till';
    if (free) ui.toast(`${who} waves your money away. ${TOASTS[this.E.clock.day % TOASTS.length]}`, { kind: 'good', icon: '☕', secs: 4.5 });
    else ui.toast(`${who} knocks ${Math.round(discount * 100)}% off. "For you? Go on."`, { kind: 'good', icon: '🙂', secs: 3.5 });
  }
  // Items for ui.openShop, straight from econ stock and prices.
  shopItems(placeId, ITEMS) {
    const E = this.E, s = E.supply.shop(placeId); if (!s) return [];
    const out = [];
    for (const it of s.items.values()) {
      const g = GOODS[it.id]; if (g.npc || g.noPlayer) continue;
      const base = ITEMS[it.id] || { id: it.id, name: g.name || it.id, icon: g.icon || '🛍️', desc: g.desc || '' };
      const soldOut = !g.service && it.stock <= 0;
      const low = !g.service && !soldOut && it.stock <= 3;
      out.push({ id: it.id, name: base.name, icon: base.icon || '🛍️', desc: base.desc || '', price: it.price, was: it.was && Math.abs(it.was - it.price) >= 0.05 ? it.was : null, soldOut, note: soldOut ? 'Sold out' : low ? `Only ${it.stock} left` : null, def: base });
    }
    return out;
  }
  // Merrowby Savings Bank: a counter where you can see what you have and where it went.
  registerBank() {
    const E = this.E, ctx = E.ctx; const it = ctx.world?.interiors?.bank;
    const door = it?.door; const cust = (it?.spots || []).filter((s) => s.tag === 'customer').sort((a, b) => (door ? Math.hypot(a.x - door.x, a.z - door.z) - Math.hypot(b.x - door.x, b.z - door.z) : 0));
    const spot = cust[0] || it?.till || ctx.world?.doorOf?.('bank') || ctx.layout.place('bank')?.entrance;
    if (!spot || !ctx.interact?.register) return;
    const pos = new THREE.Vector3(spot.x, spot.y ?? ctx.layout.KERB_H, spot.z);
    ctx.interact.register({
      id: 'econ_bank', kind: 'bank', radius: 2.4, height: 1.6, priority: 1,
      getPosition: (out) => out.copy(pos),
      actions: (c) => [{ key: 'E', label: c.time.paused ? 'Read your balance off the frozen screen' : 'Check your balance', run: () => this.showBalance() }],
    });
  }
  showBalance() {
    const E = this.E, ui = E.ctx.ui, L = E.ledger; if (!ui) return;
    const bal = L.balance('player'); const today = L.playerTx.filter((t) => t.day === E.ctx.time.day);
    const spent = -today.filter((t) => t.amount < 0).reduce((a, t) => a + t.amount, 0);
    const rows = L.playerTx.slice(-4).reverse().map((t) => `${t.time} ${t.amount < 0 ? '−' : '+'}£${Math.abs(t.amount).toFixed(2)} ${this.label(t)}`);
    const staff = E.atCounter('bank')[0];
    const greet = E.ctx.time.paused ? 'The cashier is mid-blink. The screen glows anyway.' : staff ? `${staff.first || staff.name} turns the screen towards you.` : 'The cash machine hums.';
    const text = `${greet} Balance £${bal.toFixed(2)} · spent today £${spent.toFixed(2)}. ${rows.length ? `Recent: ${rows.join('; ')}.` : 'No recent transactions.'}`;
    if (ui.showChoice) ui.showChoice({ title: villageText('Merrowby Savings Bank'), text, options: [{ label: 'Thank you', value: 1 }], cancelable: true });
    else ui.toast?.(`Balance £${bal.toFixed(2)} · spent today £${spent.toFixed(2)}`, { secs: 5 });
    E.emit('econ:bankVisit', { who: 'player', balance: bal });
  }
  label(t) {
    if (t.other && SHOPS[t.other]) return `${SHOPS[t.other].title}${t.reason === 'paused till' ? ' (left on the counter)' : ''}`;
    return t.reason === 'shop' ? 'Shop' : t.reason;
  }
}
