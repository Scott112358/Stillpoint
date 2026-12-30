import {HIGH, SILL} from './voyage-path.js';

const css=`
.voyage{position:absolute;inset:0;pointer-events:auto;touch-action:none;user-select:none;z-index:1000;cursor:grab;
  color:#fff4d6;text-shadow:0 1px 3px #071b21;font:500 14px/1.4 system-ui}
.voyage:active{cursor:grabbing}
.voyage[hidden],.voyage [hidden]{display:none}
#ui-root.in-flight>:not(.voyage,.sp-away){visibility:hidden!important;pointer-events:none!important}
#ui-root.in-flight>:not(.voyage,.sp-away) *{pointer-events:none!important}
#ui-root.in-flight>.sp-away.on{z-index:1001}
.voyage header,.voyage nav{display:flex;position:absolute;align-items:center;justify-content:center;
  gap:3px;border:1px solid #d8bc7d99;background:linear-gradient(#19383cf2,#102b31f5);border-radius:18px;
  box-shadow:0 4px 24px #06191e40;cursor:default}
.voyage header{top:max(13px,env(safe-area-inset-top));left:13px;padding:7px 15px;font-variant-numeric:tabular-nums;gap:10px}
.voyage header b{color:#c5ebc8;letter-spacing:.08em;font-size:11px;text-transform:uppercase}
.voyage nav{bottom:max(15px,env(safe-area-inset-bottom));left:50%;transform:translateX(-50%);padding:4px;
 flex-wrap:wrap;width:max-content;max-width:calc(100vw - 16px);box-sizing:border-box}
.voyage button{font:inherit;font-size:14px;min-width:39px;min-height:38px;padding:6px 11px;background:transparent;color:inherit;
 border:0;border-radius:13px;cursor:pointer;touch-action:manipulation;white-space:nowrap}
.voyage button:is(:hover,:focus-visible){background:#335054;color:white;outline:1px solid #ceaa68}
#ui-root .voyage [data-to=return]{color:#113133!important;text-shadow:none;background:#ecd398;font-weight:650}
.voyage [data-to=in],.voyage [data-to=out]{font-size:21px;padding:0}
.voyage small{position:absolute;bottom:calc(100% + 7px);font-size:12px;text-align:center;border-radius:20px;
 background:#0a2329dc;padding:4px 12px;white-space:nowrap;pointer-events:none;transition:opacity .4s}
.voyage .locator{position:absolute;pointer-events:none;transform:translate(-50%,-100%);padding:2px 9px;
 border:1px solid #ebcd84;border-radius:20px;background:#092a31e8;font-size:12px;box-shadow:0 2px 8px #0006;margin-top:-9px}
.voyage .locator,.voyage header,.voyage nav{transition:opacity .3s}
.voyage.quiet .locator{font-size:0;box-sizing:border-box;width:11px;height:11px;border-radius:50%;padding:0;
 margin-top:3px;background:#ecd398;border:2px solid #19383c;box-shadow:0 0 0 2px #fff5}
.voyage.quiet .locator:after{display:none}
.voyage.quiet nav,.voyage.quiet nav button{pointer-events:none;opacity:0;visibility:hidden}
.voyage.quiet header{opacity:.65}
.voyage .wake{display:none;position:absolute;bottom:max(12px,env(safe-area-inset-bottom));right:13px;
 background:#0d292edb;padding:5px 13px;font-size:13px;border:1px solid #ebcd84}
.voyage.quiet .wake{display:block}
@media (prefers-reduced-motion:reduce){.voyage header,.voyage nav{transition:none}}
.voyage .locator:after{content:'';position:absolute;top:100%;left:50%;border:5px solid transparent;border-top:8px solid #ebcd84;
 transform:translateX(-50%)}
@media(max-width:560px){
 .voyage nav{gap:0}.voyage button{font-size:12px;padding:4px 7px;min-height:41px;min-width:34px}
 .voyage small{font-size:11px}.voyage header{font-size:12px;padding:6px 10px}
 .voyage .wide{display:none}
}`;

// A view, never a modal. No interaction on the moving scene marks a map
// point or operates a street action. The explicit Jar button opens V.
export function flightControls(ctx,flight){
 const root=document.getElementById('ui-root');
 const style=document.createElement('style');style.textContent=css;document.head.append(style);
 const wrap=document.createElement('div');
 wrap.hidden=true;wrap.className='voyage';
 wrap.innerHTML=`<header><b></b><time></time></header>
   <span class="locator" hidden>You</span>
   <button class="wake" data-to="wake">Camera</button>
   <nav aria-label="Village camera">
    <small></small>
    <button data-to="in" aria-label="Zoom in">+</button><button data-to="out" aria-label="Zoom out">−</button>
    <button data-to="air">Aerial</button><button data-to="far">Sill</button>
    <button data-to="reset" title="Centre the camera (Home)">Centre</button>
    <button data-to="jar" title="Open the Jar menu and hold time">Jar</button>
    <button data-to="return" title="Return to player (Escape)">Return<span class="wide"> to player</span></button>
   </nav>`;
 root.append(wrap);
 const canvas=ctx.renderer?.domElement,points=new Map(),pin=wrap.querySelector('.locator');
 const small=wrap.querySelector('small'),clock=wrap.querySelector('time'),state=wrap.querySelector('b');
 let until=0,quiet=0;
 function wake(){
   quiet=performance.now()+5400;
   if(wrap.classList.contains('quiet'))wrap.classList.remove('quiet');
 }
 const camera=wrap.querySelector('.wake');
 const reveal=()=>{wake();wrap.querySelector('[data-to=return]').focus({preventScroll:true})};
 camera.addEventListener('click',reveal);
 wrap.addEventListener('pointermove',e=>{if(e.target!==camera)wake()});
 wrap.addEventListener('focusin',e=>{if(e.target!==camera)wake()});
 const touch=()=>matchMedia('(pointer: coarse)').matches||ctx.qp('touch','')==='1';
 const set=(el,text)=>{if(el.textContent!==text)el.textContent=text};
 const commands={
   in:()=>flight.step(1),out:()=>flight.step(-1),reset:flight.reset,
   far:()=>flight.seek(SILL),air:()=>flight.seek(HIGH),
   jar:()=>ctx.ui.openBottle?.(),return:flight.leave
 };
 wrap.addEventListener('click',e=>commands[e.target.closest('button')?.dataset.to]?.());
 const free=e=>e.target===wrap||e.target===canvas;
 const blocked=()=>ctx.ui.modalOpen||ctx.observer?.active||!ctx.ui.gameStarted;
 if(canvas?.style)canvas.style.touchAction='none';
 window.addEventListener('pointerdown',e=>{
   if(blocked()||!free(e)||!flight.active&&e.pointerType!=='touch')return;
   wake();
   points.set(e.pointerId,{x:e.clientX,y:e.clientY});
   e.target.setPointerCapture?.(e.pointerId);
 },true);
 const clear=e=>points.delete(e.pointerId);
 for(const type of ['pointerup','pointercancel','lostpointercapture'])window.addEventListener(type,clear,true);
 window.addEventListener('blur',()=>points.clear());
 window.addEventListener('pointermove',e=>{
   const p=points.get(e.pointerId);
   if(!p||blocked())return;
   const dx=e.clientX-p.x,dy=e.clientY-p.y;
   if(points.size===2){
     const q=[...points.values()].find(other=>other!==p);
     const before=Math.hypot(q.x-p.x,q.y-p.y),after=Math.hypot(q.x-e.clientX,q.y-e.clientY);
     if(Math.min(before,after)>14)flight.pinch(Math.log2(before/after));
     flight.drag(dx*.5,dy*.5,true);
   }else if(flight.active&&points.size===1)flight.drag(dx,dy,e.shiftKey||!!(e.buttons&2));
   p.x=e.clientX;p.y=e.clientY;
 },true);
 wrap.addEventListener('contextmenu',e=>e.preventDefault());
 window.addEventListener('keydown',e=>{
   if(!flight.active||e.defaultPrevented||e.ctrlKey||e.metaKey||e.altKey||blocked())return;
   if(e.code==='Tab'&&wrap.classList.contains('quiet')){e.preventDefault();reveal();return}
   wake();
   if(e.code==='Escape'||e.code==='Home'){
     e.stopImmediatePropagation();e.preventDefault();
     if(!e.repeat)(e.code==='Escape'?flight.leave:flight.reset)();
   }else if(e.code==='KeyX'){
     e.stopImmediatePropagation();
   }
 },true);
 return {
   wake,
   show(active){
     wrap.hidden=!active;root.classList.toggle('in-flight',active);
     if(active){wake();until=performance.now()+6200;small.style.opacity=1}
     else{pin.hidden=true;if(wrap.contains(document.activeElement))document.activeElement.blur()}
   },
   update(level){
     const t=ctx.time;
     if(performance.now()>quiet&&!points.size&&!wrap.classList.contains('quiet')&&
        !wrap.querySelector('nav :focus-visible'))wrap.classList.add('quiet');
     set(state,t.paused?'Frozen':t.hold?'Paused':'Live');
     set(clock,'Day '+t.day+' · '+t.clockString());
     set(small,level<1.7?(touch()?'Pinch in to see the whole village':'Scroll out to see the whole village'):
       (touch()?'Drag to turn · Pinch to zoom · Two fingers to pan':'Drag to turn · Shift-drag to pan · Scroll to zoom'));
     if((level>=3||performance.now()>until)&&small.style.opacity!=='0')small.style.opacity=0;
   },
   locate(x,y,alpha){
     pin.hidden=alpha<=0||x<14||y<34||x>innerWidth-14||y>innerHeight;
     if(!pin.hidden){pin.style.left=x+'px';pin.style.top=y+'px';pin.style.opacity=alpha}
   }
 };
}
