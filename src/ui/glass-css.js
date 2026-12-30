export const GLASS_CSS = `
.sp-title,.sp-bottle{position:absolute;inset:0;isolation:isolate;pointer-events:auto;display:flex;flex-direction:column;align-items:flex-start;justify-content:center;padding-left:8vw;background:#0d1921;transition:opacity .85s ease}
.sp-title.out{opacity:0;pointer-events:none}
.glass-art,.glass-art>canvas,.glass-art::after{position:absolute;inset:0;width:100%;height:100%;image-rendering:pixelated}
.glass-art{z-index:-1;pointer-events:none}
.glass-art::after{content:"";background:linear-gradient(90deg,#0a151cef 0%,#0d1a20c7 32%,#0a181d40 50%,transparent 62%),radial-gradient(ellipse at 64% 47%,transparent 42%,#07131b88 100%)}
.sp-bottle .glass-art>canvas:last-child{pointer-events:auto}
.sp-title .mark{font:300 min(5.4vw,12vh)/1 var(--serif);letter-spacing:.07em;color:#fff2d9;text-shadow:0 3px 18px #182025}
.sp-title .tag{font:italic 300 clamp(17px,1.75vw,28px)/1.3 var(--serif);color:#e2d9c8;letter-spacing:.03em;margin-top:1.8vh}
.glass-label,.sp-title .foot{display:flex;align-items:center;gap:13px;color:#f1cc8d;font:600 clamp(10px,.85vw,15px)/1.4 var(--sans);letter-spacing:.27em;text-transform:uppercase}
.sp-title .dial{width:34px;height:34px;margin-right:1px}
.sp-title .dial circle{fill:none;stroke:var(--gold);stroke-width:1.4}
.sp-title .dial .h{stroke:var(--gold);stroke-linecap:round;stroke-width:2;transform-origin:32px 32px;animation:sp-hand 12s steps(12) infinite}
@keyframes sp-hand{to{transform:rotate(360deg)}}
.sp-title .glass-label{margin-bottom:3vh}
.sp-title .menu,.glass-list{margin-top:6vh;display:flex;flex-direction:column;gap:.35vh;align-items:flex-start}
.sp-title .menu button,.glass-copy button{position:relative;background:none;border:none;padding:clamp(6px,1.4vh,13px) 0;font:500 clamp(13px,1.18vw,20px)/1.2 var(--sans);letter-spacing:.16em;text-transform:uppercase;color:#f4ecdc;text-shadow:0 2px 6px #07101b;cursor:pointer;transition:color .2s}
#ui-root .sp-title .menu button:disabled{color:#a8aba8;cursor:default}
#ui-root .sp-title .menu button:is(:hover,:focus-visible):enabled,#ui-root .glass-copy button:is(:hover,:focus-visible),#ui-root .sp-title .menu button.primary{color:#ffda8d}
.sp-title .menu button:is(:hover,:focus-visible):enabled::before,.glass-copy button:is(:hover,:focus-visible)::before{position:absolute;content:"";left:-1.5em;top:calc(50% - 4px);height:8px;width:8px;background:#ffda8d;transform:rotate(45deg);box-shadow:0 0 12px #ffbd52}
.sp-title .foot{position:absolute;bottom:5vh;font-size:10px;letter-spacing:.18em;color:#c4c6bc}
.sp-bottle{z-index:90}
.sp-bottle h2{font:300 min(6.25vw,10vh)/1 var(--serif);letter-spacing:.02em;color:#fff2d9;margin:1.5vh 0}
.glass-time{font:500 14px var(--mono);letter-spacing:.12em;color:#ffda8d}
.glass-copy p{font:italic 300 clamp(16px,1.6vw,23px)/1.2 var(--serif);margin:1.6vh 0 0}
.glass-copy button{font-size:clamp(13px,1.23vw,21px);text-transform:none;letter-spacing:.025em;padding:.95vh 0}
.glass-list{margin-top:2vh}
#ui-root .glass-copy .glass-back{color:#f1cc8d;margin-top:4vh;text-transform:uppercase;letter-spacing:.15em;font-size:13px}
.glass-copy{width:min(35vw,520px);max-height:96vh;overflow:auto;padding:1.8em;margin-left:-1.8em;scrollbar-width:thin}
.glass-copy [hidden]{display:none!important}
#ui-root .glass-copy .glass-news{color:#f5cc86;margin-top:2vh;border-bottom:1px solid #efc38050;padding-bottom:1.35vh}
.glass-feed{color:#ecede6;font:400 clamp(13px,1vw,17px)/1.5 var(--sans)}
.glass-feed h3{font:400 clamp(22px,2.25vw,38px)/1.12 var(--serif);color:#fff2d9;margin:2.6vh 0 .6vh}
.glass-feed>div{color:#c3cec3}
.glass-feed ol{list-style:none;padding:0;margin:2vh 0 0;overflow:auto;max-height:30vh;scrollbar-width:thin}
.glass-feed li{border-top:1px solid #e8d2aa30;display:flex;align-items:baseline;gap:.8em;padding:1.12vh 0;text-align:left}
.glass-feed time{color:#c6d6cb;font:12px var(--mono)}
.glass-feed span{white-space:nowrap;margin-left:auto;color:#ffda8d}
.glass-tip{position:absolute;pointer-events:none;padding:6px 12px;max-width:226px;font:500 14px var(--sans);color:#ffefc9;transform:translate(-50%,-100%);background:#10242bf2;border:1px solid #f1cc8d88;border-radius:6px}
.sp-title button:focus-visible,.glass-copy button:focus-visible{outline:none;text-decoration:underline;text-underline-offset:6px;text-decoration-thickness:1px}
#ui-root .sp-scrim.on{z-index:65}
@media(max-aspect-ratio:93/100){
.sp-title,.sp-bottle{align-items:center;justify-content:flex-start;padding:55vh 0 0;text-align:center}
.glass-art::after{background:linear-gradient(0deg,#09151e 8%,#0d1a21ed 39%,transparent 50%)}
.sp-title .mark,.sp-bottle h2{font-size:min(10vw,6.5vh)}
.sp-title .glass-label{margin-bottom:1vh}.sp-title .dial{width:23px;height:23px}
.sp-title .tag{margin-top:.8vh;font-size:clamp(13px,2.4vh,21px)}
.sp-title .menu{align-items:center;margin-top:2vh}.sp-title .menu button{padding:.9vh}
.sp-title .foot{bottom:1.5vh;font-size:9px}.glass-label{justify-content:center}
.glass-copy{width:98vw;max-height:45vh;margin:0;padding:0 1.2em}.glass-feed ol{max-height:13vh}.glass-feed h3{margin-top:1vh;font-size:18px}.glass-feed li{padding:.5vh 0}#ui-root .glass-copy .glass-news{margin-top:.5vh}.glass-copy p{margin-top:1.2vh}.glass-list{display:grid;grid-template-columns:1fr 1fr;gap:0 15px}
.glass-copy button{font-size:12px}.glass-copy .glass-back{margin-top:1vh}
}
@media(prefers-reduced-motion:reduce){.sp-title .dial .h{animation:none}.sp-title{transition:none}}
#ui-root:has(.sp-title:not(.sp-hide,.out)) .sp-touch{display:none}
.sp-title .glass-label{max-width:38vw;overflow-wrap:anywhere}
.sp-title .dial{flex:none}
.sp-title.naming>:is(.glass-label,.menu,.foot,.mark,.tag){display:none}
.cr-kick bdi{display:inline-block;max-width:100%;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;vertical-align:bottom;letter-spacing:.1em}
.sp-saves .nm{min-width:0;overflow-wrap:anywhere}
.village-name{width:min(36vw,460px);max-height:94vh;overflow:auto;padding:8px 7px 12px;margin-left:-7px;color:#fff2d9;text-shadow:0 2px 12px #07141c}
.vn-kicker{color:#f1cc8d;font:600 clamp(10px,.85vw,14px) var(--sans);letter-spacing:.22em;text-transform:uppercase}
.village-name h1{margin:clamp(10px,2.1vh,26px) 0 0;font:400 clamp(27px,3.8vw,50px)/1.1 var(--serif)}
.village-name p{margin:1.4vh 0 3.4vh;color:#f0dfc5;font:italic clamp(16px,1.35vw,22px)/1.35 var(--serif)}
.vn-sign{position:relative;background:#213731;border:2px solid #735130;outline:1px solid #ecbe79;box-shadow:0 4px #462e20,0 9px 15px #04121670,inset 0 0 0 2px #c29961;padding:4px 18px}
.vn-sign::before,.vn-sign::after{content:'';position:absolute;top:calc(50% - 2px);width:4px;height:4px;background:#efce91;box-shadow:0 2px #101e1c}
.vn-sign::before{left:9px}.vn-sign::after{right:9px}
.vn-sign:focus-within{outline:2px solid #ffda8d;outline-offset:3px}
.vn-sign input{border:none;outline:none;width:100%;background:none;text-align:center;color:#fff1ca;font:500 clamp(20px,2vw,30px)/1.2 var(--serif);padding:10px 0}
.vn-sign input::placeholder{color:#d3ceae;opacity:.82}
#vn-note{font:500 13px/1.4 var(--sans);margin:14px 0 3vh;min-height:1.4em;color:#e6dccb}
.vn-actions{display:flex;gap:18px;align-items:center;justify-content:space-between}
.vn-actions button{font:600 15px var(--sans);min-height:44px;padding:0 8px;border:0;background:transparent}
#ui-root .vn-actions [type=submit]{background:#efcb8f;color:#152b2b;min-width:112px;box-shadow:0 3px #976737;border-radius:4px}
#ui-root .vn-actions [type=submit]:is(:hover,:focus-visible){background:#ffe3a7}
.vn-actions span{margin-left:10px}
@media(max-width:767px) and (min-aspect-ratio:93/100){
 .vn-sign input{font-size:16px}
}
@media(max-aspect-ratio:93/100){
 .sp-title .glass-label{max-width:94vw}
 .village-name{width:min(88vw,430px);max-height:44vh;margin:0}
 .village-name h1{margin:1vh 0 0}.village-name p{margin:.8vh 0 2vh}
 #vn-note{margin-bottom:1.2vh}
}
@media(max-height:500px),(max-aspect-ratio:93/100) and (max-height:710px){
 .village-name p{display:none}.village-name h1{margin:8px 0 16px}
 #vn-note{margin-bottom:8px}
}
`;
