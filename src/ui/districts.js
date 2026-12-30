import { esc } from './phone-kit.js';

const count=(x,label)=>x+' '+label+(x===1?'':'s');
const delta=g=>(g>0?'+':'')+g.toFixed(1)+'%';

function appeal(c,note,observer){
  if(!c)return '';
  const relief=c.stage==='relief';
  const status=relief?'Bank rent relief until 09:00 on day '+c.until:
    c.stage==='petition'?'Collecting signatures until noon on day '+c.close:c.voting?'Voting until 09:00 on day '+c.voting:'Awaiting a vote by day '+c.close;
  return '<div class="ec-proposal"><b>'+esc(c.name+' · '+status)+'</b>'+
    note(c.organiser+' proposed 15% off bank rents here for seven days. Private rents and deposits are unchanged.')+
    note(c.signers.length+' signed · '+c.needed+' needed. '+c.signers.join(', '))+
    (observer&&c.modelSigners!=null?note(c.modelSigners+' model · '+(c.signers.length-c.modelSigners-Number(c.signed))+' local'+(c.signed?' · 1 player':'')):'')+
    (c.stage==='petition'&&!c.signed?(observer?note('Sign from the council page on your phone.'):
      '<button data-sign-area="'+esc(c.id)+'" type="button">Add my name</button>'):'')+'</div>';
}

export function areaPage(areas,{line,note,money},observer,records=[]){
  if(!areas?.length)return note('Waiting for the first housing survey.');
  const active=areas.find(d=>d.campaign);
  const header=appeal(active?.campaign,note,observer)+
    note('Values track local demand. Changes compare the same home with its value up to 28 days ago.');
  return header+areas.map(d=>{
    const base=d.trend[0],range=Math.max(.025,...d.trend.map(x=>Math.abs(x-base)));
    const path=d.trend.map((p,i)=>[i*100/Math.max(1,d.trend.length-1),18-16*(p-base)/range].join(',')).join(' ');
    const label=d.growth?delta(d.growth):d.trend.length>1?'Steady':'First survey';
    const summary='<summary><span class="ec-place">'+esc(d.name)+'</span> <b>'+esc(label)+'</b>'+
      '<span class="ec-area-description">'+esc(d.identity)+'</span></summary>';
    const marker=d.changing?'<div class="ec-warning">Watch for displacement</div>'+
      note('Prices have risen at least 5%. A household arrived with above-median savings while existing renters face deposit or rent pressure.'):'';
    const trend=d.trend.length>1?'<div class="ec-trend"><svg viewBox="0 0 100 36" preserveAspectRatio="none" aria-hidden="true">'+
      '<path d="M0 18H100" stroke="#ffffff55" stroke-dasharray="2 2"/><polyline points="'+esc(path)+'"/></svg>'+
      '<span>Since day '+esc(d.since)+'</span></div>':'';
    const vote=records.find(m=>m.route==='affordable'&&m.area===d.id);
    const measure=vote?'<div class="ec-proposal">'+line('Rent petition · day '+vote.day,vote.result)+
      note(vote.reason)+note(vote.outcome||vote.detail)+'</div>':'';
    const counts=count(d.residents.length,'resident')+' · '+count(d.homes.length,'home')+' · '+d.vacant+' empty';
    const scarcity=d.renters?note(d.short+' of '+d.renters+' adult tenants have less than the typical deposit'+
      (d.young?' ('+d.youngShort+' of '+d.young+' under 30)':'')+'.'):'';
    const activity=d.interests.filter(v=>v.interested||v.outings||v.businesses).slice(0,3)
      .map(v=>line(v.label,count(v.interested,'resident'))+
        note([v.interested&&d.residents.length?Math.round(100*v.interested/d.residents.length)+'% here, '+Math.round(100*v.share)+'% village-wide':'',
          v.businesses?count(v.businesses,'local business'):'',v.outings?count(v.outings,'outing'):''].filter(Boolean).join(' · '))).join('');
    const see=observer?'<button data-property="'+esc(d.homes[0])+'" type="button">View street</button>':'';
    return '<details data-record="place-'+esc(d.id)+'">'+summary+marker+note(counts)+trend+
      line('Typical home',money(d.value))+line('Typical deposit',money(d.deposit))+
      line('Daily bank rent',money(d.bank))+line('Daily private rent',money(d.private))+
      note('Rent shown for one adult. Home values and deposits are local medians.')+scarcity+measure+
      note('Past fortnight · '+count(d.incoming,'arrival')+' · '+count(d.leaving,'move')+' away for a lower share of rent.')+
      '<div class="ec-kicker">Local life</div>'+activity+
      note('Past week · '+count(d.help,'act')+' of support · '+count(d.gatherings,'gathering')+' · '+count(d.incidents,'incident report'))+
      note(d.previous&&'On day '+d.previous.day+' this area was known for '+d.previous.identity.toLowerCase()+'.')+
      see+(observer&&d.frontage?'<button type="button" data-streets="'+esc(d.id)+'">Street life  ›</button>':'')+'</details>';
  }).join('');
}
