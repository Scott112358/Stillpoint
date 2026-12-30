import { villageText } from '../core/village-name.js';
// A witness may reach the station after somebody has called 999. Statements
// travel with the original case, including through a save and a change of watch.
const week = 7 * 86400;
const reference = c => c.id.replace(/^case-(\d+)$/, 'Case $1');
const outcome = {
  witnessed: 'Waiting for a report', reported: 'Police notified', wanted: 'Suspect sought',
  fined: 'Fine issued', detained: 'In custody', released: 'Released', closed: 'Closed', returned: 'Property returned'
};
const close = (a, b, r) => a && b && Math.hypot(a.x - b.x, a.z - b.z) <= r;
const active = n => /^police(Late|Night)?$/.test(n.jobKey) && !n.despawned && !n.hidden &&
  !n.carried && !n.onBus && !n.life?.hospital && !n.life?.collapsed && !n.life?.dead &&
  !n.life?.today?.off && !n.override && !n.talkingToPlayer && n.at === 'police' &&
  n.inside && n.goalBlock?.kind === 'work' && n.goalBlock.place === 'police';

export function policeDesk(ctx, J, { surrender, canReport, call }) {
  const room = ctx.world?.interiors?.police;
  const counters = room?.spots?.filter(s => s.kind === 'counter' && s.tag === 'police') || [];
  const attendant = () => ctx.npcs.list.find(n => active(n) && counters.some(s => close(s, n.position, 1)));
  const eligible = c => c.saw && c.offender != null && c.offender !== 'player' && !c.libraryLoan;
  const recent = () => J.data.cases.filter(c => J.now() - c.time <= week &&
    (eligible(c) || c.offender === 'player' || c.caller === 'player'));
  const describe = c => {
    const day = 1 + Math.floor(c.time / 86400);
    const status = c.returned ? 'Property returned' : outcome[c.status] || 'Recorded';
    const u = c.statement;
    const taken = u ? (u.by ? 'Statement taken by ' + u.name : 'Statement awaiting collection') : '';
    return ['Day ' + day + ' · ' + reference(c), c.summary, status, taken].filter(Boolean).join(' · ');
  };
  function receive(c, n) {
    c.statement.by = n.id;
    c.statement.name = n.name;
    c.statement.read = J.now();
    n.remember?.('I took a witness statement about ' + reference(c) + '. ' + c.summary,
      { about: 'player', kind: 'justice', rel: 2, key: 'statement:' + c.id });
    ctx.bus.emit('justice:statement', { caseId: c.id, officer: n.id });
  }
  function tick() {
    if (!counters.length) return;
    const waiting = J.data.cases.find(c => c.statement && c.statement.by == null);
    if (!waiting) return;
    const n = attendant();
    if (!n) return;
    receive(waiting, n);
    J.toast(n.name + ' collected your witness statement for ' + reference(waiting) + '.');
  }
  function statement(id, n) {
    const c = recent().find(r => r.id === id && eligible(r));
    if (!c || c.statement) return 'There is no new statement to give.';
    const initial = c.status === 'witnessed' && canReport(c);
    if (initial) call(c, 'player', true);
    c.statement = { at: J.now() };
    if (n) receive(c, n);
    const victim = J.person(c.victim);
    if (victim && !victim.life?.dead) victim.remember?.('The person in the red coat gave a statement about what happened to me.',
      { about: 'player', kind: 'help', rel: initial ? 5 : 2, key: 'statement:' + c.id });
    return (initial ? 'Report filed. ' : '') + (n ? n.name + ' took your statement for ' : 'Statement lodged for ') + reference(c) + '.';
  }
  function here() {
    return !J.custody.held('player') && !ctx.player?.driving && !ctx.player?.riding &&
      !ctx.life?.dispatch?.fx?.closed?.('police') &&
      ctx.world.isIndoors(ctx.player.position.x, ctx.player.position.z) === 'police';
  }
  async function enquire(point) {
    if (!here() || !close(point, ctx.player.position, 2.35)) return;
    if (ctx.time.paused) return J.toast('Let time run to speak to the police.');
    const n = attendant(), own = J.custody.debt('player'), files = recent();
    const pending = J.data.cases.some(c => c.offender === 'player' && (J.open(c) || c.status === 'witnessed'));
    const options = [];
    if (pending) options.push({label: 'Hand yourself in', value: 'surrender', hint: 'You could be fined or taken into custody.'});
    if (own) options.push({label: 'Pay fine · £' + own.amount.toFixed(2), value: 'fine', hint: 'Pay as much as you can afford.'});
    for (const c of files.filter(c => eligible(c) && !c.statement).slice(0, 3)) {
      options.push({label: (c.status === 'witnessed' ? 'Report and give a statement' : 'Give a witness statement') +
        ' · ' + reference(c), hint: c.summary, value: c.id});
    }
    if (files.length) options.push({label: 'Check my cases', value: 'updates'});
    options.push({label: 'How do I get help?', value: 'help'});
    const choice = await ctx.ui.showChoice({title: villageText('Merrowby Police Station'),
      text: n ? n.name + ' · Enquiries. What can I help you with?' :
        'The counter is unattended. Leave a statement here for the next officer, check a case or use the self-service terminal.',
      cancelable: true, options});
    if (!choice || !here() || ctx.time.paused || !close(point, ctx.player.position, 2.35)) return;
    if (choice === 'help') return ctx.ui.showChoice({title: 'Getting help', cancelable: true,
      text: 'For an emergency, call 999 from your phone or a phone box. If you see someone in distress, stand near them and choose Welfare check in Village life. You can give a statement here for a week after witnessing a crime, even if somebody has already reported it.',
      options: [{label: 'Close', value: 'close'}]});
    if (choice === 'updates') {
      for (let i = 0; i < files.length; i += 3) {
        const next = await ctx.ui.showChoice({title: 'My cases · last seven days', cancelable: true,
          text: files.slice(i, i + 3).map(describe).join('\n\n'),
          options: [{label: i + 3 < files.length ? 'Older cases' : 'Close', value: 'next'}]});
        if (next !== 'next') break;
      }
      return;
    }
    if (choice === 'fine') return J.toast(J.custody.pay('player').text);
    if (choice === 'surrender') return J.toast(surrender(attendant()).text);
    J.toast(statement(choice, attendant()));
  }
  for (const [i, spot] of counters.entries()) {
    const point = { x: spot.x + Math.sin(spot.rotY) * 2.25, z: spot.z + Math.cos(spot.rotY) * 2.25 };
    // A 3.5 m desk can be approached anywhere along its front. Project
    // the prompt onto the nearest point so walking past the centre by
    // half a step doesn't leave it behind the player's field of view.
    const dx = Math.cos(spot.rotY), dz = -Math.sin(spot.rotY);
    ctx.interact?.register({ id: 'police_enquiries_' + i, kind: 'desk', radius: 2.35, height: 1.2, priority: 1,
      getPosition(out) {
        const p = ctx.player.position;
        const d = Math.min(1.75, Math.max(-1.75, (p.x - point.x) * dx + (p.z - point.z) * dz));
        return out.set(point.x + d * dx, spot.y, point.z + d * dz);
      },
      actions: () => here() && !ctx.player.sitting && close(point, ctx.player.position, 2.35)
        ? [{ key: 'E', label: 'Police enquiries', run: () => enquire(point) }] : [] });
  }
  return { tick };
}
