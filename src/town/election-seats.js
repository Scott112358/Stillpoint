import { eligible } from './priorities.js';

export const canServe = (U, id) => id === 'player' || !!eligible(U.npc(id));

// Draw lots once per tie, then save the order, including supported reserves.
// Older results only recorded the winner. Preserve that choice and use the
// printed ballot order for any remaining ties when no draw is available.
export function countSeats(c, draw) {
  const seen = new Set(), order = [];
  for (const { npcId: id, name, platform } of c.candidates || []) {
    const votes = c.votes?.[id];
    if (!id || seen.has(id) || !Number.isInteger(votes) || votes <= 0) continue;
    seen.add(id);
    order.push({ id, name, votes, platform: [...(platform || [])] });
  }
  if (draw) {
    order.sort((a, b) => b.votes - a.votes);
    for (let i = 0; i < order.length; i++) {
      let end = i + 1;
      while (order[end]?.votes === order[i].votes) end++;
      if (end === i + 1) continue;
      const j = i + Math.floor(draw() * (end - i));
      [order[i], order[j]] = [order[j], order[i]];
    }
  } else {
    order.sort((a, b) => Number(b.id === c.winner) - Number(a.id === c.winner) || b.votes - a.votes);
  }
  return { term: c.id, since: c.pollDay ?? c.day, order };
}

export function savedSeats(d) {
  if (d.seats) return structuredClone(d.seats);
  if (!d.mayor) return null;
  const polls = [...(d.hist || []), d.cur].reverse();
  const last = polls.find(c => c?.winner && c.winner === d.mayor.npcId &&
    (c.pollDay ?? c.day) === d.mayor.since && c.votes?.[c.winner] > 0);
  if (!last?.id) return null;
  const seats = countSeats(last);
  return seats.order[0]?.id === last.winner ? seats : null;
}

export function refreshSeats(E) {
  const seats = E.seats, m = E.mayorRec;
  if (seats) seats.order = seats.order.filter(k => canServe(E.U, k.id));
  if (!m || canServe(E.U, m.npcId)) return;
  const next = seats?.order[0];
  // An acting mayor inherits the outstanding policies. Only a new poll
  // authorises applying another platform or repealing the previous one.
  E.mayorRec = next ? {
    npcId: next.id, name: next.name, since: E.U.day(), term: 1, acting: true,
    platform: [...next.platform], applied: [...m.applied], prior: [...(m.prior || [])]
  } : null;
  for (const k of E.cur?.candidates || []) k.incumbent = k.npcId === next?.id;
}

export function board(E) {
  refreshSeats(E);
  if (!E.seats) return { term: '', since: 0, members: [] };
  const { term, since, order } = E.seats;
  const members = order.slice(0, 3).map((k, i) => ({
    ...k, platform: [...k.platform], role: i ? 'councillor' : 'mayor'
  }));
  return { term, since, members };
}

export function resultText(order) {
  const names = order.slice(1, 3).map(k =>
    `${k.id === 'player' ? 'the newcomer' : k.name} (${k.votes})`);
  const tie = order.some((k, i) => i && order[i - 1].votes === k.votes);
  return (names.length ? ` Joining the mayor on the council ${names.length === 2 ? 'are' : 'is'} ${names.join(' and ')}.` : '') +
    (names.length === 2 ? '' : names.length ? ' One council seat is vacant.' : ' Both council seats are vacant.') +
    (tie ? ' Ties were settled by drawing lots.' : '');
}
