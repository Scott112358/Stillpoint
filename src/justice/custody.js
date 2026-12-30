import { villageText } from '../core/village-name.js';
// All durations use the village clock. A fine is an obligation until the ledger actually pays it.
export function custody(ctx, J) {
  const cells = () => ctx.world?.interiors?.police?.cells || [];
  const door = () => ctx.layout.place('police').entrance;
  const held = id => J.data.holds.find(h => h.id === id);
  const inCare = id => {
    if (id !== 'player') return false;
    const status = ctx.wellbeing?.status?.(ctx.player);
    return !!(status?.dead || status?.care);
  };
  const debt = id => J.data.fines.find(f => f.id === id);
  const pay = id => {
    const f = debt(id);
    if (!f) return { ok: false, text: 'No outstanding fine.' };
    const available = ctx.econ?.account?.(id)?.balance || 0;
    const amount = Math.min(f.amount, available);
    const paid = amount > 0 && ctx.econ?.pay?.(id, 'council', amount, 'court fine');
    if (!paid) return { ok: false, text: 'The fine is still outstanding.' };
    f.amount = Math.round((f.amount - paid) * 100) / 100;
    if (!f.amount) J.data.fines.splice(J.data.fines.indexOf(f), 1);
    return { ok: true, text: 'Paid £' + paid.toFixed(2) + (f.amount ? '. £' + f.amount.toFixed(2) + ' left.' : '.') };
  };
  function place(h) {
    const n = J.person(h.id), p = cells()[h.cell];
    if (!n || !p) return;
    if (h.id === 'player') {
      if (n.driving || n.riding) n.exitVehicle?.({ instant: true });
      n.drop?.();
      n.lockControls?.('custody');
      n.teleport(p.x, p.z, 0);
    } else {
      n.setOverride({ type: 'idle', justice: 'custody', face: 0 });
      n.exitVia = null;
      n.teleport(p.x, p.z, 0);
      n.inside = true; n.at = 'police'; n.noInteract = true; n.hidden = false;
    }
  }
  function leave(h, restoring = false) {
    const n = J.person(h.id), p = door();
    if (h.id === 'player') {
      n.unlockControls?.('custody');
      if (!restoring && !inCare(h.id)) {
        n.teleport(p.x, p.z);
        J.toast(villageText('Released from custody at Merrowby Police Station.'));
      }
    } else if (n) {
      n.noInteract = h.wasPrivate;
      if (n.override?.justice === 'custody') {
        n.inside = false; n.at = null;
        n.teleport(p.x, p.z);
        n.setOverride(null);
      }
    }
    if (!restoring) {
      for (const c of J.data.cases) if (c.offender === h.id && c.status === 'detained') c.status = 'released';
      ctx.bus.emit('justice:released', { id: h.id });
    }
  }
  function tick() {
    for (const h of [...J.data.holds]) {
      const n = J.person(h.id), p = cells()[h.cell];
      if (J.now() >= h.until || !p || !n || n.life?.dead || n.life?.hospital || n.life?.collapsed || inCare(h.id)) {
        J.data.holds.splice(J.data.holds.indexOf(h), 1);
        leave(h);
      } else if (J.distance(n, p) > 1.2 || (h.id !== 'player' && !n.override)) place(h);
    }
    for (const f of [...J.data.fines]) if (f.id !== 'player' && J.now() >= f.retry) {
      f.retry = J.now() + 21600;
      pay(f.id);
    }
  }
  function arrest(id, officer) {
    const n = J.person(id);
    if (!n || held(id) || inCare(id) || n.life?.dead || n.life?.hospital || n.life?.collapsed || n.onBus || n.carried ||
      (id === 'player' && (n.state === 'down' || n.resting || n.anchored || ctx.story?._story?.inScene))) return null;
    const cases = J.data.cases.filter(c => c.offender === id && J.open(c));
    if (!cases.length) return null;
    const prior = J.data.cases.some(c => c.offender === id && ['fined','detained','released'].includes(c.status) && c.closed != null && J.now() - c.closed < 7 * 86400);
    const assault = cases.some(c => c.kind === 'assault');
    const cell = cells().findIndex((_, i) => !J.data.holds.some(h => h.cell === i));
    const minutes = cell < 0 ? 0 : assault ? (prior ? 120 : 75) : prior || cases.length > 1 ? 45 : 0;
    const fine = cases.reduce((sum, c) => sum + (c.kind === 'assault' ? 40 : 15), 0) + (cell < 0 ? 20 : 0);
    let f = debt(id);
    if (!f) J.data.fines.push(f = { id, amount: 0, retry: J.now() + 21600 });
    f.amount += fine;
    let returned = 0;
    for (const c of cases) {
      J.stop(c);
      c.status = minutes ? 'detained' : 'fined';
      c.closed = J.now(); c.arrestedBy = officer?.id || 'station';
      if (c.libraryLoan) c.returned = !!ctx.library?.loans?.recover?.(c.libraryLoan);
      const victim = J.person(c.victim);
      if (victim && !victim.life?.dead && c.item && id === 'player') c.returned = !!ctx.trade?.give?.(victim, c.item);
      if (c.cash) c.returned = !!ctx.econ?.pay?.(id, c.victim, c.cash, 'returned stolen money');
      if (c.returned) returned++;
      victim?.remember?.(c.returned ? 'The police returned my stolen property.' : 'Police caught the person who hurt me.', { kind: 'justice', about: id, valence: 0.35 });
    }
    const paid = pay(id);
    if (minutes) {
      const h = { id, cell, until: J.now() + minutes * 60, wasPrivate: !!n.noInteract };
      J.data.holds.push(h);
      place(h);
    }
    const text = (id === 'player' ? 'You were' : n.name + ' was') + ' arrested. £' + fine + ' fine.' +
      (minutes ? ' ' + minutes + ' minutes in custody.' : '') + (returned ? ' Property returned.' : '') +
      (id === 'player' ? ' ' + paid.text : '');
    officer?.remember?.(text, { kind: 'justice', about: id });
    if (id !== 'player') n.remember?.(text, { priority: 'high', kind: 'justice', valence: -0.8 });
    ctx.bus.emit('justice:arrest', { id, fine, minutes, text });
    return { ok: true, text };
  }
  ctx.bus.on('player:enterVehicle', () => {
    const h = held('player');
    if (h && !inCare('player')) place(h);
  });
  return { tick, arrest, held, debt, pay, place, leave };
}
