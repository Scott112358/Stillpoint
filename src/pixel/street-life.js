import { paintBuilding } from './art/buildings.js';
import { buildingSpec } from './artlink.js';
import { sizes, paintStreet, boardSize, narrowBoard, smallPaint } from './art/street-art.js';
import { rooflights, loftFocus } from './art/lofts.js';

const base = new Set(['garden','market','lanterns','stage','rain','memorial','gallery','books','habitat','weeds','chalk','litter']);
const flat = new Set(['chalk','litter']);
// Choose a wall before considering replaceable decorations. A conserved
// painting keeps its site when a neighbour swaps their flowers or paint.
const priority = ['graffiti','mural','crack','paint','wreath','market','stage','lanterns','gallery','garden','habitat','rain','books','memorial','flowers','herbs','lights','bunting','ivy','birdbox','mosaic','chalk','litter','weeds'];
const px = x => Math.round(16*x);
const box = (x,y,w,h) => ({x,y,w,h});
const overlap = (a,b) => Math.max(0, Math.min(a.x+a.w,b.x+b.w)-Math.max(a.x,b.x)) *
  Math.max(0, Math.min(a.y+a.h,b.y+b.h)-Math.max(a.y,b.y));

// Work in canvas texels including the painter's crop and rounded anchor. Never
// guess the pane rows from storey height (the building fitter compresses them).
function frontage({r,unit:u,floor}) {
  const {b,meta:m}=r, origin=px(r.x)-m.ax, line=px(r.z), top=line-m.ay;
  const left=px(b.minX+u.x0), right=px(b.minX+u.x1);
  const doorX=px(b.minX+u.doorX), eave=top+m.facadeY;
  const doors=m.doors.map(d=>({...d,x:origin+d.x,y:top+d.y}));
  const byDoor=(a,b)=>Math.abs(a.x-doorX)-Math.abs(b.x-doorX);
  const door=!floor && doors.filter(d=>d.x>=left && d.x<right).sort(byDoor)[0];
  const panes=(m.glazing || m.curtains).map(q=>({...q,x:origin+q.x+(q.w>>1),y:top+q.y+(q.h>>1)}));
  const glass=u.loft ? rooflights(b) : panes.filter(q=>q.x>=left && q.x<right)
    .sort((a,b)=>Number(!!a.display)-Number(!!b.display) || (floor?a.y-b.y:b.y-a.y) || byDoor(a,b));
  const occupied=[];
  for(const x of m.joins || [])occupied.push(box(origin+x-3,eave,7,line-eave));
  for(const p of panes)occupied.push(box(p.x-(p.w>>1)-1,p.y-(p.h>>1)-1,p.w+2,p.h+2));
  for(const d of doors)occupied.push(box(d.x-(d.w>>1)-3,d.y-d.h-6,d.w+6,d.h+11));
  for(const p of m.baskets || [])occupied.push(box(origin+p.x-8,top+p.y,16,22));
  const signs=panes.filter(q=>q.display);
  for(const p of signs)occupied.push(box(p.x-(p.w>>1),p.y-(p.h>>1)-15,p.w,15));
  const local=occupied.filter(q=>q.x+q.w>left && q.x<right);
  const joins=(m.joins||[]).map(x=>origin+x);
  return {door,doors,glass,joins,occupied:local,left,right,line,eave,doorX,loft:u.loft};
}

function fit(ctx,address,items) {
  const {r}=address, W=ctx.world.W;
  const {door,doors,glass,joins,occupied,left,right,line,eave,doorX,loft}=frontage(address);
  const north=ctx.layout.place(address.unit.id)?.side==='N';
  const street=north?px(r.b.minZ):line;
  const paths=north?[]:doors.map(d=>d.x);
  for(const id of [r.b.placeId,address.unit.id]){
    const p=ctx.layout.place(id);
    if(p)paths.push(px(p.entrance.x));
  }
  const obstacles=W.coll.near((left+right)/32,street/16,Math.max(4,(right-left)/32+1))
    .filter(c=>!c.walkable && c.maxX>left/16 && c.minX<right/16 &&
      c.minZ<street/16+3 && c.maxZ>street/16-3);
  const placed=[], used=[];
  const nearby=ctx.pixel.statics.recs.filter(t=>t!==r && !t.b.noCut &&
    t.b.minX<right/16 && t.b.maxX>left/16 && t.b.minZ<r.z+3 && t.b.maxZ>r.z+.01);
  // Rear extensions obscure the lower part of the south wall.
  const masks=nearby.map(({b})=>box(px(b.minX),px(b.minZ)-34,px(b.w),px(b.d)+34));
  // The hedge painter snaps to metre cells. A thin planted strip can hide
  // most of a picture even where the collision map leaves its base clear.
  const hedges=[];
  for(const t of W.hedges||[]){
    const x=Math.round(t.minX), z=Math.round(t.minZ);
    const end=Math.max(x+1,Math.round(t.maxX)), front=Math.max(z+1,Math.round(t.maxZ));
    if(end*16<=left || x*16>=right || z*16>street+48 || front*16<street-48)continue;
    hedges.push(box(x*16,z*16-12,(end-x)*16,(front-z)*16+12));
  }
  const focus=door?.x ?? doorX;
  const visible=p=>!masks.some(b=>p.x>b.x && p.x<b.x+b.w);
  const panes=glass.filter(p=>p.x-5>=left && p.x+6<=right);
  const pane=panes.find(visible)||panes[0];
  for(const item of items){
    const k=item.kind,painting=!!boardSize[k];
    let [w,h]=sizes[k], half=w>>1;
    let best=Infinity, spot, small=false;
    function tryAt(x,y,penalty=0,special=false) {
      const a=box(x-half,y-h,w,h);
      if(a.x<left || a.x+w>right || penalty>=best)return;
      let score=penalty;
      for(const m of masks)score+=overlap(a,m)*100;
      for(const t of hedges)if(y<t.y+t.h)score+=overlap(a,t)*20;
      for(const u of used)score+=overlap(a,u)*30;
      if(!special)for(const m of occupied)score+=overlap(a,m)*5;
      // Wall paint needs an uninterrupted surface. Never straddle a sash,
      // downpipe or doorway just because all the other spots are worse.
      if(painting && y<=line && y>px(r.b.minZ) && score>penalty)return;
      if(score<best){best=score;spot=a;}
    }
    if(k==='crack' && pane)tryAt(pane.x,pane.y+5,0,true);
    else if((k==='paint'||k==='wreath') && door){
      // A wreath hangs on the freshly painted door. Preserve that intentional overlap.
      spot=box(door.x-half,door.y-(k==='paint'?0:10)-h,w,h);
    }else if(loft && !base.has(k) && k!=='graffiti' && k!=='mural'){
      // Attach small details to a rooflight frame, leaving its glass unobscured.
      for(const p of glass){
        if(k==='bunting'||k==='lights')tryAt(p.x,p.y-(p.h>>1)-1);
        else if(k==='flowers'||k==='herbs')tryAt(p.x,p.y+(p.h>>1)+10);
        else for(const dx of [-1,1])tryAt(p.x+dx*((p.w>>1)+half+6),p.y+(h>>1));
      }
    }else{
      if(k==='flowers'||k==='herbs')for(const p of glass){
        if(!p.display)tryAt(p.x,p.y+(p.h>>1)+10,0,true);
      }
      const ground=base.has(k);
      const high=k==='lights'||k==='bunting', wide=k==='mural'||w>=38;
      const centre=high?focus:focus+(focus<(left+right)/2?1:-1)*34;
      let min=left+half, max=right-(w-half);
      if(!ground && best>0 && !(painting && item.mount==='board')){
        const start=high?eave+h:painting?line-2:eave+h+3;
        const end=high?line-h:painting?eave+h:line-2;
        for(let y=start;painting?y>=end:y<=end;y+=painting?-3:3){
          for(let x=min;x<=max;x+=3){
            tryAt(x,y,Math.abs(x-centre)*.07+Math.abs(y-start)*.48+4);
          }
        }
      }
      function compact(){
        [w,h]=smallPaint[k];half=w>>1;
        for(let x=left+half;x<=right-w+half;x+=2){
          if(joins.some(j=>Math.abs(x-j)<(sizes[k][0]>>1)+3))continue;
          for(let y=line-2;y>=eave+h;y-=2)tryAt(x,y,Math.abs(x-centre)*.07+(line-y)*.48);
        }
        small=!!spot;
      }
      // Prefer a smaller painting to moving it to the far side of the building.
      if(painting && !spot && north && item.mount!=='board')compact();
      if(ground || (painting && !spot)){
        if(painting){
          // A split terrace has a narrow frontage either side of the new door.
          // Fit a shorter crossbar without narrowing the clear path to the door.
          small=right-left<96;
          [w,h]=small?narrowBoard:boardSize[k];half=w>>1;
          min=left+half;max=right-(w-half);
        }
        const rows=painting?[38,42,46,34,30,26,21,14]:flat.has(k)?[21,31,39,46]:wide?[12,21,26,34,41]:[8,14,23,30,34,41];
        for(const dy of rows)for(let x=min;x<=max;x+=painting?2:4){
          if(paths.some(u=>Math.abs(x-u)<half+10))continue;
          const y=street+(north?-dy:dy), z=y/16;
          const cost=Math.abs(x-(north?doorX:centre))*.2+(painting?Math.abs(38-dy):dy);
          if(cost>=best)continue;
          if(obstacles.some(c=>c.minX<(x+half)/16 && c.maxX>(x-half)/16 &&
              c.minZ<z+.16 && c.maxZ>z-.16))continue;
          tryAt(x,y,cost,painting);
        }
        if(painting&&!spot&&!north&&item.mount!=='board')compact();
      }
    }
    if(!spot&&!painting)tryAt(Math.round((left+right)/2),line-(base.has(k)?-12:8));
    if(!spot)continue;
    used.push(spot);
    const x=(spot.x+half)/16, bottom=spot.y+h;
    const ground=bottom>line || bottom<=px(r.b.minZ);
    const z=ground?bottom/16:r.z;
    const panel=(k==='graffiti'||k==='mural') && ground;
    const trim=k==='paint' && !door;
    const key=['street-life',k,item.style,+!!item.painted,+!!item.protected,+panel,+trim,+small].join(':');
    placed.push({item,key,panel,trim,small,x,z,y:ground?0:(line-bottom)/12,
      point:{x,z:(bottom-(panel?h-14:h>>1))/16,halfHeight:(panel?14:h/2)/16},bias:flat.has(k)?-h/16:k==='wreath' ? .014 : .01});
  }
  return placed;
}

export class StreetLife {
  constructor(ctx) {
    this.ctx=ctx;
    this.facades=new WeakMap();
    this.mounts=new WeakMap();
    this.sync([]);
  }
  // Street votes also run far outside the camera. Retain only the fitting
  // data from an unstreamed building, never its canvas or atlas allocation.
  mount(home,kind,boardOnly=false){
    const ctx=this.ctx, a=ctx.rooms.addresses.get(home);
    if(!a||!boardSize[kind])return null;
    let modes=this.mounts.get(a.unit);
    if(!modes)this.mounts.set(a.unit,modes=new Map());
    const key=kind+boardOnly;
    if(modes.has(key))return modes.get(key);
    let meta=a.r.meta || this.facades.get(a.r);
    if(!meta){
      const {ax,ay,facadeY,glazing,doors,joins,curtains}=paintBuilding(buildingSpec(ctx,a.r.b));
      meta={ax,ay,facadeY,glazing,doors,joins,curtains};
      this.facades.set(a.r,meta);
    }
    const address={...a,r:{...a.r,meta}};
    const [p]=fit(ctx,address,[{home,kind,mount:boardOnly?'board':null}]);
    const result=p ? p.panel?'board':'wall' : null;
    modes.set(key,result);
    return result;
  }
  sync(items) {
    const previous=this.groups;
    this.groups=new Map();
    this.byId=new Map();
    for(const item of items){
      if(!Object.hasOwn(sizes,item.kind))continue;
      let group=this.groups.get(item.home);
      if(!group)this.groups.set(item.home,group={items:[]});
      group.items.push(item);
      this.byId.set(item.id,group);
    }
    for(const [home,g] of this.groups){
      g.items.sort((a,b)=>priority.indexOf(a.kind)-priority.indexOf(b.kind) || a.id.localeCompare(b.id));
      // Weathering or a repair can change the tint without moving anything.
      const old=previous?.get(home);
      g.signature=g.items.map(i=>[i.id,i.kind,i.style,i.painted,i.protected,i.mount].join('/')).join('|');
      if(old?.signature===g.signature && old.items.every((item,j)=>item===g.items[j])){
        g.meta=old.meta;g.unit=old.unit;g.placed=old.placed;
      }
    }
  }
  point(id) {
    const g=this.byId.get(id);
    if(!g)return null;
    const a=this.ctx.rooms.addresses.get(g.items[0].home);
    if(!a)return null;
    const exact=g.unit===a.unit && g.placed?.find(q=>q.item.id===id);
    if(exact)return {...exact.point};
    // An observer may jump here before the building's chunk has streamed.
    const {unit:u,r}=a;
    const kind=g.items.find(i=>i.id===id).kind;
    if(base.has(kind) && this.ctx.layout.place(u.id)?.side==='N'){
      return {x:r.b.minX+u.doorX,z:r.b.minZ-1};
    }
    if(u.loft && !base.has(kind) && kind!=='mural' && kind!=='graffiti'){
      const {x,z}=loftFocus(r.b);
      return {x,z};
    }
    return {x:r.b.minX+u.doorX,z:r.z-1};
  }
  update(view) {
    const ctx=this.ctx,{sprites:S,xray}=ctx.pixel;
    if(xray || !this.groups.size)return;
    const hw=view.W/(32*view.zoom)+3, hh=view.H/(32*view.zoom)+3;
    for(const [home,g] of this.groups){
      const a=ctx.rooms.addresses.get(home);
      if(!a)continue;
      const {r,unit:u}=a;
      if(!r.h || !r.meta || r.alpha<.98 || r.mode!=='full' ||
        r.b.minX+u.x1<view.cam.x-hw || r.b.minX+u.x0>view.cam.x+hw ||
        r.z<view.cam.z-hh || r.b.minZ>view.cam.z+hh)continue;
      if(g.meta!==r.meta || g.unit!==u){
        g.placed=fit(ctx,a,g.items);
        g.meta=r.meta;g.unit=u;
      }
      for(const p of g.placed){
        const {item,key,x,y,z,bias}=p;
        const sheet=S.asset(key,()=>paintStreet(item,p.panel,p.trim,p.small));
        const faded=item.condition<30, tint=faded?0xbab0a3:item.condition<65?0xdecfc4:0xffffff;
        S.draw(sheet,0,x,y,z,{bias,tint,glow:faded ? .35 : 1});
      }
    }
  }
}
