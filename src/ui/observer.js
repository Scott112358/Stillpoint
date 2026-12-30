import { loftFocus } from '../pixel/art/lofts.js';
import { aboveUmbrella } from '../npc/umbrella.js';
import { portrait } from '../pixel/art/villager.js';
import { expression } from '../pixel/art/expressions.js';
import { memoryMap } from './memory-map.js';
import { inquiryView } from './inquiry-view.js';
import { setbackView } from './setback-view.js';
import { supportView } from './support-view.js';
import { attachmentView } from './attachment-view.js';
import { sharedView } from './shared-view.js';
import { keepsakeView } from './keepsake-view.js';
import { marketView } from './market-view.js';
import { researchView } from './research-view.js';
import { perspectives } from './perspectives.js';
import { observerName } from './culture-view.js';
import { mountStreets } from './street-journal.js';
import { mountOversight } from './oversight.js';
import { record } from './observer-record.js';
import { wildlifeFocus } from './ecosystem-view.js';

export function createObserver(ctx,ui,root) {
  const layer=document.createElement('section');
  layer.className='sp-observer'; layer.hidden=true;
  layer.setAttribute('aria-label','Observer mode');
  layer.innerHTML=`<div class="ob-mark" aria-hidden="true"></div>
    <div class="ob-clock"><span></span><strong></strong></div>
    <aside data-scroll>
      <header><span>Under glass</span><button class="ob-jar">Jar</button><button class="ob-exit" aria-label="Leave observer mode" title="Back to your character (Esc)">×</button></header>
      <div class="ob-portrait"></div><div class="ob-pick"><button class="ob-prev" aria-label="Previous villager">‹</button>
        <div class="ob-selection"><span aria-hidden="true"></span><select aria-label="Follow a villager"></select></div>
        <button class="ob-next" aria-label="Next villager">›</button></div>
      <div class="ob-job"></div>
      <nav><button data-page="day">Today</button><button data-page="ties">People</button><button data-page="memory">Mind</button><button data-page="plans">Plans</button><button data-page="village">Village</button><button data-page="culture">Culture</button></nav>
      <article tabindex="0"></article>
      <footer><div class="ob-rates"><button data-rate="0" aria-label="Pause the simulation">Ⅱ</button>
      <button data-rate="1">1×</button><button data-rate="5">5×</button><button data-rate="15">15×</button><button data-rate="50">50×</button></div>
      <small></small></footer>
    </aside>`;
  root.appendChild(layer);
  const $=s=>layer.querySelector(s), pick=$('select'), body=$('article'), arrow=$('.ob-mark');
  const time=ctx.time;
  let list=[], target=null, rate=1, oldZoom=1, last=0, page='day', prevFocus, hash='', offset={x:0,z:0};
  let compare=null,site=null;
  let oversight=null,journal=null,district=null,front=null;
  let note=null, slice=0, reflection=null, views={};
  function measure(){
    const b=$('aside').getBoundingClientRect(), pr=ctx.pixel.view.r.getPixelRatio();
    offset=b.width>innerWidth*.75 ? {x:0,z:(innerHeight-b.top)*0.5*pr} : {x:(innerWidth-b.left)*0.5*pr,z:0};
    root.style.setProperty('--observer-right',Math.round(2*offset.x/pr)+'px');
    root.style.setProperty('--observer-bottom',Math.round(2*offset.z/pr)+'px');
    if(site?.loft){
      const {W,H}=ctx.pixel.view;
      ctx.pixel.setZoom(Math.max(1,Math.floor(Math.min(3,(W-2*offset.x)/212,(H-2*offset.z)/240))));
    }
  }
  function speed(v) {
    if (time.paused && v) time.setPaused(false,'player');
    time.holdBy('observer',!v);
    rate=v; ctx.brain.fastForward=v>1;
    for(const b of layer.querySelectorAll('[data-rate]')) b.setAttribute('aria-pressed',String(+b.dataset.rate===v));
    hint(v);
  }
  function hint(v){
    const follow=page.startsWith('ecosystem')?'Watch wildlife':'Follow a villager';
    $('small').textContent=!v?'Paused  ·  no drift':v===1?follow+'  ·  Esc to return':'Local decisions  ·  your needs are on hold';
  }
  function refresh(){
    last=performance.now();
    if(page==='streets'){
      if(journal)journal();
      else {journal=mountStreets(body,ctx,district,visit,front);measure();}
      return;
    }
    if(page==='oversight'){
      if(oversight)oversight();
      else {oversight=mountOversight(body,ctx);measure();}
      return;
    }
    const n=target;
    const label=observerName(ctx,n),name=$('.ob-selection span');
    if(name.textContent!==label){
      name.textContent=label;
      if(pick.selectedOptions[0])pick.selectedOptions[0].textContent=label;
    }
    const avatar=$('.ob-portrait'), mood=expression(n);
    const faceKey=[n.id,n.lookV,mood,n.dirtyFabric,n.inside,n.at,n.physical?.key].join('/');
    if(avatar.dataset.face!==faceKey) {portrait(avatar,n,mood);avatar.dataset.face=faceKey;}
    $('.ob-job').textContent=[label===n.name?(n.physical?.age??n.age):null,n.job,n.mood].filter(Boolean).join('  ·  ');
    if(page.startsWith('projects/'))site=ctx.town?.agency?.joint?.location(page.slice(9));
    const fragment=page==='inquiries'?inquiryView(ctx,n,list):
      page==='setbacks'?setbackView(ctx,n,list,views):
      page==='support'?supportView(ctx,n,list,views):
      page==='attachment'?attachmentView(ctx,n,list,views):
      page==='shared'?sharedView(ctx,n,list,views):
      page==='keepsakes'?keepsakeView(ctx,n,list,views):
      page==='market'?marketView(ctx,n,views):
      page==='research'?researchView(ctx,n,list,views):
      page==='perspectives'?perspectives(ctx,n,list,views,note):
      page==='memory'?memoryMap(ctx,n,note,slice,reflection):record(ctx,n,page,compare);
    const key=(page==='style'||page==='family'||page==='childhood'?faceKey:'')+fragment.textContent+'|'+fragment.querySelectorAll('i.done').length;
    const levels=page==='life-story'||page==='childhood'?Array.from(fragment.querySelectorAll('.ob-path-meter i,.ob-interest i'),i=>i.style.width).join('/'):'';
    if(hash!==key+levels){
      const top=body.scrollTop;
      const open=new Set(Array.from(body.querySelectorAll('[data-disclosure][open]'),d=>d.dataset.disclosure));
      if(open.size)for(const d of fragment.querySelectorAll('[data-disclosure]'))d.open=open.has(d.dataset.disclosure);
      body.replaceChildren(fragment); hash=key+levels; body.scrollTop=top;
      measure();
    }
  }
  let beforeTour=null;
  function leaveProperty(){
    if(!beforeTour)return;
    ctx.pixel.xray=beforeTour.xray;
    ctx.rooms.upper=beforeTour.upper;
    beforeTour=null;
  }
  function visit(item,label){
    if(!item){site=null;leaveProperty();return;}
    const point=ctx.pixel.streetLife?.point(item.id);
    if(!point)return;
    beforeTour??={xray:ctx.pixel.xray,upper:ctx.rooms.upper};
    ctx.pixel.xray=false;
    site={...point,feature:item.id,label};
    ctx.pixel.setZoom(Math.min(4,Math.max(2,Math.floor((ctx.pixel.view.W-2*offset.x)/185))));
    ctx.pixel.controls.pinTo(null);
  }
  function show(p,view={}){
    leaveProperty();
    if(p!=='oversight')oversight=null;
    journal=null;
    layer.classList.toggle('ob-economy',p==='oversight'||p==='streets');
    const wild=p.startsWith('ecosystem/')&&p!=='ecosystem/log';
    if(wild)ctx.pixel.setZoom(2.5);
    else if(page.startsWith('ecosystem/'))ctx.pixel.setZoom(Math.min(3,Math.max(2,oldZoom)));
    page=p; hint(rate); hash=''; body.scrollTop=0;
    if(p.startsWith('rural')){
      const id=p.split('/')[1],land=id==='land';
      const vehicle=id==='fleet'&&p.split('/')[2];
      site=vehicle?{vehicle}:id==='fleet'?{x:-235,z:-71,gathering:true,label:'West Lane Stores'}:
        id==='animals'?{x:-224,z:15,gathering:true,label:'Clover Meadow'}:
        id&&!land&&id!=='orders'?ctx.town.rural.location(id):
        {x:-220,z:land?74:id==='orders'?-76:-36,gathering:true,label:'West Lane'};
      ctx.pixel.setZoom(vehicle?3:site?.gathering?1:2);
    }else{
      if(layer.classList.contains('ob-west'))ctx.pixel.setZoom(Math.min(3,Math.max(2,oldZoom)));
      site=p.startsWith('projects/')?ctx.town?.agency?.joint?.location(p.slice(9)):null;
    }
    layer.classList.toggle('ob-west',p.startsWith('rural'));
    layer.classList.toggle('ob-mind',page==='market'||page==='keepsakes'||page==='shared'||page==='attachment'||page==='support'||page==='setbacks'||page==='oversight'||page==='streets'||page.startsWith('projects')||page==='plans'||page==='groups'||page==='memory'||page==='inquiries'||page==='research'||page==='perspectives'||page==='childhood'||page==='life-story'||page==='formative');
    layer.classList.toggle('ob-growing',page==='childhood');
    views=view;
    if(page!=='memory'&&page!=='perspectives'){note=null;slice=0;reflection=null;}
    measure();
    const section=p.startsWith('rural')||p.startsWith('ecosystem')?'village':p.startsWith('projects')?'plans':({market:'village',keepsakes:view.directory?'village':'ties',shared:view.directory?'village':'memory',attachment:view.directory?'village':'ties',support:view.directory?'village':'ties',setbacks:view.directory?'village':'plans',animals:'village',streets:'village',oversight:'village',groups:'plans',formative:'ties',family:'ties',childhood:'ties',style:'day','life-story':'day'})[p]||p;
    for(const b of layer.querySelectorAll('nav [data-page]')) b.setAttribute('aria-pressed',String(b.dataset.page===(section==='perspectives'||section==='inquiries'||section==='research'?'memory':section)));
    refresh();
  }
  function follow(n,topic,subject){
    if(!n) return;
    compare=null;
    target=n; pick.value=n.id;
    ctx.pixel.controls.pinTo(null);
    if(topic){reflection=topic; note=null; slice=0;}
    if(subject||page==='research'&&!topic)show('research',{subject});
    else show(topic?'memory':['plans','inquiries','setbacks','support','attachment','shared','keepsakes'].includes(page)?page:'day');
  }
  // Pick a visible person in the world without interrupting their routine.
  window.addEventListener('pointerdown',e=>{
    if(!target || e.button!==0 || e.target.closest?.('aside,button,select,input'))return;
    let hit, best=24;
    for(const n of list) {
      const room=ctx.rooms?.visible(n);
      if(!shown(n,room))continue;
      const p=room || n.position, s=ctx.pixel.project(p.x,p.y+0.88,p.z);
      const d=Math.hypot(e.clientX-s.x, (e.clientY-s.y)*0.7);
      if(s.visible && d<best){best=d; hit=n;}
    }
    if(hit){e.stopImmediatePropagation();follow(hit);}
  },true);
  function cycle(d){ follow(list[(list.indexOf(target)+d+list.length)%list.length]); }
  // Keep story encounters private until the player has discussed a favour.
  const roster=()=>ctx.npcs.list.filter(n=>!n.despawned&&n.position&&(n.role!=='story'||
    ctx.commitments?.history(n).some(r=>r.requester==='player'))).sort((a,b)=>a.name.localeCompare(b.name));
  function open(id){
    if(target || !ui.gameStarted || ui.modalOpen || ui.inCutscene() || ctx.player.resting || !ctx.pixel) return;
    list=roster();
    if(!list.length)return;
    prevFocus=document.activeElement;
    const P=ctx.player.position, dist=n=>Math.hypot(n.position.x-P.x,n.position.z-P.z);
    const nearby=list.filter(n=>!n.hidden && !n.onBus).sort((a,b)=>dist(a)-dist(b));
    const candidate=list.find(n=>n.id===id) || nearby.find(n=>n.speed>0.1) || nearby[0] || list[0];
    pick.replaceChildren(...list.map(n=>new Option(observerName(ctx,n),n.id)));
    ui.pushModal('observer',true); ui.setHudVisible(false);
    oldZoom=ctx.pixel.zoom; // Opening a modal restores the pre-flight street camera.
    layer.hidden=false; root.classList.add('observing');
    measure(); ctx.pixel.setZoom(Math.min(3,Math.max(2,oldZoom)));
    speed(time.paused?0:1); follow(candidate); $('.ob-exit').focus({preventScroll:true});
  }
  function close(){
    if(!target)return;
    leaveProperty();
    target=null; site=null; rate=1; ctx.brain.fastForward=false;
    layer.hidden=true; root.classList.remove('observing');
    ui.popModal('observer'); ui.setHudVisible(true);
    ctx.pixel.setZoom(oldZoom); ctx.pixel.controls.pinTo(null);
    prevFocus?.focus?.({preventScroll:true});
  }
  ctx.bus.on('generations:roster',()=>{
    if(!target)return;
    list=roster();
    pick.replaceChildren(...list.map(n=>new Option(observerName(ctx,n),n.id)));
    if(!list.length)close();
    else if(!list.includes(target)){
      const next=target.kin?.children?.map(id=>ctx.npcs.get(id)).find(Boolean)||list[0];
      follow(next);show('family');
    }else pick.value=target.id;
  });
  pick.onchange=()=>follow(ctx.npcs.get(pick.value));
  body.onchange=e=>{
    const field=e.target.dataset.view;
    if(!field)return;
    if(['research','setbacks','support','attachment','shared','keepsakes','market'].includes(page)){views[field]=e.target.value;views.offset=0;}
    else if(page!=='perspectives')return;
    else if(field==='event')views={event:e.target.value};
    else views.other=e.target.value;
    hash='';refresh();body.scrollTop=0;
    body.querySelector('[data-view="'+field+'"]')?.focus({preventScroll:true});
  };
  $('.ob-prev').onclick=()=>cycle(-1); $('.ob-next').onclick=()=>cycle(1);
  $('.ob-exit').onclick=close;
  const jar=()=>{close();ui.openBottle();};
  $('.ob-jar').onclick=jar;
  layer.onclick=e=>{
    const b=e.target.closest('button');
    if(!b)return;
    if(b.dataset.streets){
      district=b.dataset.streets;front=b.dataset.front;
      show('streets');return;
    }
    if(b.dataset.area){
      show('oversight');
      const areas=body.querySelector('[data-areas]');
      const row=Array.from(areas?.querySelectorAll('[data-record]')||[]).find(r=>r.dataset.record==='place-'+b.dataset.area);
      if(row){areas.open=true;row.open=true;row.scrollIntoView({block:'start'});}
      return;
    }
    if(b.dataset.loft){
      const home=b.dataset.loft,flat=ctx.rooms.addresses.get(home);
      if(!flat?.unit.loft)return;
      beforeTour??={xray:ctx.pixel.xray,upper:ctx.rooms.upper};
      ctx.pixel.xray=true;ctx.rooms.upper=true;
      const {unit:u,r}=flat;
      site={x:r.b.minX+(u.x0+u.x1)/2,z:r.b.minZ+(u.z0+u.z1)/2,
        pinZ:r.b.minZ+u.z0-1.05,label:u.name,loft:home};
      measure();ctx.pixel.controls.pinTo(null);
      return;
    }
    if(b.dataset.property){
      leaveProperty();
      const p=ctx.layout?.place?.(b.dataset.property);
      if(p?.entrance){
        const plot=ctx.rooms?.sites?.find(x=>x.site.home===p.id);
        if(plot?.site.over && ctx.pixel.xray){
          beforeTour={xray:true,upper:ctx.rooms.upper};
          ctx.pixel.xray=false;
        }
        const point=plot?.site.over ? loftFocus(plot.r.b) :
          {...p.entrance,z:p.entrance.z-(plot?3:0)};
        site={...point,label:p.name};ctx.pixel.setZoom(2);
        ctx.pixel.controls.pinTo(null);
      }
      return;
    }
    if(b.dataset.west){
      const id=b.dataset.west,pos=ctx.town.rural.location(id);
      close();ui.setWaypoint({...pos,id:'west/'+id,name:pos.label});return;
    }
    if(b.dataset.year){ctx.generations.setRate(+b.dataset.year);refresh();return;}
    if(b.dataset.gift){ctx.generations.give(b.dataset.child,b.dataset.gift);refresh();return;}
    if(b.dataset.perspective){show('perspectives',{event:b.dataset.perspective});return;}
    if(b.dataset.reflection){reflection=b.dataset.reflection;note=null;show('memory');return;}
    if(b.dataset.memory){
      if(b.dataset.evidence&&!ctx.minds?.graph?.(target.id,b.dataset.memory)?.archive?.some(m=>m.id===b.dataset.memory)){
        b.textContent=b.textContent.replace(/\s*›$/,'')+'  ·  Only the saved excerpt remains.';
        delete b.dataset.memory;b.disabled=true;return;
      }
      note=b.dataset.memory;show('memory');return;
    }
    if(b.dataset.slice){slice=Number(b.dataset.slice);hash='';refresh();body.querySelector('.ob-archive')?.scrollIntoView({block:'nearest'});return;}
    if(b.dataset.compare){compare=b.dataset.compare;show('childhood');return;}
    if(['research','setbacks','support','attachment','shared','keepsakes'].includes(page)&&b.dataset.offset){
      show(page,{...views,offset:Number(b.dataset.offset)});return;
    }
    if(b.dataset.who){
      const family=page==='family';
      follow(ctx.npcs.get(b.dataset.who),b.dataset.topic,b.dataset.subject);
      if(b.dataset.account)note=b.dataset.account;
      if(family&&!b.dataset.page)show('family');
    }
    if(b.dataset.with)compare=b.dataset.with;
    if(b.dataset.page)show(b.dataset.page,b.dataset.directory?{directory:true}:
      {setback:b.dataset.setback,support:b.dataset.support,subject:b.dataset.subject,peer:b.dataset.peer,entry:b.dataset.entry});
    if(b.dataset.rate)speed(+b.dataset.rate);
  };
  ctx.onResize.push(()=>{if(target)measure();});
  ctx.bus.on('game:loaded',close);
  window.addEventListener('keydown',e=>{
    if(e.ctrlKey || e.metaKey || e.altKey || ui.keyCapture || e.target.closest?.('input,textarea,[contenteditable]'))return;
    const key=ctx.keys.match('observe',e);
    if(!target && (!key || ui.modalOpen || !ui.gameStarted))return;
    let act;
    if(key || e.code==='Escape')act=target?close:()=>open();
    else if (e.target.closest?.('select'))return;
    else if (ctx.keys.match('bottle',e))act=jar;
    else if (e.code==='ArrowLeft')act=()=>cycle(-1);
    else if (e.code==='ArrowRight')act=()=>cycle(1);
    else if (ctx.keys.match('pause',e))act=()=>speed(rate?0:1);
    if(!act)return;
    e.stopImmediatePropagation(); e.preventDefault(); if(!e.repeat)act();
  },true);
  function tick(){
    if(!target)return;
    if(ui.inCutscene() || ui.titleOpen || ui.dialogueOpen || ui.choiceOpen || target.despawned || ctx.player.state==='down'){close();return;}
    if (performance.now()-last>350) refresh();
    $('.ob-clock span').textContent=time.weekday+'   ·   Day '+time.day;
    $('.ob-clock strong').textContent=time.clockString();
  }
  function shown(n,room){
    if(n.despawned || n.onBus || n.life?.dead)return false;
    if(ctx.rooms?.position(n))return !!room && !room.private;
    return !ctx.rooms?.obscured(n) && !n.hidden && !n.extHidden && n.object3D?.visible!==false;
  }
  function focus(){
    if(page.startsWith('ecosystem/')&&page!=='ecosystem/log')return wildlifeFocus(ctx,page.slice(10));
    if(site?.feature){
      const point=ctx.pixel.streetLife?.point(site.feature);
      if(!point){site=null;leaveProperty();return null;}
      site.x=point.x;site.z=point.z;site.pinZ=point.z-(point.halfHeight??.85)+.7;
    }
    if(!site&&target?.override?.fireEngine) {
      const v=ctx.life.traffic.pool.find(u=>u.id===target.override.fireEngine&&u.active);
      if(v)return {x:v.x,z:v.z,pinZ:v.z-4,label:'Fire engine'};
    }
    if(!site&&target?.busVehicle!=null) {
      const p=target.position;
      return {x:p.x,z:p.z,pinZ:p.z-4,label:'Route 7 · '+target.name};
    }
    if(!site&&target?.driving?.road) {
      const p=target.position,d=target.driving;
      return {x:p.x,z:p.z,pinZ:p.z-3,label:d.forHire?'Taxi':'Household car'};
    }
    if(!site&&target?.onBus&&!target.goal?.away) {
      const p=target.position, tram=target.goal?.tram;
      return {x:p.x,z:p.z,pinZ:p.z-4,label:tram?'Tram':'No 7 bus'};
    }
    if(!site?.vehicle)return site;
    const p=ctx.town.rural.vehicles().find(v=>v.id===site.vehicle);
    return p?{x:p.x,z:p.z,gathering:true,label:p.driver?ctx.town.rural.U.name(p.driver):'West Lane'}:null;
  }
  function mark(){
    if(!target)return;
    const room=ctx.rooms?.visible(target), site=focus(),p=site||room||target.position;
    const s=ctx.pixel.project(p.x,site?1.2:(p.y||0)+aboveUmbrella(target,ctx.world?.weather,2.15),p.pinZ??p.z);
    if(site&&arrow.dataset.label!==site.label)arrow.dataset.label=site.label;
    if(!site&&arrow.hasAttribute('data-label'))delete arrow.dataset.label;
    arrow.hidden=!!site?.gathering || !s.visible || (!site&&!shown(target,room));
    arrow.style.transform=`translate(${Math.round(s.x)}px,${Math.round(s.y)}px)`;
  }
  return { open,close,tick,mark,shift:()=>offset,get site(){return focus();},get active(){return !!target;},get target(){return target;},get rate(){return rate;} };
}
