// Keep the original address pool and its order. Only end terraces can gain
// a second gate without moving a neighbour's party wall.
export function homeAlterations(houses) {
  return ['0_0_S3','3_1_S3','0_1_S3','0_0_N1','0_1_N1','0_2_N1'].map(key=>{
    const parent='res_'+key, p=houses.find(q=>q.id===parent);
    if(p.side==='N')return {id:'extension_'+parent,kind:'extension',parent,home:parent,
      name:p.name,beds:6,address:p};
    const home=parent+'_b', name=p.name.replace(/^\d+/,'$&B'), x=p.x+4.5;
    const address={...p,id:home,name,x,w:5.25,beds:3,entrance:{x,z:p.entrance.z}};
    return {id:'split_'+parent,kind:'split',parent,home,name,beds:3,address};
  });
}

// The original housing pool stays stable across new games and legacy saves.
// Reserve addresses permanently so builders can walk to unopened homes.
export function housingSites(places) {
  const sites = [];
  for (const z of [-36.5, 36.5]) for (const x of [205, 223]) {
    const n = sites.length + 1, id = 'east' + n, home = 'res_' + id;
    const name = n + ' Gorse Close';
    const address = { id:home, type:'residence', name, x, z:z-7.5, w:12, d:12, h:7,
      facing:0, side:'S', block:null, entrance:{x,z}, beds:4 };
    sites.push({ id, home, name, kind:'cottage', beds:4, address });
  }
  for (const [over,name] of [['market','Market Loft'], ['supermarket','Tidemark Loft'], ['library','Library Loft']]) {
    const p = places.find(p=>p.id===over), id = 'loft_' + over, home = 'flat_' + id;
    const entrance = { x:p.entrance.x+Math.cos(p.facing)*7, z:p.entrance.z-Math.sin(p.facing)*7 };
    const address = { ...p, id:home, type:'residence', name, w:4, d:4, flat:true, over,
      enterable:false, entrance, beds:2 };
    sites.push({ id, home, name, kind:'flat', beds:2, over, address });
  }
  return sites;
}

export function linkHousing(sites, nav, nearest) {
  for (const {address:p} of sites) {
    const {x,z} = p.entrance;
    const near = nearest(x,z);
    p.navNode = nav.add(x,z,'door:'+p.id);
    nav.link(p.navNode, near, { offPavement:true });
  }
}
