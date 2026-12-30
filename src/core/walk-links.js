import {greenPaths} from './green.js';
import {centre} from './lanes.js';
import {HS} from '../world/houseplan.js';
import {barn} from './countryside.js';
import {woodlandBends} from './woodland.js';

// Extend the save-stable network after the original allocation. An existing
// edge keeps its index when it gains a turn or a better point of attachment.
export function finishWalks(nav,frontages,extras,sites,nearest,roads,mews){
  const {nodes:N,edges:E,add,link}=nav;
  const named=new Map(N.map(n=>[n.tag,n.id]));
  const position=p=>add(p.x,p.z,'walk');
  const edge=(a,b)=>N[a].adj.find(i=>E[i].a===b||E[i].b===b);
  const join=(a,b)=>{
    if(a!==b&&edge(a,b)==null)link(a,b,{offPavement:true});
  };
  const replace=(i,a,b)=>{
    if(i==null)return join(a,b);
    const e=E[i];
    if(e.a===a&&e.b===b||e.a===b&&e.b===a)return;
    for(const id of [e.a,e.b])N[id].adj.splice(N[id].adj.indexOf(i),1);
    Object.assign(e,{a,b,len:Math.hypot(N[a].x-N[b].x,N[a].z-N[b].z)});
    N[a].adj.push(i);N[b].adj.push(i);
  };
  nav.publicWalks=[];
  let show=false;
  function run(points,i){
    if(show)nav.publicWalks.push(points.map(i=>N[i]));
    for(let j=1;j<points.length;j++){
      if(j===1&&i!=null)replace(i,points[0],points[1]);
      else join(points[j-1],points[j]);
    }
  }
  const step=(x,z)=>position({x,z});
  const street=(x,z)=>nearest(x,z,n=>n.tag==='corner'||n.tag==='footpath'||!n.tag);
  const destination=id=>named.get('place:'+id);
  const redirect=(id,...points)=>run([id,...points],N[id].adj[0]);
  for(const p of extras){
    p.navNode=add(p.entrance.x,p.entrance.z,'door:'+p.id);
    named.set('door:'+p.id,p.navNode);
  }
  for(const {id,start,end,shared,via=[],site} of frontages){
    if(site&&!shared)continue;
    const door=position(end),target=shared?named.get('door:'+shared):street(start.x,start.z);
    if(shared){
      const turn=via.map(position).reverse();
      redirect(door,...turn,target);
    }else{
      const corner=Math.hypot(N[target].x-start.x,N[target].z-start.z)>.65?[position(start)]:[];
      redirect(door,...via.map(position).reverse(),...corner,target);
    }
  }
  for(const s of sites)if(s.kind==='split'){
    redirect(s.address.navNode,named.get('door:'+s.parent));
  }
  const home=N[named.get('door:home')];
  join(home.id,add(home.x+(HS.DX0+HS.DX1)/2,home.z,'door:flat3-landing'));
  for(const path of greenPaths){
    const points=path.map(position);
    run(points,edge(points[0],points.at(-1)));
  }
  for(const path of mews)run(path.map(position));
  const end=mews[0].at(-1);
  join(position(end),street(end.x,end.z));
  // Walk either side of the fountain, around the harbourmaster's hut
  // and past the lighthouse, instead of taking a chord through them.
  show=true;
  const east=street(81,0),square=destination('square');
  for(const d of [-1,1]){
    const row=[square,step(55,d*3),step(59,d*6),step(67,d*6),step(72,d*3),east];
    if(d<0)redirect(...row);else run(row);
  }
  const quay=destination('marina');
  redirect(quay,step(139.5,78),step(139.5,67),street(136,53));
  run([quay,step(131.5,116),step(131.5,124),street(130,126)]);
  // Access the tram via the existing central gap between the four offices.
  const station=roads.find(r=>r.id==='Rx_1_0');
  const rear=centre(station,-45)+8.5;
  const offices=[['parcels',-71],['mess',-55],['signals',-35],['stores',-19]];
  const yard=step(-45,-107.2);
  const [a,b,c,d]=offices.map(([id,x])=>add(x,-107.2,'door:'+id));
  run([a,b,yard,c,d]);run([yard,step(-45,rear),street(-45,rear)]);
  const promenade=destination('promenade'),pier=destination('pier');
  const turn=street(191,144);
  run([step(213,141),step(210,145),step(N[turn].x,145),turn]);
  const arch=step(-45,164);
  redirect(pier,arch,street(-45,143.5));
  // Continue beyond the halfway kiosks to the pavilion and the two
  // viewing sides of its head, keeping the route outside the building.
  const head=step(-45,262);
  run([pier,head]);
  for(const sign of [-1,1]){
    const x=-45+16*sign;
    run([head,step(x,262),step(x,286),step(-45,286)]);
  }
  // Thread the sea side of the shelters and the ice-cream kiosk.
  // This is an open paved promenade, so no extra surface is needed.
  run([street(-182,145),step(-182,164),step(-140,164),step(-75,164),
    step(-62,167),arch,step(-20,164),promenade]);
  run([promenade,step(12,164),step(60,164),step(170,164),step(198,164),step(210,145)]);
  const chip=named.get('door:chippy');
  run([chip,step(-20,164)]);
  show=false;
  for(const path of woodlandBends){
    const points=path.map(position);
    run(points,edge(points[0],points.at(-1)));
  }
  // The tractor yard is a public destination. The barn has its own door.
  run([destination('barn'),step(barn.x,33),add(barn.x,barn.z,'door:barn')]);
}
