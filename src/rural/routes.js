import * as L from '../core/layout.js';
import { kerbs } from '../core/loading-bays.js';
import { country, spine, entries, fields } from '../core/countryside.js';
import { buildGraph } from '../life/graph.js';
import { paths as walks, parcels } from '../core/woodland.js';

const pt=(x,z)=>({x,z});
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const mix=(a,b,t)=>pt(a.x+(b.x-a.x)*t,a.z+(b.z-a.z)*t);
const paths=new Map(), lengths=new WeakMap();

// Shared paths are immutable. Index each once, including paths restored from JSON.
function measure(points){
  if(!lengths.has(points)){
    const sums=[0];
    for(let i=1;i<points.length;i++)sums.push(sums[i-1]+distance(points[i-1],points[i]));
    lengths.set(points,sums);
  }
  return lengths.get(points);
}
export function routeLength(points){return measure(points).at(-1);}
export function vehiclePose(points,progress){
  if(points.length<2)return {x:points[0]?.x??0,z:points[0]?.z??0,yaw:0};
  const sums=measure(points),s=Math.max(0,Math.min(progress,1))*sums.at(-1);
  let lo=0,hi=sums.length-1;
  while(hi-lo>1){
    const mid=(lo+hi)>>1;
    if(sums[mid]<s)lo=mid;else hi=mid;
  }
  const a=points[lo],b=points[hi];
  return {...mix(a,b,(s-sums[lo])/(sums[hi]-sums[lo]||1)),yaw:Math.atan2(b.x-a.x,b.z-a.z)};
}

// The gravel spine is four metres wide. Keep one metre left of its centre,
// easing back to the single track as the cab turns into a drive or gate.
export function keepLeft(pose){
  const {x,z,yaw}=pose;
  const dx=Math.abs(x-spine),hz=Math.cos(yaw);
  if(dx>=1.45||Math.abs(hz)<.001)return pose;
  const t=Math.min(Math.abs(hz),1-dx/1.45);
  const shift=t*t*(3-2*t);
  return {...pose,x:x+hz*shift,z:z-Math.sin(yaw)*shift};
}

// Round the corners of the narrow farm tracks, preserving the straight gate approaches.
function rounded(points,r=2){
  const p=points.filter((a,i)=>!i||distance(a,points[i-1])>0.001);
  if(p.length<3)return p;
  const out=[p[0]];
  for(let i=1;i<p.length-1;i++){
    const a=p[i-1],b=p[i],c=p[i+1];
    const u=mix(b,a,Math.min(.49,r/distance(a,b))),v=mix(b,c,Math.min(.49,r/distance(b,c)));
    for(let j=0;j<=6;j++){
      const t=j/6;
      out.push(mix(mix(u,b,t),mix(b,v,t),t));
    }
  }
  return [...out,p.at(-1)];
}

export const depotBays=[-237,-240,-243,-246].map(x=>({x,z:-68,yaw:Math.PI}));
const drives={};
for(const [id,{x,z}] of Object.entries(country)){
  const gate=['farm','coop','pasture','allotments'].includes(id);
  drives[id]=[pt(gate?spine+Math.sign(x-spine)*1.45:x,z)];
}
depotBays.forEach(({x,z},i)=>{drives['bay'+i]=[pt(x,z),pt(x,country.depot.z)];});
drives.barn=[pt(-211,33),pt(-211,36.5)];
drives.outside=drives.depot;

// Each forestry drive joins the same gravel spine. Cache gate-to-spine
// itineraries, trimming their shared tail on trips between two groves.
const key=p=>p.x+','+p.z;
const links=new Map();
for(const path of walks){
  for(const [i,p] of path.entries()){
    if(!links.has(key(p)))links.set(key(p),[]);
    if(i){
      links.get(key(p)).push(path[i-1]);
      links.get(key(path[i-1])).push(p);
    }
  }
}
const queue=walks.flat().filter(p=>p.x===spine);
const parent=new Map(queue.map(p=>[key(p),null]));
for(const p of queue)for(const q of links.get(key(p))){
  if(!parent.has(key(q))){parent.set(key(q),p);queue.push(q);}
}
const wooded=new Set();
for(const {gate,id} of parcels){
  const drive=drives[id]=[];
  for(let p=gate;p;p=parent.get(key(p)))drive.push(p);
  wooded.add(drive);
}

function track(a,b){
  const p=a.at(-1),q=b.at(-1);
  if(wooded.has(a)&&wooded.has(b)&&key(p)===key(q)){
    let i=a.length-1,j=b.length-1;
    while(i&&j&&key(a[i-1])===key(b[j-1])){i--;j--;}
    return [...a.slice(0,i+1),...b.slice(0,j).reverse()];
  }
  // Begin turning before the depot frontage so the outer bumper clears the wall.
  const apron=d=>d.length===2&&d[1].z===country.depot.z?[d[0],pt(d[1].x,d[1].z+.65)]:d;
  return [...apron(a),...(p.z===q.z?[]:[pt(spine,p.z),pt(spine,q.z)]),...apron(b).slice().reverse()];
}

let graph;
function stop(id){
  const [name,along]=kerbs[id],lane=graph.laneById.get(name);
  const s=lane.project(...(lane.dx?[along,lane.zs[0]]:[lane.xs[0],along])).s;
  return {lane,s};
}

// Ease out from a loading kerb over eight metres. Sample the same bends
// and junction turns as ordinary traffic, including the UK lane offsets.
function section(lane,start,end){
  const a=start??0,b=end??lane.len,n=Math.ceil((b-a)/2);
  const points=[];
  for(let i=0;i<=n;i++){
    const s=i===n?b:a+(b-a)*i/(n||1),p=lane.sample(s,{});
    const t=Math.max(0,1-Math.min(start==null?Infinity:s-a,end==null?Infinity:b-s)/8);
    const side=1.8*t*t*(3-2*t);
    points.push(pt(p.x+side*p.hz,p.z-side*p.hx));
  }
  return points;
}

// The four gravel links meet the west pavement beside the junctions.
function approach(drive,lane,outward){
  const node=graph.nodes.get(outward?lane.from:lane.to);
  const z=entries[node.l],laneZ=node.z+(outward?-1:1)*L.LANE_OFF;
  const p=lane.sample(outward?0:lane.len,{});
  const west=track(drive,[pt(-197,z)]);
  if(node.radius) {
    // Meet the west-facing shoulder of the bend at the farm track. Stay
    // with the directed lane's actual arc all the way to the tangent.
    const t=graph.turns.find(t=>outward?t.outLane===lane:t.inLane===lane);
    const entry=t.len*(t.inLane.dx ? .75 : .25),end=outward?t.len:0;
    const n=Math.ceil(Math.abs(end-entry)/1.6);
    const arc=Array.from({length:n+1},(_,i)=>{
      const q=t.sample(entry+(end-entry)*i/n,{});
      return pt(q.x,q.z);
    });
    const path=rounded([...west,...arc],2);
    return outward?path:path.reverse();
  }
  const cross=node.z+Math.sign(z-node.z)*3;
  const bend=lane.dx?[pt(-177,laneZ)]:[pt(-188,cross),pt(p.x,cross)];
  const path=rounded([...west,...bend,pt(p.x,p.z)],3);
  return outward?path:path.reverse();
}

function road(from,to){
  graph??=buildGraph(L);
  const a=drives[from],b=drives[to],start=a?null:stop(from),end=b?null:stop(to);
  if(start&&end&&start.lane===end.lane&&start.s<=end.s)return section(start.lane,start.s,end.s);

  // Dijkstra over directed lanes. A town stop may require circling the
  // block to approach on the correct side. Never reverse through a junction.
  const pending=new Map(),seen=new Set();
  let best=Infinity,result;
  function queue(lane,cost,prev,link){
    if(!seen.has(lane)&&cost<(pending.get(lane)?.cost??Infinity))pending.set(lane,{lane,cost,prev,link});
  }
  if(start)queue(start.lane,-start.s,null,[]);
  else for(const node of graph.nodes.values())if(node.k===0)for(const lane of node.lanesOut){
    const link=approach(a,lane,true);
    queue(lane,routeLength(link),null,link);
  }
  while(pending.size){
    let cur;
    for(const v of pending.values())if(!cur||v.cost<cur.cost)cur=v;
    const {lane,cost}=cur;
    if(cost>=best)break;
    pending.delete(lane);
    // A stop behind us on this lane requires returning via a legal turn.
    const behind=!cur.prev&&start&&end&&lane===end.lane;
    if(!behind)seen.add(lane);
    if(end?lane===end.lane&&!behind:graph.nodes.get(lane.to).k===0){
      const tail=end?[]:approach(b,lane,false);
      const total=cost+(end?end.s:lane.len)+routeLength(tail);
      if(total<best){best=total;result={cur,tail};}
    }
    for(const t of lane.nexts)queue(t.outLane,cost+lane.len+t.len,cur,t);
  }
  const parts=[result.tail];
  for(let c=result.cur;c;c=c.prev){
    parts.unshift(c.prev?section(c.link):c.link,
      section(c.lane,c.prev?null:start?.s,c===result.cur?end?.s:null));
  }
  return parts.flat();
}

function cached(key,make){
  if(!paths.has(key)){
    const p=make().filter((v,i,arr)=>!i||distance(v,arr[i-1])>.0001);
    paths.set(key,Object.freeze(p.map(Object.freeze)));
  }
  return paths.get(key);
}
export function route(from,to){
  return cached(from+'>'+to,()=>drives[from]&&drives[to]
    ?rounded(track(drives[from],drives[to])):road(from,to));
}

export function tractorRoute(site){
  return cached('tractor:'+site,()=>{
    const gate=drives[site][0],path=[gate];
    for(const {x0,x1,z0,z1,gate:z,crop} of fields){
      if(!crop||(crop==='veg'?'allotments':'farm')!==site)continue;
      const [near,far]=x1<spine?[x1-3,x0+3]:[x0+3,x1-3];
      path.push(pt(near,z));
      // One pass per pair of 1.5 m crop rows. Leave every fifth row
      // clear as a tramline, matching the beds in pixel/countryside.js.
      for(let first=z0+3;first<=z1-3;first+=7.5){
        const top=first+.75,bottom=Math.min(first+3.75,z1-2.2);
        path.push(pt(near,top),pt(far,top),pt(far,bottom),pt(near,bottom));
        if(first+7.5>z1-3&&bottom<z1-5){
          path.push(pt(near,z1-4),pt(far,z1-4),pt(far,z1-2.2),pt(near,z1-2.2));
        }
      }
      path.push(pt(near,z));
    }
    return rounded([...path,gate],1.65);
  });
}
