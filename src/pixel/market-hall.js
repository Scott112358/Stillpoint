import { stallArt, arcadeArt, shopWall } from './art/market-stall.js';
import { products as catalogue } from '../town/market-goods.js';
import { currentBook } from '../town/market-production.js';

const cache=new WeakMap();
const basics={0:['fish'],1:['groceries'],2:['apple','banana','pear'],3:['cheese'],5:['bread'],12:['tea']};
const specials=['locket','ring','album','teapot','musicbox','thimble','brooch','pocketwatch','medal','teddy','novel','camera','clock','scarf'];

// Never ask the trading desk for a quote or material costs to draw the room.
// Only count live pieces already delivered to the stall.
export function displayLots(ctx,row) {
  if(row.type==='keepsake'){
    const stock=ctx.town.possessions?.commerce.stock('market')||[];
    return stock.map(i=>i.kind).sort((a,b)=>Number(specials.includes(b))-Number(specials.includes(a))).slice(0,3);
  }
  const now=ctx.time.worldSeconds,counts=[];
  for(const p of catalogue(row)){
    let n=p.legacy?ctx.econ?.stock?.('market',p.id)||0:0;
    for(const b of row.trade?.lots||[]){
      if(!b.counter||b.id!==p.id||b.expires&&b.expires<=now||p.used&&!currentBook(ctx.town.market,row,b))continue;
      n+=b.qty;
    }
    if(n>0)counts.push({sku:p.id==='special'?row.variant?.base:p.id==='trial'?row.trade.trial?.base:p.id,n});
  }
  const ids=[];
  for(let i=0;i<3;i++)for(const c of counts)if(c.n>i&&ids.length<3)ids.push(c.sku);
  return ids;
}

export function stallView(ctx,row) {
  const m=ctx.town.market, {id,type,business:trade,name,colour,style}=row;
  const empty=!row.owner&&(type==='lease'||type==='casual'||type==='shop');
  const open=!empty&&m.isOpen(row);
  const away=open&&!m.seller(row);
  return {id,type,trade:trade||basics[id]?.[0],name,colour,style,empty,open,away,
    brand:row.brand,products:open?displayLots(ctx,row):[]};
}

// Match real furnishings by position, independent of furniture paint order.
export function marketSlots(ctx,I) {
  const M=ctx.town?.market;
  if(!M)return [];
  const all=I.furniture.filter(f=>f.kind==='stall');
  const found=[];
  for(const row of M.list()){
    const pos=M.spot(row,'stand');
    if(!pos)continue;
    const f=all.find(s=>Math.abs(I.x0+s.x-pos.x)<.2&&Math.abs(I.z0+s.z+.8-pos.z)<.2);
    if(f)found.push({id:row.id,f,x:I.x0+f.x,z:I.z0+f.z,back:row.premises?I.z0:null});
  }
  return found;
}

// Keep one small atlas tile per physical pitch. Reuse it even when a saved
// world is replaced or a tenant changes name and colours repeatedly.
export function dressMarket(ctx,S,slots,alpha,now=performance.now()) {
  let tiles=cache.get(S);
  if(!tiles)cache.set(S,tiles=new Map());
  const M=ctx.town.market;
  for(const {id,x,z,outside,back,wall} of slots){
    const row=M.get(id);
    if(!row)continue;
    if(back!=null&&row.owner) dressMarket(ctx,S,[{id,x,z:back,wall:true}],alpha,now);
    const code=outside?'shop'+id:wall?'wall'+id:id;
    let rec=tiles.get(code);
    if(!rec||rec.row!==row||rec.serial!==row.serial||rec.rev!==row.trade?.revision||now>=rec.next){
      const view=wall?{id,trade:row.business,name:row.name,colour:row.colour,brand:row.brand}:stallView(ctx,row), key=JSON.stringify(view);
      if(!rec||rec.key!==key){
        const art=outside?arcadeArt(view):wall?shopWall(view):stallArt(view);
        if(!rec){
          rec={asset:S.asset('covered-market:'+code,()=>art)};
          tiles.set(code,rec);
        }else{
          const p=rec.asset.frames[0].parts[0];
          S.atlas.pages[p.page].rects.push([p.x,p.y,art.w,art.h,art.pixels,art.w,0,0]);
        }
        rec.key=key;
      }
      rec.next=now+350;
      rec.row=row;
      rec.rev=row.trade?.revision;
      rec.serial=row.serial;
    }
    S.draw(rec.asset,0,x,0,z,{alpha,bias:(outside||wall) ? .018 : 0});
  }
}
