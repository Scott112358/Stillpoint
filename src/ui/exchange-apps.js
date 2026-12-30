import { villageText } from '../core/village-name.js';
import { esc, cap } from './phone-kit.js';
import { placeInfo } from './map-info.js';
import { harbour } from './exchange-art.js';

const amounts = new Intl.NumberFormat('en-GB', {style:'currency', currency:'GBP'});
export const money = n => amounts.format(n);
export const tabs = (choices, current, action='filter') => '<div class="tabs">'+
  choices.map(([id,label])=>`<button data-ex="${action || id}" data-id="${id}" aria-pressed="${current===id}">${label}</button>`).join('')+'</div>';

function route(ctx, id, label) {
  if (!ctx.ui?.setWaypoint || !ctx.world?.doorOf?.(id)) return '';
  return `<button class="cta" data-ex="route" data-id="${esc(id)}">${ctx.ui.waypoint?.id===id?'Clear waypoint':esc(label)}</button>`;
}

export function markShop(ctx,id) {
  if (ctx.ui?.waypoint?.id===id) return ctx.ui.setWaypoint(null);
  const name = id==='library'?villageText('Merrowby Library'):ctx.econ.shops?.[id]?.title;
  const point = name && ctx.world?.doorOf?.(id);
  if (point) ctx.ui?.setWaypoint?.({...point,name,id});
}

function highStreet(ctx) {
  const origin = ctx.player?.position;
  return Object.entries(ctx.econ.shops || {}).filter(([id,s])=>s.player && !ctx.econ.ceased?.(id)).map(([id,s])=>{
    const info = placeInfo(ctx,{kind:'place',id});
    const p = ctx.world?.doorOf?.(id);
    const dist = p && origin ? Math.round(Math.hypot(origin.x-p.x,origin.z-p.z)) : null;
    return {id,name:s.title,open:info?.state==='open',status:info?.text || 'Hours unknown',hours:info?.hours,dist};
  }).sort((a,b)=>(a.dist??Infinity)-(b.dist??Infinity));
}

function shops(ctx,filter) {
  const all = highStreet(ctx), list = all.filter(s=>!filter || s.open);
  return tabs([['','Nearest'],['open','Open now']],filter)+
    (list.map(s=>`<div class="panel"><b>${esc(s.name)}</b><small>${esc(s.status)}${s.dist==null?'':' · '+s.dist+' m'}</small>
     <small>${esc(s.hours)}</small>${route(ctx,s.id,'Set waypoint')}</div>`).join('') || '<p>No shops match just now.</p>');
}

function basket(ctx,filter) {
  const goods = new Map();
  for(const shop of highStreet(ctx)) for(const item of ctx.econ.shopItems(shop.id)) {
    if (item.soldOut || !Number.isFinite(item.price)) continue;
    if (!goods.has(item.id)) goods.set(item.id,[]);
    goods.get(item.id).push({shop,price:item.price,name:item.name});
  }
  const rows = [];
  for(const options of goods.values()){
    const offers = options.filter(o=>!filter || o.shop.open).sort((a,b)=>a.price-b.price);
    if (offers.length<2) continue;
    const {price,name} = offers[0];
    rows.push({name,saving:offers.at(-1).price-price,html:`<details class="panel"><summary>${esc(name)} · from ${money(price)}<small>${esc(offers[0].shop.name)} · ${offers.length} shops</small></summary>
      ${offers.map(o=>`<p>${esc(o.shop.name)} · ${money(o.price)}<small>${esc(o.shop.status)}</small></p>${route(ctx,o.shop.id,'Set waypoint')}`).join('')}</details>`});
  }
  return tabs([['','All shops'],['open','Open now']],filter)+'<small>In stock at two or more shops. Biggest price differences first.</small>'+
    (rows.sort((a,b)=>b.saving-a.saving).map(r=>r.html).join('') || '<p>No matching prices to compare.</p>');
}

function shelves(ctx,filter) {
  const lib=ctx.library, member=lib?.loans?.status(), loan=member?.loan;
  const books=(lib?.books?.() || []).filter(b=>filter!=='in' || !b.due);
  const title=member?.valid?'Card valid through day '+(member.card.expires-1):'Visit the library for a valid card.';
  const status=loan?esc(loan.title)+' · due day '+esc(loan.due):'No book on loan';
  return `<div class="panel"><b>${status}</b><small>${title}${member?.fine?' · Fine '+money(member.fine):''}</small>
    ${route(ctx,'library',villageText('Find Merrowby Library'))}</div>`+
    tabs([['','All books'],['in','On shelf']],filter)+
    (books.sort((a,b)=>a.title.localeCompare(b.title)).map(b=>`<details><summary>${esc(b.title)}
      <small>${esc(b.author)} · ${b.due?'Due day '+esc(b.due):'On shelf'}</small></summary>
      <p>${esc(b.blurb)}</p><small>${esc(lib.catName?.(b.category))} · ${esc(b.pages)} pages</small></details>`).join('') || '<p>No books here just now.</p>');
}

function weather(ctx,filter) {
  const w=ctx.world?.weatherState;
  if(!w) return '<p>Waiting for weather readings.</p>';
  const sample=filter?w.target:w;
  const meters=[['Rain','rain'],['Mist','fog'],['Cloud','overcast'],['Wind','wind']].map(([label,key])=>{
    const level=Math.round(100*sample[key]/(key==='rain'?1.6:1));
    return `<span>${label}</span><meter min="0" max="100" value="${level}" title="${level}%">${level}%</meter>`;
  }).join('');
  const tip=sample.storm>.5?'Thunder on the coast. Stay indoors.':sample.fog>.55?'Poor visibility on the front.':sample.rain>.25?'Take an umbrella.':w.wet>.4?'Mind the puddles on the way out.':'A dry spell for a walk.';
  return tabs([['','Now'],['trend','Moving towards']],filter)+
    `<h4>${filter?esc(cap(w.kind)):esc(ctx.time.clockString())+' · '+esc(ctx.villageName)}</h4><p>${tip}</p>
    <div class="panel weather">${meters}</div><small>Bars show intensity. The trend shows the direction of the current change.</small>`;
}

// A publisher can select a tool, never supply code or markup to run.
export function openProduct(ctx,product,page,filter) {
  if (!product.owned) return '';
  if(product.kind==='art' && product.art) return '<div class="print">'+harbour(product.art)+'</div>';
  if(product.kind==='app'){
    switch(product.app) {
      case 'basket':return basket(ctx,filter);
      case 'weather':return weather(ctx,filter);
      case 'shelves':return shelves(ctx,filter);
      case 'shops':return shops(ctx,filter);
    }
    return '<p>This app is unavailable.</p>';
  }
  const pages=product.pages || [];
  if(!pages.length) return '<p>No pages available.</p>';
  const turn=(label,step)=>`<button class="cta" data-ex="page" data-id="${page+step}" ${pages[page+step]==null?'disabled':''}>${label}</button>`;
  const nav=pages.length>1?`<div class="pair">${turn('‹ Prev',-1)}<small>${page+1} of ${pages.length}</small>${turn('Next ›',1)}</div>`:'';
  return nav+'<article class="reading">'+esc(pages[page])+'</article>'+nav;
}
