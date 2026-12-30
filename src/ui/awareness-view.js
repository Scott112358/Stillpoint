const money=x=>'£'+x.toFixed(2);
const clock=h=>[Math.floor(h)%24,Math.floor(h*60)%60].map(v=>String(v).padStart(2,'0')).join(':');
const label=s=>s[0].toUpperCase()+s.slice(1);
const need={hunger:'Hunger',energy:'Energy',social:'Social',stress:'Stress'};
export const progress=status=>({blocked:'Waiting to retry',collected:'Ready to hand over'})[status]||label(status);

// Read-only. The same snapshot informs local actions and the resident's
// prompt. Reviewing it cannot trigger a decision or advance a promise.
export function awarenessPanel(ctx,n,add){
  const s=ctx.awareness?.snapshot?.(n);
  if(!s)return;
  const note=(text,parent)=>add('div',text,'ob-sub',parent);
  const details=(id,text)=>{
    const d=add('details','');
    d.dataset.disclosure='here-'+n.id+'-'+id;
    add('summary',text+'  ›','ob-link',d);
    return d;
  };
  add('h3','Here and now');
  const box=add('div','','ob-path-now');
  add('div',label(s.place)+'  ·  '+money(s.cash),'ob-path-title',box);
  if(s.now)note('Scheduled  ·  '+s.now.act+(s.now.place?' at '+s.now.place:''),box);
  if(s.next)note(clock(s.next.start)+'  ·  '+s.next.act+(s.next.place?' at '+s.next.place:''),box);
  const held=s.carrying.map(i=>i.qty+' × '+i.name+(i.reserved?' ('+i.reserved+' promised)':''));
  add('p',held.join(', ')||'No goods to carry','',box);
  note(Object.entries(s.needs).map(([k,v])=>need[k]+' '+Math.round(v*100)+'%').join('  ·  '),box);
  for(const a of s.agreements){
    const item=add('div','','ob-path-now');
    add('div',progress(a.status)+'  ·  '+a.parties,'ob-path-title',item);
    add('p',a.summary,'',item);
    if(a.reason)note(a.reason,item);
    if(a.spent)note(money(a.spent)+' paid',item);
    const left=Math.max(0,Math.ceil((a.deadline-ctx.time.worldSeconds)/60));
    if(Number.isFinite(left))note('Time left  ·  '+Math.floor(left/60)+'h '+left%60+'m',item);
  }
  const around=details('seen','In sight  ·  '+(s.people.length+s.nearby.length));
  for(const p of s.people)note(p.name+'  ·  '+p.metres+' m',around);
  for(const p of s.nearby){
    add('p',p.name+'  ·  '+p.actions.join(' / '),'',around);
    if(p.offers.length)note(p.offers.map(o=>o.name+' '+money(o.price)).join(', '),around);
  }
  if(s.recent.length){
    const recent=details('recent','Recent outcomes');
    for(const e of s.recent){
      const item=add('div','','ob-line',recent);
      add('time',label(e.status)+'  ·  '+clock(e.at/3600),'',item);
      add('div',e.text,'',item);
    }
  }
}
