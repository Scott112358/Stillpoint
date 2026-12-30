// The player's way in: shelves (browse by category), the noticeboard, the public computers (catalogue) and the desk.
// Positions come from W.interiors.library.anchors (set by world/libfit.js).
import { seatTaker } from '../player/seats.js';

export function setupInteractions(ctx, L) {
  const lib = ctx.world?.interiors?.library; const A = lib?.anchors; if (!A || !ctx.interact) return;
  const free = () => !ctx.ui?.modalOpen && !ctx.ui?.dialogueOpen && !!ctx.ui?.openBookReader;
  const reg = (id, pos, radius, label, run, prio = 2, more) => ctx.interact.register({
    id: `library_${id}`, kind: 'item', radius, height: 1.5, priority: prio,
    getPosition: (o) => o.set(pos.x, pos.y ?? 0.15, pos.z),
    actions: () => (free() && L.loans.here() ? [
      { key: 'E', label: typeof label === 'function' ? label() : label, run }, ...(more?.()||[])
    ] : []),
  });
  const countIn = cat => cat==='new'?Math.min(12,L.store.count):cat==='popular'?
    Math.min(12,Object.keys(L.loans.data.counts||{}).filter(id=>L.catalogue.get(id)).length):
    L.catalogue.all().filter(b=>b.category===cat).length;
  for (const s of A.shelves) reg(`shelf_${s.cat}`, s, 1.7, () => `Browse: ${s.name} (${countIn(s.cat)})`, () => ctx.ui.openBookReader({ category: s.cat }), 2);
  reg('notice', A.notice, 2.0, 'Read the library noticeboard', () => ctx.ui.openBookReader({ view: 'notices' }), 3);
  A.computers.forEach(c => reg(`computer_${c.n}`, c, 1.4,
    () => !L.loans.open()?'Computer closed · check my card':L.loans.atComputer()?'Library computer · write a book':'Computer in use · check my card',
    () => ctx.ui.openBookReader({ view: 'write' }), 3, () => {
      const p=ctx.player, chair=p.seats?.find(s=>Math.hypot(c.x-s.x,c.z-s.z)<.2);
      return !p.carrying && chair && !seatTaker(ctx,chair) ? [{key:'F',label:'Sit',run:()=>p.sit(chair)}] : [];
    }));
  reg('desk', A.counter, 1.8, 'Library desk · card and returns', () => ctx.ui.openBookReader({ view: 'loans' }), 3);
}
