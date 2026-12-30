import { parcels, wooded } from '../core/woodland.js';
import { uses } from '../town/land-use.js';
import { label } from '../rural/orders.js';
import { esc } from './phone-kit.js';

const byId=new Map(parcels.map(p=>[p.id,p]));
const heading=t=>'<div class="ec-kicker">'+esc(t)+'</div>';
const card=(id,title,body)=>'<details data-record="'+esc(id)+'"><summary>'+esc(title)+'</summary>'+body+'</details>';
const origin=s=>s==='ai'?'AI':s==='player'?'Player':'Local';
export function landPage(L,{line,note,money}){
  if(!L?.s)return note('The woodland register is unavailable.');
  const {s,U,T}=L,R=T.rural;
  const lots=parcels.map(p=>L.get(p.id)).filter(Boolean);
  const work=lots.filter(a=>a.stage==='building'),open=lots.filter(a=>a.stage==='open');
  const protectedLots=lots.filter(a=>a.use==='reserve');
  const available=lots.filter(a=>a.use==='woodland'&&a.stage==='wild'&&s.pending?.id!==a.id);
  const mature=lots.reduce((sum,a)=>sum+(wooded(a)?byId.get(a.id).trees.length-Object.keys(a.cuts||{}).length:0),0);
  const controls=id=>'<div class="ec-actions"><button data-wood="'+esc(id)+'">Mark gate on map</button></div>';
  const cost=a=>line('Land payment',a.price?money(a.price)+' to council':'No sale')+
    line('Initial site funding',money(a.capital||0));
  function progress(a){
    const parts=Object.entries(a.materials||{}),loads=R.s.loads.filter(x=>x.to===a.id&&!x.done&&!x.failed);
    const marks=parts.map(([k,v])=>line(label(k),R.stock(a.id,k)+' / '+v+' delivered')).join('');
    return '<div class="ec-course">'+line('Paid shifts',a.work+' / '+a.shifts)+
      '<progress aria-label="Paid shifts" value="'+Number(a.work)+'" max="'+Number(a.shifts)+'"></progress></div>'+
      marks+loads.map(x=>note(x.qty+' × '+label(x.item)+' from '+R.name(x.from)+(x.arrived?' · At gate':x.van?' · On the road':' · Awaiting collection'))).join('');
  }
  function entry(a){
    const p=byId.get(a.id),active=a.stage==='building';
    const task=a.shift||R.s.tasks[a.id];
    const visitors=L.occupants(a.id).map(n=>n.name);
    const cuts=Object.values(a.cuts||{}),saplings=cuts.filter(c=>c.planted!=null).length;
    return card(p.id,p.name+' · '+uses[a.use],
      line('Owner',U.name(L.owner(a)))+cost(a)+
      (active?progress(a):line('Opened','Day '+a.day))+
      (visitors.length?line('On site',visitors.join(', ')):task?note((task.act||task.label)+' · '+U.name(task.id)):'')+
      (a.use==='forestry'?line('Mature trees',p.trees.length-cuts.length)+line('Saplings',saplings)+
        line('Awaiting replanting',cuts.length-saplings):'')+note(a.output)+controls(a.id));
  }
  const m=s.pending;
  const decisions=s.history.filter(r=>r.votes);
  return note('North, east and west woodland trails · All public paths stay open. Press E at a gate to check the register.')+
    line('Total plots',lots.length)+line('Available for proposals',available.length)+line('Mature woodland trees',mature)+
    line('Under construction',work.length)+line('Completed',open.length)+line('Protected woods',protectedLots.length)+
    heading('Applications')+(m?'<div class="ec-proposal">'+line(byId.get(m.id).name,uses[m.use])+
      line('Applicant',U.name(m.by))+line('Proposed owner',U.name(m.owner))+cost(m)+
      note('Submitted on day '+m.day+' · Awaiting council decision by day '+L.deadline(m))+controls(m.id)+'</div>':note('No application awaiting a decision.'))+
    work.map(entry).join('')+
    heading('Council votes')+(decisions.map(r=>card('vote-'+r.id+'-'+r.day,
      'Day '+r.day+' · '+r.text,r.votes.map(v=>line(U.name(v.id),[v.pick==='yes'?'Yes':'No',v.reason,origin(v.source)].filter(Boolean).join(' · '))).join(''))).join('')||
      note('No recorded votes yet.'))+
    (open.length?heading('Completed sites')+open.map(entry).join(''):'')+
    card('reserves','Nature reserves · '+protectedLots.length,protectedLots.map(a=>line(byId.get(a.id).name,
      byId.get(a.id).protected?'Permanent sanctuary':'Council reserve')).join(''))+
    card('recent','Recent activity',s.history.slice(0,12).map(r=>note('Day '+r.day+' · '+r.text)).join('')||note('No recent changes.'));
}

export function markWood(ctx,id){
  const p=byId.get(id);
  if(!p||!ctx.ui?.setWaypoint)return false;
  ctx.ui.setWaypoint({...p.gate,id,name:p.name});
  return true;
}
