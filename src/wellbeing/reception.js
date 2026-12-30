import { hospitalStations as stations } from '../core/hospital-plan.js';
import { patientBed } from '../core/public-rooms.js';
import { deskChat } from './desk-chat.js';

const rooms = { reception: 'Reception', triage: 'Triage', ward: 'Treatment & ward' };
const reasons = {
  injury: 'I’ve hurt myself',
  ill: 'I feel unwell',
  review: 'I’d like a check-up',
  urgent: 'I need urgent help',
};
const option = (value, label, hint) => ({ value, label, hint });
const close = option(null, 'Leave the desk');

export function registerReception(ctx, get, notify, visit, pharmacy, buy) {
  const p = ctx.player, now = () => ctx.time.worldSeconds;
  const choose = (title, text, options) => ctx.ui?.showChoice?.({ title, text, options, cancelable: true });
  function ready(key) {
    return visit.at(key) && !p.resting && !p.riding && !p.driving && p.state !== 'down' &&
      !ctx.time.paused && !get(p).dead && visit.service()?.open !== false;
  }
  function label(key) {
    const n = visit.staff()[key];
    return n ? 'Speak to ' + n.first + ' · ' + rooms[key] : 'Ring for help · ' + rooms[key];
  }
  visit.conversation = n => n.at==='hospital' ? deskChat(ctx,n,visit,ready,get,reasons) : null;
  function actions(key) {
    if (!visit.at(key)) return [];
    const items = [{ key:'E', label:label(key), run:()=>speak(key) }];
    const n=visit.staff()[key];
    if (ready(key) && n?.talk && n.at==='hospital') items.push({
      key:'F', label:'Talk to '+n.first, run:()=>{
        if (ready(key) && visit.staff()[key]===n) n.talk();
      }
    });
    return items;
  }
  async function visitor() {
    const patients = () => ctx.npcs.list.filter(n => n.life?.hospital && !n.despawned);
    const names = patients();
    if (!names.length) return notify('No patients are on the ward at the moment.');
    const id = await choose('Ward visitors', 'Who have you come to see?',
      [...names.map(n => option(n.id, n.name)), close]);
    if (!id || !ready('reception')) return;
    const n = patients().find(n => n.id === id), bed = n && patientBed(ctx, id);
    if (!n) return notify('They’ve already left the ward.');
    if (!bed || n.life.hospital.phase === 'In surgery') return notify('No bedside visit available just now.');
    const side = bed.place === 'ward' ? 'West ward through the left wing'
      : (bed.x < stations.ward.x ? 'Left' : 'Right') + ' side of the main ward';
    notify(n.name + ' · ' + side + ', ' + (bed.z < stations.ward.z ? 'beyond' : 'near') + ' the ward desk.');
  }
  async function passTime(r, c) {
    const mins = visit.minutes(c);
    if (mins) await p.rest?.(Math.min(4, mins / 60) + .001, { message: false });
    if (get(p) !== r || r.case !== c || r.dead) return;
    visit.update(r);
    if (visit.minutes(c) || c.phase === 'Waiting for surgery') notify(visit.directions(c));
  }
  async function speak(key) {
    if (ctx.time.paused) return notify('Restart time to speak to the team.');
    if (visit.service()?.open === false) return notify('St Agnes is closed. Your visit can resume when it reopens.');
    if (!ready(key)) return notify(visit.directions());
    const r = get(p);
    visit.update(r);
    const c = r.case, phase = c?.phase;
    const current = () => ready(key) && get(p) === r && r.case === c && c?.phase === phase &&
      visit.staff()[key]===n;
    const n = visit.staff()[key], sv = visit.service();
    const title = rooms[key] + ' · ' + (n?.name || n?.first || 'Call bell');
    const text = [], options = [];
    if (!n) text.push(visit.team().some(a => a.jobKey !== 'hca')
      ? 'The duty team can take your call here.' : 'Agency cover is on call. Treatment may take longer.');
    if (!c?.station) {
      if (key === 'reception') {
        if (visit.referral()) text.push(visit.directions());
        text.push('What brings you to St Agnes? Routine triage in about ' +
          Math.max(2, Math.round((sv?.waitMinutes ?? 60) * .65)) + ' min.');
        for (const [id, line] of Object.entries(reasons)) options.push(option(id, line));
      } else {
        text.push(visit.directions());
        if (key === 'triage') options.push(option('urgent', reasons.urgent, 'Call for immediate assessment'));
      }
    } else {
      const mins = visit.minutes(c);
      text.push(c.findings || c.reason, visit.directions(c));
      if (phase === 'Waiting for triage' && mins) {
        options.push(option('wait', 'Wait here · ' + mins + ' min', 'Or take a seat in the waiting area.'));
        options.push(option('urgent', 'My condition has got worse'));
      } else if (key === visit.destination(c)) {
        if (phase === 'Checking out') options.push(option('out', 'Collect discharge slip', c.assessment));
        else if (key === 'triage') options.push(option('assess', 'Talk through my symptoms', 'Have the team assess you here'));
        else if (mins) options.push(option('wait', 'Continue here · ' + mins + ' min'));
        else if (key === 'ward') {
          const operation = c.assessment === 'Surgical review';
          options.push(option('treat', operation ? 'Agree to surgery' : 'Accept treatment',
            operation ? 'Allow 60 to 90 min, then recovery on the ward.' : 'Allow 10 to 30 min here.'));
        }
      }
      if (!options.length) options.push(option('route', 'Remind me where to go'));
      if (key === 'reception' && phase !== 'Checking out') options.push(option('cancel', 'Withdraw from care'));
    }
    if (key === 'reception') {
      if (ctx.econ?.inHours?.('hospital')) options.push(option('pharmacy', 'Visit the pharmacy'));
      else text.push('Pharmacy closed.');
      options.push(option('visit', 'I’m visiting someone'));
    }
    const value = await choose(title, text.join(' '), [...options, close]);
    if (!value || !current() || !options.some(o => o.value === value)) return;
    if (value === 'pharmacy') {
      const items = pharmacy();
      const id = await choose('St Agnes · Pharmacy', 'Choose an item for your bag.', [...items, close]);
      if (current() && items.some(o => o.value === id)) buy(id);
    } else if (value === 'visit') return visitor();
    else if (value === 'route') notify(visit.directions());
    else if (value === 'cancel') {
      const ok = await choose('Withdraw from care?', 'You can also leave and come back with this visit on hold.',
        [option(null, 'Keep my place'), option('end', 'End this visit')]);
      if (ok === 'end' && current()) { r.case = null; notify('Visit ended. Check in again for new care.'); }
    } else if (value === 'out') visit.discharge(r, c);
    else if (value === 'assess') visit.assess(r, c);
    else if (value === 'wait') return passTime(r, c);
    else if (value === 'treat') {
      visit.start(c);
      if (c.phase !== 'Waiting for surgery') return passTime(r, c);
    } else if (reasons[value]) {
      const reason = c?.reason || reasons[value];
      visit.admit(r, reason, value === 'urgent' || phase === 'Awaiting ambulance');
      n?.say?.(r.case.urgent ? 'Straight to triage, on your right.' : 'We’ll call you through to triage.', 3);
      if (key === 'triage') visit.assess(r, r.case);
    }
  }
  for (const key of Object.keys(rooms)) {
    const q = stations[key];
    ctx.interact?.register?.({
      id: 'wellbeing:' + (key === 'reception' ? 'desk' : key), kind: 'place', radius: 2.8, priority: 6,
      getPosition: o => o.set(q.x, 1, q.z - .45),
      actions: () => actions(key),
    });
  }
  return () => speak(Object.keys(rooms).find(visit.at) || 'reception');
}
