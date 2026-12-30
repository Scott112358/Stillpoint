import { parcels, paths, wooded } from '../core/woodland.js';
import { fields, uses } from '../town/land-use.js';

const headings={woodland:'forest trees wildlife',forestry:'timber lumber logging woodcutting',reserve:'protected sanctuary wildlife',
  dairy:'cows milk livestock',hens:'chickens eggs livestock',sheep:'wool livestock',house:'home housing residence',
  orchard:'apples farm',vegetables:'vegetables farm',wheat:'grain farm',power:'electricity',wind:'turbine energy'};
export function woodPlaces(ctx){
  return parcels.map(p=>{
    const a=ctx.town?.land?.get(p.id),use=a?.use||(p.protected?'reserve':'woodland');
    const trail=p.z< -150?'North':p.x<0?'West':'East';
    const developed=use!=='woodland'&&use!=='reserve';
    return {id:p.id,name:p.name+(developed?' · '+uses[use]:''),cat:'woods',kind:'place',door:p.gate,
      x:p.gate.x,z:p.gate.z,trail,major:p.protected||developed||use==='reserve',
      keywords:['woodland woods footpath trail',trail,trail==='West'?'West Lane':'',use,uses[use],headings[use],a?.stage==='building'?'construction':''].join(' ')};
  });
}

export function woodInfo(ctx,it){
  const a=ctx.town?.land?.get(it.id);
  const status=a?.stage==='building'?a.work+' / '+a.shifts+' shifts':
    a?.use==='forestry'?Object.keys(a.cuts||{}).length+' recovering':
    a?.stage==='open'?'In use':it.major?'Nature reserve':'Public wood';
  return {state:a?.stage==='building'?'maybe':'open',text:status+' · '+it.trail+' trail'};
}

// All strokes and plot outlines are in world metres on both map canvases.
export function paintWoods(g,ctx,{left,right,top,bottom,mini}){
  if(left>254||right< -248||top>158||bottom< -178)return;
  const stroke=(col,w)=>{g.lineWidth=w;g.strokeStyle=col;g.stroke();};
  const dot=(x,z,r,col)=>{g.fillStyle=col;g.beginPath();g.arc(x,z,r,0,7);g.fill();};
  const rect=(x,z,w,d,col,r=.5)=>{g.fillStyle=col;g.beginPath();g.roundRect(x,z,w,d,r);g.fill();};
  for(const p of parcels){
    const {x,z}=p;
    if(x<left-11||x>right+11||z<top-10||z>bottom+10)continue;
    const a=ctx?.town?.land?.get(p.id);
    if(wooded(a)){
      rect(x-9,z-7,18,14,'#274c3a',4);
      if(p.protected||a?.use==='reserve')stroke('#8dc199',.75);
      for(const tree of p.trees){
        const {x:u,z:v,index,kind,size}=tree,cut=a?.cuts?.[index];
        if(cut){
          const age=cut.planted==null?0:Math.max(1,ctx.time.day-cut.planted);
          dot(u,v,age ? .75+age*.11 : .72,age?'#add077':'#b88453');
          continue;
        }
        const r=2.05*size;
        dot(u,v,r,['#629450','#497d56','#729948','#407262'][kind]);
        if(!mini)dot(u-r*.24,v-r*.26,r*.54,'#b8dd833e');
      }
    }else if(a.stage==='building'){
      rect(x-8,z-6,16,12,'#986e45');
      stroke('#eebc68',.85);
      for(const s of [-5,0,5])rect(x+s-.4,z-5,.8,10,'#e4c197');
    }else if(fields.includes(a.use)){
      rect(x-8,z-6,16,12,'#708f48');stroke('#eaca92',.8);
      if(a.use==='orchard'){
        for(const dx of [-5,-2,2,5])for(const dz of [-4,0,4])dot(x+dx,z+dz,1.55,'#355d32');
      }else if(a.use==='wheat'||a.use==='vegetables'){
        for(let i=-6;i<=6;i+=2)rect(x+i-.6,z-5,1.2,10,a.use==='wheat'?'#e9bf59':'#a7c741');
      }else rect(x-6.5,z-5,4,3,'#bd8861');
    }else{
      rect(x-8,z-6,16,12,a.use==='house'?'#ad5d44':'#597184');stroke('#263843',.7);
      rect(x-8,z-6,16,5.8,a.use==='house'?'#de966b':'#97b0be');
      rect(x-1.2,z+4.6,2.4,1.4,'#fff2bc');
    }
  }
  g.beginPath();
  for(const [first,...rest] of paths){
    g.moveTo(first.x,first.z);
    for(const q of rest)g.lineTo(q.x,q.z);
  }
  stroke('#3c4530',3.4);stroke('#cfb27a',1.85);
}
