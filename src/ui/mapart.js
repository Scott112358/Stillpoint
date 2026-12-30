import { waterfront, zebras } from './map-coast.js';
import { traceLane } from '../core/lanes.js';
import { villageText } from '../core/village-name.js';
// Shared map painting + data: the plan of Merrowby drawn from layout data, and the list of places
// (enterables, bus stops, home) used by the minimap, the big map and the map picker.
import { railStops, railPath } from '../core/rail-line.js';
import { paintWoods, woodPlaces } from './map-woods.js';
import { paintCountry,countryPlaces,countryKey } from './map-country.js';
import { catFor } from './mapicons.js';

export const BLOCK_COL = { green:'#496842', market:'#70644f', infirmary:'#74636c', harbour:'#416266', residential:'#556747', commercial:'#70644f', downtown:'#57635e', highstreet:'#70644f', pubrow:'#675f4e', civic:'#536659', police:'#495c6c', hospital:'#685b62', library:'#566c5b', station:'#526066', pier:'#34505a', park:'#467140', waterfront:'#576661', marina:'#50666a', industrial:'#636052' };
const PLACE_COL = { home: '#e9c98f', cafe: '#c98e5b', shop: '#c98e5b', pub: '#b8693f', bank: '#8da3b8', office: '#7d8da3', civic: '#8fa58a', police: '#6b8fd1', hospital: '#d98a9b', library: '#8fa58a', station: '#9aa3ad', gym: '#b5a070', school: '#c8a35a', church: '#a79bb8', fire: '#d9705f' };

// Places the player can go to: enterables (world.enterables or layout fallback), bus stops, and home.
const maps=new WeakMap();
export function mapPlaces(ctx) {
  const L = ctx.layout, en = ctx.world?.enterables;
  const sig = (en ? en.length : -1) + '|' + (ctx.world ? 1 : 0);
  const key=sig+countryKey(ctx),cached=maps.get(ctx);
  if(cached?.key===key)return cached.list;
  const out = [];
  const src = en && en.length ? en : L.PLACES.filter((p) => p.enterable).map((p) => ({ id: p.id, name: p.name, type: p.type, door: p.entrance }));
  const seen = new Set(); // one entry per id and per name: the same shop must never show twice
  for (const e of src) {
    const lp = L.place?.(e.id);
    if(lp?.type==='woodland'||lp?.type==='countryside')continue;
    const door = e.door || lp?.entrance || (lp ? { x: lp.x, z: lp.z } : null); if (!door) continue;
    const nm = e.name || lp?.name || e.id; if (seen.has(e.id) || seen.has(nm.toLowerCase())) continue; seen.add(e.id); seen.add(nm.toLowerCase());
    out.push({ id: e.id, name: villageText(nm), cat: catFor(e), x: lp ? lp.x : door.x, z: lp ? lp.z : door.z, door, icon: e.icon, kind: 'place' });
  }
  const home = L.place?.('home');
  if (home && !out.some((o) => o.cat === 'home')) out.push({ id: 'home', name: home.name, cat: 'home', x: home.x, z: home.z, door: home.entrance, kind: 'place' });
  for (const id of ['firestation', 'police', 'hospital']) { const p = L.place?.(id); if (p && !out.some((o) => o.id === id)) out.push({ id, name: villageText(p.name), cat: id === 'firestation' ? 'fire' : id, x: p.x, z: p.z, door: p.entrance, kind: 'place' }); } // PHONES (round 4): emergency services
  for(const {id,name,x,z} of railStops)out.push({id,name:villageText(name)+' tram stop',x,z,cat:'tram',kind:'tram',
    door:{x,z},keywords:'train railway station platform'});
  for (const s of L.BUS_STOPS) out.push({ id: s.id, name: villageText(s.name) + ' bus stop', cat: 'bus', x: s.x, z: s.z, door: { x: s.x, z: s.z }, kind: 'bus' });
  for(const p of [...countryPlaces(ctx),...woodPlaces(ctx)])if(!seen.has(p.id))out.push(p);
  maps.set(ctx,{key,list:out});return out;
}

// Outdoor labels are already drawn on the map. Make them searchable without
// duplicating the pins or presenting them as shops with opening hours.
export function landmarkResults(ctx) {
  return ctx.layout.OUTDOOR_PLACES.filter(p=>p.id==='pier'||p.id==='marina').map(p=>({
    id:p.id, name:villageText(p.name), cat:'place', kind:'landmark',
    ...p.center, door:p.center
  }));
}

// World rectangle covered by the baked minimap layer.
export const WORLD_RECT = (L) => ({ x0: L.BOUNDS.x0-10, x1:L.BOUNDS.x1+10, z0: L.RAIL_Z - 34, z1: L.BOUNDS.z1 });

// A continuous landscape beneath the curved streets, including the spaces
// between the town blocks, West Lane and the coast. Use metres throughout.
export function paintBase(g,L,{X,Z,s},w,h,{mini=false,ctx}={}) {
  g.save();
  g.translate(X(0),Z(0));g.scale(s,s);
  g.lineJoin=g.lineCap='round';
  const left=-X(0)/s,top=-Z(0)/s,right=left+w/s,bottom=top+h/s;
  const band=(z0,z1,colour)=>{
    if(z1<=top||z0>=bottom)return;
    g.fillStyle=colour;g.fillRect(left-1,z0,right-left+2,z1-z0);
  };
  const block=(x,z,w,d,r,col)=>{
    g.fillStyle=col;g.beginPath();g.roundRect(x,z,w,d,r);g.fill();
  };
  const edge=(col,width)=>{g.strokeStyle=col;g.lineWidth=width;g.stroke();};
  const land=g.createRadialGradient(-30,-32,100,0,0,390);
  land.addColorStop(0,'#48654e');land.addColorStop(.48,'#365741');land.addColorStop(1,'#1f3833');
  band(top-1,bottom+1,land);
  // Quiet relief around the margins, fixed to the world when panning.
  if(!mini){
    g.beginPath();
    for(let i=0;i<8;i++){
      const x=268+i*12,z=-158-i*10;
      g.moveTo(-x-25,175);
      g.bezierCurveTo(-x+55,48,-x-48,-60,-x+6,z);
      g.bezierCurveTo(-x+26,z-40,-165,z+34,-98,z-2);
      g.bezierCurveTo(0,z-44,55,z+9,122,z);
      g.bezierCurveTo(x-68,z-4,x-15,z-56,x-12,z+24);
      g.bezierCurveTo(x+46,-62,x-58,18,x+20,175);
    }
    edge('rgba(188,211,145,.085)',Math.max(.36,1/s));
  }
  const sea=L.SEA_Z,P=L.PROMENADE;
  const water=g.createLinearGradient(0,sea,0,sea+155);
  water.addColorStop(0,'#387f82');water.addColorStop(.16,'#29636f');water.addColorStop(1,'#163743');
  band(sea,bottom+1,water);
  band(sea,sea+1.5,'#72aaa0');
  block(P.x0,P.z0,P.x1-P.x0,sea-P.z0,4,'#887b62');
  block(P.x0+3,sea-6,P.x1-P.x0-6,4,2,'#b79f78');
  // Railway
  g.beginPath();g.moveTo(railPath[0].x,railPath[0].z);
  for(const p of railPath)g.lineTo(p.x,p.z);
  edge('#273735',4);g.setLineDash([1.4,3]);edge('#80918a',3);
  g.setLineDash([]);edge('#435055',1.6);
  // Quiet district tints sit behind the actual rooflines, leaving the
  // irregular verges and approaches visible between plots.
  g.save();g.globalAlpha=mini ? .62 : .39;
  for(let j=0;j<L.NZ;j++)for(let i=0;i<L.NX;i++){
    const b=L.buildRect(i,j),type=L.blockType(i,j);
    block(b.x0,b.z0,b.x1-b.x0,b.z1-b.z0,11,BLOCK_COL[type]||'#48564b');
  }
  g.restore();
  const park=L.place('park'),pond=ctx?.world?.pond;
  if(park&&pond){
    const {x,z,rx,rz}=pond;
    g.beginPath();g.ellipse(x,z,rx,rz,0,0,Math.PI*2);
    g.fillStyle='#307786';g.fill();edge('#78a095',1.1);
  }
  const sq=L.place('square')?.center;
  if(sq)block(sq.x-22,sq.z-22,44,44,3,'#82755e');
  for(const b of ctx?.world?.marina?.basins||[]){
    block(b.x0,b.z0,b.x1-b.x0,b.z1-b.z0,1,'#276775');edge('#73908b',1);
  }
  waterfront(g,L,ctx,block,mini,s);
  const paths=[];
  const alley=(pts,width,colour)=>{
    if(pts[0].z>sea)return;
    const last=pts.at(-1);
    if(last.z>sea)pts=[...pts.slice(0,-1),{x:last.x,z:sea}];
    paths.push({pts,width,colour});
  };
  for(const path of L.greenPaths)alley(path,2.6,'#d4b079');
  // Use the actual central strip across the station forecourt. The
  // office thresholds meet its upper end. It stops at the hall wall.
  const station=L.place('station');
  if(ctx?.world?.W?.stationRooms?.length){
    const strips=ctx.world.W.surfaces?.[station.block.join(',')];
    const strip=strips?.find(b=>b.x0===station.x-3&&b.x1===station.x+3);
    if(strip)alley([{x:station.x,z:strip.z0},{x:station.x,z:strip.z1}],3,'#d7c6a0');
  }
  for(const path of L.NAV.publicWalks||[]){
    const start=path[0].z>sea&&path.at(-1).z<sea?[...path].reverse():path;
    alley(start,1.95,'#e1c58b');
  }
  for(const w of ctx?.world?.W?.water||[])if(w.kind==='disc'&&w.x>50&&Math.abs(w.z)<5){
    g.beginPath();g.arc(w.x,w.z,w.r,0,7);
    g.fillStyle='#36757a';g.fill();edge('#e1cfaa',1);
  }
  for(const path of L.MEWS)alley(path,2,'#d6b078');
  for(const t of L.FRONTAGES)if(!t.site||ctx?.town?.council?.stage?.(t.site)){
    alley([t.start,...(t.via||[]),t.end],t.shared?1.6:2.4,t.lane?.walk?'#dfbb85':'#d7c6a0');
  }
  // All edges first, then all fills. Shared branches stay open at forks.
  for(const outline of mini?[false]:[true,false])for(const {pts,width,colour} of paths){
    g.beginPath();g.moveTo(pts[0].x,pts[0].z);
    for(let j=1;j<pts.length;j++)g.lineTo(pts[j].x,pts[j].z);
    if(outline)edge('rgba(46,46,32,.47)',width+1.06);
    else edge(colour,width);
  }
  // Stroke the entire network one layer at a time. Overlapping junctions
  // share a single kerb, even where several curved segments meet.
  const route=(routes,markings=false)=>{
    g.beginPath();
    // Keep the inside of the bend filled even on narrow footpaths.
    const ends=new Map(),bend=routes===L.FOOTPATHS?4:12;
    for(const r of routes){
      const pad=markings?bend:0;
      const pts=traceLane(L,r,2,pad);
      g.moveTo(pts[0].x,pts[0].z);
      for(let i=1;i<pts.length;i++)g.lineTo(pts[i].x,pts[i].z);
      for(const [id,at,dir] of [[r.a,r.start,1],[r.b,r.end,-1]]){
        if(dir>0?r.radiusA:r.radiusB)continue;
        if(!ends.has(id))ends.set(id,[]);
        ends.get(id).push({node:L.point(r,at),arm:L.point(r,at+dir*bend),axis:r.axis});
      }
    }
    // Tangent arcs soften the inside kerb too. Leave the markings clear
    // at T-junctions and crossroads, continuing round simple bends.
    for(const arms of ends.values()){
      if(markings&&arms.length!==2)continue;
      const {x,z}=arms[0].node;
      for(const a of arms)for(const b of arms){
        if(a===b||a.axis!=='x'||b.axis==='x')continue;
        g.moveTo(a.arm.x,a.arm.z);g.arcTo(x,z,b.arm.x,b.arm.z,bend);
      }
      if(markings&&arms[0].axis===arms[1].axis){
        g.moveTo(arms[0].arm.x,arms[0].arm.z);g.lineTo(arms[1].arm.x,arms[1].arm.z);
      }
    }
  };
  route(L.FOOTPATHS);edge('#594f39',5.2);edge('#d2b17a',3.75);
  route(L.ROADS);edge('#374439',L.ROAD_W+5.8);edge('#938e78',L.ROAD_W+4.5);
  edge('#a9a48b',L.ROAD_W+1);edge(mini?'#566572':'#4c575e',L.ROAD_W);
  if(!mini&&s>1.35){
    route(L.ROADS,true);
    g.setLineDash([3.2,5]);edge('rgba(239,224,185,.34)',.58);g.setLineDash([]);
    zebras(L,block);
  }
  for(const p of railStops)block(p.x-(p.east?1.65:7),p.z-(p.east?7:1.65),
    p.east?3.3:14,p.east?14:3.3,.65,'#bcc9c1');
  paintCountry(g,ctx,left,right);
  paintWoods(g,ctx,{left,right,top,bottom,mini});
  for(const {kind,id,address:p} of L.HOUSING_SITES||[]){
    if(kind!=='cottage')continue;
    const road=L.ROADS.find(r=>r.id==='Rz_4_1');
    const start=L.centre(road,p.entrance.z)+8;
    block(start,p.entrance.z-1.5,p.x-start,3,1.5,'#b2996e');
    const stage=ctx?.town?.council?.stage?.(id)||0;
    block(p.x-p.w/2,p.z-p.d/2,p.w,p.d,1,stage===4?'#bb9170':stage?'#82735a':'#4a6848');
  }
  // The real tree and hedge register keeps the copse, park and gardens
  // recognisable without adding invented features or using the world RNG.
  const world=ctx?.world?.W;
  if(!mini){
    for(const hedge of world?.hedges||[]){
      const {minX:x,minZ:z,maxX,maxZ}=hedge;
      if(z<top-3||z>bottom+3||maxX<left||x>right)continue;
      block(x,z,maxX-x+1,maxZ-z+1,1,'#324d34');
    }
    for(const {x,z,kind} of world?.gardens||[]){
      if(x<left-4||x>right+4||z<top-5||z>bottom+4)continue;
      const canopy=kind==='canopy',r=canopy?3.5:1.8;
      g.fillStyle=canopy?'#264a2e':'#4d7239';
      g.beginPath();g.ellipse(x,z,r,r*.8,0,0,7);g.fill();
      g.fillStyle=canopy?'#719343':kind==='bells'?'#c6b4df':'#a8bd62';
      g.beginPath();g.arc(x-.28,z-.42,r*(canopy ? .76 : .44),0,7);g.fill();
    }
    for(const tree of world?.trees||[]){
      const {x,z,kind}=tree,r=(tree.s||1)*(tree.planter?1.9:2.9);
      if(x<left-r||x>right+r||z<top-r||z>Math.min(bottom+r,sea))continue;
      g.fillStyle='#244234';g.beginPath();g.arc(x+.35,z+.72,r,0,7);g.fill();
      g.fillStyle=['#59824b','#638451','#4c7650','#827d43','#648352'][kind]||'#5b8056';
      g.beginPath();g.arc(x,z,r*.91,0,7);g.fill();
      g.fillStyle='rgba(218,236,149,.20)';g.beginPath();g.arc(x-r*.25,z-r*.32,r*.46,0,7);g.fill();
    }
  }
  function roof(p,col,inset=0){
    const x=p.x-p.w/2+inset,z=p.z-p.d/2+inset,w=p.w-2*inset,d=p.d-2*inset;
    if(x+w<left||x>right||z+d<top||z>bottom)return;
    block(x,z,w,d,1,col);
    if(mini)return;
    edge('#383f3b',.72);
    g.fillStyle='rgba(65,37,36,.23)';g.beginPath();
    g.moveTo(x,z+d);g.lineTo(x+w,z+d);g.lineTo(x+w,z);
    const hip=Math.min(w*.24,d*.39);
    g.lineTo(x+w-hip,z+d/2);g.lineTo(x+hip,z+d/2);g.fill();
    g.beginPath();g.moveTo(x+hip,z+d/2);g.lineTo(x+w-hip,z+d/2);edge('rgba(251,231,201,.45)',.48);
  }
  // The unlabelled terraces, workshops and outbuildings explain why
  // long roads line up with one frontage and swing away from the next.
  for(const b of ctx?.pixel?.buildings||ctx?.world?.buildings||[]){
    if(b.placeId||b.site||!Number.isFinite(b.minX)||b.w<2||b.d<2)continue;
    const p={x:(b.minX+b.maxX)/2,z:(b.minZ+b.maxZ)/2,w:b.w,d:b.d};
    if(b.w<5||b.d<5){
      if(!mini&&s>1)block(b.minX,b.minZ,b.w,b.d,.4,'#796857');
    }else roof(p,'#8e7560',.5);
  }
  for(const p of world?.stationRooms||[])roof(p,'#8b999c',.3);
  for(const p of world?.hospitalWings||[])roof(p,'#bc818e',.25);
  for(const r of L.RESIDENCES)roof(r,mini?'#a07864':'#a27b63',.6);
  for(const p of [...L.PLACES,...L.EXTRA_PLACES])roof(p,PLACE_COL[p.type]||'#ad9679');
  g.restore();
  if(mini)paintSea(g,L,{X,Z,s},w,h);
}

// Keep the water animated without redrawing the land under every frame of pins.
export function paintSea(g,L,{X,Z,s},w,h,t){
  const sy=Z(L.SEA_Z);
  if(sy>h)return;
  g.save();
  g.strokeStyle='rgba(190,225,235,.13)';g.lineWidth=1;
  if(t!=null)for(let i=0;i<9;i++){
    const y=sy+(12+i*17)*s;
    if(y>h)break;
    g.beginPath();
    for(let x=0;x<=w+14;x+=14)g.lineTo(x,y+Math.sin(x*.05+i+t*.8)*2);
    g.stroke();
  }
  g.translate(X(L.place('pier').center.x),sy);g.scale(s,s);
  const len=L.PIER_LENGTH;
  g.fillStyle='#a18761';g.strokeStyle='#604f40';g.lineWidth=1;
  g.beginPath();g.rect(-6,0,12,len);g.roundRect(-21,len,42,34,3);g.fill();g.stroke();
  g.fillStyle='#dbc18e';g.fillRect(-1.4,0,2.8,len+6);
  g.fillRect(-16.5,len+5,33,1.4);g.fillRect(-16.5,len+29,33,1.4);
  for(const side of [-1,1]){
    g.fillRect(side*16-.65,len+5,1.3,25);
    for(let z=16;z<len;z+=18)g.fillRect(side*5.6-.6,z-.6,1.2,1.2);
  }
  g.fillStyle='#724e39';for(const z of [35,62])g.fillRect(-4.4,z-1.6,2.8,3.2);
  g.fillStyle='#cca77c';g.fillRect(-12,len+11,24,16);
  g.fillStyle='#805e4d';g.fillRect(-12,len+19,24,8);
  g.restore();
}
