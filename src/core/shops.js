// Shops: buy at the counter INSIDE each shop. Uses the shop popup (ui.openShop) when the
// UI provides it; otherwise falls back to E/F/G prompts at the till. While time is frozen
// you can still take what you need, and leave the money on the counter, but only where someone is frozen at
// the till. No staff, no sale: closed outside hours, "Ring the bell" when nobody is at the counter (staffing.js).
// Round 4: prices, stock, opening hours and staff deals come from ctx.econ (see src/econ/NOTES-econ.md).
// STOCK below is only the fallback when the econ module is missing or failed.
// Registered by main.js after all modules have initialised.
import * as THREE from 'three';
import { villageText } from './village-name.js';
import { ITEMS } from '../player/needs.js';

// [itemId, price]. Every id exists in player/needs.js ITEMS.
export const STOCK = {
  bakery:     { title: 'Rise Bakery', sub: 'Baked this morning, mostly.', items: [['bread', 1.2], ['pastry', 1.8], ['sausage_roll', 1.6], ['scone', 1.4]] },
  cafe:       { title: 'Kettle & Crumb', sub: 'Table service if you look lost enough.', items: [['tea', 2.2], ['coffee', 3.1], ['sandwich', 4.5], ['cake', 3.4]] },
  cornershop: { title: "Patel's Corner Shop", sub: 'Open till late. Mr Patel knows your usual.', items: [['crisps', 0.9], ['chocolate', 1.1], ['newspaper', 1.8], ['catfood', 0.9], ['sandwich', 3.2], ['apple', 0.6], ['bread', 1.1], ['water', 1.0]] },
  market:     { title: 'Covered Market: fruit stall', sub: 'Fresh fruit by the piece.', items: [['apple', 0.5], ['banana', 0.4], ['pear', 0.5], ['strawberries', 2.0]] },
  pub:        { title: 'The Stopped Clock', sub: 'Food and drinks at the bar.', items: [['pint', 4.2], ['pie', 8.5], ['ploughmans', 7.5], ['sandwich', 5.5], ['crisps', 1.2]] },
  chippy:     { title: 'The Golden Haddock', sub: 'Frying tonight. Salt and vinegar?', items: [['fish_chips', 8.9], ['chips', 3.2], ['mushy_peas', 1.5], ['sausage_roll', 3.5]] },
  newsagent:  { get title() { return villageText('Merrowby News'); }, sub: 'Papers, sweets, and gossip at no extra charge.', items: [['newspaper', 1.8], ['chocolate', 1.1], ['crisps', 0.9], ['water', 1.0]] },
  gym:        { title: 'Ironworks Gym: front desk', sub: 'No membership needed for a bottle of water.', items: [['water', 1.0], ['protein_bar', 2.2]] },
  vet:        { title: 'Harbour Vets: reception', sub: 'Everything for the discerning cat.', items: [['catfood', 0.9], ['cat_treats', 2.5]] },
};

const REASONS = { closed: 'Closed. The sign on the door says so, politely.', 'sold out': 'Sold out. The shelf has a gap shaped like what you wanted.', 'cannot afford': 'Not enough money.' };

export function initShops(ctx) {
  const { player, interact, layout, bus } = ctx;
  if (!player?.inventory || !player.spend) return;
  const ui = () => ctx.ui;
  const tills=new Map();
  if(ui())ui().tillAt=place=>tills.get(place);
  const econ = () => (ctx.econ && !ctx.econ.failed && !ctx.econ.stub && ctx.econ.shopItems ? ctx.econ : null);
  // No staff, no sale. The till's state comes from lives/staffing.js (ctx.staffing.desk): closed | shortage |
  // unstaffed | staffed (someone on shift standing at the counter). Without it: ECON's hours, and someone who
  // works here visibly within a few metres of the till; nobody found means nothing is sold, paused or not.
  const deskOf = (placeId, till) => {
    try { const d = ctx.staffing?.desk?.(placeId); if (d?.state) return d; } catch (e) { console.warn('[shops] desk', placeId, e); }
    const E = econ(); let inH = null; try { inH = E?.inHours?.(placeId) ?? null; } catch {}
    if (inH === false) return { state: 'closed', opensAt: E.nextOpen?.(placeId) || E.opensAt?.(placeId) || null };
    const staff = (ctx.npcs?.list || []).filter((n) => n.workPlace === placeId && !n.hidden && n.goalBlock?.kind === 'work' && !n.talkingToPlayer && Math.hypot(n.position.x - till.x, n.position.z - till.z) < 4);
    return staff.length ? { state: 'staffed', staff } : { state: 'unstaffed' };
  };
  const noSale = (d, paused, title) => {
    if (d.state === 'closed') return d.opensAt ? `${title} is closed. Opens at ${d.opensAt}.${paused ? ' Stopping the world does not unlock the till.' : ''}` : `${title} is closed.`;
    if (d.state === 'shortage') return `A note taped to the till: "Sorry, closed today. Staff shortage."`;
    return paused ? 'Nobody behind the counter, and the till is locked. Even with the world stopped, there is no one to leave the money with.' : 'There is nobody at the till.';
  };
  const ids = new Set([...Object.keys(STOCK), ...Object.entries(econ()?.shops || {}).filter(([, d]) => d.player).map(([id]) => id)]);
  for (const placeId of ids) {
    const shop = econ()?.shops?.[placeId] || STOCK[placeId];
    const fixed = () => (STOCK[placeId]?.items || []).filter(([id]) => ITEMS[id]).map(([id, price]) => ({ id, price, name: ITEMS[id].name, icon: ITEMS[id].icon || '🛍️', desc: ITEMS[id].desc || '', def: ITEMS[id] }));
    const itemsNow = () => econ()?.shopItems(placeId) || fixed();
    const it = ctx.world?.interiors?.[placeId];
    const at = it?.till || ctx.world?.doorOf?.(placeId) || layout.place(placeId)?.entrance; if (!at) continue;
    const pos = new THREE.Vector3(at.x, at.y ?? layout.KERB_H, at.z);
    // A fitted till can coincide with the customer's queue position. Aim
    // the prompt at the counter edge so a step closer still faces the till,
    // while turning back to another customer selects them instead.
    const queue=it?.spots?.find(s=>s.tag==='queue'&&Math.hypot(s.x-pos.x,s.z-pos.z)<.05&&Number.isFinite(s.rotY));
    const aim=queue?new THREE.Vector3(Math.sin(queue.rotY),0,Math.cos(queue.rotY)):null;
    const counter=aim?pos.clone().addScaledVector(aim,.8):pos;
    const buy = (item, paused, quiet) => {
      const E = econ();
      if (E) {
        const r = E.buy('player', placeId, item.id, 1, { paused });
        if (!r.ok) {
          if (r.reason === 'sold out') { item.soldOut = true; item.note = 'Sold out'; }
          if (r.reason === 'cannot afford') return 'Not enough money. Nothing charged.';
          return REASONS[r.reason] || 'The till says no.';
        }
        player.inventory.add(item.def || ITEMS[item.id] || { id: item.id, name: item.name, icon: item.icon, desc: item.desc });
        const left = E.stock(placeId, item.id);
        if (left <= 0 && !E.goods?.[item.id]?.service) { item.soldOut = true; item.note = 'Sold out'; } else if (left <= 3) item.note = `Only ${left} left`;
        if (paused) { bus.emit('shop:tookPaused', { placeId, id: item.id, price: r.price }); if (!quiet) ui()?.toast?.(`You leave £${r.price.toFixed(2)} on the counter. It will look like a miracle, or a mistake.`, { secs: 3.5 }); return true; }
        ctx.audio?.play?.('coin'); bus.emit('shop:bought', { placeId, id: item.id, price: r.price, comp: r.comp });
        if (r.comp || r.discount) {
          E.toastDeal?.(r.staff, r.comp, r.discount);
          return { ok: true, msg: r.comp ? `${r.staff?.first || 'They'} won't take your money. ${item.name}, on the house.` : `${item.name}: £${r.price.toFixed(2)} (${Math.round(r.discount * 100)}% off, just for you).` };
        }
        if (quiet) return { ok: true, msg: item.name + ' · £' + r.price.toFixed(2) + ' paid.' +
          (item.def?.wear ? ' Wear it from your bag or wardrobe.' : '') };
        return true;
      }
      if (!player.spend(item.price)) return 'Not enough money. Nothing charged.';
      player.inventory.add(item.id);
      if (paused) { bus.emit('shop:tookPaused', { placeId, id: item.id, price: item.price }); if (!quiet) ui()?.toast?.(`You leave £${item.price.toFixed(2)} on the counter. It will look like a miracle, or a mistake.`, { secs: 3.5 }); }
      else { ctx.audio?.play?.('coin'); bus.emit('shop:bought', { placeId, id: item.id, price: item.price }); }
      return true;
    };
    const desk = () => deskOf(placeId, pos);
    const atCounter = (reach=2.65) => {
      const p=player.position;
      return Math.hypot(p.x-pos.x,p.z-pos.z)<=reach &&
        (!aim || (p.x-pos.x)*aim.x+(p.z-pos.z)*aim.z<.8) &&
        (!it?.till || ctx.world.isIndoors(p.x,p.z,p.y)===placeId);
    };
    const sale = (item, paused, quiet) => {
      if(!atCounter())return 'Come back to the till. Nothing charged.';
      const d=desk();
      if(d.state!=='staffed')return noSale(d,paused,shop.title);
      const fresh=itemsNow().find(i=>i.id===item.id);
      if(!fresh||fresh.soldOut||fresh.price!==item.price)return 'That offer has changed. Please check the shelf again.';
      const result=buy(fresh,paused,quiet);
      Object.assign(item,fresh);
      return result;
    };
    // Compound counters share the same service guards and ordinary stock.
    // The unique objects and named market batches keep their own checkouts.
    const ready=()=>atCounter()&&desk().state==='staffed'&&
      !ctx.npcs?.fireClosed?.(placeId)&&!ctx.town?.society?.isClosed?.(placeId)&&!econ()?.ceased?.(placeId);
    tills.set(placeId,{ready,items:itemsNow,
      buy:item=>ready()?sale(item,!!ctx.time.paused,true):'Come back to a staffed till.',
      donate:item=>ready()?econ()?.donate?.(placeId,item.id):{ok:false,msg:'Come back to a staffed till.'}});
    const open = () => {
      if(!atCounter())return;
      const paused = !!ctx.time.paused; const d = desk();
      if (d.state !== 'staffed') { ui()?.toast?.(noSale(d, paused, shop.title), { kind: 'warn', secs: 4 }); return; }
      if(shop.charity&&ui().openKeepsakes)return ui().openKeepsakes(placeId);
      if(placeId==='market'&&ui().openHall)return ui().openHall(5);
      return ui().openShop({ title: shop.title, subtitle: paused ? 'Nobody moves. The till is open.' : shop.sub, items: itemsNow(), paused, onBuy: (item) => sale(item, paused, true) });
    };
    const ring = () => {
      if(!atCounter())return;
      ctx.audio?.play?.('chime');
      const r = (() => { try { return ctx.staffing?.ring?.(placeId); } catch (e) { console.warn('[shops] bell', e); return null; } })();
      const d = desk();
      if (r?.coming) ui()?.toast?.(`You ring the bell on the counter. ${r.coming.first || 'Someone'} is on the way through.`, { secs: 3 });
      else ui()?.toast?.(d.backAt ? 'Nobody answers. Next shift at ' + d.backAt + '.' :
        'Nobody is free to answer the bell just now.', { kind: 'warn', secs: 4 });
    };
    interact.register({
      id: `shop_${placeId}`, kind: 'shop', radius: aim?3.4:2.6, height: 1.6, priority: 1,
      getPosition: (out) => out.copy(counter),
      actions: (c) => {
        if (!atCounter(2.6)) return [];
        const name = placeId === 'newsagent' || placeId === 'hospiceshop' ? shop.title : shop.title.split(':')[0];
        const paused = c.time.paused; const d = desk();
        if (d.state === 'closed') return [{ key: 'E', label: d.opensAt ? `Closed till ${d.opensAt} · ${name}` : `Closed · ${name}`, run: open }];
        if (d.state === 'shortage') return [{ key: 'E', label: `Closed today, staff shortage · ${name}`, run: open }];
        if (d.state !== 'staffed') {
          if (paused) return [{ key: 'E', label: `No one at the till · ${name}`, run: open }];
          if (d.coming) return [{ key: 'E', label: `${d.coming.first || 'Someone'} is coming to the till · ${name}`, run: () => ui()?.toast?.('Give them a second.', { secs: 2 }) }];
          return [{ key: 'E', label: `No one at the till · Ring the bell`, run: ring }];
        }
        if(ui()?.openShop){
          const actions=[{key:'E',label:paused?'Help yourself (leave the money)':'Buy something · '+name,run:open}];
          if(placeId==='market'&&ui().openHall)actions[0].label='Bread, fruit & sundries · Covered Market';
          if(shop.charity&&ui().openKeepsakes)actions[0].label='Buy, donate or repair · '+name;
          if(placeId==='pub'&&!paused&&econ()?.redeemQuiz&&
            (player.inventory?.has?.('quiz_pie')||ctx.story?.flags?.piesAtBar>0)){
            actions.push({key:'F',label:'Redeem quiz voucher · steak and ale pie',run:()=>{
              if(!atCounter()||desk().state!=='staffed'||ctx.time.paused)return;
              ui().toast?.(econ().redeemQuiz(),{secs:4});
            }});
          }
          return actions;
        }
        // fallback: the first three items as E/F/G
        return itemsNow().filter((i) => !i.soldOut).slice(0, 3).map((item, i) => ({ key: 'EFG'[i], label: paused ? `Take ${item.name.toLowerCase()} · leave £${item.price.toFixed(2)}` : `Buy ${item.name.toLowerCase()} · £${item.price.toFixed(2)}`, run: () => {
          const r = sale(item, paused); if (r !== true && !r?.ok) ui()?.toast?.(r, { kind: 'warn' });
          else if (!paused) ui()?.toast?.(`${item.icon} ${item.name}`, { kind: 'good', secs: 2 });
        } }));
      },
    });
  }
}
