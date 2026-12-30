export const OBSERVER_CSS=`
.jar-nav{display:flex;gap:1.5em;margin-top:2.8vh;align-items:baseline}
#ui-root .jar-nav button{color:#f7d28f;font-weight:600}
#ui-root .jar-nav .jar-watch{border:1px solid #edcd8e7a;padding:.65em .9em;border-radius:6px;background:#99845b24}
#ui-root .jar-nav button::before,#ui-root .jar-tools button::before{display:none}
.jar-tools{display:grid;grid-template-columns:1fr 1fr;gap:.5em;margin-top:1em}
.jar-tools small{display:block;font:400 12px/1.4 var(--sans);color:#cad4cc;margin-top:.32em}
#ui-root .jar-tools button{text-align:left;padding:.72em;background:#e6cf9f0a;border-radius:5px;border:1px solid #e6cf9f33}
#ui-root .jar-tools button:hover,#ui-root .jar-nav button:hover{background:#e6cf9f1c}
.jar-tools .jar-status{grid-column:1/-1;font-size:17px;line-height:1.35;margin:0 0 .5em}
#ui-root .glass-list{display:grid;grid-template-columns:1fr 1fr;gap:.25em .65em}
#ui-root .glass-list button{text-align:left}
#ui-root.observing :is(.sp-mm,.sp-wp,.sp-tip,.sp-hud,.sp-quest-track,.sp-prompt,.sp-hints,.sp-toasts){display:none!important}
#ui-root.observing .sp-subs{right:var(--observer-right,0);bottom:max(12.5%,var(--observer-bottom,0px))}
#ui-root.observing .sp-sub{max-width:min(820px,98%)}
#ui-root.observing summary.ob-link{cursor:pointer}
#ui-root.observing summary.ob-link:hover{text-decoration:underline}
.sp-observer{position:absolute;inset:0;z-index:61;pointer-events:none;color:#f8f1df;--edge:#dccba735;--muted:#c1cfc7;--warm:#f1ca86}
.sp-observer[hidden],.sp-observer [hidden]{display:none!important}
.sp-observer aside,.ob-clock{position:absolute;background:linear-gradient(165deg,#193031f7,#142225f7 42%,#101c20fa);backdrop-filter:blur(12px);box-shadow:0 6px 28px #0c161b66;border:1px solid #e8d3a04a;border-radius:14px}
.sp-observer aside{display:flex;flex-direction:column;pointer-events:auto;top:18px;right:18px;width:clamp(310px,25vw,390px);max-height:calc(100% - 36px);padding:17px 21px;font:400 14px/1.45 var(--sans);text-align:left}
.sp-observer header,.ob-pick,.ob-clock,.ob-rates,.sp-observer nav{display:flex;align-items:center;gap:8px;justify-content:space-between}
.sp-observer header span,.ob-clock span,.sp-observer h3{color:var(--warm);font:650 10.5px/1.5 var(--sans);letter-spacing:.19em;text-transform:uppercase}
.sp-observer header span:before{content:"✧";font-size:17px;margin-right:8px;vertical-align:middle}
#ui-root .sp-observer button,.ob-pick select{background:transparent;border:0;color:inherit;padding:3px;line-height:1.35;font-size:14px;cursor:pointer}
#ui-root .sp-observer button:focus-visible,.ob-selection:has(select:focus-visible){outline:1px solid var(--warm);outline-offset:1px}
#ui-root .sp-observer button:hover{color:var(--warm)}
#ui-root .sp-observer .ob-jar{margin-left:auto;font-weight:500;border:1px solid var(--edge);border-radius:20px;font-size:13px;padding:3px 13px}
#ui-root .sp-observer .ob-exit{font-size:23px;line-height:1}
.ob-portrait{width:72px;height:72px;border-radius:50%;margin:7px auto 0;flex:none;background:radial-gradient(ellipse at 32% 25%,#b4bdaa,#647f78);border:1px solid #e7ca85;box-shadow:0 0 0 4px #e3c48212}
@media(max-height:720px){.ob-portrait{display:none}}
.ob-pick{margin:8px -4px 3px}
.ob-selection{position:relative;min-width:0;flex:1;text-align:center;overflow-wrap:anywhere;font:400 clamp(19px,1.6vw,27px)/1.15 var(--serif);color:#fff3d8}
.ob-selection select{position:absolute;inset:0;width:100%;height:100%;opacity:0}
.ob-pick option{background:#142426;color:#fff;font:400 16px var(--sans)}
#ui-root .ob-pick button{font:300 26px/1 var(--serif);color:var(--warm);width:28px}
.ob-job{font-size:13px;text-align:center;color:var(--muted);margin-bottom:15px}
@media(min-width:681px){.sp-observer.ob-mind aside{width:min(465px,55vw)}}
.ob-notehead{display:flex;justify-content:space-between;color:var(--warm);font:600 11px var(--mono);margin:13px 0 5px}
#ui-root .sp-observer .ob-views{display:flex;flex-wrap:wrap;gap:2px 10px;align-items:baseline;width:100%;margin:10px 0 5px;padding:8px 10px;border-radius:7px;background:#91cfb111;border:1px solid #91cfb13b;color:#bde2cc;text-align:left}
#ui-root .sp-observer .ob-views:hover{border-color:var(--warm);color:var(--warm)}
.ob-view-pick{display:grid;grid-template-columns:86px minmax(0,1fr);align-items:center;margin:6px 0;color:var(--muted);font-size:12px}
#ui-root .ob-view-pick select{cursor:pointer;color:#f8f1df;background:#132529;border:1px solid #91cfb160;border-radius:6px;min-width:0;font:500 13px var(--sans);padding:6px;text-overflow:ellipsis}
.ob-view-pick select:focus-visible{outline:1px solid var(--warm)}
.ob-view-card{--ink:#a6d9c3;padding:9px 12px;margin:10px 0;border-left:2px solid var(--ink);border-radius:0 8px 8px 0;background:linear-gradient(112deg,#91cfb114,#91cfb105)}
.ob-view-card.ob-view-peer{--ink:var(--warm);background:linear-gradient(112deg,#e3ba7014,#e3ba7005)}
.ob-view-card strong,.ob-view-info{color:var(--ink)}
.ob-view-card .ob-row strong{font:600 15px var(--sans);margin-right:auto}
.ob-view-info{display:flex;flex-wrap:wrap;align-items:baseline;justify-content:space-between;gap:2px 8px;font-size:12px}
.ob-view-info:not(:nth-child(2)){border-top:1px solid var(--edge);margin-top:8px;padding-top:5px}
.sp-observer .ob-view-feeling{font:italic 16px/1.3 var(--serif);color:#cfddd3}
.ob-view-feeling strong{font:500 12px var(--sans);margin-right:2px}
.ob-view-action,.ob-view-told{font-size:13px;padding-top:5px;border-top:1px solid var(--edge);margin-top:6px}
.ob-view-action strong,.ob-view-told strong{font-size:12px}
.ob-view-told .ob-line:last-child{border-bottom:0;padding-bottom:0}
.sp-observer .ob-quote{font:400 19px/1.25 var(--serif);color:#fff0d2}
.ob-net{position:relative;aspect-ratio:400/210;margin:12px 0 5px;border-radius:12px;background:radial-gradient(ellipse at center,#32515473,transparent 74%),#0713178c;border:1px solid var(--edge)}
.ob-net svg{position:absolute;inset:0;width:100%;height:100%}
#ui-root .sp-observer .ob-bead{position:absolute;transform:translate(-50%,-50%);width:26px;height:26px;display:grid;place-items:center;padding:0}
.ob-bead:before{content:'';background:var(--dot);height:var(--size);width:var(--size);border-radius:50%;box-shadow:0 0 8px #101923}
.ob-bead:hover:before,.ob-bead[aria-current]:before{outline:1px solid var(--dot);outline-offset:4px}
.ob-bead span{position:absolute;top:27px;font:500 clamp(9px,1vw,11px) var(--sans);color:#d7e7df;text-shadow:0 1px 3px #000;white-space:nowrap}
#ui-root .sp-observer button.ob-backlink{display:block;width:100%;text-align:left;padding:8px 0;border-top:1px solid var(--edge);overflow-wrap:anywhere}
.ob-backlink span{color:#a6d9c3;font:600 11px var(--sans)}
.sp-observer .ob-empty{margin-top:12px}
.ob-reflection,.ob-project{margin:12px 0;padding:11px 13px 9px;background:linear-gradient(120deg,#91cfb119,#91cfb106);border:1px solid #91cfb13b;border-radius:10px}
.ob-row,.ob-names{display:flex;flex-wrap:wrap;gap:2px 10px;align-items:center}
.ob-row h3{margin:0 auto 0 0}
.ob-reflection .ob-sub{margin:5px 0 0}
.ob-theme{color:#acdfc0;font:600 13px/1.35 var(--sans);margin-right:auto}
.ob-strength{font:500 12px var(--mono);white-space:nowrap}
.sp-observer .ob-reflection blockquote{padding:0;margin:6px 0;border:0;overflow-wrap:anywhere;font-size:18px;line-height:1.25}
.ob-intent{font-size:13px;color:#d3dfd7}
#ui-root .sp-observer .ob-origin,.ob-more summary{font:500 12px/1.4 var(--sans);color:#a6d9c3;cursor:pointer;padding:3px 0;text-align:left}
#ui-root .sp-observer .ob-origin:hover,.ob-more summary:hover{color:var(--warm);text-decoration:underline}
#ui-root .sp-observer .ob-return{margin-top:10px}
#ui-root .sp-observer .ob-source{width:100%;display:flex;gap:8px;align-items:baseline;border-top:1px solid var(--edge);padding:6px 0 1px;text-align:left;font-size:12px;color:var(--muted)}
.ob-source span:first-child{color:var(--warm);white-space:nowrap;font-weight:600}
.ob-source span:last-child{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#ui-root .sp-observer button.ob-source:hover{color:var(--warm)}
.ob-names{margin:3px 0}
.ob-more{margin-top:4px}
.sp-observer nav{border-bottom:1px solid var(--edge);gap:2px;flex-wrap:wrap}
#ui-root .sp-observer article .ob-joint-name{font:500 21px/1.3 var(--serif);color:#fff0d2}
.ob-joint-pair{display:flex;align-items:baseline;justify-content:space-between;gap:12px;padding:5px 0;border-bottom:1px solid var(--edge)}
.sp-observer .ob-kit{padding:7px 0 11px;border-bottom:1px solid var(--edge)}
.sp-observer article .ob-kit p{margin:5px 0 4px}
.sp-observer .ob-kit .ob-joint-pair{border:0;padding:0}
.sp-observer .ob-kit .ob-joint-pair strong{font:500 19px/1.2 var(--serif);color:#fff0d2}
.ob-joint-pair strong{font:500 13px var(--mono);color:#bde2cc}
.sp-observer .ob-path-meter+.ob-sub{margin-top:7px}
.ob-plan-step{display:flex;gap:9px;align-items:baseline;margin:6px 0}
.ob-plan-step span{min-width:16px;text-align:center}
.ob-plan-outcome{color:var(--warm)}
#ui-root .sp-observer article .ob-link{text-align:left;overflow-wrap:anywhere;max-width:100%}
.sp-observer article{overflow-wrap:anywhere}
#ui-root .sp-observer nav button{flex:1;font-size:12px;padding:9px 0 11px;border-bottom:2px solid transparent;font-weight:500}
#ui-root .sp-observer nav button[aria-pressed=true]{border-color:var(--warm);color:var(--warm)}
.sp-observer article{overflow:auto;scrollbar-width:thin;scrollbar-color:#a8b9aa50 transparent;overscroll-behavior:contain;min-height:50px;padding:0 6px 10px 0;margin-right:-6px}
.sp-observer h3{margin:18px 0 6px}
.sp-observer p{margin:3px 0 6px;overflow-wrap:anywhere}
.sp-observer blockquote{margin:15px 0;padding:0 0 0 13px;border-left:2px solid #c9a26a9e;color:#f0e3c7;font:italic 400 18px/1.35 var(--serif)}
.ob-sub,.ob-line time,.sp-observer small{color:var(--muted);font-size:12px}
.ob-line{border-bottom:1px solid var(--edge);padding:7px 0}
.ob-line time{font:500 11px/1.25 var(--mono);letter-spacing:.06em}
#ui-root .sp-observer .ob-link{display:block;font-size:15px;color:#bde2cc;padding:4px 0}
.ob-path-now{padding:14px 16px 11px;margin:9px 0;border:1px solid #e0c99440;border-radius:10px;background:linear-gradient(118deg,#9bc69e1c,#e5c38d0a)}
.ob-path-title{color:var(--warm);font:600 11px var(--sans);letter-spacing:.12em;text-transform:uppercase}
.sp-observer .ob-path-now .ob-quote{margin:7px 0;font-size:21px}
.ob-path-values,.ob-path-event strong{font:550 13px var(--sans);color:#bde2cc}
.ob-path-event{margin:11px 0}
.ob-path-event span{float:right}
.ob-path-meter{background:#bcdfcc1c;border-radius:4px;overflow:hidden;margin-top:5px}
.ob-path-meter i{display:block;height:3px;background:#a9d8b5}
.ob-study-levels{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px;margin:10px 0}
.ob-study-head{margin-top:10px}
.sp-observer .ob-study-head h3{margin:0 auto 0 0}
.ob-study-levels .ob-path-values:last-child{color:var(--warm)}
.ob-study-levels .ob-path-values:last-child i{background:var(--warm)}
.ob-path-note{position:relative;margin:0 0 0 5px;padding:0 0 14px 16px;border-left:1px solid var(--edge)}
.ob-path-note:before{content:'';position:absolute;left:-4px;top:7px;border-radius:50%;width:7px;height:7px;background:var(--warm)}
.ob-path-note time{font:500 11px var(--mono);color:var(--warm)}
.ob-path-why{color:#bde2cc;font-size:13px;margin-top:5px}
.ob-bond-head{display:flex;gap:12px;align-items:center;margin-bottom:8px}
.ob-bond-head .ob-mini{flex:none;margin:0}
.ob-bond-head .ob-mini canvas{width:48px;height:48px}
#ui-root .sp-observer .ob-bond-head .ob-link{margin:0;padding:4px 0 0;background:none;font:500 20px var(--serif);color:#fcf1db}
.ob-bond .ob-path-note{margin-top:10px;padding-bottom:0}
.ob-bond .ob-path-note p{margin:4px 0}
.ob-bond .ob-path-values{margin-bottom:14px}
.ob-growing .ob-portrait{display:none}
.ob-children{display:flex;gap:9px;margin:10px 0 0}
.ob-child{flex:1;min-width:0;text-align:center;border:1px solid #a3e0bb33;border-radius:12px;padding:11px 4px 9px;background:#83c49d10;color:#abe0bc}
.ob-child+.ob-child{background:#e3ba7010;border-color:#efcc8833;color:var(--warm)}
.ob-child strong{display:block;font:400 20px/1.4 var(--serif);color:#fff3d8;overflow-wrap:anywhere}
.ob-mini{width:61px;height:61px;margin:auto auto 3px;border-radius:50%;background:radial-gradient(ellipse at 35% 25%,#afbfa5,#627666);border:1px solid currentColor}
.ob-interest{display:grid;grid-template-columns:1fr 76px 1fr;align-items:center;text-align:center;font-size:13px;line-height:1.62}
.ob-interest div{border-radius:6px;background:#bdcfbd20;overflow:hidden}
.ob-interest div i{height:6px;display:block;border-radius:inherit;background:#9fd8ae;margin-left:auto}
.ob-interest div:last-child i{margin:0;background:#e9bf77}
.ob-interests:has(.ob-empty) .ob-interest{grid-template-columns:1fr 76px 0}
.ob-saying{border-left:2px solid #9fd8ae;padding-left:12px;margin:10px 0;color:#abe0bc}
.ob-saying+.ob-saying,.ob-saying.ob-second{border-color:#e9bf77;color:var(--warm)}
.ob-saying b{font:600 13px var(--sans)}
.ob-saying p{color:#f9eed7;font:400 18px/1.25 var(--serif)}
.ob-years{display:flex;gap:6px;margin:10px 0}
#ui-root .ob-years button{flex:1;border:1px solid var(--edge);padding:7px 2px;font-size:13px;border-radius:6px}
#ui-root .ob-years button[aria-pressed=true]{background:#86b69933;color:#bde2cc;border-color:#86b699}
.ob-steps{display:flex;gap:4px;margin:9px 0}
.ob-steps i{flex:1;background:#ecedda24;height:4px;border-radius:3px}
.ob-steps i.done{background:#9dc6a3}.ob-steps i.started{background:var(--warm)}
.sp-observer footer{padding-top:12px;border-top:1px solid var(--edge)}
#ui-root .ob-rates button{flex:1;font:600 14px/1.2 var(--mono);border:1px solid var(--edge);padding:9px 2px;border-radius:6px}
#ui-root .ob-rates button[aria-pressed=true]{background:var(--warm);color:#193031}
.sp-observer small{display:block;text-align:center;margin-top:9px}
.ob-clock{padding:10px 15px;gap:14px;top:18px;left:18px;border-radius:10px}
.ob-clock strong{font:500 21px/1 var(--mono)}
.ob-mark{position:absolute;top:0;left:0;filter:drop-shadow(0 1px 2px #151e23)}
.ob-mark[data-label]:after{content:attr(data-label);position:absolute;bottom:27px;left:0;transform:translateX(-50%);width:max-content;max-width:min(245px,68vw);font:550 13px/1.35 var(--sans);color:#fff0cf;background:#122527ed;border:1px solid #e5c78f9c;text-align:center;padding:6px 11px;border-radius:8px;overflow-wrap:anywhere}
.ob-mark:before{content:"";position:absolute;bottom:6px;left:-7px;border:7px solid transparent;border-top:9px solid #ffe89e}
@media(max-width:680px){
.sp-observer aside:has(.ob-study-head) .ob-portrait{display:none}
.sp-observer aside:has(.ob-shared){max-height:79%}
.sp-observer article:has(.ob-shared) .ob-path-now{padding:9px 12px}
.sp-observer article:has(.ob-shared) .ob-quote{font-size:17px}
.sp-observer aside{top:auto;bottom:9px;left:9px;right:9px;width:auto;max-height:53%;padding:10px 15px}
.ob-pick{margin-top:2px}.ob-job{margin-bottom:2px}
#ui-root .sp-observer nav button{padding:5px 0}.sp-observer small{margin-top:5px}
.sp-observer footer{padding-top:7px}.ob-clock{top:9px;left:9px}
.jar-nav{justify-content:center}.jar-tools{margin:1vh 0}
}
@media(max-width:680px) and (max-height:820px){
.ob-portrait{display:none}
}
@media(max-height:510px) and (min-width:480px){
.sp-observer aside{top:5px;bottom:5px;max-height:none;padding:6px 12px}.ob-job,.sp-observer small{display:none}
.ob-pick{margin:3px 0}.sp-observer footer{padding:4px 0}
.sp-observer aside,.sp-observer.ob-mind aside{left:auto;right:5px;width:min(52vw,350px)}
.ob-clock{left:5px;top:5px;padding:7px 9px;gap:8px}
}
@media(max-width:600px) and (max-height:510px){
#ui-root .sp-observer nav button{font-size:12px}
.ob-clock strong{font-size:16px}
}
@media(max-width:479px) and (max-height:580px){
.sp-observer aside{max-height:66%;padding:5px 10px}
.ob-job,.sp-observer small{display:none}
.ob-pick{margin:0}
}
`;
