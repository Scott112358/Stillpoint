import { point } from './lanes.js';

// Each named frontage gets one perpendicular connection, on the side it
// actually faces. Upstairs households still have their own working address
// and bell. Share the approach, then turn along the threshold.
export function frontagePaths(lanes,buildings,flats,sites,gates,sw){
  const byId=new Map(lanes.map(r=>[r.id,r])),paths=[];
  for(const p of buildings){
    if(!p.block)continue; // The chip shop opens directly onto the promenade.
    const [i,j]=p.block,side=p.side,h=side==='N'||side==='S';
    const lane=byId.get('R'+(h?'x':'z')+'_'+(i+(side==='E'))+'_'+(j+(side==='S')));
    const end=p.entrance,s=end[lane.axis];
    const start=point(lane,s,lane.walk?0:sw*(side==='E'||side==='S'?-1:1));
    // Mill Lane has a bus shelter across the gym frontage.
    if(p.id==='gym')start.z+=3.4;
    paths.push({id:p.id,lane,start,end,side,via:p.id==='gym'?[{x:end.x-1.25,z:start.z}]:[]});
  }
  for(const gate of gates){
    const h=Math.abs(gate.z)===34;
    const lane=byId.get(h?'Rx_1_'+(gate.z<0?1:2):'Rz_'+(gate.x<-45?1:2)+'_1');
    const start=point(lane,gate[lane.axis],lane.walk?0:sw);
    paths.push({id:'gate',lane,start,end:gate});
  }
  for(const p of [...flats,...sites.map(s=>s.address)]){
    const site=sites.find(s=>s.home===p.id);
    if(site?.kind==='split'){
      const front=paths.find(t=>t.id===site.parent);
      paths.push({id:p.id,side:p.side,start:front.end,end:p.entrance,via:[],site:site.id});
    }
    if(p.over==='home'||!p.over)continue; // Separate Alma Terrace doors face the pavement.
    const front=paths.find(t=>t.id===p.over);
    if(!front)continue;
    const dx=p.over==='bank'||p.over==='library'?-2:0;
    const via=dx?[{x:front.end.x+dx,z:front.end.z},{x:p.entrance.x+dx,z:p.entrance.z}]:[];
    paths.push({id:p.id,side:p.side,shared:p.over,start:front.end,end:p.entrance,via,
      site:site?.id});
  }
  return paths;
}
