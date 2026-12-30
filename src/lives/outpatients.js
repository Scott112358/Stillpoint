// A walk-in has to make it to the waiting room and stay for the wait.
// Scheduled catch-up has no walker, so it uses the same clock and plan.
function present(S,n) {
  if (S.ff) return true;
  const p=n.position;
  return n.at==='hospital' && n.inside && !n.hidden && n.settled &&
    !n.override && !n.carried && !n.driving && !n.onBus && !n.nav?.gaveUp &&
    n.spot?.tag==='waiting' && Math.hypot(p.x-n.spot.x,p.z-n.spot.z)<1.5 &&
    S.ctx.world.isIndoors(p.x,p.z,p.y)==='hospital';
}

export function attend(hospital,n,block) {
  const S=hospital.S, L=n.life, waiting=hospital.waiting;
  let c=waiting.get(n.id);
  const leave=()=>{
    waiting.delete(n.id);
    delete L.walkIn;
    S.services.dirty=true;
  };
  if (L.hospital || L.collapsed || L.dead || block?.act!=='a&e' || block.place!=='hospital' ||
      c && (c.day!==S.day() || block.s!==c.start)) {
    if (c) {
      if (!L.hospital && !L.dead && !L.collapsed) {
        hospital.stats.gaveUp++;
        S.remember(n,'I left St Agnes before they could see me.',{kind:'health',valence:-.3});
      }
      leave();
    }
    return;
  }
  if (S.ctx.time.paused || L.aandeDay===S.day()) return;
  if (!present(S,n) || !S.services.service('hospital')?.open) {
    if (c) { c.last=null; delete L.walkIn; }
    return;
  }
  const h=S.hour(), now=S.now();
  if (!c) {
    const sv=S.services.service('hospital');
    const mins=Math.max(1,Math.round((sv.waitMinutes ?? 60)*(.7+S.rng()*.6)));
    c={day:S.day(),start:block.s,mins,remaining:mins*60,last:now};
    waiting.set(n.id,c);
    S.services.dirty=true;
    // A sick day has room to stay longer if the queue is slow. Leave
    // unrelated commitments intact. If they leave early, no treatment.
    const end=Math.min(24,h+mins/60+.25);
    if (end>block.e && n.plan.every(b=>b.s>=end || b.e<=block.e ||
        b.place===n.home && ['home','sleep'].includes(b.kind))) {
      S.replan(n,block.s,end,'visit','hospital',{act:'a&e'});
    }
    S.log('a&e',n.name+' checked in at St Agnes.',{npc:n.id,wait:mins});
  }
  if (c.last!=null) c.remaining-=Math.max(0,now-c.last);
  c.last=now;
  L.walkIn=Math.ceil(c.remaining/60);
  if (c.remaining>0 && L.health>=.3) return;
  L.aandeDay=S.day();
  leave();
  hospital.treat(n,'hospital',c.mins);
  if (!L.hospital && block.e>h) {
    // A long wait can leave only minutes of the original block. Give
    // up a stroll or a pub visit to get home, not a school collection.
    const next=n.plan.find(b=>b.s>=block.e && (b.escort || b.who ||
      !['leisure','browse','stroll','pub','home','sleep'].includes(b.kind)));
    const end=Math.min(next?.s ?? 24,Math.max(block.e,h+2));
    S.replan(n,h,end,'home',n.home,{act:'sick',careReturn:true});
  }
}
