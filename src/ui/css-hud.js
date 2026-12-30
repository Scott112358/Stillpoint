// HUD round styles (plan chips, need tooltips, the resting top clocks, the wait dialog and "time passes" overlay,
// the neutral Paused chip and the away overlay, toasts out of the way of panels). Injected once by hud.js.
export const CSS_HUD = `
.sp-hud.off *{pointer-events:none!important}
/* The conversation panel already carries speech. Keep ticking the local
   bubble lifetimes behind it, then reveal any still-current street chatter. */
#ui-root:has(.sp-dlg.on) .npcb-root{display:none}
/* Hide HUD fragments during a shot and let the bars retract before revealing it. */
.sp-framed :is(.sp-hud,.sp-mm,.sp-pause,.sp-wp,.sp-toasts){visibility:hidden;transition:none}
.sp-pf-cap{width:fit-content;max-width:calc(100% - 268px);line-height:1.5;white-space:normal;
  padding:7px 13px;border-radius:9px;border:1px solid rgba(207,227,255,.35);
  letter-spacing:.1em;font-size:12px;color:#e4f0ff;background:rgba(15,24,39,.91)}
body.sp-paused .sp-clocks{border-radius:12px;background:rgba(15,24,39,.78)}
@media(max-width:640px){.sp-pf-cap{font-size:10px;padding:5px 8px;letter-spacing:.04em;max-width:calc(100% - 222px)}
  body.sp-paused .sp-pause .sp-pf-cap{left:207px;bottom:23px}}

/* top-centre clocks rest when nothing changes (hud.js adds .idle), come back on change or hover */
.sp-clocks{pointer-events:auto!important;transform-origin:50% 0;transition:opacity .9s ease,transform .9s ease;padding:0 14px 6px}
body.sp-modal .sp-clocks{visibility:hidden}
.sp-lived-detail{display:flex;justify-content:space-evenly;white-space:nowrap}
.sp-clocks.idle{opacity:.6;transform:translateX(-50%) scale(.86)}
.sp-clocks.idle:hover{opacity:1;transform:translateX(-50%)}
/* Keep the readings legible against lit roofs and windows, without blurring moving scenery. */
.sp-hud{--ink:linear-gradient(145deg,#233336ef,#101923eb);--edge:#dfbc7e85}
.sp-clockcard,.sp-money,.sp-clocks,.sp-hints,.sp-village,.sp-pausebtn{
  background:var(--ink);border:1px solid var(--edge);box-shadow:inset 0 1px #fff1,0 3px 9px #07101240}
.sp-clockcard{pointer-events:auto!important;cursor:pointer;border-radius:13px;padding:6px 11px;margin:-4px -6px;transition:border-color .25s}
.sp-clockcard svg{stroke:var(--gold)}
.sp-clockcard .d{color:#f6deb2;letter-spacing:.14em;font-size:11px;margin-top:3px}
.sp-clockcard:hover{border-color:var(--gold)}
.sp-clocks{border-radius:14px}
.sp-money{border-radius:12px;padding:7px 10px;font-variant-numeric:tabular-nums}
.sp-pausebtn{backdrop-filter:none}
.sp-pausebtn svg{fill:var(--gold)}
.sp-hints{flex-wrap:wrap;justify-content:flex-end;gap:5px 10px;border-radius:11px;max-width:calc(100% - 54px);color:var(--paper)}
.sp-hints b{color:#f9dc9c;border-color:#e8c78c73;background:#f3d2940e}
.sp-hints .sp-phone-hint{pointer-events:auto;white-space:nowrap;background:none;border:0;padding:3px 2px;margin:-3px -2px;border-radius:5px;font:inherit;letter-spacing:inherit;text-shadow:inherit}
.sp-phone-hint:is(:hover,:focus-visible){outline:1px solid var(--gold);background:#f3d29420}
.sp-hud.off .sp-phone-hint,body:is(.sp-modal,.sp-paused,.sp-in-dialogue) .sp-phone-hint{visibility:hidden;pointer-events:none}
.sp-mm canvas{box-shadow:0 6px 18px #08111673,0 0 0 3px #182629,0 0 0 4px #dbb679cd}
.sp-mm .sp-mm-lab{color:#fcf2db;border-color:#d8b77770;background:#122025eb}
@media(max-width:940px){
  .sp-hints{gap:4px 7px;letter-spacing:0;right:15px}
  .sp-hints b{padding:1px 4px;margin-right:3px}
}
@media(max-height:445px) and (min-width:530px) and (max-width:880px){
  .sp-hud .sp-clocks{left:50%;top:8px}
  #ui-root:not(:has(.sp-touch.on)) .sp-mm{width:132px;height:132px;left:14px}
  #ui-root:not(:has(.sp-touch.on)) .sp-tip{left:10px;bottom:calc(182px / var(--sp-z,1));max-height:calc((100vh - 270px) / var(--sp-z,1));overflow:auto;padding-block:8px}
}
@media(max-width:529px){
  .sp-money{padding:6px;font-size:15px}
  .sp-trrow{gap:6px}
  .sp-clockcard{padding:5px 7px;gap:7px}
}
.sp-clockcard .wt{font:600 8.5px var(--sans);letter-spacing:.24em;color:var(--gold);margin-top:4px;opacity:0;height:0;transition:opacity .25s}
.sp-clockcard:hover .wt{opacity:.95;height:auto}
/* Anchor every tooltip to the button, clear of the other readings and screen edge. */
.sp-ring .tip{position:absolute;right:0;top:calc(100% + 5px);white-space:nowrap;padding:5px 9px;border-radius:8px;background:rgba(15,19,26,.92);border:1px solid var(--glass-b);
  font:500 12px var(--sans);color:var(--paper);opacity:0;transition:opacity .18s;pointer-events:none}
.sp-ring .tip b{font:600 12px var(--mono);color:var(--c);margin-left:6px}
.sp-ring:hover .tip{opacity:1}
.sp-ring .label{font:500 10.5px/13px var(--sans)}
.sp-ring .lo,.sp-ring.low .label{display:none}
.sp-ring.low .lo{display:block;font:700 9px/13px var(--sans);color:#ffae93}
@media(max-width:1199px){.sp-rings{grid-template-columns:repeat(3,50px)}}
@media(max-width:880px){
  .sp-hud .sp-tr,.sp-hud .sp-tl .sp-clockcard{zoom:min(1,var(--sp-zh,1))}
  .sp-clocks{left:90px;top:80px;width:164px;padding:0 0 5px}
  .sp-lived,.sp-drift{gap:5px;letter-spacing:0}
  .sp-lived .yrs,.sp-lived .lab{letter-spacing:.02em;font-size:10px}
  .sp-lived .num{font-size:14px}
  .sp-lived-detail{letter-spacing:0;font-size:10px}
  .sp-drift .trk{width:56px}
  .sp-drift .val{min-width:48px}
  .sp-tl .sp-pchips{margin-top:128px}
  .sp-pchips .sp-pchip{max-width:calc(100vw - 24px)}
}
@media(max-width:419px){
  .sp-clockcard{gap:5px}
  .sp-clockcard .d{letter-spacing:.05em;font-size:9px}
  .sp-clockcard svg{width:25px}
}
@media(max-width:359px){
  .sp-clocks{left:76px;width:144px}
  .sp-tr{right:5px}
  .sp-rings{grid-template-columns:repeat(3,47px)}
}
/* Short, narrow windows need all three readouts on the top row. Keep
   the map above the stick on touch, below the quest on desktop. */
@media(max-width:529px) and (max-height:420px){
  .sp-hud .sp-clocks{left:calc(50% - 19px);top:4px;width:clamp(114px,32vw,144px);padding:1px 2px 3px}
  .sp-age b{font-size:18px}
  .sp-lived,.sp-drift{gap:3px;margin-top:2px;line-height:12px}
  .sp-lived .num,.sp-lived .yrs,.sp-lived .lab,.sp-lived-detail{font-size:10px;letter-spacing:0}
  .sp-drift .trk{width:32px}
  .sp-drift .val{min-width:31px}
  .sp-tl{left:5px;top:4px;width:calc(100% - 145px);gap:4px}
  .sp-tl .sp-clockcard{margin:0;width:clamp(94px,26vw,120px);min-height:max(44px,44px / var(--sp-zh,1));padding:2px 5px;gap:4px}
  .sp-tl .sp-clockcard .wt{font-size:8px;letter-spacing:0}
  .sp-clockcard svg{width:20px;height:20px}
  .sp-clockcard .t{font-size:18px}
  .sp-clockcard .d{font-size:8.5px;letter-spacing:-.025em;white-space:nowrap}
  .sp-tr{right:5px;top:4px;gap:2px}
  .sp-trrow{gap:4px}
  .sp-money{padding:4px;font-size:12px}
  .sp-hud .sp-village{padding:1px 3px;gap:1px;font-size:10px;line-height:11px}
  .sp-rings{grid-template-columns:repeat(3,42px);row-gap:0}
  .sp-ring{grid-template-rows:20px 10px}
  .sp-ring svg.r{width:20px;height:20px}
  .sp-ring svg.g{width:11px;height:11px}
  .sp-ring .label,.sp-ring.low .lo{font-size:9.5px;line-height:10px}
  .sp-tl .sp-quest{margin-top:9px;max-width:100%;max-height:78px;overflow:auto;padding:4px 6px}
  .sp-tl .sp-quest.none{position:absolute}
  .sp-quest .k{letter-spacing:.06em}
  .sp-quest .q,.sp-quest .s{margin-top:1px;font-size:11px;line-height:13px}
  .sp-tl .sp-pchips{margin-top:0;max-width:100%;max-height:44px;overflow:auto}
  .sp-mm{left:13px;bottom:20px;width:min(33vh,128px);height:min(33vh,128px)}
  .sp-mm .sp-mm-lab{max-width:119px;letter-spacing:0;padding-inline:5px}
  #ui-root:has(.sp-touch.on){--map-scale:1}
  #ui-root:has(.sp-touch.on) .sp-village{zoom:1}
  #ui-root:has(.sp-touch.on) .sp-mm{bottom:159px;width:76px;height:76px;left:18px}
  #ui-root:has(.sp-touch.on) .sp-mm-lab{max-width:98px;bottom:-16px;padding-inline:2px;font-size:9px}
  #ui-root:has(.sp-touch.on) .sp-tl{padding-left:101px}
  #ui-root:has(.sp-touch.on) .sp-clockcard{margin-left:-101px}
  body.sp-paused .sp-tl .sp-quest{margin-top:30px}
  .sp-touch.on{bottom:-21px}
  .sp-touch .sp-stick{left:7px}
  #ui-root:has(.sp-touch.on) .sp-prompt{left:140px;right:126px;bottom:6px;gap:3px;max-height:40vh;overflow:auto}
  body.sp-paused #ui-root:has(.sp-touch.on) .sp-pf-cap{left:140px;bottom:6px;max-width:calc(100% - 266px);font-size:9px;line-height:11px;padding:3px}
  body.sp-paused #ui-root:has(.sp-touch.on) .sp-prompt{bottom:82px;max-height:calc(100vh - 250px)}
  .sp-prompt .sp-act{font-size:11px;gap:3px;padding:3px 5px}
}
/* plan chips (top-left, under the quest tracker) */
.sp-pchips{display:flex;flex-direction:column;gap:6px;align-items:flex-start;transition:opacity .4s;text-shadow:none}
.sp-pchips:empty{display:none}
body.sp-in-dialogue .sp-pchips,body.sp-modal .sp-pchips{opacity:0;pointer-events:none!important}
body.sp-in-dialogue .sp-pchips *,body.sp-modal .sp-pchips *{pointer-events:none!important}
.sp-pchip{pointer-events:auto!important;display:flex;align-items:center;gap:8px;max-width:330px;padding:4px 6px 4px 4px;border-radius:999px;cursor:pointer;
  background:rgba(15,19,26,.62);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);border:1px solid rgba(207,227,255,.13);box-shadow:0 4px 16px rgba(0,0,0,.25);transition:border-color .2s,background .2s,transform .2s}
.sp-pchip:hover{border-color:var(--sc);background:rgba(20,25,33,.78);transform:translateX(2px)}
.sp-pchip .fc{position:relative;flex:none;width:24px;height:24px;border-radius:50%;box-shadow:0 0 0 2px var(--sc),0 0 10px color-mix(in srgb,var(--sc) 45%,transparent);overflow:hidden}
.sp-pchip .fc i{position:absolute;left:7px;top:12px;width:2.5px;height:2.5px;border-radius:1px;background:#1d1712}
.sp-pchip .fc i+i{left:14px}
.sp-pchip .tx{display:flex;align-items:baseline;gap:6px;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;padding-right:4px}
.sp-pchip .nm{font:500 13.5px/1.2 var(--serif);color:var(--paper)}
.sp-pchip .st{font:600 10px var(--sans);letter-spacing:.08em;color:var(--sc);overflow:hidden;text-overflow:ellipsis}
.sp-pchip .eta{font:500 10.5px var(--mono);color:rgba(243,237,226,.8)}
.sp-pchip .dot{color:rgba(243,237,226,.35);font-size:10px}
.sp-pchip .ff{flex:none;width:22px;height:22px;border-radius:50%;border:1px solid rgba(233,201,143,.35);background:rgba(233,201,143,.08);display:flex;align-items:center;justify-content:center;transition:all .2s}
.sp-pchip .ff svg{width:11px;height:11px;fill:var(--gold)}
.sp-pchip .ff:hover{background:var(--gold);border-color:var(--gold)}
.sp-pchip .ff:hover svg{fill:#251c0d}
.sp-pchip.waiting .fc{animation:sp-pc-pulse 1.8s ease-in-out infinite}
@keyframes sp-pc-pulse{50%{box-shadow:0 0 0 2px var(--sc),0 0 16px var(--sc)}}
/* the neutral "Paused" chip (a menu holds the clock) and the away overlay */
.sp-heldchip{position:absolute;z-index:57;left:50%;top:9px;transform:translate(-50%,-6px);display:flex;align-items:center;gap:8px;padding:5px 13px 5px 10px;border-radius:999px;
  background:rgba(15,19,26,.78);border:1px solid rgba(243,237,226,.18);font:600 10px var(--sans);letter-spacing:.22em;color:rgba(243,237,226,.88);opacity:0;transition:opacity .3s,transform .3s;pointer-events:none!important}
.sp-heldchip svg{width:9px;height:9px;fill:rgba(243,237,226,.85)}
.sp-heldchip small{font:500 10px var(--sans);letter-spacing:.04em;color:rgba(243,237,226,.55)}
.sp-heldchip.on{opacity:1;transform:translate(-50%,0)}
.sp-away{position:absolute;inset:0;z-index:70;display:flex;align-items:center;justify-content:center;background:rgba(8,10,14,.55);backdrop-filter:blur(3px);-webkit-backdrop-filter:blur(3px);
  opacity:0;pointer-events:none;transition:opacity .35s;cursor:pointer}
.sp-away.on{opacity:1;pointer-events:auto}
.sp-away .bx{padding:18px 26px 16px;text-align:center;border-radius:14px;background:rgba(17,21,28,.72);border:1px solid rgba(243,237,226,.16);box-shadow:0 12px 44px rgba(0,0,0,.35)}
.sp-away .k{font:600 10px var(--sans);letter-spacing:.3em;color:rgba(243,237,226,.6)}
.sp-away .h{font:300 30px/1.2 var(--serif);margin-top:6px;color:var(--paper)}
.sp-away .h em{font-style:italic;color:var(--gold)}
.sp-away .s{font:400 12px var(--sans);color:rgba(243,237,226,.6);margin-top:6px}
/* wait dialog */
.sp-waitdlg{position:absolute;inset:0;z-index:47;display:flex;align-items:center;justify-content:center;background:radial-gradient(ellipse at center,rgba(8,10,14,.35),rgba(8,10,14,.66));opacity:0;pointer-events:none;transition:opacity .3s}
.sp-waitdlg.on{opacity:1;pointer-events:auto}
.sp-waitdlg .card{width:min(400px,92vw);padding:20px 20px 16px;transform:translateY(10px);transition:transform .35s cubic-bezier(.2,.9,.2,1)}
.sp-waitdlg.on .card{transform:none}
.sp-waitdlg .kick{font:600 9.5px var(--sans);letter-spacing:.3em;color:var(--gold)}
.sp-waitdlg h3{margin:4px 0 2px;font:400 24px/1.15 var(--serif)}
.sp-waitdlg .now{font:500 11px var(--mono);color:rgba(243,237,226,.6);letter-spacing:.06em}
.sp-waitdlg .msg{margin:12px 0 2px;padding:9px 12px;border-radius:10px;border:1px solid rgba(207,227,255,.3);background:rgba(207,227,255,.08);font:400 12.5px/1.4 var(--sans);color:var(--frost)}
.sp-waitdlg .opts{display:flex;flex-direction:column;gap:6px;margin-top:14px}
.sp-waitdlg .op{display:flex;align-items:center;gap:11px;width:100%;text-align:left;padding:9px 12px;border-radius:10px;border:1px solid var(--glass-b);background:rgba(0,0,0,.18);transition:all .18s}
.sp-waitdlg .op:hover:not([disabled]),.sp-waitdlg .op.sel:not([disabled]){border-color:var(--gold);background:rgba(233,201,143,.12);transform:translateX(2px)}
.sp-waitdlg .op[disabled]{opacity:.38;cursor:default}
.sp-waitdlg .op kbd{flex:none;width:21px;height:21px;border-radius:6px;display:inline-flex;align-items:center;justify-content:center;background:rgba(233,201,143,.16);color:var(--gold);font:700 11px var(--mono)}
.sp-waitdlg .op b{font:600 15px var(--mono);letter-spacing:.02em}
.sp-waitdlg .op span{font:400 12px var(--sans);color:rgba(243,237,226,.7)}
.sp-waitdlg .cust{display:flex;gap:8px;align-items:center;margin-top:10px}
.sp-waitdlg .cust label{font:600 9.5px var(--sans);letter-spacing:.22em;color:rgba(243,237,226,.6);flex:none}
.sp-waitdlg .cust input{flex:1;min-width:0;padding:8px 11px;border-radius:9px;border:1px solid var(--glass-b);background:rgba(0,0,0,.3);color:var(--paper);font:500 14px var(--mono);outline:none}
.sp-waitdlg .cust input:focus{border-color:var(--gold)}
.sp-waitdlg .foot{display:flex;justify-content:space-between;align-items:center;margin-top:12px;font:400 11px var(--sans);color:rgba(243,237,226,.5)}
/* time passes */
.sp-wait{position:absolute;inset:0;z-index:48;pointer-events:none!important;opacity:0;transition:opacity .5s;
  background:radial-gradient(ellipse at 50% 46%,transparent 40%,rgba(10,9,6,.5) 100%)}
.sp-wait.on{opacity:1}
.sp-wait .bx{position:absolute;left:50%;top:20%;transform:translateX(-50%);text-align:center;text-shadow:0 2px 18px rgba(0,0,0,.7);padding:16px 30px 14px;border-radius:16px;background:rgba(15,19,26,.5);border:1px solid rgba(233,201,143,.16);backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px)}
.sp-wait .k{font:italic 300 22px var(--serif);color:var(--paper);letter-spacing:.02em}
.sp-wait .clk{font:600 54px/1.05 var(--mono);color:var(--paper);letter-spacing:.02em;margin-top:4px;font-variant-numeric:tabular-nums}
.sp-wait .to{font:500 11px var(--sans);letter-spacing:.22em;color:var(--gold);margin-top:4px;text-transform:uppercase}
.sp-wait .bar{width:220px;height:2px;margin:12px auto 0;background:rgba(243,237,226,.18);border-radius:2px;overflow:hidden}
.sp-wait .bar i{display:block;height:100%;width:100%;background:linear-gradient(90deg,var(--gold),#fff3d6);transform-origin:0 50%;transform:scaleX(0)}
.sp-wait:not(.on) button{visibility:hidden;pointer-events:none!important}
.sp-wait button{pointer-events:auto!important;margin-top:14px;padding:6px 14px;border-radius:999px;border:1px solid rgba(243,237,226,.3);background:rgba(15,19,26,.6);font:600 10px var(--sans);letter-spacing:.22em}
.sp-wait button:hover{border-color:var(--gold);color:var(--gold)}
/* toasts move clear of open panels and the phone: bottom centre, above the hint bar */
.sp-toasts{top:164px}
/* Keep the animal and approaching hands visible. The touch layout still leaves both thumbs free. */
#ui-root .sp-prompt.care{top:auto;bottom:18px;left:max(188px,15vw);right:14px;transform:none!important;flex-flow:row wrap;justify-content:center;align-items:center}
#ui-root:has(.sp-prompt.care.on) .sp-hints{display:none}
.sp-response:not(:empty){flex-basis:100%;text-align:center;text-wrap:balance;font:500 13px/1.35 var(--sans);color:#fff3cf;background:#14262bee;border:1px solid #f3d39c70;border-radius:12px;padding:6px 9px}
.sp-prompt.care{max-width:550px;margin:auto}
.sp-prompt.care .sp-act{font-size:13px;padding-right:10px;gap:6px;animation:none}
@media(max-width:720px),(max-height:480px){
  #ui-root .sp-prompt.care{bottom:10px;gap:4px}
  .sp-prompt.care .sp-act{font-size:12px;padding:4px 7px 4px 5px}
  .sp-prompt.care .sp-response{font-size:12px;padding:4px 7px}
}
@media(max-width:529px){
  #ui-root .sp-prompt.care{left:148px;right:6px}
  .sp-prompt.care .sp-act{font-size:11px;padding:3px 5px}
}
@media(max-width:529px) and (min-height:421px){
  #ui-root:has(.sp-touch.on) .sp-prompt.care{left:144px}
}
@media(max-width:1199px){.sp-toasts{top:218px}}
.sp-subs[hidden]{display:none!important}
/* A short window has no safe world-anchored strip beside the player.
   Dock the actions above (in order) the narrator and stopped clock. */
@media(max-height:520px){
  #ui-root {--act-l:164px;--act-r:8px;--caption-space:0px;--voice-space:0px}
  #ui-root:has(.sp-touch.on){--act-l:160px;--act-r:128px}
  body.sp-paused #ui-root{--caption-space:34px}
  #ui-root:has(>.sp-subs .sp-sub.on){--voice-space:43px}
  #ui-root:has(>.sp-prompt.on) .sp-hints{display:none}
  body #ui-root .sp-prompt.on:not(.care),body.sp-paused #ui-root .sp-prompt.care.on,
  body.sp-paused #ui-root:has(.sp-touch.on) .sp-prompt.on{
    transform:none!important;top:auto;left:var(--act-l);right:var(--act-r);bottom:calc(8px + var(--caption-space) + var(--voice-space));
    max-height:calc(100vh - 106px - var(--caption-space) - var(--voice-space));overflow:auto;
    flex-flow:row wrap;align-items:center;justify-content:center;gap:4px}
  #ui-root .sp-prompt .sp-act{font-size:12px;gap:5px;padding:3px 6px;max-width:100%;overflow-wrap:anywhere}
  #ui-root .sp-act kbd{flex:none;height:21px;width:21px}
  body.sp-paused #ui-root .sp-pause .sp-pf-cap{
    left:var(--act-l);right:var(--act-r);max-width:none;bottom:5px;margin:auto;line-height:12px;
    font-size:10px;padding:4px 6px;letter-spacing:.03em;text-align:center}
  body.sp-paused #ui-root .sp-subs:not([hidden]){
    left:var(--act-l);right:var(--act-r);bottom:calc(6px + var(--caption-space))}
  body.sp-paused .sp-sub.on{max-width:100%;font-size:15px;line-height:18px;padding:2px 6px;
    background:rgba(16,22,33,.86);border-radius:8px}
}
@media(max-height:520px) and (max-width:480px){
  #ui-root{--act-l:146px}
  #ui-root:has(.sp-touch.on){--act-l:138px;--act-r:128px}
  #ui-root .sp-prompt .sp-act{font-size:11px;gap:3px;padding:3px 5px}
  body.sp-paused .sp-sub.on{font-size:13px;line-height:13px;padding:1px 2px}
}
@media(max-height:420px) and (max-width:396px){
  #ui-root:has(.sp-touch.on) .sp-prompt .sp-act{font-size:10.5px;line-height:11px;padding:1px 2px}
  #ui-root:has(.sp-touch.on) .sp-prompt .sp-act kbd{width:14px;height:19px;font-size:10px}
}
.sp-toasts.talking{top:10px;right:12px;max-width:42vw;max-height:31vh;overflow:hidden}
.sp-toasts.talking .sp-toast{font-size:12px;padding:7px 10px}
.sp-toasts.talking .sp-toast:nth-last-child(n+3){display:none}
.sp-toasts.low{top:auto;right:auto;left:50%;bottom:4px;transform:translateX(-50%);align-items:center;width:min(420px,86vw);flex-direction:column-reverse}
body.ph-open .sp-toasts.low{left:calc((100% - 380px) / 2)}
.sp-toasts.low .sp-toast{padding:8px 13px 8px 11px;font-size:12.5px;animation-name:sp-toast-up}
.sp-toasts.low .sp-toast.out{transform:translateY(10px)}
@keyframes sp-toast-up{from{opacity:0;transform:translateY(14px)}to{opacity:1;transform:none}}
/* the quest tracker opens the Quests tab; so does the new-quest toast */
.sp-quest{pointer-events:auto;cursor:pointer}
.sp-quest.none{pointer-events:none;cursor:default}
.sp-quest:hover{background:linear-gradient(90deg,rgba(14,18,24,.8),rgba(14,18,24,0))}
.sp-toast.click{pointer-events:auto!important;cursor:pointer}
.sp-toast .hint{display:block;margin-top:2px;font-size:11px;color:rgba(243,237,226,.62)}
/* the quest you're following, in the world: a gold star with its distance, or an arrow at the screen edge */
.sp-wp{width:0}
.sp-wp .t{display:flex;align-items:center;max-width:min(230px,90vw);
  transform:translateX(clamp(calc(8px - var(--pin-x)), -50%, calc(100vw - var(--pin-x) - 100% - 8px)))}
.sp-wp .n{overflow:hidden;text-overflow:ellipsis}
.sp-wp .t small{flex:none}
.sp-wp.quest .d{margin:-14px 0 0 -14px;width:28px;height:28px;transform:none;border:0;border-radius:0;background:#ffc93c;box-shadow:none;clip-path:polygon(50% 0,62% 35%,98% 35%,69% 57%,79% 92%,50% 71%,21% 92%,31% 57%,2% 35%,38% 35%)}
.sp-wp.quest .d::after{display:none}
.sp-wp.quest.edge .d{display:none}
.sp-wp.quest .ar svg{fill:#ffc93c;filter:drop-shadow(0 0 7px rgba(255,201,60,.8))}
.sp-wp.quest .t{border-color:rgba(255,201,60,.6);max-width:230px;overflow:hidden;text-overflow:ellipsis}
.sp-wp.quest .t small{color:#ffc93c}
`;
