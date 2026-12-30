import { makeVisit } from './visit.js';
import { registerReception } from './reception.js';

// St Agnes uses the actual rota and the same pharmacy stock as the rest of town.
const H = 3600;
const pharmacy = ['paracetamol', 'plasters'];
const names = { paracetamol: 'Paracetamol', plasters: 'Plasters' };

export function createClinic(ctx, get, notify) {
  const p = ctx.player, site = ctx.layout.place('hospital');
  const now = () => ctx.time.worldSeconds;
  const staff = () => ctx.lives?.staff?.('hospital') || [];
  const doctor = () => staff().find(n => ['doctor', 'registrar'].includes(n.jobKey));
  const nurse = () => staff().find(n => ['nurse', 'nurseNight', 'hca'].includes(n.jobKey));
  const quality = () => ctx.lives?.service?.('hospital')?.quality ?? 0;
  const nearby = () => site && Math.abs(p.position.x - site.x) < site.w / 2 + 1 &&
    Math.abs(p.position.z - site.z) < site.d / 2 + 6;
  function phase(record, label, seconds) {
    record.phase = label; record.until = now() + seconds;
  }
  function medicine(id) {
    const r = get(p);
    if (!pharmacy.includes(id) || !p.inventory.has(id) || r.dead) return false;
    if (id === 'plasters' ? !r.injury : !r.ill) { notify('You don’t need that right now.'); return false; }
    if (r.medUntil > now()) { notify('You’re already receiving treatment.'); return false; }
    p.inventory.remove(id, 1);
    if (id === 'plasters') r.injury = Math.max(0, r.injury - 0.1);
    else r.ill.relief = true;
    r.medUntil = now() + 8 * H;
    notify('You feel a little better.'); return true;
  }
  function pharmacyOptions() {
    const options = [];
    if (ctx.econ?.inHours?.('hospital')) for (const id of pharmacy) {
      const price = ctx.econ.price('hospital', id);
      if (price != null) options.push({ label: names[id] + ' · £' + price.toFixed(2), value: id });
    }
    return options;
  }
  function buy(id) {
    if (!pharmacy.includes(id) || !ctx.econ?.inHours?.('hospital')) return;
    const bill = ctx.econ.buy('player', 'hospital', id, 1);
    if (bill.ok) p.inventory.add({ id, name: names[id], icon: id === 'plasters' ? '🩹' : '💊' });
    notify(bill.ok ? names[id] + ' added to your bag.' : 'Pharmacy · ' + bill.reason);
  }
  const visit = ctx.hospitalVisit = makeVisit(ctx, get, notify, theatre);
  const speak = site && registerReception(ctx, get, notify, visit, pharmacyOptions, buy);
  async function clinic() {
    if (ctx.world?.isIndoors && speak) return speak();
    // Abstract simulations without a room plan keep the original single-site care.
    if (!nearby()) { notify('Visit reception at St Agnes Hospital.'); return; }
    if (ctx.time.paused) { notify('Reception is frozen. Restart time to be seen.'); return; }
    const r = get(p), sv = ctx.lives?.service?.('hospital'), open = ctx.econ?.inHours?.('hospital');
    const team = staff().map(n => n.first).join(', ');
    const options = [{ label: r.case ? 'Wait for care' : 'Check in at A&E', value: 'care' }];
    options.push(...pharmacyOptions());
    options.push({ label: 'Leave', value: null });
    const choice = await ctx.ui?.showChoice?.({ title: 'St Agnes · Reception',
      text: [r.case?.phase, team ? 'On duty today – ' + team : 'No clinical staff at the desk.',
        'Estimated wait ' + Math.round(sv?.waitMinutes ?? 60) + ' min.', !open && 'The pharmacy is closed.'].filter(Boolean).join(' '),
      options, cancelable: true });
    if (!choice || !nearby() || ctx.time.paused || r !== get(p)) return;
    if (choice === 'care') {
      if (!r.case) {
        r.case = {};
        phase(r.case, 'Waiting for triage', Math.max(2, (sv?.waitMinutes ?? 60) * (r.health < 35 ? 0.1 : 0.65)) * 60);
        notify('Checked in. Stay at St Agnes until you’re discharged.');
      }
      return p.rest?.(Math.max(0.25, Math.min(4, (r.case.until - now()) / H + 0.75)), { message: false });
    }
    buy(choice);
  }
  // One theatre, shared by every admission. A shift change can hand it
  // over, but a second patient must wait for the room and the clinical team.
  function theatre(){
    if(get(p).case?.phase==='In surgery')return p;
    return ctx.npcs?.list?.find(n=>n.life?.hospital?.phase==='In surgery');
  }
  function ward(n) {
    const rec = n.life.hospital;
    if (!rec) return;
    const L = n.life, dr = doctor(), rn = nurse();
    if (!rec.phase) return phase(rec, 'Awaiting triage', 300);
    if (rec.phase==='Recovering on the ward') return;
    if (ctx.lives?.service?.('hospital')?.open===false ||
        (rec.phase==='In surgery' ? !dr || !rn : !rn && !dr)) {
      rec.pausedAt ??= now();
      return;
    }
    if (rec.pausedAt!=null) {
      rec.until+=Math.max(0,now()-rec.pausedAt);
      delete rec.pausedAt;
    }
    if (now() < rec.until) return;
    if (rec.phase === 'Awaiting triage') {
      if (!rn && !dr) return;
      rec.triageBy = (rn || dr).id;
      return phase(rec, L.injury > 0.48 ? 'Waiting for surgery' : 'Under observation', 1200);
    }
    if (rec.phase === 'Waiting for surgery') {
      if (!dr || !rn || theatre()) return;
      rec.surgeon = dr.id; rec.nurse = rn.id;
      return phase(rec, 'In surgery', H);
    }
    if (rec.phase === 'In surgery') {
      if (!dr || !rn) return;
      rec.surgeon=dr.id; rec.nurse=rn.id;
      L.injury *= 0.25; L.health = Math.min(1, L.health + 0.16);
      ctx.bus.emit('lives:surgery', { npc: n.id, doctor: dr.id, nurse: rn.id });
      n.remember?.('Had an operation at St Agnes.', { kind: 'health', priority: 'high' });
    } else if (rec.phase === 'Under observation') {
      if (!dr && !rn) return;
      if (L.ill) L.ill.mult *= 0.75;
    } else return;
    phase(rec, 'Recovering on the ward', H);
  }
  function emergency(r, reason) {
    if (r.dead || (r.case && !r.case.station)) return;
    if (ctx.world?.isIndoors && ctx.world.isIndoors(p.position.x, p.position.z) === 'hospital') {
      if (r.case?.phase !== 'In surgery') visit.admit(r, reason, true);
      return;
    }
    r.case = {};
    phase(r.case, 'Awaiting ambulance', 3 * H);
    const D = ctx.phones?.dispatch?.();
    const job = D?.jobs?.find(j => j.service === 'ambulance' && j.at && !j.patient && !j.resolved &&
      Math.hypot(j.at.x - p.position.x, j.at.z - p.position.z) < 10) ||
      D?.request?.({ service: 'ambulance', reason, at: { x: p.position.x, z: p.position.z }, caller: 'player', severity: 2 });
    r.case.job = job?.id;
    if (!job) { r.case = null; notify('No ambulance available. Head to St Agnes.'); }
    else notify('Serious injury. Stay put for help or go to St Agnes.');
  }
  function handover(c) {
    phase(c, 'Waiting for triage', 120);
    p.teleport(site.entrance.x, site.entrance.z);
    if (ctx.world?.isIndoors) visit.admit(get(p), 'Ambulance admission', true);
    else notify('St Agnes · Emergency admission. Wait at reception to speed up treatment.');
  }
  ctx.bus.on('player:exitVehicle', () => {
    const r = get(p);
    if (r.case?.phase === 'In the ambulance') {
      const job=ctx.phones?.dispatch?.()?.jobs?.find(j=>j.id===r.case.job);
      if (job?.patient==='player') { job.patient=null; delete job.patientName; }
      r.case = null; notify('You left the ambulance before reaching St Agnes.');
    }
  });
  ctx.bus.on('phones:dispatch', e => {
    if (e.service !== 'ambulance') return;
    const job = ctx.phones?.dispatch?.()?.jobs?.find(j => j.id === e.id);
    if (e.stage === 'handover' && job?.patient && job.patient !== 'player') {
      const n = ctx.npcs.get(job.patient);
      if (n?.life?.collapsed && !n.life.dead) ctx.lives.treat(n);
    }
    const r = get(p), c = r.case;
    if (!c || c.job !== e.id || r.dead) return;
    if (c.phase === 'In the ambulance' && e.stage === 'handover') return handover(c);
    if (c.phase !== 'Awaiting ambulance' || e.stage !== 'onscene' || !job?.v) return;
    if (Math.hypot(p.position.x - job.at.x, p.position.z - job.at.z) > 18 || p.riding || p.carrying) {
      r.case = null; notify('The ambulance couldn’t collect you. Visit St Agnes.'); return;
    }
    if (p.driving) p.exitVehicle({ instant: true });
    if (p.enterVehicle(job.v, { ambulance: true })) {
      job.patient = 'player'; job.patientName = p.name || 'the patient';
      phase(c, 'In the ambulance', 3 * H);
      notify('The ambulance is taking you to St Agnes.');
    }
  });
  function update(r) {
    const c = r.case;
    if (!c || ctx.time.paused || r.dead || p.state === 'down') return;
    if (c.phase === 'In the ambulance') {
      if (p.riding?.kind !== 'ambulance') {
        r.case=null;
        emergency(r,'Interrupted ambulance transfer');
      }
      return;
    }
    if (c.phase === 'Awaiting ambulance') {
      if (ctx.world?.isIndoors ? ctx.world.isIndoors(p.position.x,p.position.z)==='hospital' : nearby()) {
        if (ctx.world?.isIndoors) visit.admit(r, r.reason || 'Emergency admission', true);
        else phase(c, 'Waiting for triage', 120);
      }
      else if (now() >= c.until) { r.case = null; notify('The ambulance hasn’t reached you. Visit St Agnes.'); }
      return;
    }
    if (ctx.world?.isIndoors) {
      // Keep the point reached by older saves, including treatments already in progress.
      if (!c.station) {
        c.station = c.phase === 'Waiting for triage' ? 'triage' : c.phase === 'Checking out' ? 'reception' : 'ward';
        c.reason ||= r.reason || 'Returning patient';
        if (c.phase === 'Waiting for surgery') c.assessment = 'Surgical review';
      }
      return visit.update(r);
    }
    if (!nearby()) { r.case = null; notify('You left St Agnes before discharge.'); return; }
    if (now() < c.until || now() < c.retry) return;
    const dr = doctor(), rn = nurse();
    if ((!dr && !rn) || (['Waiting for surgery', 'In surgery'].includes(c.phase) && (!dr || !rn))) {
      c.retry = now() + 600;
      if (!c.warned) notify('Short of staff. You can wait for the next shift or leave.');
      c.warned = true;
      return;
    }
    if (c.phase === 'Waiting for triage') {
      c.triageBy = (rn || dr).id;
      phase(c, r.injury > 0.5 ? 'Waiting for surgery' : 'Being examined', 600);
    } else if (c.phase === 'Waiting for surgery') {
      if(theatre()){c.retry=now()+300;return;}
      c.surgeon = dr.id; c.nurse=rn.id; phase(c, 'In surgery', H);
    } else if (c.phase === 'In surgery' || c.phase === 'Being examined') {
      r.injury *= 0.25; r.ill = null;
      r.health = Math.min(100, r.health + 20 + quality() * 18);
      phase(c, r.health < 65 || c.surgeon ? 'Recovering on the ward' : 'Checking out', c.surgeon ? 2 * H : 300);
    } else if (c.phase === 'Recovering on the ward') {
      r.health = Math.min(100, r.health + 20); r.water = 85;
      phase(c, 'Checking out', 180);
    } else {
      r.case = null; notify('Discharged from St Agnes. Take it easy today.');
      ctx.bus.emit('wellbeing:discharged', { patient: 'player' }); return;
    }
    notify((dr || rn).first + ' · ' + c.phase);
  }
  return { clinic, medicine, update, emergency, ward, theatre };
}
