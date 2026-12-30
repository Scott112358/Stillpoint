const sheet=`
#ui-root .glass3d{background:transparent}
#ui-root:has(>.sp-bottle.glass3d:not(.sp-hide)) :is(.sp-hud,.sp-mm,.sp-pause,.sp-heldchip,.sp-touch,.sp-wp,.sp-prompt){visibility:hidden!important;pointer-events:none!important}
.glass3d .glass-art:after{pointer-events:none;background:radial-gradient(ellipse 52% 52% at 10% 49%,#071921fa 15%,#071a24d8 48%,transparent 79%),linear-gradient(90deg,#071824a3 0%,#07192582 25%,transparent 43%),radial-gradient(ellipse at 65% 46%,transparent 52%,#07131b55)}
.glass3d .mark,.glass3d .tag,.glass3d .glass-label,.glass3d .foot,.glass3d label{text-shadow:0 2px 7px #07131b,0 2px 20px #07131bc9}
.glass3d .glass-art>.jar-drag{position:absolute;inset:0;pointer-events:auto;touch-action:none;cursor:grab}
.glass3d .glass-art>.jar-drag.turning{cursor:grabbing}
.sp-title.out .glass-art>.jar-drag{pointer-events:none}
.jar-preview{position:absolute;bottom:1.7%;left:69%;transform:translateX(-50%);pointer-events:none;background:#0d1c20ba;color:#fff1d3;padding:5px 12px;border-radius:30px;font:500 11px/1.15 var(--sans);white-space:nowrap;letter-spacing:.035em}
.sp-bottle .jar-preview,.jar-dock,.sp-bottle .jar-pin,.sp-bottle:not(.glass3d) .jar-camera{display:none}
#ui-root .sp-bottle{padding-left:5vw}
.sp-bottle .glass-copy{width:min(34vw,440px);overflow-x:hidden;scrollbar-color:#deb6746f transparent;text-shadow:0 2px 6px #091a1c}
.sp-bottle h2{font-size:clamp(25px,min(4.5vw,7vh),76px);overflow-wrap:anywhere;line-height:1.05;letter-spacing:0}
.sp-bottle .glass-list{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:0 .8em}
.sp-bottle .glass-list button{text-align:left}
#ui-root .jar-camera,#ui-root .jar-dock{gap:6px;flex-wrap:wrap;align-items:center}
.jar-zoom{display:inline-flex;gap:5px}
.sp-bottle .jar-leave{display:none}
.glass3d .jar-camera{display:flex;margin-top:1.7vh}
#ui-root :is(.jar-camera,.jar-dock) button{font:600 13px/1.32 var(--sans);padding:8px 12px;background:#10262be0;border:1px solid #ffdd9780;color:#fff2d8;border-radius:8px;cursor:pointer;letter-spacing:0;text-transform:none}
#ui-root :is(.jar-camera,.jar-dock) button[data-cmd=bird]{color:#10262b;background:#ffdf9a}
#ui-root :is(.jar-camera,.jar-dock) button:focus-visible,#ui-root :is(.jar-camera,.jar-dock) button:hover{outline:2px solid #fff;outline-offset:1px}
#ui-root :is(.jar-camera,.jar-dock) button:before{display:none}
#ui-root .jar-camera small{font:400 12px/1.45 var(--sans);display:block;width:100%;color:#f2eada}
#ui-root .glass-copy .glass-back{margin-top:1.5vh}
.sp-bottle .glass-copy p{font-size:clamp(14px,1.18vw,19px);margin-top:1.4vh}
.glass3d.jar-full .glass-copy{display:none}
.glass3d.jar-full .glass-art::after{background:radial-gradient(ellipse at 50% 50%, transparent 48%,#0a152543)}
.glass3d.jar-full .jar-dock{display:flex;position:absolute;top:14px;left:14px;right:14px;pointer-events:none}
.jar-dock button{pointer-events:auto;box-shadow:0 2px 5px #0c171d44}
.jar-dock .jar-live{margin-left:auto}
.jar-dock .jar-quit{margin-left:2px}
.jar-time{color:#fff5db;padding:8px 12px;background:#11252bbd;border-radius:8px;font:12px var(--mono)}
#ui-root .jar-live[aria-pressed=true]{background:#155744;color:#dfffa1}
.sp-bottle.glass3d .jar-pin{position:absolute;display:block;width:16px;height:16px;border-radius:50%;background:#e95424;border:3px solid #fff3ca;box-shadow:0 2px 7px #221215cc;transform:translate(-50%,-50%);pointer-events:none}
.sp-bottle.glass3d .jar-pin[hidden]{display:none}
.glass-tip{z-index:3;overflow-wrap:anywhere}
@media(max-aspect-ratio:93/100){
 .sp-bottle:not(.jar-full) .jar-leave{display:block;position:absolute;top:calc(12px + env(safe-area-inset-top));right:12px;color:#ffefc5;background:#0c2329ed;border:1px solid #ffdf958a;border-radius:9px;padding:10px 14px;font:600 14px var(--sans)}
 #ui-root .sp-bottle{padding-left:0;padding-top:53vh}
 .glass3d .glass-art:after{background:linear-gradient(0deg,#071520 7%,#0c1923eb 39%,transparent 51%)}
 .jar-preview{left:50%;bottom:47%}
 .sp-bottle .glass-copy{width:98vw;margin:0;padding:0 .8em 22px}
 .sp-bottle .jar-camera{margin-top:6px;justify-content:center}
 .sp-bottle .glass-copy button{padding:7px 4px}
 .jar-dock .jar-live{margin:0}
}
@media(max-width:1050px),(max-height:620px){
 #ui-root :is(.jar-camera,.jar-dock) button{font-size:12px;padding:6px 9px}
 #ui-root .jar-camera small{font-size:11px}
 .sp-bottle .glass-copy button{font-size:13px}
 .sp-bottle .glass-list{margin-top:5px}
 .sp-bottle .glass-copy .jar-nav{flex-wrap:wrap}
}
`;
export function bar(panel){
 const style=document.createElement('style');style.textContent=sheet;document.head.append(style);
 const choices=`<button data-cmd="bird">Bird’s-eye view</button><button data-cmd="home">Reset</button>`;
 const zoom=`<span class="jar-zoom"><button data-cmd="minus" aria-label="Zoom out">−</button><button data-cmd="plus" aria-label="Zoom in">+</button></span>`;
 const live='<button class="jar-live" aria-pressed="false">Watch live</button>';
 panel.querySelector('.glass-time').insertAdjacentHTML('afterend',`<div class="jar-camera">${choices}
  <button data-cmd="full">Expand</button>${zoom}${live}
  <small>Drag to turn · Wheel to zoom · Shift-drag or use two fingers to pan</small></div>`);
 panel.insertAdjacentHTML('beforeend',`<div class="jar-dock">
  <button data-cmd="full">‹ Menu</button>${choices}${zoom}${live}
  <span class="jar-time"></span><button class="jar-quit">Return</button></div><div class="jar-pin" hidden></div>
  <button class="jar-leave" aria-label="Return to the village">‹ Return</button>`);
}

export function setClock(t,release){
 if(release&&(t.paused||[...t.holders].some(owner=>owner!=='bottle')))return false;
 t.holdBy('bottle',!release);return true;
}
