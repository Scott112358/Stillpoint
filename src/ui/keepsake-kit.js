import { villageText } from '../core/village-name.js';
import { GOODS } from '../town/heirloom-goods.js';
import { itemArt } from '../pixel/art/keepsakes.js';

export const outlets={
  market:['The Keepsake Exchange','Covered Market · Antique dealer on the left, beyond the flowers','Sell'],
  get hospiceshop(){return [villageText('Merrowby Hospice Shop'),'Second-hand goods for St Brigid’s Hospice','Donate']},
  get lifeboatshop(){return ['Harbour Lifeboat Shop',villageText('Second-hand goods for the Merrowby lifeboat'),'Donate']}
};
export const pounds=n=>'£'+Number(n).toFixed(2);
export const stamp=t=>Number.isFinite(t)?'Day '+(Math.floor(t/86400)+1):'Family history';
export const recorded=e=>e.kind==='family'||e.text?.startsWith('Family history ·')?null:e.t;
export const recordText=e=>{
  const shop=outlets[e.from]||outlets[e.to];
  if(!shop||!['bought','donated','sold'].includes(e.kind))return e.text;
  return ({bought:'Bought from ',sold:'Sold to ',donated:'Donated to '})[e.kind]+shop[0]+(e.price?' · '+pounds(e.price):'');
};
export const goods=item=>GOODS[item.kind]||{name:'Uncatalogued item',category:'Other'};
export const label=item=>item.place==='home'?'At home':item.equipped?'Wearing':'Carried';
export const position=(ctx,id)=>{
  const room=ctx.world?.interiors?.[id];
  return id==='market'?room?.spots?.find(s=>s.kind==='stand'&&s.trade==='junk'):room?.till;
};
export function room(ctx) {
  const p=ctx.player?.position;
  return p && ctx.world?.isIndoors?.(p.x,p.z,p.y);
}
export function byTill(ctx,id) {
  const q=position(ctx,id), p=ctx.player?.position;
  return !!(outlets[id]&&q&&p&&room(ctx)===id&&Math.hypot(q.x-p.x,q.z-p.z)<=3);
}
export function add(parent,tag,text='',cls='') {
  const el=document.createElement(tag);
  if(cls)el.className=cls;
  el.textContent=text;
  parent.append(el);
  return el;
}
export function btn(parent,text,action,cls='') {
  const b=add(parent,'button',text,cls);
  b.type='button';
  b.onclick=()=>{if(b.isConnected&&!b.disabled)action();};
  return b;
}
export function icon(parent,item) {
  const canvas=itemArt(item.kind,goods(item).category).canvas;
  canvas.setAttribute('aria-hidden','true');
  parent.append(canvas);
}
