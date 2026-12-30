import { fmtH, cap } from '../town/util.js';

const page='ecosystem';
const percent=n=>Math.round(100*(n||0))+'%';
const source=s=>s==='jev'?'Jev':s==='player'?'Player':'Local';
const familyName=(ctx,f)=>ctx.animals.get(f.leader)?.name||cap(f.species);
const rank=f=>(f.displaced?4:0)+(f.action==='raid'?3:0)+(f.young?1:0)+(f.species==='fox'?1:0);
const where=(ctx,id)=>ctx.layout?.place?.(id)?.name||
  (/^(wood_\d+|coop|pasture|farmshop)$/.test(id)?ctx.town?.rural?.name?.(id):id);

// Camera follows an individual. A waypoint is a snapshot of the sighting.
export function wildlifeFocus(ctx,id){
  const f=ctx.ecology?.families.find(f=>f.id===id);
  const a=f&&ctx.animals.get(f.leader);
  if(!a||a.hidden||a.alive===false)return null;
  return {x:a.position.x,z:a.position.z,label:a.name||cap(f.species)};
}

export function ecosystemView(ctx,path,add){
  const families=ctx.ecology.list();
  const events=ctx.ecologyJev.history;
  const link=(text,to,parent)=>{add('button',text,'ob-link',parent).dataset.page=to;};
  const nested=path.slice(page.length+1);
  link(nested?'‹  Living ecosystem':'‹  Back to village',nested?page:'village');
  function entry(e,follow=false){
    const card=add('div','','ob-path-now');
    const place=e.site&&where(ctx,e.site);
    const at='Day '+(1+Math.floor(e.at/86400))+'  ·  '+fmtH(Math.floor(e.at/60)/60);
    add('div',at+'  ·  '+source(e.source),'ob-path-title',card);
    add('p',e.text,'',card);
    if(place)add('div',place,'ob-sub',card);
    const f=follow&&families.find(f=>f.id===e.family);
    if(f)link('Follow '+familyName(ctx,f)+'  ›',page+'/'+f.id,card);
  }
  if(nested==='log'){
    add('h3','Field notes');
    if(!events.length)add('p','The first sightings and reports will appear here.');
    for(const e of events.slice(-32).reverse())entry(e,true);
    return;
  }
  if(nested){
    const f=families.find(f=>f.id===nested);
    if(!f){add('p','This family has left the area.');link('Field notes  ›',page+'/log');return;}
    const name=familyName(ctx,f);
    add('h3',name+(f.members.length>1?' and family':''));
    add('p',(f.displaced?'Displaced from ':'Home at ')+(f.homeName||where(ctx,f.lastHome)||'the woodland edge'));
    const card=add('div','','ob-path-now');
    add('div',cap(f.action)+'  ·  Last choice '+source(f.source),'ob-path-title',card);
    add('p',f.reason||'Sheltering.','',card);
    add('div','Hunger '+percent(f.hunger),'ob-sub',card);
    if(!f.displaced)add('div','Home food '+percent(f.food)+'  ·  Cover '+percent(f.cover),'ob-sub',card);
    const mark=add('button','Mark this sighting on the map','ob-link');
    mark.onclick=()=>{
      const pos=wildlifeFocus(ctx,f.id);
      if(pos){ctx.observer.close();ctx.ui.setWaypoint({x:pos.x,z:pos.z,name:pos.label+' sighting'});}
    };
    for(const id of f.members){
      const a=ctx.animals.get(id);
      if(a)add('div',a.name+'  ·  '+a.ageDays+' days old'+(a.young?'  ·  Young':''),'ob-sub');
    }
    add('h3','Recent encounters');
    const visits=events.filter(e=>e.family===f.id).slice(-8).reverse();
    for(const e of visits)entry(e);
    if(!visits.length)add('p','No encounters recorded yet.');
    link('All field notes  ›',page+'/log');
    return;
  }
  const total=families.reduce((sum,f)=>sum+f.members.length,0);
  const displaced=families.filter(f=>f.displaced).length;
  add('h3','Living ecosystem');
  add('p',[cap(families[0]?.season),total+' wild animals',displaced+' displaced '+(displaced===1?'family':'families')].filter(Boolean).join('  ·  '),'ob-sub');
  link('Field notes and village responses  ›',page+'/log');
  if(events.length){
    const latest=events.slice().reverse().find(e=>e.kind!=='decision')||events.at(-1);
    entry(latest,true);
  }
  add('h3','Follow a family');
  for(const f of families.slice().sort((a,b)=>rank(b)-rank(a))){
    const label=familyName(ctx,f)+(f.young?' + '+f.young+' young':'');
    link(label+'  ·  '+(f.displaced?'Displaced':f.homeName||cap(f.action))+'  ›',page+'/'+f.id);
  }
}
