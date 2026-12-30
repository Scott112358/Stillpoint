import { villageText } from '../core/village-name.js';
// The 7 (Merrowby Circular) for the player: wave it down at any stop, get on, pick a destination on the map,
// pay £1.80, ride in real time and get off automatically at the chosen stop. The bus keeps its normal route.
import { saveJourneys, loadJourneys, busLanding } from './bus-journey.js';
import {emergencyLanding} from './bus-journey.js';
const FARE = 1.8, routeName = () => villageText('The 7 (Merrowby Circular)'), AVG = 7.2, DWELL = 9;

export function setupBusRides(ctx, life, traffic) {
  const L = ctx.layout, G = traffic.G, seq = traffic.busSeq;
  // route geometry: lanes in travel order with cumulative distance (junction boxes count ~12 m)
  const lanes = []; let total = 0;
  for (let i = 0; i < seq.length; i++) {
    const ln = G.lanes.find((l) => l.from === seq[i] && l.to === seq[(i + 1) % seq.length]); if (!ln) continue;
    lanes.push({ ln, at: total }); total += ln.len + 12;
  }
  const atOf = (ln) => lanes.find((e) => e.ln === ln)?.at;
  const stops = traffic.stops.map((s) => ({ ...s, ref: s, at: (atOf(s.lane) ?? 0) + s.front })).sort((a, b) => a.at - b.at);
  const stopById = (id) => stops.find((s) => s.id === id) || null;
  const busPos = (b) => {
    const p = b.path; if (!p) return 0;
    if (p.kind === 'lane') { const a = atOf(p); return a == null ? 0 : a + b.s + b.half; }
    const a = atOf(p.outLane); return a == null ? 0 : a - (p.len - b.s) + b.half;
  };
  const S = { waved: null, wavedAt: 0, holdT: 0, choosing: false, toldArrive: false };
  const dwellingAt = (b) => (b && b.dwellT > 0 && b.dwellStop ? b.dwellStop.id : null);
  const nearPlayer = (x, z, r) => { const p = ctx.player?.position; return p && Math.hypot(p.x - x, p.z - z) < r; };

  const rideBus = () => ctx.player?.riding?.vehicle;
  const serving = b => b?.isBus && b.active && !b.notInService && !b.finishing;
  const fleet = () => traffic.vehicles.filter(serving);
  const current = id => fleet().find(b=>dwellingAt(b)===id);
  function stepOff(h,st) {
    if(!st || h!==ctx.player?.riding || dwellingAt(h.vehicle)!==st.id)return;
    const spot=busLanding(ctx,st);
    if(!spot){
      if(h.blockedStop!==st.id)ctx.ui?.toast?.('The pavement is blocked. Waiting for a gap.');
      h.blockedStop=st.id;return;
    }
    ctx.player.exitVehicle({stop:spot});
    ctx.audio?.play('chime');
    ctx.ui?.toast?.(st.name+'. You step down onto the pavement.',{icon:'🚏',secs:3.5});
  }
  function attach(bus,from) {
    const h=ctx.player.enterVehicle(bus,{stop:from});
    if(h)h.checkArrival=()=>{
      const exit=h.blockedStop || h.to;
      if(!S.choosing && ctx.time.simDt>0 && exit && dwellingAt(bus)===exit)stepOff(h,stopById(exit));
    };
    return h;
  }
  const api = {
    save:()=>saveJourneys(ctx,traffic,api),
    load(data,credit){
      S.choosing=false; S.waved=null; api.credit=stopById(credit)?.id;
      api.duty?.reset(); loadJourneys(ctx,traffic,api,data); api.duty?.refresh();
    },
    cancelWave(reason='service'){
      const st=stopById(S.waved);S.waved=null;S.holdT=0;
      if(st&&reason!=='away'&&nearPlayer(st.x,st.z,22))ctx.ui?.toast?.(reason==='you'?'You stop waiting for the 7.':'The 7 has stopped taking passengers. Your request was cancelled.');
    },
    checkWave(){
      const st=stopById(S.waved);
      if(st&&(!nearPlayer(st.x,st.z,22)||ctx.player?.riding||ctx.player?.driving))api.cancelWave('away');
    },
    evacuate(b){
      const h=ctx.player?.riding;
      if(h?.vehicle===b){
        const spot=emergencyLanding(ctx,b);if(!spot)return;
        ctx.player.exitVehicle({stop:spot});
        if(ctx.player.riding)return;
        if(h.paid&&h.to)api.credit=h.to;
        ctx.ui?.toast?.('The 7 has stopped for an emergency.'+(api.credit?' Your ticket to '+stopById(api.credit).name+' is still valid.':''),{kind:'warn',secs:7});
      }
      api.residents?.evacuate?.(b,()=>emergencyLanding(ctx,b));
    },
    occupied:b=>rideBus()===b || !!api.residents?.occupied(b),
    canBoard:b=>serving(b)&&!!dwellingAt(b),
    restoreRide(b,r) {
      const a=stopById(r.from),d=stopById(r.to);
      const blocked=r.blockedStop && r.blockedStop===dwellingAt(b) ? r.blockedStop : null;
      if(!a || (!d && (r.to!=null || dwellingAt(b)!==a.id)))return;
      b.notInService=false;
      const h=attach(b,a);if(!h)return;
      if(d){h.paid=r.paid!==false;api.rideTo(d.id);}
      h.blockedStop=d?blocked:a.id;
    },
    get route() { return routeName(); }, fare: FARE, stops: L.BUS_STOPS, loopSeconds: total/AVG+stops.length*DWELL,
    get vehicle() { return traffic.bus; },
    get waved() { return S.waved; },
    // real seconds until the bus reaches stop id (0 if it is standing there now)
    eta(id) {
      const times=fleet().map(b=>api.busEta(b,id)).filter(Number.isFinite);
      return times.length ? Math.min(...times) : null;
    },
    busEta(b,id) {
      const st = stopById(id); if (!b || !st) return null;
      if (dwellingAt(b) === id) return 0;
      let d = st.at - busPos(b); while (d < 0) d += total; if (d < 2 && b.speed < 0.3) return 0;
      const between = stops.filter((q) => { let e = q.at - busPos(b); while (e < 0) e += total; return e > 1 && e < d - 1; }).length;
      return d / AVG + between * DWELL + Math.max(0,b.dwellT||0);
    },
    etaText(id) {
      const s = api.eta(id); if (s == null) return 'out of service. '+(api.duty?.reason||'No driver is on shift');
      const here=current(id);
      if (here) return here.agency?'here now · council relief bus':'here now';
      if (s < 7) return 'approaching the stop';
      if(s<60)return 'about '+Math.ceil(s/5)*5+'s away at 1× speed, traffic permitting';
      const m = Math.max(1, Math.round(s / 60)); return `about ${m} minute${m === 1 ? '' : 's'} away at 1× speed, traffic permitting`;
    },
    // Ask the next bus to pull in here (and wait a little for you).
    waveDown(id) {
      const st = stopById(id); if (!st) return null;
      if(!fleet().length){ctx.ui?.toast?.(routeName()+' is '+api.etaText(id)+'.');return null;}
      S.waved = id; S.wavedAt = ctx.time.realTime ?? performance.now() / 1000; S.holdT = 0;
      const text = `${routeName()} is ${api.etaText(id)}.`;
      ctx.ui?.toast?.(text, { icon: '🚌', secs: 4.5 }); ctx.audio?.play('click');
      ctx.bus.emit('life:busWaved', { stopId: id, eta: api.eta(id) });
      return { eta: api.eta(id), text };
    },
    // Board the bus standing at (or right next to) the player. Opens the destination map.
    board(b=fleet().find(v=>dwellingAt(v)&&nearPlayer(v.x,v.z,v.half+8))) {
      const p = ctx.player; if(!api.canBoard(b))return null; if (!b || !p?.enterVehicle || p.riding || p.driving) return null;
      const id = dwellingAt(b);
      const st = stopById(id); if (!st) return null;
      if (!nearPlayer(b.x, b.z, b.half + 8)) return null;
      const h = attach(b,st); if (!h) return null;
      if (S.waved === id) S.waved = null;
      pick(h, st);
      return h;
    },
    rideTo(id) {
      const h = ctx.player?.riding, st = stopById(id);
      if (!h?.vehicle?.isBus || !st || S.choosing || (!h.to && h.blockedStop)) return false;
      h.to = id; h.toName = st.name; ctx.bus.emit('life:busDestination', { stopId: id }); return true;
    },
    ringBell() {
      const b = rideBus(), h = ctx.player?.riding; if (!b?.isBus || !h?.to || S.choosing) return null;
      const next = api.nextStop(); if (!next) return null;
      api.rideTo(next.id); ctx.audio?.play('chime');
      ctx.ui?.toast?.(`Ding. Next stop: ${next.name}.`, { icon: '🔔', secs: 3 });
      return next.id;
    },
    nextStop() {
      const b = rideBus()||traffic.bus; if (!b) return null; const here = busPos(b);
      let best = null, bd = 1e9;
      for (const s of stops) { if (dwellingAt(b) === s.id) continue; let e = s.at - here; while (e < -.5) e += total; if (e >= -0.5 && e < bd && !(s.lane===b.path&&b.served?.has(s.id))) { bd = e; best = s; } }
      return best;
    },
    // Prompt actions while riding (used by the player's vehicle interactable).
    riderActions() {
      const b = rideBus(), h = ctx.player?.riding; if (!b || !h) return [];
      const at = dwellingAt(b), paused = ctx.time.simDt === 0;
      if (S.choosing) return [];
      if (at) {
        const actions=[{key:'E',label:'Get off at '+stopById(at).name,run:()=>stepOff(h,stopById(at))}];
        if (h.blockedStop===at) {
          const onward=h.to===at ? api.nextStop() : stopById(h.to);
          actions.push({key:'F',label:onward?'Continue to '+onward.name:'Choose a destination',run:()=>{
            if(ctx.player?.riding!==h || S.choosing || dwellingAt(b)!==at || h.blockedStop!==at)return;
            // Cancellation leaves no ticket. Reopen the normal fare picker
            // rather than treating the aborted boarding as a paid journey.
            if(!h.to)return pick(h,stopById(at));
            if(!onward)return;
            h.blockedStop=null;
            if(h.to!==onward.id)api.rideTo(onward.id);
            ctx.ui?.toast?.('Staying aboard until '+onward.name+'.');
          }});
        }
        return actions;
      }
      if (paused) return [{ key: 'E', label: 'Step off (the bus is frozen)', run: () => ctx.player.exitVehicle() }];
      const next = api.nextStop();
      if (h.to && next && h.to === next.id) return [{ key: 'E', label: `Check arrival · ${next.name}`, run: () => { const sec=api.busEta(b,next.id); ctx.ui?.toast?.(next.name+' is next. '+(sec>5?'About '+Math.ceil(sec/5)*5+'s at 1×, traffic permitting.':'The bus is approaching.')+' You’ll step off automatically.'); } }];
      return [{ key: 'E', label: 'Ring the bell', run: () => api.ringBell() }];
    },
    atStop: (id) => !!current(id),
  };

  async function pick(h, from) {
    S.choosing = h;
    const ui = ctx.ui; let id = null;
    const order = []; for (let i = 0; i < stops.length; i++) order.push(stops[(stops.indexOf(from) + 1 + i) % stops.length]);
    try {
      if (ui?.pickOnMap) {
        id = await ui.pickOnMap({ title: 'Where to?', subtitle: api.credit?'Ticket valid to '+stopById(api.credit).name+' · other stops £1.80':`${routeName()} · £${FARE.toFixed(2)} any stop`, current: from.id,
          points: order.map((s) => ({ id: s.id, label: s.name, x: s.x, z: s.z, icon: '🚏' })) });
      } else if (ui?.showChoice) {
        id = await ui.showChoice({ title: 'Where to?', text: `${routeName()}. £${FARE.toFixed(2)}, any stop.`, cancelable: true,
          options: order.filter((s) => s.id !== from.id).map((s) => ({ label: s.name, value: s.id, hint: ride(from, s) })).concat([{ label: 'Never mind', value: null }]) });
      } else id = order[0]?.id;
    } catch (e) { console.warn('[life] bus destination', e); id = null; }
    if(S.choosing!==h)return;
    S.choosing = false;
    if (ctx.player?.riding !== h) return;
    if (!id || !stopById(id) || id === from.id) { if (dwellingAt(h.vehicle)===from.id) stepOff(h,from); else api.ringBell(); return; }
    h.blockedStop=null;
    const st = stopById(id); api.rideTo(id);
    const transfer=api.credit===id;
    const paid = transfer || (ctx.econ?.pay
      ? ctx.econ.pay('player','council',FARE,'bus fares') === FARE
      : !!ctx.player?.spend?.(FARE));
    h.paid=paid;
    if(transfer){api.credit=null;ctx.ui?.toast?.('Your existing ticket covers the ride to '+st.name+'.');}
    else if (paid) { ctx.audio?.play('coin'); ctx.ui?.toast?.(ctx.time.paused ? `You leave £${FARE.toFixed(2)} by the frozen driver's ticket machine. ${st.name}, ${ride(from, st)}.` : `£${FARE.toFixed(2)} to ${st.name}. ${cap(ride(from, st))}. Sit back.`, { icon: '🎫', secs: 4.5 }); }
    else ctx.ui?.toast?.(`You are short of the fare. The driver waves you on anyway. "Next time, love."`, { icon: '🎫', secs: 4.5 });
    ctx.bus.emit('life:busBoarded', { from: from.id, to: id, paid });
  }
  const cap = (t) => t.charAt(0).toUpperCase() + t.slice(1);
  function ride(a, b) { let d = b.at - a.at; while (d <= 0) d += total; const n = stops.filter((q) => { let e = q.at - a.at; while (e <= 0) e += total; return e < d - 1; }).length; const m = Math.max(1, Math.round((d / AVG + n * DWELL) / 60)); return `about ${m} minute${m === 1 ? '' : 's'} at 1× speed`; }

  // Hold the bus at a stop while the player is boarding / choosing, or briefly for a player who waved it down.
  traffic.busHold = (b, stop) => {
    if (!b.isBus || !stop) return false;
    if (b.driverEmergency) return true;
    if (S.choosing && rideBus()===b) return true;
    const h = ctx.player?.riding; if (h && h.vehicle === b && (!h.to || h.blockedStop===stop.id)) return true;
    if (serving(b) && S.waved === stop.id && !ctx.player?.riding) {
      S.holdT += 0.25;
      if (S.holdT < 25 && nearPlayer(stop.x, stop.z, 22)) return true;
      S.waved = null;
    }
    return false;
  };
  ctx.bus.on('life:busArrived', (e) => {
    const h = ctx.player?.riding;
    if (!h && serving(e.bus) && S.waved === e.stopId && nearPlayer(e.bus.x, e.bus.z, 40)) ctx.ui?.toast?.(`${routeName()} pulls in. Hop on.`, { icon: '🚌', secs: 3 });
  });

  // stop interactables
  for (const s of stops) {
    ctx.interact.register({
      id: `life_busstop_${s.id}`, kind: 'busstop', radius: 3.6, height: 2.6, priority: 1,
      getPosition: (o) => o.set(s.x, L.KERB_H, s.z),
      actions: () => {
        const p = ctx.player; if (!p || p.riding || p.driving || p.carrying) return [];
        const here=current(s.id);
        if (here) return [{ key: 'E', label: here.agency?'Get on the relief bus':'Get on the bus', run: () => { api.board(here); } }];
        if (!fleet().length) return [{key:'E',label:'No bus in service',run:()=>api.waveDown(s.id)}];
        if (ctx.time.paused) return [{ key: 'E', label: 'Read the timetable', run: () => ctx.ui?.toast?.(`${routeName()} is ${api.etaText(s.id)}. In here it stays that far away for as long as you like.`, { icon: '🚌', secs: 5 }) }];
        if (S.waved === s.id) return [
          {key:'E',label:'Check when it is due',run:()=>ctx.ui?.toast?.(routeName()+' is '+api.etaText(s.id)+'.',{icon:'🚌',secs:3.5})},
          {key:'F',label:'Cancel bus request',run:()=>api.cancelWave('you')},
        ];
        return [{ key: 'E', label: 'Wave the bus down', run: () => { api.waveDown(s.id); } }];
      },
    });
  }
  return api;
}
