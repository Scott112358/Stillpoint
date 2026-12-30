// Read live information on demand. These rooms do not create fictitious staff or sales.
export function annexes(ctx) {
  const item = (label, read) => ({ label, action() {
    const text = read();
    ctx.ui?.toast?.(text, { secs: 5 });
    return text;
  } });
  const people = () => (ctx.npcs?.list || []).filter(n => !n.despawned);
  return {
    ward: item('West ward · bed board', () => {
      const n = people().filter(n => n.life?.hospital).length;
      const beds = ctx.world.interiors.hospital.beds.length;
      return `St Agnes · ${Math.min(n, beds)}/${beds} main beds, ${Math.min(12, Math.max(0, n - beds))}/12 west ward` +
        (n > beds + 12 ? `, ${n - beds - 12} beyond capacity` : '');
    }),
    physio: item('Physiotherapy · hospital waiting times', () => {
      const s = ctx.lives?.service?.('hospital');
      return s ? `St Agnes · ${s.staffed} on duty, ${s.needed} needed. ${s.waitMinutes == null ? 'No wait estimate' : 'About ' + s.waitMinutes + ' min wait'}` : 'Hospital waiting times unavailable';
    }),
    signals: item('Signal box · check the line', () => {
      const t = ctx.life?.train;
      if (!t || t.state === 'away') return 'Line clear. No train in the section.';
      if (t.status) return t.status();
      const dir = t.dir > 0 ? 'Eastbound' : 'Westbound';
      if (t.state === 'approach') return `${dir} train approaching, ${Math.round(Math.abs(t.stopX - t.x))} m to the platform stop.`;
      return `${dir} train ${t.state === 'dwell' ? 'at the platform' : 'leaving Merrowby Central'}.`;
    }),
    mess: item('Railway rest room · duty board', () => {
      const duty = people().filter(n => n.jobKey === 'station' && n.goalBlock?.kind === 'work' && n.inside &&
        !n.hidden && ['station','mess','parcels','signals','stores'].includes(n.at));
      return duty.length ? 'On duty at Central · ' + duty.map(n => n.name).join(', ') : 'No resident guard currently on site.';
    }),
    parcels: item('Parcel office · delivery rounds', () => {
      const p = ctx.activities?.state?.parcel;
      if (p?.returned) return 'Your parcel has been returned. Collect it at the office.';
      if (p?.delivered) return 'Delivered to ' + p.name + '’s door.';
      const n = p?.courier && ctx.npcs.get(p.courier);
      if (n) return n.name + (p.picked ? ' is delivering your parcel.' : ' is on the way to collect it.');
      const rounds = people().filter(n => n.jobKey === 'postie' && n.goalBlock?.kind === 'rounds');
      return rounds.length ? 'On delivery rounds · ' + rounds.map(n => n.name).join(', ') : 'No postal rounds under way.';
    }),
    stores: item('Left luggage · my belongings', () => {
      const count = ctx.activities?.state?.luggage?.length || 0;
      return 'Left luggage · ' + count + '/4 places used. Use the lockers or the counter to leave or collect belongings.';
    }),
  };
}
