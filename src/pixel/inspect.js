// Point at a room to read its occupants, a service notice or the linked household ledger.
const names={larder:'Back pantry',utility:'Wash house',store:'Cycle and tool shed',cooperative:'Community larder',
  shelter:'Promenade shelter',beachhut:'Beach hut',lighthouse:'Lighthouse',harbourmaster:'Harbour office',
  pavilion:'Pier pavilion',clock:'Clock tower',ices:'Ices',pier_kiosk:'Doughnuts',fortune:'Fortune teller'};

export function supplies(ctx,b) {
  const h=ctx.econ?.householdInfo?.(b.serves);
  if(!h)return '';
  if(b.use==='utility')return Math.floor(h.pantry.health)+' household supplies';
  if(b.use==='store')return h.car?'Family car · '+Math.floor(h.tank)+' litres':'No family car · travelling on foot or by bus';
  return Math.floor(h.pantry.food)+' food portions · '+Math.floor(h.pantry.drink)+' drinks';
}

export function inspector(ctx,api,on,blocked) {
  const tip=document.createElement('div'), title=document.createElement('strong'), body=document.createElement('div');
  tip.className='sp-room-reading';
  tip.style.cssText='position:fixed;z-index:52;pointer-events:none;max-width:min(290px,75vw);padding:10px 14px;border-radius:10px;background:rgba(22,28,34,.96);border:1px solid #cbb38580;box-shadow:0 3px 12px #14151955;font:14px/1.45 system-ui;color:#f4eddb;white-space:pre-line';
  title.style.color='#f3cf8f'; tip.hidden=true; tip.append(title,body); document.body.append(tip);
  let mouse, last=0;
  const excluded=e=>e.target.closest?.('aside,button,select,input,a,.sp-panel,.sp-phone,.sp-dlg');
  on(window,'pointermove',e=>{mouse=excluded(e)?null:{x:e.clientX,y:e.clientY};});
  on(window,'blur',()=>{mouse=null;tip.hidden=true;});
  on(document,'pointerleave',()=>{mouse=null;tip.hidden=true;});
  function read(x,y) {
    if(!api.xray || blocked() || !ctx.ui.gameStarted)return;
    const p=api.unproject(x,y);
    let best=0.93, person, actor;
    for(const n of ctx.npcs.list) {
      if(n.despawned || ctx.rooms.obscured(n))continue;
      const v=ctx.rooms.visible(n);
      if(v?.private || (!v && ctx.rooms.position(n)))continue;
      if(!v && (n.hidden || n.extHidden || !n.inside || !n.position))continue;
      const a=v || n.position, d=Math.hypot(a.x-p.x,(a.z-p.z-(v?.pose==='lie'?0.45:0.72))*0.72);
      if(d<best){person=n;actor=v;best=d;}
    }
    if(person) {
      const act=actor?.label || ctx.lives?.status?.(person.id)?.activity || person.jobKey;
      const place=actor?.name || ctx.layout.place(person.at)?.name;
      return {name:person.name, text:[act,place,person.role!=='story'?'Click to follow':''].filter(Boolean).join('\n'),person};
    }
    const r=api.statics.recs.find(({b,mode,h,int})=>h && mode==='open' && int?.a && p.x>=b.minX && p.x<b.maxX && p.z>=b.minZ && p.z<b.maxZ);
    if(!r)return;
    const b=r.b, u=(r.int.floor===2?b.flats:b.units)?.find(a=>p.x-b.minX<a.x1 &&
      (!(a.loft||a.attic) || (p.x>=b.minX+a.x0 && p.z>=b.minZ+a.z0-1.75 && p.z<=b.minZ+a.z1)));
    if(!u && r.int.floor===2 && (b.flats?.[0]?.loft||b.flats?.[0]?.attic))return;
    const board=ctx.world.W.annexes?.[b.annex];
    if(board)return {name:board.label,text:'Click to read',board};
    if(u) {
      const people=ctx.npcs.list.filter(n=>!n.despawned && n.home===u.id);
      const here=[...ctx.rooms.residents].filter(([,v])=>v.unit?.id===u.id&&v.floor===r.int.floor).map(([n,v])=>n.first+' · '+(v.private?'in the bathroom':v.label));
      return {name:u.name,text:here.join('\n') || (people.length || u.id==='nell_home'?'Out at the moment':'Vacant')};
    }
    if(b.use) {
      const status=b.use==='clock'?ctx.time.clockString():b.serves && b.use!=='cooperative'?
        [ctx.layout.place(b.serves)?.name,supplies(ctx,b)].filter(Boolean).join('\n'):
        ({cooperative:'Bring a loaf to share at the door',pier_kiosk:'Fresh doughnuts · £1.50',fortune:'A reading from village life',
          lighthouse:ctx.world.weather+' · '+ctx.glass.temperature+'°C',harbourmaster:'Local weather and sea conditions',
          ices:'Serving 10 am to 7 pm when staffed',pavilion:'Music and dancing'})[b.use] || 'A place to rest';
      return {name:names[b.use],text:status};
    }
    const here=ctx.npcs.list.filter(n=>n.at===b.placeId && n.inside && !n.hidden && !n.despawned);
    const status=here.slice(0,5).map(n=>n.first+' · '+(ctx.lives?.status?.(n.id)?.activity || n.jobKey));
    if(here.length>5)status.push('and '+(here.length-5)+' more');
    if(b.flats)status.push('Shift + X · upstairs');
    return {name:b.name,text:status.join('\n')};
  }
  function select(e){
    if(e.button!==0 || excluded(e))return;
    const h=read(e.clientX,e.clientY);
    if(h?.board)h.board.action();
    else if(h?.person && !ctx.observer?.active && h.person.role!=='story')ctx.observer?.open(h.person.id);
    else return;
    e.stopImmediatePropagation();mouse=null;tip.hidden=true;
  }
  // The first finger of a pinch must never open an inspection by itself.
  const fingers=new Set();let tap;
  on(window,'pointerdown',e=>{
    if(e.pointerType!=='touch')return select(e);
    fingers.add(e.pointerId);
    tap=fingers.size===1&&api.xray&&!blocked()&&!excluded(e)?e:null;
  },true);
  on(window,'pointerup',e=>{
    fingers.delete(e.pointerId);
    if(tap?.pointerId!==e.pointerId)return;
    const start=tap;tap=null;
    if(Math.hypot(e.clientX-start.clientX,e.clientY-start.clientY)<8)select(e);
  },true);
  on(window,'pointercancel',e=>{tap=null;fingers.delete(e.pointerId)},true);
  on(window,'blur',()=>{tap=null;fingers.clear()});
  function inspect() {
    if(!mouse || !api.xray || blocked()){tip.hidden=true;return;}
    if(performance.now()-last<100)return;
    last=performance.now();
    const h=read(mouse.x,mouse.y);
    if(!h?.name){tip.hidden=true;return;}
    tip.hidden=false;
    if(title.textContent!==h.name)title.textContent=h.name;
    if(body.textContent!==h.text)body.textContent=h.text;
    tip.style.left=Math.max(4,Math.min(innerWidth-tip.offsetWidth-8,mouse.x+20))+'px';
    tip.style.top=Math.max(4,Math.min(innerHeight-tip.offsetHeight-8,mouse.y+20))+'px';
  }
  return {inspect,dispose:()=>tip.remove()};
}
