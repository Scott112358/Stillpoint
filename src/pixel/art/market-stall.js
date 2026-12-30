import { seal } from './market-label.js';
import { Pix, text, textW, fitText, K } from './buildings-kit.js';
import { displayGoods, dressing } from './market-stock.js';
import { unitPrice } from '../../town/market-premises.js';
import { BUSINESSES } from '../../town/market-goods.js';

const ink='#36242b', oak='#945639',gold='#ebb967',parchment='#fff0c5';
const mix=(a,b,x)=>'#'+[1,3,5].map(k=>Math.round(parseInt(a.slice(k,k+2),16)*(1-x)+
  parseInt(b.slice(k,k+2),16)*x).toString(16).padStart(2,'0')).join('');
const centred=(p,word,x,y,c)=>text(p,x-Math.floor(textW(word)/2),y,word,c);
const clean=name=>String(name||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/’/g,"'").trim();

export const styles={stripe:'Deck stripes',check:'Gingham',scallop:'Scalloped',plain:'Plain canvas'};
export const pitchNumber=id=>id>=15?'U'+(id-14):String(id+1).padStart(2,'0');

// The two framed wall illustrations advertise the trade. They have no
// price tickets, sit above ground level and survive a sold-out morning.
export function shopWall(view){
  const p=new Pix(164,27),r=(...args)=>p.rect(...args);
  const col=/^#[0-9a-f]{6}$/i.test(view.colour)?view.colour:'#356965';
  const shadow=mix(col,ink,.65);
  r(0,1,164,25,ink);r(1,2,162,23,col);r(2,3,160,1,gold);r(2,23,160,1,gold);
  r(28,0,108,27,ink);r(29,1,106,25,gold);r(30,2,104,23,shadow);
  const lines=fitText(clean(view.name),98).lines;
  lines.forEach((word,i)=>centred(p,word,82,(lines.length===1?6:4)+6*i,parchment));
  centred(p,'MARKET ARCADE  /  '+pitchNumber(view.id),82,18,gold);
  seal(p,32,15,view.brand);
  for(const [j,x] of [13,150].entries()){
    r(x-11,3,23,21,ink);r(x-10,4,21,19,gold);r(x-9,5,19,17,parchment);
    const sku=BUSINESSES[view.trade]?.products[j]?.id;
    if(sku)displayGoods({rect:(u,v,w,h,c)=>{if(v<43)r(x-30+u,v-23,w,h,c);}},view.trade,[sku]);
  }
  return {w:p.w,h:p.h,ax:82,ay:28,canvas:p.toCanvas(),pixels:new Uint8ClampedArray(p.d.buffer)};
}

// Registered to the 12 m arcade shopfront, leaving the door, lintel and
// pilasters intact. The owner’s sign travels with the stock.
export function arcadeArt(view){
  const p=new Pix(182,Math.round(3.9*K));
  const r=(...args)=>p.rect(...args);
  const col=view.empty?'#765c50':/^#[0-9a-f]{6}$/i.test(view.colour)?view.colour:'#356965';
  const shadow=mix(col,ink,.57),glass='#273945';
  r(0,0,182,14,ink);r(1,1,180,12,gold);r(2,2,178,10,shadow);
  const name=view.empty?'Market Arcade  /  Unit '+(view.id-14):view.name;
  centred(p,clean(name),91,4,parchment);
  for(const x of [0,102]){
    r(x,13,80,25,ink);r(x+1,14,78,22,glass);
    for(let i=1;i<19;i++){
      r(x+4*i,14,1,22,'#334852');
      if(i%4===2)r(x+4*i,14,2,9,'#405564');
    }
    for(let i=0;i<10;i++){
      const c=i%2&&view.style!=='plain'?parchment:col;
      r(x+i*8,12,8,4,c);
      if(view.style==='scallop')r(x+i*8+1,16,6,1,c);
      if(view.style==='check')r(x+i*8,14,4,2,shadow);
    }
    r(x,36,80,1,gold);
  }
  if(view.products.length)displayGoods({rect:(x,y,w,h,c)=>r(x+10,y-12,w,h,c)},view.trade,view.products);
  else centred(p,view.empty?'FOR SALE':'MARKET ARCADE',40,24,gold);
  const status=view.empty?'£'+unitPrice:!view.open?'CLOSED':view.away?'BACK SOON':view.products.length?'OPEN':'SOLD OUT';
  r(114,19,56,15,ink);r(115,20,54,13,gold);r(116,21,52,11,shadow);
  centred(p,status,142,24,parchment);
  seal(p,66,22,view.brand);
  return {w:p.w,h:p.h,ax:91,ay:p.h,canvas:p.toCanvas(),pixels:new Uint8ClampedArray(p.d.buffer)};
}

// Same 3.6 m counter as the collision model, including when the lease changes.
// One transparent space beneath the canopy keeps the trader in view.
export function stallArt(view) {
  const {name,colour,style,empty,open,id,type,products,trade}=view;
  const p=new Pix(60,61),r=(...a)=>p.rect(...a);
  const col=empty?'#917c6a':/^#[0-9a-f]{6}$/i.test(colour)?colour:'#356965';
  const shadow=mix(col,ink,.43),sun=mix(col,parchment,.18),cream=empty?'#cfbca4':'#ffeac7';
  for(const x of [1,55]){
    r(x,9,4,50,ink);r(x+1,9,2,48,oak);r(x+1,11,1,35,gold);
    r(x,23,4,2,shadow);
  }
  r(0,6,60,13,ink);
  for(let x=1;x<59;x++){
    const stripe=(x/5|0)%2,scalloped=style==='scallop';
    const base=style==='plain'||scalloped?col:stripe?cream:col;
    const h=scalloped?2+Math.round(1.7*Math.sin((x%8)*Math.PI/8)):1;
    r(x,7,1,12+h,ink);
    r(x,7,1,10+h,base);r(x,17+h,1,1,gold);
    if(stripe&&(scalloped||style==='plain'))r(x,8,1,8,sun);
    if(style==='check')for(const y of [8,14])r(x,y,1,3,stripe?mix(col,cream,.6):shadow);
  }
  const lines=fitText(clean(empty?(type==='shop'?'FOR SALE':type==='casual'?'DAY PITCH':'TO LET'):name),51).lines;
  const height=lines.length===2?16:10;
  r(2,0,56,height,ink);r(3,1,54,height-2,gold);r(4,2,52,height-4,mix(col,ink,.76));
  lines.forEach((word,i)=>centred(p,word,30,3+6*i,parchment));
  r(0,31,60,30,ink);r(2,32,56,16,'#ae7450');r(2,33,56,2,'#d7a56f');
  for(let i=0;i<4;i++)r(2+i*14,49,13,10,i%2?shadow:mix(col,ink,.25));
  r(1,46,58,2,gold);r(3,59,54,1,oak);
  r(2,49,12,9,ink);r(3,50,10,7,'#ffd489');centred(p,pitchNumber(id),8,51,ink);
  let status='OPEN';
  if(empty){
    r(4,43,52,2,oak);r(16,24,28,21,ink);r(17,25,26,18,parchment);
    r(21,28,18,2,'#ad5237');r(21,33,14,1,oak);r(21,36,18,1,oak);r(21,39,9,1,oak);
    r(29,25,2,2,shadow);status=type==='shop'?'£'+unitPrice:'APPLY';
  }else if(!open){
    for(let i=0;i<6;i++){
      r(4,21+i*4,52,4,ink);r(4,21+i*4,52,3,i%2?shadow:mix(col,ink,.3));
      r(4,21+i*4,52,1,sun);
    }
    r(26,37,8,6,ink);r(27,38,6,4,gold);r(29,39,2,3,ink);
    status='CLOSED';
  }else{
    dressing(p,trade);
    if(!products.length){
      status=id===5?'NO BREAD':'SOLD OUT';
      r(4,44,52,1,oak);r(23,32,13,10,ink);r(24,33,11,8,cream);r(26,35,7,2,shadow);
    }else {
      displayGoods(p,trade,products);
      seal(p,47,36,view.brand);
    }
    if(view.away)status='BACK SOON';
  }
  const sign=empty?'#714030':open&&!view.away&&products.length?'#204f44':'#60313b';
  r(16,49,41,9,ink);r(17,50,39,7,sign);centred(p,status,36,51,parchment);
  return {w:p.w,h:p.h,ax:30,ay:60,canvas:p.toCanvas(),pixels:new Uint8ClampedArray(p.d.buffer)};
}
