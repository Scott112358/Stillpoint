// The visit lives in the wellbeing record. Only ids, decisions and game time survive a save.
import { hospitalStations as stations } from '../core/hospital-plan.js';
import { makeAftercare } from './aftercare.js';

const medical = n => ['doctor', 'registrar'].includes(n.jobKey);
const nursing = n => ['nurse', 'nurseNight'].includes(n.jobKey);
const clinician = n => nursing(n) || medical(n);
const timed = ['Being examined', 'In surgery', 'Recovering on the ward'];
const route = {
  reception: 'Reception by the main doors',
  triage: 'Triage on the right of reception',
  ward: 'Treatment at the ward desk, straight ahead past reception',
};

export function makeVisit(ctx, get, notify, theatre) {
  const p = ctx.player, now = () => ctx.time.worldSeconds;
  const service = () => ctx.lives?.service?.('hospital');
  const active = () => get(p).case;
  const aftercare = makeAftercare(ctx, get, service, notify);
  const inside = () => ctx.world.isIndoors(p.position.x, p.position.z, p.position.y) === 'hospital';
  function at(key) {
    const q = stations[key], { x, z } = p.position;
    if (!q || Math.hypot(q.x - x, q.z - z) > 2.35 || !inside()) return false;
    for (let t = .15; t < 1; t += .15)
      if (ctx.world.blocked?.(x + (q.x - x) * t, z + (q.z - z) * t, .06)) return false;
    return true;
  }
  function team(includeTheatre=false) {
    const patient = !includeTheatre && theatre();
    const op = patient === p ? active() : patient?.life?.hospital;
    return (ctx.lives?.staff?.('hospital') || []).filter(n =>
      !n.hidden && !n.override && !n.carried && !n.driving && !n.onBus &&
      !n.despawned && !n.life?.dead && !n.life?.hospital && !n.life?.collapsed &&
      n.id !== op?.surgeon && n.id !== op?.nurse && (clinician(n) || n.jobKey === 'hca'));
  }
  function staff() {
    const pool = team();
    function take(test) {
      const i = pool.findIndex(test);
      return i < 0 ? null : pool.splice(i, 1)[0];
    }
    const reception = take(n => n.jobKey === 'hca') || take(nursing) || take(medical);
    const triage = take(nursing) || take(medical);
    const ward = take(medical) || take(nursing);
    return { reception, triage, ward };
  }
  function destination(c) {
    if (!c || c.phase === 'Checking out' || !c.station) return 'reception';
    return c.station;
  }
  const minutes = c => Math.max(0, Math.ceil((c.remaining ?? (c.until - now())) / 60));
  function directions(c = active()) {
    if (!c && aftercare.referral()) return aftercare.route;
    if (!c?.station) return 'Go inside, just left of the main doors. Speak to Reception for A&E or the pharmacy.';
    const where = route[destination(c)];
    if (c.phase === 'Waiting for triage' && minutes(c))
      return 'Wait ' + minutes(c) + ' min at St Agnes. Use the desk to pass time, then go to ' + where + '.';
    if (c.phase === 'Checking out') return 'Collect your discharge slip at ' + where + '.';
    return where + ' · ' + c.phase + (minutes(c) ? ' · ' + minutes(c) + ' min' : '');
  }
  function phase(c, station, label, min = 0) {
    Object.assign(c, { station, phase: label, until: now() + min * 60, remaining: null, called: false });
  }
  function admit(r, reason, urgent = false, inChat = false) {
    urgent ||= r.health < 35 || r.injury > .5;
    const c = r.case = { reason, urgent, arrived: now(), receivedBy: staff().reception?.id ?? null };
    const wait = Math.max(2, Math.round((service()?.waitMinutes ?? 60) * .65));
    phase(c, 'triage', 'Waiting for triage', urgent ? 0 : wait);
    c.called = urgent;
    if (!inChat) notify((urgent ? 'Priority admission. ' : 'Checked in. ') + directions(c));
  }
  function assess(r, c, inChat = false) {
    const by = staff().triage || team().find(clinician);
    c.triageBy = by?.id ?? 'agency';
    c.assessment = r.injury > .5 ? 'Surgical review' : r.injury > .02 ? 'Injury treatment'
      : r.ill ? 'Illness review' : r.health < 95 || r.water < 23 ? 'Observation' : 'Check-up complete';
    c.findings = [c.reason, r.injury > .02 && (r.reason || 'Injury'), r.ill?.label,
      'Health ' + Math.round(r.health) + '%'].filter(Boolean).join(' · ');
    if (c.assessment === 'Check-up complete') phase(c, 'reception', 'Checking out');
    else phase(c, 'ward', c.assessment);
    if (!inChat) notify((by?.first || 'Agency team') + ' · ' + c.assessment + '. ' + directions(c));
  }
  function start(c) {
    if (c.assessment === 'Surgical review') {
      if (theatre()) {
        phase(c, 'ward', 'Waiting for surgery', 5);
        notify('Theatre in use. Wait five minutes at the ward desk, then ask again.');
        return;
      }
      const pool = team();
      c.surgeon = pool.find(medical)?.id ?? 'agency:doctor';
      c.nurse = pool.find(nursing)?.id ?? 'agency:nurse';
      const cover = [c.surgeon, c.nurse].some(id => String(id).startsWith('agency:'));
      phase(c, 'ward', 'In surgery', cover ? 90 : 60);
    } else {
      const by = staff().ward || team().find(clinician);
      c.treatedBy = by?.id ?? 'agency';
      phase(c, 'ward', 'Being examined', by ? 10 : 30);
    }
  }
  // If the named clinician has left, hand the visit over. A replacement
  // needs time to pick up the case, just as agency cover does at check-in.
  function handover(c) {
    const surgery=c.phase==='In surgery';
    if (!surgery && c.phase!=='Being examined') return;
    const pool=team(surgery);
    let delay=0;
    function cover(key,qualified,agency) {
      if (c[key]==null || String(c[key]).startsWith('agency') ||
          pool.some(n=>n.id===c[key]&&qualified(n))) return;
      const replacement=pool.find(qualified);
      c[key]=replacement?.id ?? agency;
      delay=Math.max(delay,replacement?5:surgery?30:20);
    }
    if (surgery) {
      cover('surgeon',medical,'agency:doctor');
      cover('nurse',nursing,'agency:nurse');
    } else cover('treatedBy',clinician,'agency');
    if (!delay) return;
    c.until=Math.max(now(),c.until)+delay*60;
    notify('Change of shift. The new team needs '+delay+' more minutes.');
  }
  function update(r) {
    const c = r.case;
    if (!c?.station || r.dead || ctx.time.paused) return;
    if (!timed.includes(c.phase) && (c.called || c.phase === 'Checking out' ||
        c.phase === c.assessment || (c.urgent && c.phase === 'Waiting for triage'))) return;
    const here = (c.station === 'ward' ? at('ward') : inside()) && service()?.open !== false;
    if (!here) {
      if (c.remaining == null) {
        if (c.phase === 'In surgery') {
          delete c.surgeon; delete c.nurse;
          phase(c, 'ward', 'Waiting for surgery');
        }
        c.remaining = Math.max(0, c.until - now());
        notify('Visit on hold. Return to ' + route[c.station] + ' to continue.');
      }
      return;
    }
    if (c.remaining != null) {
      c.until = now() + c.remaining; c.remaining = null;
      notify('Visit resumed. ' + directions(c));
    }
    handover(c);
    if (now() < c.until) return;
    if (!timed.includes(c.phase)) {
      if (!c.called && c.phase === 'Waiting for triage') notify('Your turn. ' + directions(c));
      c.called = true;
      return;
    }
    if (c.phase === 'Recovering on the ward') {
      r.health = Math.min(100, r.health + 20); r.water = Math.max(r.water, 85);
      phase(c, 'reception', 'Checking out');
    } else {
      r.injury *= .25; r.ill = null;
      const agency = [c.treatedBy, c.surgeon, c.nurse].some(id => String(id).startsWith('agency'));
      r.health = Math.min(100, r.health + 20 + (agency ? .12 : service()?.quality ?? 0) * 18);
      c.treated = now();
      if (c.surgeon || r.health < 65 || c.assessment === 'Observation') {
        phase(c, 'ward', 'Recovering on the ward', c.surgeon ? 120 : 30);
      } else phase(c, 'reception', 'Checking out');
    }
    notify(directions(c));
  }
  function discharge(r, c) {
    r.lastVisit={time:now(),assessment:c.assessment || 'a review'};
    r.case = null;
    const next = aftercare.offer(r, c) ? aftercare.route : 'Health ' + Math.round(r.health) + '%';
    notify('Discharged from St Agnes · ' + next);
    ctx.bus.emit('wellbeing:discharged', { patient: 'player', reason: c.reason, assessment: c.assessment });
  }
  return { active, at, staff, team, service, directions, minutes, destination, admit, assess, start, update, discharge,
    referral: aftercare.referral };
}
