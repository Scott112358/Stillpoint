import { villageHTML } from '../core/village-name.js';
import { esc, face } from './phone-kit.js';
import { glyph, harbour } from './exchange-art.js';
import { money, tabs, openProduct, markShop } from './exchange-apps.js';

const labels = {app:'App',art:'Print',book:'E-book',paper:'Newspaper'};
const period = p => p.period===1?'daily':p.period===7?'weekly':p.period?'every '+p.period+' days':'once';
const btn = (action,label,id='',primary=false) =>
  `<button class="cta${primary?' primary':''}" data-ex="${action}" data-id="${esc(id)}">${esc(label)}</button>`;
const lookup = (rows,id) => rows.find(row=>String(row.id)===id);
const icon = kind => `<span class="icon ${esc(kind)}">${glyph(kind)}</span>`;
function row(action,id,mark,title,detail,amount='',unit='') {
  return `<button class="row" data-ex="${action}" data-id="${esc(id)}">${mark}
    <span class="txt"><b>${esc(title)}</b><small>${esc(detail)}</small></span>
    <span class="amt">${esc(amount || '›')}<small>${esc(unit)}</small></span></button>`;
}
function productRow(data,p) {
  const author = lookup(data.firms,String(p.firm))?.name;
  return row('product',p.id,icon(p.kind),p.title,[labels[p.kind],author].filter(Boolean).join(' · '),
    p.owned?'Owned':money(p.price),p.owned?p.renew?'renews':'':period(p));
}
function firmRow(ctx,f) {
  const owner=ctx.npcs?.get?.(f.owner);
  return row('firm',f.id,owner?face(owner,33):icon('exchange'),f.name,'Run by '+(owner?.name || f.founder),
    f.service?money(f.price):'',f.service?'base fee':'');
}
function news(items,firms=[]) {
  if(!items?.length) return '';
  return '<h5>Village trade news</h5>'+items.slice(0,4).map(n=>{
    const link=lookup(firms,String(n.firm));
    const copy=`<small>Day ${esc(n.day)}</small>${esc(n.text)}`;
    return link?`<button class="news" data-ex="firm" data-id="${esc(n.firm)}">${copy} ›</button>`:'<p class="news">'+copy+'</p>';
  }).join('');
}
function welcome(data) {
  return `<div class="print banner">${harbour()}</div><h4>Who’ll open first?</h4>
    <p>Neighbours learn trades from books and each other. With savings or a backer, they can start a business.</p>
    <p>Watch the library computers. That’s where local makers work on apps, books and art.</p>
    ${btn('firms','Explore local trades ›','',true)}${news(data.news)}`;
}
function directory(ctx,data,tab) {
  const {firms,products,catalog}=data;
  const entries=rows=>rows.map(f=>firmRow(ctx,f)).join('');
  if(tab==='mine'){
    const mine=products.filter(p=>p.owned || p.renew);
    return mine.length?'<h5>My purchases</h5>'+mine.map(p=>productRow(data,p)).join(''):
      '<h4>Your shelf is empty</h4><p>Open your purchases and manage subscriptions here.</p>'+btn('browse','Browse the Exchange');
  }
  if(tab==='firms'){
    const trades=catalog.map(c=>`<details><summary>${esc(c.label)}</summary><p>${esc(c.description)}</p></details>`).join('');
    return (firms.length?`<h5>Trading in ${villageHTML()}</h5>`+entries(firms):'<p>No businesses have opened yet. These are the trades neighbours can take up.</p>')+
      news(data.news,firms)+'<h5>Local trades</h5>'+trades;
  }
  if(!firms.length && !products.length) return welcome(data);
  const promoted=firms.filter(f=>f.adUntil && f.adUntil>data.day);
  const regular=firms.filter(f=>!promoted.includes(f));
  const services=regular.filter(f=>f.service);
  const other=regular.filter(f=>!f.service && !products.some(p=>p.firm===f.id));
  return (promoted.length?'<h5>Sponsored</h5>'+entries(promoted):'')+
    (products.length?`<h5>Made in ${villageHTML()}</h5>`+products.map(p=>productRow(data,p)).join(''):'')+
    (services.length?'<h5>Local services</h5>'+entries(services):'')+
    (other.length?'<h5>Local businesses</h5>'+entries(other):'')+news(data.news,firms);
}

function business(ctx,data,f) {
  const released=data.products.filter(p=>p.firm===f.id);
  const team=f.staffNames || f.staff.map(id=>ctx.npcs?.get?.(id)?.name || id);
  const taxi=ctx.life?.roadTrips?.taxi,booking=f.kind==='taxi'&&taxi?.pending();
  const finance=f.group==='finance';
  const count=finance?f.deals:f.sales;
  const performance=esc(count)+' '+(finance?'deal':'sale')+(count===1?'':'s');
  return `<div class="eyebrow">${esc(f.label)} · Since day ${esc(f.started)}</div>
    <h4>${esc(f.name)}</h4><p>${esc(f.description)}</p>
    <div class="panel"><b>Run by ${esc(f.founder)}</b>
    <small>${performance} · ${team.length} staff</small>
    ${!finance && f.last && count?'<small>Last sale on day '+esc(f.last)+'</small>':''}
    ${team.length?'<p>'+esc(team.join(', '))+'</p>':''}
    ${f.backing?'<h5>Backing</h5>'+esc(f.backing):''}</div>`+
    (booking?.fare?.firm===f.id?'<h5>Your booking</h5><p>'+esc(booking.driver.first)+' · '+esc(taxi.eta(booking))+' · '+esc(booking.fare.label)+'</p>'+btn('pickup','Show pickup','',true)+btn('cancelCab','Cancel taxi · no charge'):
      finance?'<p>This firm works directly with local businesses.</p>':
      f.service?'<h5>Order a service</h5>'+(f.options.map(o=>row('order',o.id,'',o.label,'Review order',money(o.price))).join('') ||
      '<p>'+esc(f.unavailable || 'No bookings available right now.')+'</p>'):
      '<h5>On sale</h5>'+(released.map(p=>productRow(data,p)).join('') || '<p>First release still to come.</p>'))+
    news(data.news?.filter(n=>n.firm===f.id));
}

function listing(ctx,data,p,fromFirm) {
  const maker=lookup(data.firms,String(p.firm));
  const action=p.kind==='art'?'View print':p.kind==='app'?'Open app':'Read';
  const access=p.owned && p.until ? (p.renew?'Renews on day '+p.until:'Access through day '+(p.until-1)):'';
  return `<div class="eyebrow">${esc(labels[p.kind])} · ${money(p.price)} ${esc(period(p))}</div>
    <h4>${esc(p.title)}</h4><p>${esc(p.description)}</p><small>${esc(access)}</small>`+
    (p.owned?btn('open',action,'',true):btn('buy',(p.period?'Subscribe · ':'Buy · ')+money(p.price),'',true))+
    (p.renew?btn('cancel','Cancel subscription'):'')+
    (maker?'<h5>Published by</h5>'+(fromFirm?esc(maker.name):firmRow(ctx,maker)):'');
}

function review(step) {
  const {price,title,action,term,until}=step;
  const cancel=action==='cancel';
  if(step.taxi)return '<div class="panel"><h5>Review taxi booking</h5><h4>'+esc(title)+'</h4><p>Pay '+money(price)+' on boarding. Walk to the marked kerb and press E to board, or F to cancel for free before boarding.</p></div>'+btn('confirm','Book taxi','',true)+btn('back','Go back');
  return `<div class="panel"><h5>${cancel?'Cancel subscription?':'Review purchase'}</h5>
    <h4>${esc(title)}</h4><p>${cancel?'Stop automatic payments. Access lasts through day '+esc(until-1)+'.':
    'Pay '+money(price)+' now.'+(term?' Renews '+esc(term)+' at '+money(price)+' until cancelled in Mine.':'')}</p></div>`+
    btn('confirm',cancel?'Yes, cancel':(term?'Subscribe · ':'Pay ')+money(price),'',true)+btn('back',cancel?'Keep subscription':'Go back');
}

export function createExchange(ctx,K) {
  let stack=[], notice;
  const current=()=>stack.at(-1);
  const scroll=()=>K.view.querySelector('.vx');
  function reset(tab='browse') { stack=[{tab}]; notice=null; }
  reset();

  function render() {
    const data=ctx.econ?.ventures?.view();
    const s=current();
    const bar=K.bar('Village Exchange',stack.length>1?'exchange-back':'home');
    if(!data){ K.view.innerHTML=bar+'<div class="ph-empty">The Exchange is offline.</div>'; return; }
    const p=lookup(data.products,s.product);
    const f=lookup(data.firms,s.firm);
    let html;
    if(s.tab) html=tabs([['browse','Discover'],['firms','Businesses'],['mine','Mine']],s.tab,'')+directory(ctx,data,s.tab);
    else if(s.action) html=review(s);
    else if(s.open && p?.owned) html='<h4>'+esc(p.title)+'</h4>'+openProduct(ctx,p,s.page,s.filter);
    else if(p) html=listing(ctx,data,p,stack.at(-2)?.firm!=null);
    else if(f) html=business(ctx,data,f);
    else html='<p>This listing is no longer available.</p>';
    const message=notice?`<div role="status" class="notice${notice.ok?'':' error'}">${esc(notice.text)}</div>`:'';
    K.view.innerHTML=bar+`<div class="vx"><div class="strip"><span>${villageHTML()} · DAY ${esc(data.day)}</span><b>${money(data.balance)}</b></div>${message}${html}</div>`;
    scroll().scrollTop=s.top || 0;
  }
  function back() {
    if(stack.length<2) return false;
    stack.pop(); notice=null; render(); return true;
  }
  function click(d) {
    if(d.go==='exchange'){ reset(); return false; }
    if(d.go==='exchange-back' || d.ex==='back') return back();
    if(!d.ex) return false;
    const v=ctx.econ.ventures, s=current();
    const {ex,id}=d;
    notice=null;
    s.top=scroll().scrollTop;
    if(['browse','mine','firms'].includes(ex)) reset(ex);
    else if(ex==='pickup'||ex==='cancelCab'){
      const roads=ctx.life?.roadTrips,j=roads?.taxi.pending();
      if(!j||j.fare.firm!==s.firm)notice={ok:false,text:'Booking no longer active.'};
      else {K.close();if(ex==='pickup')roads.taxi.mark(j);else roads.finish(j,'cancelled');return true;}
    }
    else if(ex==='firm' || ex==='product') stack.push({[ex]:id});
    else if(ex==='open') stack.push({open:true,product:s.product,page:0,filter:''});
    else if(ex==='page'){ s.page=Number(id); s.top=0; v.readMarketPage?.(s.product,s.page); }
    else if(ex==='filter'){ s.filter=id; s.top=0; }
    else if(ex==='route') { markShop(ctx,id); notice={ok:true,text:ctx.ui?.waypoint?.id===id?'Waypoint set.':'Waypoint cleared.'}; s.top=0; }
    else if(ex==='buy' || ex==='cancel'){
      const p=lookup(v.view().products,s.product);
      if(p)stack.push({action:ex,id:p.id,title:p.title,price:p.price,term:p.period?period(p):'',until:p.until});
    } else if(ex==='order'){
      const f=lookup(v.view().firms,s.firm);
      const o=f && lookup(f.options,id);
      if(o)stack.push({action:ex,id:o.id,firm:f.id,title:o.label,price:o.price,taxi:f.kind==='taxi'});
    } else if(ex==='confirm' && s.action){
      stack.pop(); current().top=0;
      const latest=v.view();
      const f=lookup(latest.firms,String(s.firm));
      const offer=s.action==='order'?f && lookup(f.options,String(s.id)):lookup(latest.products,String(s.id));
      if(s.action==='cancel') notice=v.cancel(s.id);
      else if(!offer || offer.price!==s.price || (offer.title ?? offer.label)!==s.title)
        notice={ok:false,text:'The listing changed. Please check the new details.'};
      else if(s.action==='order'){
        notice=v.order(s.firm,s.id);
        if(notice.ok && f.kind==='taxi'){
          K.close(); ctx.ui?.toast?.(notice.text,{secs:6}); return true;
        }
      } else notice=v.buy(s.id);
    }
    ctx.audio?.play('click');
    render();
    return true;
  }
  return {render,click,back,reset};
}
