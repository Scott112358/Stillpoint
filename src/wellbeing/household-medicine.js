import { atTill } from '../npc/checkout.js';
import { GOODS } from '../econ/catalog.js';

// A pharmacy errand has a specific shopping list. The usual weekly shop
// doesn't know about a new illness and mustn't pay for this order too.
export function householdMedicine(ctx, get) {
  const H = 3600, now = () => ctx.time.worldSeconds;
  const sick = n => n.life.ill && !(n.life.ill.t0 > now());
  const note = (n,text) => n.remember?.(text, { kind:'health' });
  function collect(n, block, simulated) {
    const E = ctx.econ, r = get(n), h = ctx.time.hour;
    if (block.act !== 'pharmacy' || block.place !== 'hospital' || h >= block.e ||
        n.life.dead || n.life.hospital || n.life.collapsed || ctx.time.paused ||
        !simulated && !atTill(ctx,n,'hospital')) return;
    const key = ctx.time.day + ':' + block.s;
    if (r.collection === key) return;
    r.collection = key;
    if (!r.medicineBag && sick(n) && !E.pantry(n.home)?.medicine && !(r.treatedUntil > now())) {
      // Use the catalogue's real pack size, not a fresh household supply.
      const item = 'paracetamol';
      const bill = E.isOpen('hospital') && E.buy(n.id,'hospital',item,1);
      if (bill?.ok) {
        r.medicineBag = GOODS[item].pantry.medicine;
        n.carryingBag = true;
        note(n,'I picked up medicine from St Agnes to take home.');
      } else note(n,'I couldn’t get my medicine at St Agnes. ' + (bill?.reason || 'Pharmacy closed') + '.');
    }
    ctx.lives.divert(n.id,{kind:'home',place:n.home,reason:'sick',from:h,until:block.e});
  }
  ctx.bus.on('npc:arrived', ({npc:n,place}) => {
    if (place === 'hospital' && n?.life && n.goalBlock?.act === 'pharmacy')
      collect(n,n.goalBlock,false);
  });
  return (n,r,asleep) => {
    const L = n.life, E = ctx.econ;
    if (!E?.pantry || L.collapsed || L.hospital || L.dead || ctx.time.paused) return;
    const simulated = ctx.lives?.inFastForward?.(), block = ctx.lives?.currentBlock?.(n);
    if (simulated && block?.act === 'pharmacy') return collect(n,block,true);
    if (!L.status?.home || L.status.place !== n.home ||
        !simulated && (!n.inside || n.at !== n.home || n.override || n.onBus || n.driving || n.carried)) return;
    const pantry = E.pantry(n.home);
    if (!pantry) return;
    if (r.medicineBag) {
      pantry.medicine += r.medicineBag;
      delete r.medicineBag;
      n.carryingBag = false;
    }
    if (asleep || !sick(n) || r.treatedUntil > now()) return;
    if (E.consume(n.home,{ medicine:1 })) {
      r.treatedUntil = now()+24*H;
      L.ill.mult *= .8;
      note(n,'I took some medicine at home.');
      return;
    }
    const h = ctx.time.hour;
    if (n.age < 16 || L.today.caring || L.today.aande || r.pharmacyDue > now() ||
        !E.isOpen('hospital') || h >= 19 || block?.kind !== 'home' || block.e < h+.5) return;
    // Leave the next shift, school run or planned hospital visit intact.
    if (ctx.lives.divert(n.id,{kind:'errand',place:'hospital',reason:'pharmacy',until:Math.min(block.e,h+1.8)}))
      r.pharmacyDue = now()+6*H;
  };
}
