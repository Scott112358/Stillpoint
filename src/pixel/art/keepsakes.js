import { Pix, text, textW } from './buildings-kit.js';
import { GOODS } from '../../town/heirloom-goods.js';

const ink='#382a30', gilt='#e5ac49', light='#fff0bd', oak='#a66540', blue='#56969c';
const colours=['#b85741','#287268','#3b6f8f','#bd8130','#935470','#6e803c'];
const sprite=p=>({canvas:p.toCanvas(),w:p.w,h:p.h,ax:p.w/2,ay:p.h-1});

// The same little woodcuts appear on the shelves and the individual stock cards.
export function itemArt(kind,category) {
  const p=new Pix(18,18), r=(...a)=>p.rect(...a);
  const col=colours[Array.from(kind).reduce((s,c)=>s+c.charCodeAt(0),0)%colours.length];
  const frame=(x,y,w,h,c)=>{r(x,y,w,h,ink);r(x+1,y+1,w-2,h-2,c);};
  const id=kind.toLowerCase();
  if(id==='vacuum'||id==='upright'){
    frame(1,9,10,7,'#b74442');r(2,13,8,2,ink);r(4,10,2,1,light);
    r(4,6,2,3,ink);r(5,4,2,3,ink);r(6,3,7,2,ink);r(12,4,2,9,ink);r(13,6,1,7,blue);
    frame(10,12,7,4,blue);r(3,15,2,2,ink);r(7,15,2,2,ink);
  }else if(/washer|tub/.test(id)){
    frame(2,1,14,16,'#e5ded2');r(3,5,12,1,ink);r(4,3,3,1,ink);r(11,3,2,1,col);
    frame(5,8,8,6,blue);r(6,7,6,1,ink);r(6,14,6,1,ink);r(7,9,2,1,light);
  }else if(/brush|sweeper/.test(id)){
    frame(1,11,11,5,blue);r(4,2,2,9,ink);r(5,2,1,8,oak);
    frame(10,6,5,7,oak);r(11,12,3,3,gilt);r(11,4,2,2,ink);
    r(12,2,2,3,ink);r(10,15,6,1,ink);
  }else if(id==='teapot'){
    frame(12,7,6,6,oak);r(14,9,2,2,light);frame(4,7,10,9,'#9e4a32');
    r(2,6,2,6,ink);r(0,5,4,2,ink);r(3,8,3,4,oak);r(6,4,6,3,ink);
    r(7,5,4,1,oak);r(8,3,2,1,ink);r(6,8,2,2,light);r(6,14,6,1,'#602a25');
  }else if(id==='mug'){
    frame(10,6,7,7,light);r(12,8,3,3,col);frame(2,5,11,11,light);
    r(3,7,9,1,blue);r(3,12,9,2,blue);r(6,9,3,2,gilt);r(5,2,1,2,oak);r(8,1,1,2,oak);
  }else if(id==='flask'){
    frame(6,1,6,5,blue);frame(5,5,8,12,'#a84034');
    for(const x of [7,10])r(x,6,1,10,ink);
    for(const y of [8,12])r(6,y,6,1,gilt);
  }else if(id==='mixer'||id==='machine'){
    const c=id==='mixer'?'#bf473c':ink;
    frame(11,4,5,12,c);frame(3,3,13,5,c);r(5,4,6,1,light);
    frame(2,14,14,3,c);r(6,8,1,4,ink);
    if(id==='mixer')frame(2,10,9,5,'#b2c6c8');
    else frame(13,2,4,7,gilt);
  }else if(category==='Books'||/book|baking|supper/.test(id)){
    frame(3,1,12,16,col);r(5,2,1,12,gilt);r(7,4,6,4,light);r(8,5,4,1,ink);
    r(4,13,10,1,ink);r(5,14,9,2,light);r(10,14,2,4,'#b93835');
  }else if(id==='album'||id==='letters'){
    frame(1,4,16,11,id==='album'?oak:light);
    if(id==='album'){
      frame(6,5,9,9,light);r(7,6,7,5,blue);r(8,7,2,2,gilt);r(7,10,7,2,'#487247');
      for(let y=6;y<=12;y+=3)r(2,y,2,1,gilt);
    }else{
      for(let i=0;i<6;i++){r(2+i,5+i,1,1,oak);r(15-i,5+i,1,1,oak);}
      r(7,9,4,3,'#a73331');
    }
  }else if(id==='ring'){
    frame(4,6,10,9,gilt);r(6,8,6,5,light);frame(5,3,8,5,gilt);r(7,4,4,2,'#ae4c44');
  }else if(/locket|medal|brooch/.test(id)){
    for(let i=0;i<6;i++){r(3+i,1+i,2,2,oak);r(13-i,1+i,2,2,oak);}
    frame(5,7,8,9,gilt);frame(6,8,6,7,col);r(8,9,2,2,light);
  }else if(/clock|watch/.test(id)){
    frame(6,1,6,16,oak);frame(3,3,12,12,gilt);frame(5,5,8,8,light);
    r(8,6,1,4,ink);r(8,9,3,1,ink);
  }else if(/camera|radio/.test(id)){
    frame(4,3,5,4,gilt);frame(1,5,16,11,col);r(2,6,14,2,light);
    frame(6,7,7,7,ink);r(8,9,3,3,blue);r(8,9,1,1,light);
  }else if(/chair|stool/.test(id)){
    frame(3,1,12,10,oak);frame(5,3,8,7,col);frame(2,10,14,4,gilt);
    r(3,14,2,3,ink);r(13,14,2,3,ink);
  }else if(/lamp/.test(id)){
    frame(7,7,4,9,oak);frame(4,14,10,3,gilt);frame(4,2,10,5,col);
    frame(2,5,14,4,col);r(5,5,8,1,col);r(3,8,12,1,gilt);
  }else if(category==='Kitchen'){
    frame(1,7,16,6,oak);frame(3,6,12,10,col);r(5,8,1,5,light);
    frame(3,4,12,3,gilt);r(7,2,4,2,ink);r(6,13,7,1,gilt);
  }else if(/trainset|engine/.test(id)){
    frame(1,9,15,5,col);frame(10,4,7,7,oak);r(12,6,3,3,light);
    r(2,4,4,2,ink);r(3,6,2,4,ink);for(const x of [2,7,12])frame(x,13,4,4,gilt);
  }else if(id==='blocks'||id==='jigsaw'){
    for(const [x,y,c] of [[1,9,col],[9,9,blue],[6,2,gilt]])frame(x,y,7,7,c);
  }else if(category==='Toys'){
    frame(3,2,5,5,oak);frame(10,2,5,5,oak);frame(3,5,12,9,oak);
    r(6,7,1,2,ink);r(11,7,1,2,ink);r(7,9,4,3,light);r(8,9,2,1,ink);
    frame(5,13,8,4,col);r(8,14,2,1,gilt);
  }else if(id==='scarf'){
    frame(3,2,6,15,'#a74338');frame(9,2,5,11,blue);
    for(let i=0;i<3;i++)r(4,4+i*4,9,1,gilt);
    r(4,15,1,3,ink);r(7,15,1,3,ink);
  }else if(category==='Clothing'){
    frame(1,4,16,6,col);frame(4,3,10,14,col);r(6,3,6,2,light);
    r(8,5,2,11,ink);for(let y=6;y<16;y+=3)r(9,y,1,1,gilt);
  }else if(id==='binoculars'){
    frame(2,4,5,9,oak);frame(11,4,5,9,oak);frame(5,7,8,5,gilt);
    for(const x of [1,10]){frame(x,10,7,6,blue);r(x+2,11,2,1,light);}
  }else if(category==='Workshop'||category==='Outdoors'||/tin|musicbox/.test(id)){
    frame(5,2,8,6,gilt);frame(1,6,16,10,col);r(2,10,14,1,ink);
    for(const x of [4,12])r(x,9,2,3,light);
  }else if(id==='chess'||id==='draughts'){
    frame(2,2,14,14,light);
    for(let i=0;i<16;i++)if((i+Math.floor(i/4))%2)r(3+(i%4)*3,3+Math.floor(i/4)*3,3,3,oak);
  }else if(category==='Leisure'){
    frame(2,2,14,14,col);frame(4,4,10,10,ink);frame(6,6,6,6,gilt);
    r(8,8,2,2,ink);r(4,4,2,1,light);
  }else{
    frame(3,2,12,14,oak);frame(4,3,10,12,gilt);frame(5,4,8,10,col);
    r(7,6,4,5,light);r(6,10,6,2,light);r(8,11,2,2,gilt);
  }
  return sprite(p);
}

function sign(words,col) {
  const w=textW(words)+14,p=new Pix(w,13);
  p.rect(0,0,w,13,ink);p.rect(1,1,w-2,11,gilt);p.rect(2,2,w-4,9,col);
  text(p,7,4,words,light);
  return sprite(p);
}

const small=item=>GOODS[item.kind]&&!GOODS[item.kind].heavy;
function show(S,item,x,y,z,alpha=1) {
  const art=S.asset('keepsake:'+item.kind,()=>itemArt(item.kind,GOODS[item.kind].category));
  S.draw(art,0,x,y,z,{bias:.08,alpha});
}

// Measured from the same south edge as the bookcase or cabinet in the
// painted dwelling. Keep the sprite on the top board, inside one address.
export function displayPlaces(I,units) {
  const places=[];
  for(const u of units||[]){
    const fits=f=>f.w>=19&&f.x>=u.x0&&f.x<u.x1&&f.z>=u.z0&&f.z<=u.z1;
    const f=I.furniture.find(f=>f.kind==='books'&&fits(f))||I.furniture.find(f=>f.kind==='cabinet'&&fits(f));
    if(!f)continue;
    const top=f.kind==='books'?1.24:.81;
    places.push({id:u.id,x:I.x0+f.x,z:I.z0+f.z,y:top+f.dz*.5/.75-.12});
  }
  return places;
}

// Only open, visible units are passed in. Resolve custody again on each
// frame so a move, gift or sale cannot leave a copy behind in a cached room.
export function drawFamilyDisplays(ctx,S,places) {
  const O=ctx.town?.possessions;
  if(!O||!places.size)return;
  for(const n of ctx.npcs.list){
    const p=places.get(n.home);
    if(!p||n.despawned||n.departed||n.life?.dead)continue;
    const item=O.list(n).find(i=>i.heirloom&&i.place===n.home&&small(i));
    if(!item)continue;
    show(S,item,p.x,p.y,p.z,p.alpha);
    places.delete(n.home);
    if(!places.size)return;
  }
}

export function drawKeepsakes(ctx,S,near) {
  const O=ctx.town?.possessions, W=ctx.world, id=W?.playerIndoors;
  if(!O)return;
  function shelf(items,x,z,y,n,dx) {
    const shown=items.filter(small).slice(0,n);
    for(const [i,item] of shown.entries()){
      show(S,item,x+(i-(shown.length-1)/2)*dx,y,z);
    }
  }
  if(id==='home'&&W.home?.view?.inside&&W.home.view.level===0){
    const [x,,z]=W.home.house.F.p(1.1,0,1.9);
    if(!near(x,z))return;
    const items=O.list('player').filter(it=>it.place==='home').sort((a,b)=>Number(!!b.heirloom)-Number(!!a.heirloom));
    shelf(items,x,z,1.92,1,0);
  }else if(['market','hospiceshop','lifeboatshop'].includes(id)){
    if(id==='market'&&ctx.town.market)return;
    const market=id==='market',room=W.interiors[id];
    const pos=market?room.spots.find(s=>s.kind==='stand'&&s.trade==='junk'):room.till;
    if(!pos||!near(pos.x,pos.z))return;
    const x=pos.x-(market?0:.6),z=pos.z-.86;
    const title=market?'ANTIQUES': 'SECOND HAND';
    const art=S.asset('keepsake:sign:'+id,()=>sign(title,market?'#65313e':id==='hospiceshop'?'#6e4a6a':'#234765'));
    S.draw(art,0,x,market?3.45:2.32,z,{bias:.08});
    const stock=O.list(id);
    if(market)stock.sort((a,b)=>Number(GOODS[b.kind]?.category==='Keepsakes')-Number(GOODS[a.kind]?.category==='Keepsakes'));
    shelf(stock,x,z,.97,3,1.12);
  }
}
