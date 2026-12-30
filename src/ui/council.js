// A separate page in the Community pin keeps the conversation reachable.
export function councilCard(model,e,esc,oversight=false) {
  const c=model,r=c.review;
  const heading=(a,b)=>'<div class="pg-h"><small>'+esc(a)+'</small><span class="st">'+esc(b)+'</span></div>';
  const text=t=>'<div class="pg-sub">'+esc(t)+'</div>';
  const section=html=>'<div class="pg-sec">'+html+'</div>';
  const button=(action,label,v='')=>'<button data-a="'+action+'" data-v="'+esc(v)+'">'+esc(label)+'</button>';
  const buttons=html=>'<div class="pg-acts">'+html+'</div>';
  const mayor=e?.mayor;
  let html=section(heading('Town Council',c.balance==null?'':'£'+c.balance.toLocaleString('en-GB',{maximumFractionDigits:2}))+
    text('Mayor · '+(mayor?.name||'Vacant'))+
    buttons(button('council-back','‹ Community')+(e?.candidates?.length&&e.phase!=='done'?button('manifestos','Candidates'):''))+
    (oversight?'<button class="pg-civic" data-a="oversight">Economic oversight<span>View ›</span></button>':''));
  if(r){
    const action=r.stage==='vote'?text(r.size+' residents are considering a return to the standard rule.'):
      text(r.count+' of '+r.needed+' signatures · '+(r.signed?'You signed':'Sign to request a vote'))+
      (r.signed?'':buttons(button('sign-review','Sign petition')));
    html+=section(heading(r.stage==='vote'?'Residents’ vote':'Petition','Day '+r.close+' · noon')+
      text('Reverse '+r.label+'?')+(r.tradeoff?text(r.tradeoff):'')+action);
  }
  const locked=c.next>c.day;
  html+=section(heading('Policies in force',c.active.length+(c.active.length===1?' change':' changes'))+
    (locked?text('New petitions open on day '+c.next+'.'):'')+
    (c.active.length?c.active.map(a=>'<div class="pg-rule">'+text(a.label)+
      (!r&&!locked?buttons(button('review','Challenge',a.pid)):'')+'</div>').join(''):
      text('Standard village rules apply. You can challenge a policy here once it changes.')));
  if(c.recent.length)html+=section(heading('Council minutes','')+
    c.recent.map(a=>text('Day '+a.day+' · '+a.text)).join(''));
  return html;
}
