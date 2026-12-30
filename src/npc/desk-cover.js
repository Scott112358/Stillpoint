// Cover the enquiry counter only when another member of the same watch
// can still go out on patrol. This is the regular job, including its pay.
export function deskCover(list, day) {
  const watches = new Map();
  let guards = 0;
  for (const n of list) {
    if (n.despawned || n.life?.dead || n.life?.hospital ||
        n.life?.collapsed || n.life?.today?.off || n.schedule) continue;
    if (n.jobKey === 'station') {
      const shifts = n.plan?.filter(b => b.kind === 'work' && b.place === 'station');
      if (!shifts?.length) continue;
      // A lone guard covers passengers in the main hall. Additional staff
      // rotate through the yard without changing paid hours or employer.
      const section = guards ? ['parcels', 'signals', 'stores'][(day + guards - 2) % 3] : null;
      for (const b of shifts) b.section = section;
      guards++;
      continue;
    }
    if (!/^police(Late|Night)?$/.test(n.jobKey)) continue;
    for (const block of n.plan || []) {
      if (block.kind !== 'work' || block.place !== 'police' || !block.patrol) continue;
      const key = n.jobKey + ':' + block.s;
      if (!watches.has(key)) watches.set(key, []);
      watches.get(key).push({ n, block });
    }
  }
  for (const shift of watches.values()) {
    if (shift.length < 2) continue;
    const { n, block } = shift[(day - 1) % shift.length];
    block.patrol = false;
    block.tag = 'police';
    block.act = 'enquiries';
    // Start at the same counter for the briefing. Avoid swapping places
    // with a colleague at the change of duties.
    const briefing = n.plan.find(b => b.act === 'briefing' && b.e === block.s);
    if (briefing) briefing.desk = true;
    block.desk = true;
  }
}
