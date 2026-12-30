// Round 2 UI CSS: character creator, minimap, big map extras, map picker, shop popup, waypoint marker.
export const CSS2 = `
/* ── Creator / wardrobe ─────────────────────────────── */
.cr-root{position:absolute;inset:0;z-index:45;opacity:0;pointer-events:none;transition:opacity .55s ease;color:var(--paper);overflow:hidden;pointer-events:none}
.cr-root.on{opacity:1;pointer-events:auto}
.cr-bg{position:absolute;inset:0;background:radial-gradient(ellipse 48% 73% at 31% 55%,#315453 0%,#172e33 55%,transparent),linear-gradient(155deg,#20363b,#0c1b22 70%,#151b22)}
.cr-bg::before{content:'';position:absolute;left:30%;top:56%;width:min(92vh,70vw);aspect-ratio:1;transform:translate(-50%,-50%);border-radius:50%;
  background:repeating-conic-gradient(from 0deg,rgba(243,237,226,.16) 0 .35deg,transparent .35deg 6deg);-webkit-mask:radial-gradient(circle,transparent 61%,#000 61.6%,#000 64%,transparent 64.6%);mask:radial-gradient(circle,transparent 61%,#000 61.6%,#000 64%,transparent 64.6%);animation:cr-spin 240s linear infinite}
.cr-bg::after{content:'';position:absolute;left:30%;top:56%;width:min(66vh,52vw);aspect-ratio:1;transform:translate(-50%,-50%);border-radius:50%;border:1px solid rgba(233,201,143,.14)}
@keyframes cr-spin{to{transform:translate(-50%,-50%) rotate(360deg)}}
.cr-vig{position:absolute;inset:0;background:radial-gradient(ellipse at 50% 50%,transparent 55%,rgba(4,6,9,.62) 100%);pointer-events:none}
.cr-head{position:absolute;left:clamp(24px,4vw,64px);top:clamp(20px,5vh,48px);max-width:min(460px,46vw)}
.cr-kick{font:600 10.5px var(--sans);letter-spacing:.34em;color:var(--gold)}
.cr-head h1{margin:8px 0 6px;font:200 clamp(34px,5vw,60px)/1.05 var(--serif);font-variation-settings:'opsz' 144;letter-spacing:.04em;text-shadow:0 4px 30px rgba(0,0,0,.5)}
.cr-head p{margin:0;font:italic 300 clamp(14px,1.5vw,18px)/1.45 var(--serif);color:rgba(243,237,226,.72)}
.cr-stage{position:absolute;left:0;top:clamp(96px,17vh,150px);bottom:0;right:min(525px,48vw)}
.cr-view{position:absolute;inset:0}
.cr-view canvas{display:block;cursor:grab;touch-action:none}
.cr-view canvas:active{cursor:grabbing}
.cr-viewbtns{position:absolute;left:50%;bottom:64px;transform:translateX(-50%);display:flex;gap:8px}
.cr-viewbtns button{min-width:38px;height:32px;padding:0 13px;border-radius:999px;border:1px solid var(--glass-b);background:rgba(17,21,28,.55);font:600 11px var(--sans);letter-spacing:.14em;text-transform:uppercase;backdrop-filter:blur(8px);transition:all .2s}
.cr-viewbtns button:hover{border-color:var(--gold)}
.cr-viewbtns button.on{background:var(--gold);color:#251c0d;border-color:transparent}
.cr-drag{position:absolute;left:50%;bottom:30px;transform:translateX(-50%);font:500 10.5px var(--sans);letter-spacing:.2em;text-transform:uppercase;color:rgba(243,237,226,.4);white-space:nowrap}
.cr-panel{position:absolute;right:clamp(14px,2.6vw,40px);top:50%;transform:translateY(-50%) translateX(26px);width:min(478px,46vw);height:min(780px,94vh);display:flex;flex-direction:column;padding:20px 22px 18px;overflow:hidden;transition:transform .6s cubic-bezier(.2,.9,.2,1)}
.cr-root.on .cr-panel{transform:translateY(-50%)}
.cr-lab{margin:0 0 8px;font:600 9.5px var(--sans);letter-spacing:.28em;text-transform:uppercase;color:var(--gold)}
.cr-bodies{display:grid;grid-template-columns:1fr 1fr;gap:10px}
.cr-bodies button{display:flex;align-items:center;justify-content:center;gap:10px;padding:11px 10px;border-radius:12px;border:1px solid var(--glass-b);background:rgba(255,255,255,.045);font:500 14px var(--sans);letter-spacing:.06em;transition:all .2s}
.cr-bodies button svg{width:18px;height:18px;fill:currentColor;opacity:.8}
.cr-bodies button:hover{border-color:rgba(233,201,143,.5)}
.cr-bodies button.on{border-color:var(--gold);background:rgba(233,201,143,.14);box-shadow:0 0 0 1px rgba(233,201,143,.3) inset}
.cr-sw{display:flex;flex-wrap:wrap;gap:9px;margin-bottom:4px}
.cr-s{position:relative;width:27px;height:27px;padding:0;border-radius:50%;border:2px solid rgba(255,255,255,.18);background:var(--c);box-shadow:0 2px 6px rgba(0,0,0,.35);transition:transform .15s,border-color .15s;cursor:pointer}
.cr-s:hover{transform:scale(1.14)}
.cr-s.on{border-color:#fff;box-shadow:0 0 0 2px var(--gold),0 2px 8px rgba(0,0,0,.4)}
.cr-custom{background:conic-gradient(#e0645a,#e9c98f,#8fa58a,#3f7f8c,#7d62c9,#e0645a);overflow:hidden;display:inline-block}
.cr-custom input{position:absolute;inset:-6px;width:40px;height:40px;opacity:0;cursor:pointer}
.cr-tabs{display:flex;gap:2px;margin:16px 0 14px;padding:4px;border-radius:11px;background:rgba(0,0,0,.28)}
.cr-tabs button{flex:1;padding:8px 4px;border-radius:8px;border:0;background:transparent;font:600 10.5px var(--sans);letter-spacing:.1em;text-transform:uppercase;opacity:.62;transition:all .2s}
.cr-tabs button:hover{opacity:1}
.cr-tabs button.on{background:rgba(255,255,255,.13);opacity:1;box-shadow:0 1px 0 rgba(255,255,255,.08) inset}
.cr-body{flex:1;min-height:120px;overflow:auto;scrollbar-width:thin;scrollbar-color:rgba(255,255,255,.2) transparent;padding:2px 2px 4px}
.cr-chips{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-bottom:16px}
.cr-chip{padding:9px 6px;border-radius:10px;border:1px solid var(--glass-b);background:rgba(255,255,255,.045);font:500 12.5px var(--sans);letter-spacing:.03em;transition:all .18s}
.cr-chip:hover{border-color:rgba(233,201,143,.55);transform:translateY(-1px)}
.cr-chip.on{background:var(--gold);color:#251c0d;border-color:transparent;font-weight:600}
.cr-note{margin:2px 0 4px;font:italic 300 13.5px/1.45 var(--serif);color:rgba(243,237,226,.6)}
.cr-foot{display:flex;align-items:flex-end;flex-wrap:wrap;gap:10px;margin-top:14px;padding-top:14px;border-top:1px solid var(--glass-b)}
.cr-foot .sp{flex:1}
.cr-name{display:flex;flex-direction:column;gap:5px;flex:1 1 100%}
.cr-name span{font:600 9.5px var(--sans);letter-spacing:.28em;text-transform:uppercase;color:var(--gold)}
.cr-name input{padding:10px 13px;border-radius:10px;border:1px solid var(--glass-b);background:rgba(0,0,0,.3);color:var(--paper);font:400 17px var(--serif);outline:none}
.cr-name input:focus{border-color:rgba(233,201,143,.7);box-shadow:0 0 0 3px rgba(233,201,143,.12)}
.cr-rand{display:flex;align-items:center;gap:8px}
.cr-rand svg{width:16px;height:16px}
.cr-go{padding:10px 26px}
.cr-bg::after,.cr-bg::before{display:none}
.cr-panel.sp-glass{background:linear-gradient(155deg,#223b3ef7,#112127 77%);border-color:#ead1a845;box-shadow:0 25px 76px #07152073}
.cr-panel .cr-sw:not(.cr-skin){margin-bottom:16px}
.cr-chips.count-4{grid-template-columns:repeat(4,1fr)}
.cr-chips.count-5{grid-template-columns:repeat(5,1fr)}
.cr-chips.count-5 .cr-chip{font-size:12px;padding-inline:1px}
.cr-chip,.cr-tabs button,.cr-bodies button{color:inherit;cursor:pointer}
#ui-root .cr-panel .cr-chip.on{color:#1b2525}
.cr-panel .cr-sw{gap:7px}
.cr-panel .cr-chips.count-17{grid-template-columns:repeat(4,1fr)}
.cr-panel .cr-chips.count-17 button{padding-inline:2px}
.cr-tabs button{letter-spacing:.05em;font-size:11px;text-transform:none}
.cr-tabs button.on{background:#396064;color:#fff4dd;transition:none}
.cr-viewbtns{bottom:7%;white-space:nowrap}
.cr-viewbtns button{color:#f6efdd;font-size:10px;letter-spacing:.1em;cursor:pointer}
.cr-drag{bottom:2%;font-size:10px;color:#c2d2c99c}
.cr-head{z-index:1;pointer-events:none}
.cr-stage{top:clamp(125px,18vh,158px);bottom:10px}
.cr-body{min-height:0}
.cr-panel button:focus-visible,.cr-stage button:focus-visible{outline:2px solid var(--gold);outline-offset:2px}
@media(max-height:745px){
  .cr-bodies button{padding:6px}.cr-chip{padding-block:6px}.cr-head{top:22px}.cr-stage{top:118px}
  .cr-tabs{margin-block:10px}.cr-head h1{font-size:42px}.cr-foot{padding-top:9px;margin-top:8px;gap:6px}
}
@media(max-width:1010px){.cr-panel{padding-inline:14px}.cr-chip{font-size:11px}.cr-tabs button{letter-spacing:0;padding-inline:1px}}
@media (max-width:820px){
  .cr-stage{right:0;bottom:60%;top:4px}.cr-panel{left:10px;right:10px;width:auto;top:auto;bottom:10px;transform:translateY(26px);height:58vh}.cr-root.on .cr-panel{transform:none}
  .cr-head,.cr-drag{display:none}.cr-viewbtns{bottom:0;gap:5px}.cr-viewbtns button{font-size:9px;padding:0 7px;height:28px;min-width:30px}
  .cr-panel{padding:10px 14px;bottom:6px}.cr-sec{display:flex;align-items:center;gap:6px;flex-wrap:wrap}.cr-sec .cr-lab,.cr-bodies svg{display:none}
  .cr-chip{padding:6px 2px}.cr-sw{gap:6px}.cr-s{width:22px;height:22px}.cr-bodies button{padding:5px 9px;font-size:12px}
  .cr-tabs{margin-block:6px}.cr-foot{padding-top:5px;margin-top:4px;gap:6px}.cr-foot .sp-btn{font-size:12px;padding:8px}
  .cr-name{flex-direction:row;align-items:center}.cr-name input{width:0;flex:1;padding:6px}.cr-body{min-height:0}
}

/* ── Minimap ────────────────────────────────────────── */
.sp-mm{position:absolute;left:22px;bottom:24px;width:176px;height:176px;pointer-events:auto!important;transition:opacity .6s ease,transform .6s ease}
.sp-mm.off{opacity:0;pointer-events:none!important;transform:translateY(10px)}
.sp-mm canvas{position:absolute;inset:0;width:100%;height:100%;border-radius:50%;box-shadow:0 8px 30px rgba(0,0,0,.45),0 0 0 3px rgba(17,21,28,.72),0 0 0 4px rgba(207,227,255,.22);cursor:pointer}
.sp-mm-n{position:absolute;left:0;top:0;width:18px;height:18px;border-radius:50%;background:rgba(17,21,28,.9);border:1px solid rgba(233,201,143,.6);font:700 10px/16px var(--sans);text-align:center;color:var(--gold);}
.sp-mm-lab{position:absolute;left:50%;bottom:-14px;transform:translateX(-50%);max-width:220px;padding:3px 11px;border-radius:999px;background:rgba(14,18,24,.78);border:1px solid var(--glass-b);font:600 10px var(--sans);letter-spacing:.12em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;pointer-events:none;color:rgba(243,237,226,.9)}
.sp-mm-lab.in{border-color:rgba(233,201,143,.55);color:var(--gold)}
.sp-mm-btn{position:absolute;right:-4px;bottom:6px;width:24px;height:24px;border-radius:50%;border:1px solid rgba(207,227,255,.3);background:rgba(17,21,28,.85);font:700 11px var(--mono);color:var(--paper);padding:0;line-height:1}
.sp-mm-btn:hover{border-color:var(--gold)}
body.sp-paused .sp-pf-cap{left:232px}

/* ── Waypoint marker (HUD) ──────────────────────────── */
.sp-wp{position:absolute;left:0;top:0;pointer-events:none!important;display:none;will-change:transform;z-index:4}
.sp-wp.on{display:block}
.sp-wp .d{position:relative;width:22px;height:22px;margin:-11px 0 0 -11px;transform:rotate(45deg);background:var(--gold);border:2px solid #2a2113;border-radius:4px;box-shadow:0 0 18px rgba(233,201,143,.7)}
.sp-wp .d::after{content:'';position:absolute;inset:5px;border-radius:50%;background:#2a2113}
.sp-wp .t{position:absolute;left:50%;top:15px;transform:translateX(-50%);white-space:nowrap;padding:3px 10px;border-radius:999px;background:rgba(14,18,24,.8);border:1px solid rgba(233,201,143,.45);font:600 11px var(--sans);letter-spacing:.05em;text-shadow:none}
.sp-wp .t small{font:500 10.5px var(--mono);color:var(--gold);margin-left:7px}
.sp-wp.edge .d{width:0;height:0;margin:0;border:0;background:none;box-shadow:none;transform:none}
.sp-wp.edge .d::after{display:none}
.sp-wp .ar{display:none;position:absolute;left:-12px;top:-12px;width:24px;height:24px}
.sp-wp.edge .ar{display:block}
.sp-wp .ar svg{width:24px;height:24px;fill:var(--gold);stroke:#2a2113;stroke-width:1.5;filter:drop-shadow(0 0 6px rgba(233,201,143,.7))}
.sp-wp.edge .t{top:18px}

/* ── Big map extras ─────────────────────────────────── */
.sp-panel.mapwide{width:min(1180px,96vw)}
.sp-maprow{display:flex;gap:16px;align-items:stretch}
.sp-maprow .mapcol{flex:1;min-width:0;position:relative}
.sp-maplist{width:224px;flex:none;max-height:min(66vh,600px);overflow:auto;scrollbar-width:thin;scrollbar-color:rgba(255,255,255,.2) transparent;display:flex;flex-direction:column;gap:4px}
.sp-maplist h5{margin:8px 0 4px;font:600 9px var(--sans);letter-spacing:.26em;color:var(--gold);text-transform:uppercase}
.sp-maplist h5:first-child{margin-top:0}
.sp-mapitem{display:flex;gap:9px;align-items:center;width:100%;padding:7px 9px;border-radius:9px;border:1px solid transparent;background:rgba(255,255,255,.04);text-align:left;font:500 12.5px var(--sans);transition:all .15s}
.sp-mapitem:hover,.sp-mapitem.hot{border-color:rgba(233,201,143,.55);background:rgba(233,201,143,.1)}
.sp-mapitem.on{border-color:var(--gold);background:rgba(233,201,143,.18)}
.sp-mapitem canvas{width:22px;height:22px;flex:none}
.sp-mapitem small{display:block;font:400 10.5px var(--sans);color:rgba(243,237,226,.5);margin-top:1px}
.sp-mapbar{display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin-top:11px;font:500 11px var(--sans);letter-spacing:.06em;color:rgba(243,237,226,.65)}
.sp-mapbar .lg{display:flex;gap:6px;align-items:center;margin-right:6px}
.sp-mapbar .lg canvas{width:18px;height:18px}
.sp-maptools{position:absolute;left:12px;top:12px;display:flex;gap:8px;align-items:center;pointer-events:auto}
.sp-maptools .sp-btn{padding:6px 12px;font-size:10.5px;background:rgba(14,18,24,.78)}
.sp-maptools .wp{font:600 11px var(--sans);color:var(--gold);background:rgba(14,18,24,.78);padding:6px 10px;border-radius:9px;border:1px solid rgba(233,201,143,.4)}
.sp-mapbar .wp{color:var(--gold);font-weight:600}
.sp-mapcode{position:absolute;left:12px;top:50px;display:flex;gap:8px;align-items:center;pointer-events:auto}
.sp-mapcode:empty{display:none}
.sp-mapcode .code{font:600 11.5px var(--mono);color:#cfe3ff;background:rgba(14,18,24,.82);padding:6px 10px;border-radius:9px;border:1px solid rgba(207,227,255,.38);user-select:all}
.sp-mapcode .code small{display:block;font:500 9.5px var(--sans);letter-spacing:.08em;color:rgba(243,237,226,.55);margin-bottom:1px;text-transform:uppercase}
.sp-mapcode .sp-btn{padding:6px 12px;font-size:10.5px;background:rgba(14,18,24,.78)}
.sp-mapcode .sp-btn.gold,#ui-root .sp-mapcode .sp-btn.gold{background:var(--gold);color:#251c0d;border-color:transparent}
@media (max-width:900px){.sp-maprow{flex-direction:column}.sp-maplist{width:auto;max-height:150px;flex-direction:row;flex-wrap:wrap}}

/* ── Map picker ─────────────────────────────────────── */
.mp-scrim{position:absolute;inset:0;z-index:46;display:flex;align-items:center;justify-content:center;background:radial-gradient(ellipse at center,rgba(8,10,14,.55),rgba(8,10,14,.82));opacity:0;pointer-events:none;transition:opacity .3s}
.mp-scrim.on{opacity:1;pointer-events:auto}
.mp-box{width:min(1040px,95vw);padding:0;overflow:hidden;transform:translateY(12px);transition:transform .4s cubic-bezier(.2,.9,.2,1)}
.mp-scrim.on .mp-box{transform:none}
.mp-box .sp-ph h2{font-size:26px}
.mp-sub{margin:0;padding:0 24px 12px;font:italic 300 15px/1.4 var(--serif);color:rgba(243,237,226,.72)}
.mp-body{padding:0 24px 18px}
.mp-body .sp-map{height:min(60vh,560px)}
.mp-foot{display:flex;align-items:center;gap:12px;margin-top:11px;font:500 11px var(--sans);letter-spacing:.1em;color:rgba(243,237,226,.55)}
.mp-foot .sp{flex:1}

/* ── Shop popup ─────────────────────────────────────── */
.sh-scrim{position:absolute;inset:0;z-index:46;display:flex;align-items:center;justify-content:center;background:radial-gradient(ellipse at center,rgba(8,10,14,.42),rgba(8,10,14,.74));opacity:0;pointer-events:none;transition:opacity .3s}
.sh-scrim.on{opacity:1;pointer-events:auto}
.sh-box{width:min(560px,94vw);max-height:88vh;display:flex;flex-direction:column;overflow:hidden;transform:translateY(14px) scale(.985);transition:transform .4s cubic-bezier(.2,.9,.2,1)}
.sh-scrim.on .sh-box{transform:none}
.wr-box [hidden]{display:none!important}
.lg-mirror{display:grid;grid-template-columns:53% 47%;min-height:0;overflow:auto}
.lg-left{padding:26px 22px;background:radial-gradient(ellipse at 40% 22%,#594c3644,transparent 70%),#11262877;display:flex;flex-direction:column;justify-content:center}
.lg-pair{display:grid;grid-template-columns:1fr 1fr;gap:11px;text-align:center}
.lg-photo{margin:0;padding:15px 6px 11px;background:linear-gradient(145deg,#ffffff0d,#101b1c6b);border:1px solid #efd7a536;border-radius:88px 88px 9px 9px;min-width:0}
.lg-photo canvas{display:block;width:98%;margin:4px auto 11px;border-radius:50% 50% 8% 8%;background:radial-gradient(ellipse at 48% 42%,#abc0a2,#5e8479 49%,#234344 85%);box-shadow:0 0 0 1px #f4da9957}
.lg-photo:first-child canvas{filter:sepia(.25);background:radial-gradient(ellipse at 48% 42%,#b9ac82,#857659 49%,#514430 85%)}
.lg-photo figcaption{color:#ecdfc7;font:500 12px/1.4 var(--sans)}
.lg-caption{font:italic 18px/1.5 var(--serif);color:#eed8ad;text-align:center;margin:18px 4px 0}
.lg-label,.lg-right h3{font:650 10px/1.3 var(--sans);letter-spacing:.17em;text-transform:uppercase;color:#ebc986}
.lg-left .lg-label{display:block;margin:8px 0}
.lg-right{padding:21px 24px;overflow:auto;max-height:56vh;scrollbar-width:thin}
.lg-right h3{margin:22px 0 6px}
.lg-right h3:first-child{margin-top:0}
.lg-right p{margin:0 0 .85em;font:500 14px/1.48 var(--sans)}
.lg-controls{display:flex;flex-wrap:wrap;gap:6px}
#ui-root .lg-controls button{padding:10px 12px;font-size:13px}
#ui-root .lg-controls button:disabled{opacity:.48;cursor:default}
#ui-root .lg-controls button[data-groom=grow]{color:var(--gold)}
.lg-entry{display:grid;grid-template-columns:auto 1fr;align-items:baseline;gap:10px;border-top:1px solid #ece2ac22;padding:8px 0;font:500 13px/1.42 var(--sans)}
.lg-entry time{font-size:11px;color:#acccc1}
.lg-ob .lg-pair{margin:10px 0 14px}
.lg-ob .lg-photo{border-radius:65px 65px 6px 6px;padding-top:19px}
.lg-ob .lg-label{letter-spacing:.09em;font-size:9px}
.lg-ob .lg-photo figcaption{font-size:11px}
@media(max-width:650px){
.lg-mirror{display:block}
.lg-left{padding:12px 18px}
.lg-left .lg-pair{max-width:310px;margin:auto}
.lg-caption{font-size:16px;margin:10px 0 0}
.lg-right{overflow:visible;max-height:none;padding:14px 18px}
#ui-root .wr-box .sh-foot button{font-size:12px;padding:10px 11px}
}
.wr-box.sh-box{width:min(824px,96vw);background:linear-gradient(154deg,#243d3f,#102026)}
.wr-content{display:grid;grid-template-columns:29% 1fr;min-height:0}
.wr-side{text-align:center;align-self:stretch;padding:14px;overflow:auto;background:radial-gradient(ellipse at center,#40564a6b,#08172251);border-right:1px solid #f3dbb126}
.wr-side canvas{display:block;margin:0 auto 10px;width:min(100%,23vh)}
.wr-side span{font:italic 17px var(--serif);color:var(--gold)}
.wr-wash{font:500 12px/1.42 var(--sans);color:#b4ddd3}
@media(max-width:650px){
.wr-content{display:flex;flex-direction:column}
.wr-side{display:flex;align-items:center;gap:10px;flex:none;max-height:15vh;padding:4px 12px}
.wr-side canvas{width:8vh;margin:0}
.wr-side span{font-size:14px}
.wr-box .sh-ic,.wr-box .sh-foot span:not(.sp){display:none}
.wr-box .sh-foot{padding:8px 14px}
.wr-box .sh-item{gap:7px}
}
.sh-top{display:flex;align-items:flex-start;gap:14px;padding:20px 24px 12px;border-bottom:1px solid var(--glass-b)}
.sh-top h2{margin:0;font:300 28px/1.1 var(--serif);letter-spacing:.03em}
.sh-top p{margin:5px 0 0;font:italic 300 14.5px/1.4 var(--serif);color:rgba(243,237,226,.7)}
.sh-top .sp{flex:1}
.sh-money{text-align:right;flex:none}
.sh-money small{display:block;font:600 9px var(--sans);letter-spacing:.26em;color:rgba(243,237,226,.55)}
.sh-money b{font:600 20px var(--mono);color:var(--gold);transition:transform .3s}
.sh-money b.bump{transform:scale(1.18)}
.sh-list{padding:10px 14px;overflow:auto;scrollbar-width:thin;scrollbar-color:rgba(255,255,255,.2) transparent}
.sh-item{display:flex;align-items:center;gap:13px;padding:10px 10px;border-radius:12px;transition:background .15s}
.sh-item:hover{background:rgba(255,255,255,.05)}
.sh-ic{flex:none;width:44px;height:44px;border-radius:12px;display:flex;align-items:center;justify-content:center;font-size:24px;background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.08)}
.sh-tx{flex:1;min-width:0}
.sh-tx b{display:block;font:500 14.5px var(--sans)}
.sh-tx span{display:block;margin-top:2px;font:400 12px/1.35 var(--sans);color:rgba(243,237,226,.6)}
.sh-buy{flex:none;min-width:98px;padding:9px 12px;font-size:12px}
.sh-buy.poor{opacity:.45}
.sh-msg{min-height:22px;padding:0 24px;font:500 12.5px var(--sans);color:var(--rust);transition:opacity .3s}
.sh-msg.ok{color:var(--sage)}
.sh-msg.info{color:rgba(243,237,226,.62);font:italic 300 14px var(--serif)}
.sh-foot{display:flex;align-items:center;gap:12px;padding:10px 24px 16px;border-top:1px solid var(--glass-b);font:500 11px var(--sans);letter-spacing:.06em;color:rgba(243,237,226,.55)}
.sh-foot .sp{flex:1}
.sh-box.frozen{border-color:rgba(207,227,255,.5);box-shadow:0 0 0 1px rgba(207,227,255,.18),0 0 60px rgba(160,200,255,.2),0 12px 44px rgba(0,0,0,.3)}
`;
