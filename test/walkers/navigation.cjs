'use strict';
// This function runs in the browser. Only the route is returned. No game
// objects are written to and no movement is inferred from a planned path.
function plan({goal,radius,avoid=[],fine=false,game=globalThis.g,staticOnly=false}){
  const {world,layout,player}=game, start=player.position;
  // A 90 cm doorway gives a player of radius .4 just 10 cm of clearance.
  const house=world.home?.house?.roomAt(start) || world.home?.house?.roomAt(goal) ||
    (world.home?.house&&world.blocked(start.x,start.z,.39999)&&
      Math.hypot(start.x-world.doorOf('home').x,start.z-world.doorOf('home').z)<2);
  const step=house?.09:fine?.24:.45, B=layout.BOUNDS, max=fine?40000:65000;
  const room=world.isIndoors(goal.x,goal.z,goal.y??world.groundHeight(goal.x,goal.z));
  const crossings=layout.NAV?.edges.filter(e=>e.crossing).map(e=>{
    const a=layout.NAV.nodes[e.a],b=layout.NAV.nodes[e.b];
    return [Math.min(a.x,b.x)-1.6,Math.max(a.x,b.x)+1.6,Math.min(a.z,b.z)-1.6,Math.max(a.z,b.z)+1.6];
  })||[];
  const people=(game.npcs?.list||[]).filter(n=>!n.hidden&&n.position&&
    Math.hypot(n.position.x-start.x,n.position.z-start.z)<10);
  const closed=new Set(),known=new Map(),queue=[];
  const key=(i,j)=>(i+4096)*8192+j;
  const dist=(x,z)=>Math.hypot(goal.x-x,goal.z-z);
  const limit=Math.max(30,dist(start.x,start.z)*2.3+18);
  function push(n){
    let k=queue.length;
    while(k>0){
      const parent=(k-1)>>1;
      if(queue[parent].f<=n.f)break;
      queue[k]=queue[parent];k=parent;
    }
    queue[k]=n;
  }
  function pop(){
    const head=queue[0],tail=queue.pop();
    if(queue.length){
      let i=0;
      while(2*i+1<queue.length){
        let k=2*i+1;
        if(k+1<queue.length&&queue[k+1].f<queue[k].f)k++;
        if(tail.f<=queue[k].f)break;
        queue[i]=queue[k];i=k;
      }
      queue[i]=tail;
    }
    return head;
  }
  function clear(x,z){
    if(!world.blocked(x,z,.39999))return true;
    // The broad-phase boxes include corners where a circular player already
    // fits. Check the actual rounded contact before ruling out a tight turn.
    if(!house||Math.hypot(start.x-x,start.z-z)>.55)return false;
    const point=world.collide(x,z,.4,undefined,start.y);
    return Math.hypot(x-point.x,z-point.z)<.00001;
  }
  function cell(i,j){
    const id=key(i,j);
    if(known.has(id))return known.get(id);
    const x=start.x+i*step,z=start.z+j*step,d=dist(x,z);
    let point=null;
    if((!i&&!j)||(x>B.x0 && x<B.x1 && z>B.z0 && z<B.z1 && d<limit &&
      clear(x,z) && (staticOnly||!game.life.solid.overlaps(x,z,.4)) &&
      world.groundHeight(x,z,start.y)>-.55)){
      let cost=1;
      if(layout.isOnRoad(x,z))cost=crossings.some(c=>x>c[0]&&x<c[1]&&z>c[2]&&z<c[3])?1.15:2.4;
      if(world.blocked(x,z,.64))cost+=.36;
      if(people.some(n=>Math.hypot(n.position.x-x,n.position.z-z)<.75))cost+=4;
      if(avoid.some(p=>Math.hypot(p.x-x,p.z-z)<.68))cost+=10;
      point={id,i,j,x,z,d,cost,best:Infinity};
    }
    known.set(id,point);return point;
  }
  const origin=cell(0,0);
  let closest=origin;
  origin.best=0;push({...origin,f:0});
  const spot=n=>({x:+n.x.toFixed(3),z:+n.z.toFixed(3)});
  while(queue.length&&closed.size<max){
    const n=pop();
    if(closed.has(n.id))continue;
    closed.add(n.id);
    if(n.d<closest.d)closest=n;
    if(n.d<=radius&&world.isIndoors(n.x,n.z,start.y)===room){
      const turns=[spot(n)];
      for(let a=n;a.prev;a=a.prev){
        if(a.prev.prev&&(a.di!==a.prev.di||a.dj!==a.prev.dj))turns.push(spot(a.prev));
      }
      return {path:turns.reverse(),expanded:closed.size};
    }
    for(let di=-1;di<=1;di++)for(let dj=-1;dj<=1;dj++){
      if(closed.has(key(n.i+di,n.j+dj)))continue;
      const c=cell(n.i+di,n.j+dj);
      if(!c)continue;
      if(di&&dj&&(!cell(n.i+di,n.j)||!cell(n.i,n.j+dj)))continue;
      const turn=n.prev&&(di!==n.di||dj!==n.dj);
      const cost=n.best+step*(di&&dj?Math.SQRT2:1)*c.cost+(turn?.48:0);
      if(cost>=c.best)continue;
      c.best=cost;
      push({...c,di,dj,prev:n,f:cost+c.d*1.16});
    }
  }
  return {path:null,closest:spot(closest),expanded:closed.size,capped:closed.size>=max};
}

function observe(){
  const p=g.player,{x,y,z}=p.position;
  return {x,z,y,prompt:p.promptTarget?.id,labels:p.acts?.map(a=>a.label),
    forward:{x:p.forward.x,z:p.forward.z},room:g.world.isIndoors(x,z,y),
    homeRoom:g.world.home?.house?.roomAt(p.position),frame:g.stats.frame,modal:g.ui.modalOpen,enabled:p.controlsEnabled,riding:!!p.riding,state:p.state};
}
function obstacles({goal,at}){
  return [at,goal].map(({x,z})=>({
    x,z,blocked:g.world.blocked(x,z,.399),
    vehicle:g.life.solid.overlaps(x,z,.45)?.id,
    people:g.npcs.list.filter(n=>!n.hidden&&n.position&&Math.hypot(n.position.x-x,n.position.z-z)<1.2).map(n=>n.id),
    walls:g.world.nearColliders(x,z,1).filter(c=>!c.walkable&&x>=c.minX-1&&x<=c.maxX+1&&z>=c.minZ-1&&z<=c.maxZ+1)
      .slice(0,5).map(c=>[c.minX,c.maxX,c.minZ,c.maxZ]),
  }));
}
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
function keys(p,a){
  const x=a.x-p.x,z=a.z-p.z, d=Math.hypot(x,z),result=[];
  if(Math.abs(x)>d*.38)result.push(x>0?'d':'a');
  if(Math.abs(z)>d*.38)result.push(z>0?'s':'w');
  return result;
}
function createNavigation(t){
  const read=()=>t.read(observe);
  // Short keyboard taps are deliberately extended to 130 ms. For a smaller
  // correction use the game's own analogue stick, if visible and uncovered.
  async function nudge(p,a,d){
    const scale=Math.max(.12,Math.min(1,d/.88))*52/d;
    const point=await t.read(({dx,dz})=>{
      const stick=document.querySelector('.sp-stick'),r=stick?.getBoundingClientRect();
      if(!r?.width)return;
      const x=r.left+r.width/2+dx,y=r.top+r.height/2+dz;
      if(stick.contains(document.elementFromPoint(x,y)))return {x,y};
    },{dx:(a.x-p.x)*scale,dz:(a.z-p.z)*scale});
    if(!point)return false;
    t.note('stick',point);
    await t.page.mouse.move(point.x,point.y);
    try{await t.page.mouse.down();await t.wait(242)}finally{await t.page.mouse.up()}
    return true;
  }
  async function face(goal){
    let p=await read();
    for(let i=0;i<3;i++){
      const d=distance(p,goal);
      if(d<.3||((goal.x-p.x)*p.forward.x+(goal.z-p.z)*p.forward.z)/d>.5)break;
      if(!await nudge(p,{x:p.x+(goal.x-p.x)*.14/d,z:p.z+(goal.z-p.z)*.14/d},.14))
        await t.hold(keys(p,goal),132);
      await t.wait(185);p=await read();
    }
    return p;
  }
  async function walk(goal,{radius=.7,label='walk',target,timeoutMs}={}){
    goal={x:goal.x,z:goal.z,y:goal.y};
    t.check([goal.x,goal.z,radius].every(Number.isFinite)&&radius>0,'valid walk goal',{goal,radius},'navigation');
    const targets=target?[target].flat():[],start=await read(),history=[],avoid=[];
    const {room,solid}=await t.read(a=>({
      room:g.world.isIndoors(a.x,a.z,a.y??g.world.groundHeight(a.x,a.z)),
      solid:g.world.blocked(a.x,a.z,0)
    }),goal);
    const end=Date.now()+(timeoutMs??Math.max(25000,18000+distance(start,goal)*700));
    let p=start,stalls=0,misses=0,turns=0,speed=1,faces=0;
    const details=()=>({label,goal,room,radius,start,position:p,targets,turns,avoid,history});
    if(solid&&radius<.39)t.check(false,'Clear standing position at destination',
      {...details(),obstacles:await t.read(obstacles,{goal,at:p})},'obstructed');
    while(Date.now()<end&&turns++<140){
      if(distance(p,goal)<=radius&&p.room===room){
        if(Number.isFinite(goal.y))t.check(Math.abs(goal.y-p.y)<1.5,'On requested floor',details(),'wrong-floor');
        if(!targets.length||targets.includes(p.prompt)){
          t.note('walked',{label,goal,from:[start.x,start.z],to:[p.x,p.z],turns,detours:avoid.length,prompt:p.prompt});
          return p;
        }
        if(++faces>2)t.check(false,'expected prompt at destination',details(),'prompt');
        p=await face(goal);await t.wait(110);p=await read();continue;
      }
      t.check(!p.modal && !p.riding && p.enabled!==false,'movement controls available',details(),'controls');
      const fine=misses>0||distance(p,goal)<7||stalls>0;
      const result=await t.read(plan,{goal,radius,avoid,fine});
      if(!result.path){
        history.push(result);
        if(++misses>2){
          const report={...details(),obstacles:await t.read(obstacles,{goal,at:result.closest})};
          if(result.capped)t.defer('Path search budget reached',report);
          if((await t.read(plan,{goal,radius,fine,staticOnly:true})).path)t.defer('Vehicle occupying the route',report);
          t.check(false,'Reachable route through mapped walking space',report,'obstructed');
        }
        await t.wait(360);p=await read();continue;
      }
      misses=0;
      const a=result.path[0],d=distance(p,a),buttons=keys(p,a);
      const sprint=d>4;
      if(sprint)buttons.unshift('Shift');
      const v=sprint?7.4:4.1;
      const ms=Math.round(Math.max(132,Math.min(1550,(d/v+.046)*1000/speed)));
      const analogue=d<.8&&await nudge(p,a,d);
      if(!analogue){
        if(d<.33&&result.path.length>1)await t.hold(keys(p,result.path[1]),150);
        else await t.hold(buttons,ms);
      }
      await t.wait(170);
      const next=await read(),travel=distance(next,p);
      if(ms>480&&travel>1)speed=Math.min(1.15,Math.max(.4,speed*.65+.35*travel/(v*(ms/1000-.05))));
      history.push({x:p.x,z:p.z,buttons:analogue?'stick':buttons,ms:analogue?242:ms,travel,frames:next.frame-p.frame,route:result.path.slice(0,4)});
      if(history.length>7)history.shift();
      if(travel<.09 || (history.length>=5&&distance(history.at(-5),next)<.32)){
        avoid.push({x:p.x+(a.x-p.x)*.7/d,z:p.z+(a.z-p.z)*.7/d});
        if(++stalls>=4||avoid.length>=10){
          const report={...details(),next,obstacles:await t.read(obstacles,{goal:a,at:p})};
          if(report.obstacles.some(o=>o.people.length||o.vehicle))t.defer('People or vehicles near obstructed route',report);
          if(history.slice(-4).some(s=>s.frames<2))t.defer('Too few simulation frames for movement',report);
          if(history.slice(-4).some(s=>s.travel>.15))t.defer('Movement failed to converge on route',report);
          t.check(false,'Movement after repeated directional input',report,'stuck');
        }
        await t.wait(260);
      }else stalls=0;
      p=next;
    }
    t.defer('Walking time or input budget reached',details());
  }
  return {walk,face};
}
module.exports={createNavigation,plan};
