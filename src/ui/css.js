// All UI CSS lives here and is injected from JS (the HTML template is read-only).
export const CSS = `
:root{--ink:#14181f;--paper:#f3ede2;--gold:#e9c98f;--rust:#c2593b;--sage:#8fa58a;--sea:#3f7f8c;--frost:#cfe3ff;
  --glass:rgba(17,21,28,.60);--glass-b:rgba(207,227,255,.15);--accent:var(--gold);--serif:Fraunces,Georgia,serif;--mono:'JetBrains Mono',ui-monospace,monospace;--sans:Inter,system-ui,sans-serif}
#ui-root{font-family:var(--sans);color:var(--paper);-webkit-font-smoothing:antialiased}
#ui-root *{box-sizing:border-box}
#ui-root button{font-family:inherit;color:inherit;cursor:pointer}
.sp-glass{background:var(--glass);backdrop-filter:blur(14px) saturate(1.25);-webkit-backdrop-filter:blur(14px) saturate(1.25);border:1px solid var(--glass-b);border-radius:14px;box-shadow:0 12px 44px rgba(0,0,0,.3),inset 0 1px 0 rgba(255,255,255,.06)}
.sp-layer{position:absolute;inset:0;pointer-events:none}
.sp-layer>*{pointer-events:auto}
.sp-hide{display:none!important}

/* ── HUD ─────────────────────────────────────────────── */
.sp-hud{transition:opacity .8s ease}
.sp-hud.off{opacity:0;pointer-events:none}
.sp-hud>*{pointer-events:none}
.sp-topscrim{position:absolute;left:0;right:0;top:0;height:150px;background:linear-gradient(rgba(8,10,14,.5),rgba(8,10,14,.18) 55%,transparent);pointer-events:none}
.sp-clocks{position:absolute;top:12px;left:50%;transform:translateX(-50%);text-align:center;text-shadow:0 1px 10px rgba(0,0,0,.65)}
.sp-age{display:flex;align-items:baseline;justify-content:center;gap:12px;font-family:var(--serif)}
.sp-age span,.sp-lived .lab{font:600 11px var(--sans);letter-spacing:.28em;color:rgba(243,237,226,.72)}
.sp-age b{font:300 46px/1 var(--serif);letter-spacing:.02em;font-variation-settings:'opsz' 144;font-variant-numeric:lining-nums}
.sp-lived{margin-top:2px;font:400 14px var(--mono);letter-spacing:.06em;display:flex;gap:9px;justify-content:center;align-items:baseline;transition:color .5s}
.sp-lived .num{font-weight:600;font-size:16px;font-variant-numeric:tabular-nums}
.sp-lived .yrs{font:600 11px var(--sans);letter-spacing:.22em;color:rgba(243,237,226,.72)}
.sp-lived-detail{height:0;opacity:0;overflow:hidden;font:400 12px var(--mono);letter-spacing:.14em;color:var(--frost);transition:height .6s ease,opacity .6s ease;font-variant-numeric:tabular-nums}
.sp-lived-detail b{font-weight:600;color:#fff}
body.sp-paused .sp-lived-detail{height:18px;opacity:1;margin-top:3px}
body.sp-paused .sp-lived .num{color:var(--frost)}
.sp-drift{display:flex;align-items:center;gap:9px;justify-content:center;margin-top:7px;font:600 9.5px var(--sans);letter-spacing:.26em;color:rgba(243,237,226,.62)}
.sp-drift .trk{position:relative;width:132px;height:3px;background:rgba(255,255,255,.14);border-radius:3px;overflow:visible}
.sp-drift .fill{position:absolute;left:0;top:0;bottom:0;border-radius:3px;background:linear-gradient(90deg,var(--gold),var(--rust));width:0;box-shadow:0 0 10px color-mix(in srgb,var(--rust) calc(var(--drift)*100%),transparent)}
.sp-drift .dot{position:absolute;top:-3px;width:9px;height:9px;margin-left:-4.5px;border-radius:50%;background:#fff;box-shadow:0 0 10px rgba(255,255,255,.8);left:0}
.sp-drift .val{min-width:72px;text-align:left;font:500 10px var(--mono);letter-spacing:.08em;color:var(--paper)}

.sp-tl{position:absolute;left:22px;top:18px;display:flex;flex-direction:column;gap:12px;align-items:flex-start;text-shadow:0 1px 10px rgba(0,0,0,.65)}
.sp-clockcard{display:flex;align-items:center;gap:13px}
.sp-clockcard svg{width:34px;height:34px;stroke:var(--paper);fill:none;stroke-width:1.5;stroke-linecap:round;stroke-linejoin:round;filter:drop-shadow(0 1px 4px rgba(0,0,0,.5))}
.sp-clockcard .t{font:600 26px/1 var(--mono);letter-spacing:.03em}
.sp-clockcard .d{font:600 10px var(--sans);letter-spacing:.24em;color:rgba(243,237,226,.75);margin-top:5px}
.sp-quest{max-width:330px;padding:9px 14px 10px 14px;border-left:2px solid var(--gold);background:linear-gradient(90deg,rgba(14,18,24,.78),rgba(14,18,24,.65));text-shadow:0 1px 3px #111;border-radius:0 10px 10px 0;transition:opacity .5s}
.sp-quest.none{opacity:0}
.sp-quest .k{font:600 9px var(--sans);letter-spacing:.26em;color:var(--gold)}
.sp-quest .q{font:400 15px/1.25 var(--serif);margin-top:3px}
.sp-quest .s{font:400 12px/1.35 var(--sans);color:rgba(243,237,226,.72);margin-top:3px}

.sp-tr{position:absolute;right:20px;top:16px;display:flex;flex-direction:column;align-items:flex-end;gap:10px;text-shadow:0 1px 10px rgba(0,0,0,.65)}
.sp-trrow{display:flex;gap:12px;align-items:center}
.sp-money{font:600 17px var(--mono);letter-spacing:.04em}
.sp-money i{font-style:normal;color:var(--gold);margin-right:2px}
.sp-village{position:relative;pointer-events:auto;display:grid;gap:4px;padding:7px 6px 8px;border:1px solid #fff3;border-radius:13px;background:rgba(15,24,32,.87);font:600 11px var(--sans);text-align:center}
.sp-village:hover,.sp-village:focus-visible{border-color:var(--gold)}
.sp-village [data-f=lifeTitle]{color:var(--gold);letter-spacing:.05em}
.sp-rings{display:grid;grid-template-columns:repeat(6,50px);row-gap:5px}
.sp-ring{display:grid;justify-items:center;grid-template-rows:36px auto}
.sp-ring[hidden]{display:none}
.sp-ring svg{grid-area:1/1;align-self:center}
.sp-ring svg.r{width:36px;height:36px;transform:rotate(-90deg)}
.sp-ring circle{fill:none;stroke-width:2.8}
.sp-ring .bg{stroke:rgba(255,255,255,.17)}
.sp-ring .fg{stroke:var(--c);stroke-linecap:round;transition:stroke-dashoffset .5s ease}
.sp-ring svg.g{width:17px;height:17px;fill:var(--c)}
@media(prefers-reduced-motion:no-preference){.sp-ring.low svg.g{animation:sp-pulse 1.4s ease-in-out infinite}}
@keyframes sp-pulse{50%{transform:scale(1.12);filter:drop-shadow(0 0 6px var(--c))}}
.sp-pausebtn{pointer-events:auto!important;width:44px;height:44px;border-radius:50%;display:flex;align-items:center;justify-content:center;position:relative;cursor:pointer;
  background:rgba(17,21,28,.5);border:1px solid rgba(207,227,255,.3);backdrop-filter:blur(8px);transition:all .3s}
.sp-pausebtn:hover{border-color:var(--gold);transform:scale(1.06)}
.sp-pausebtn svg{width:16px;height:16px;fill:var(--paper)}
body.sp-paused .sp-pausebtn{background:rgba(207,227,255,.22);border-color:var(--frost);box-shadow:0 0 22px rgba(207,227,255,.3)}
.sp-hints{position:absolute;right:24px;bottom:22px;display:flex;gap:12px;padding:6px 10px;border-radius:7px;background:#112029a6;font:500 10.5px var(--sans);letter-spacing:.06em;color:rgba(243,237,226,.88);text-shadow:0 1px 6px rgba(0,0,0,.7);transition:opacity .6s}
.sp-hints b{display:inline-block;min-width:17px;padding:1px 5px;margin-right:5px;text-align:center;border:1px solid rgba(243,237,226,.35);border-radius:5px;font-weight:600;color:rgba(243,237,226,.85)}

/* ── Pause frame ─────────────────────────────────────── */
.sp-pause{position:absolute;inset:0;pointer-events:none!important;opacity:0;transition:opacity .7s ease}
.sp-pause>*{pointer-events:none!important}
body.sp-paused .sp-pause{opacity:1}
.sp-pf-vig{position:absolute;inset:0;background:radial-gradient(ellipse at 50% 50%,transparent 82%,rgba(160,200,255,.07) 100%);box-shadow:inset 0 0 46px rgba(190,215,255,.16),inset 0 0 0 1px rgba(207,227,255,.18)}
.sp-pause canvas{position:absolute;inset:0;width:100%;height:100%;opacity:.8}
.sp-pf-line{position:absolute;inset:14px;border:1px solid rgba(207,227,255,.42);border-radius:3px;box-shadow:0 0 18px rgba(190,215,255,.16),inset 0 0 18px rgba(190,215,255,.08)}
.sp-pf-line::before,.sp-pf-line::after{content:'';position:absolute;width:26px;height:26px;border:2px solid var(--frost);opacity:.9}
.sp-pf-line::before{left:-2px;top:-2px;border-right:0;border-bottom:0}
.sp-pf-line::after{right:-2px;bottom:-2px;border-left:0;border-top:0}
.sp-pf-word{position:absolute;left:40px;top:168px;writing-mode:vertical-rl;transform:rotate(180deg);font:200 clamp(40px,6vw,84px)/1 var(--serif);font-variation-settings:'opsz' 144;letter-spacing:.3em;color:rgba(235,244,255,.92);text-shadow:0 0 36px rgba(170,205,255,.5),0 2px 20px rgba(0,0,0,.4);
  filter:blur(10px);opacity:0;transition:filter 1.1s ease .15s,opacity 1.1s ease .15s,letter-spacing 1.6s ease .1s}
body.sp-paused .sp-pf-word{filter:blur(0);opacity:1;letter-spacing:.34em}
.sp-pf-cap{position:absolute;left:44px;bottom:34px;font:500 11px var(--mono);letter-spacing:.28em;color:rgba(207,227,255,.82);opacity:0;transition:opacity 1s ease .6s;text-shadow:0 1px 8px rgba(0,0,0,.5)}
body.sp-paused .sp-pf-cap{opacity:1}

body.sp-in-dialogue .sp-pf-word{opacity:.45}
body.sp-in-dialogue .sp-pf-cap{display:none}
body.sp-modal .sp-hints,body.sp-paused .sp-hints{opacity:0}

/* ── Interaction prompt ──────────────────────────────── */
.sp-prompt{position:absolute;left:0;top:0;display:flex;flex-direction:column;gap:6px;align-items:flex-start;pointer-events:none!important;opacity:0;transition:opacity .22s ease;will-change:transform}
.sp-prompt.on{opacity:1}body:not(.sp-modal) .sp-prompt.on{z-index:6}
.sp-act{display:flex;align-items:center;gap:10px;padding:5px 14px 5px 6px;border-radius:999px;background:rgba(14,18,24,.72);backdrop-filter:blur(10px);border:1px solid rgba(233,201,143,.35);font:500 13.5px var(--sans);letter-spacing:.02em;box-shadow:0 6px 24px rgba(0,0,0,.35);pointer-events:auto;cursor:pointer;animation:sp-in .25s ease both}
.sp-act kbd{display:inline-flex;align-items:center;justify-content:center;width:25px;height:25px;border-radius:7px;background:var(--gold);color:#241c10;font:700 12.5px var(--mono);box-shadow:0 1px 0 rgba(255,255,255,.5) inset,0 2px 6px rgba(0,0,0,.35)}
@keyframes sp-in{from{opacity:0;transform:translateY(6px) scale(.97)}to{opacity:1;transform:none}}

/* ── Subtitles ───────────────────────────────────────── */
.sp-subs{position:absolute;z-index:55;left:0;right:0;bottom:12.5%;display:flex;justify-content:center;pointer-events:none!important}
.sp-sub{max-width:min(820px,86vw);text-align:center;font:italic 300 clamp(19px,2.3vw,27px)/1.4 var(--serif);font-variation-settings:'opsz' 72;color:#fbf6ec;letter-spacing:.01em;text-shadow:0 2px 18px rgba(0,0,0,.8),0 0 2px rgba(0,0,0,.7);
  padding:12px 28px;background:radial-gradient(ellipse at center,rgba(8,10,14,.5),rgba(8,10,14,0) 72%);opacity:0;filter:blur(6px);transform:translateY(6px);transition:opacity .8s ease,filter .8s ease,transform .8s ease}
.sp-sub.on{opacity:1;filter:none;transform:none}
.sp-subs:has(~ .sp-rest-clock:not([hidden])){bottom:calc(14% + 86px)}
#ui-root:has(.sp-mm:not(.off)) .sp-subs{left:222px;right:20px}
#ui-root:has(.sp-mm:not(.off)) .sp-hints{max-width:calc(100% - 246px);flex-wrap:wrap;justify-content:flex-end;row-gap:5px}
.sp-hints span{white-space:nowrap}
@media (max-width:960px){.sp-subs{bottom:max(12.5%,88px)}}

/* ── Toasts ──────────────────────────────────────────── */
.sp-toasts{position:absolute;z-index:55;right:20px;top:128px;display:flex;flex-direction:column;gap:9px;align-items:flex-end;pointer-events:none!important;width:min(360px,80vw)}
.sp-toast{pointer-events:none!important;display:flex;gap:11px;align-items:flex-start;max-width:100%;padding:11px 15px 11px 13px;border-radius:12px;background:rgba(15,19,26,.74);backdrop-filter:blur(12px);border:1px solid var(--glass-b);box-shadow:0 8px 30px rgba(0,0,0,.35);
  border-left:3px solid var(--tc,var(--gold));font:400 13.5px/1.42 var(--sans);animation:sp-toast-in .45s cubic-bezier(.2,.9,.2,1) both;transition:opacity .5s,transform .5s}
.sp-toast.out{opacity:0;transform:translateX(24px)}
.sp-toast .ic{font-size:17px;line-height:1.1;flex:none;width:20px;text-align:center;color:var(--tc,var(--gold))}
.sp-toast .lb{display:block;font:600 9px var(--sans);letter-spacing:.24em;color:var(--tc,var(--gold));margin-bottom:2px}
@keyframes sp-toast-in{from{opacity:0;transform:translateX(34px)}to{opacity:1;transform:none}}

/* ── Dialogue ────────────────────────────────────────── */
.sp-dlg{position:absolute;left:50%;bottom:26px;transform:translateX(-50%) translateY(20px);width:min(820px,95vw);padding:18px 22px 16px;opacity:0;pointer-events:none;transition:opacity .35s ease,transform .45s cubic-bezier(.2,.9,.2,1),border-color .8s,background .8s,box-shadow .8s}
.sp-dlg.on{opacity:1;transform:translateX(-50%);pointer-events:auto}
.sp-dlg>*{position:relative}
.sp-dlg .x{position:absolute;right:12px;top:10px;width:30px;height:30px;border-radius:50%;border:1px solid transparent;background:transparent;font-size:19px;line-height:1;opacity:.6}
.sp-dlg .x:hover{opacity:1;border-color:var(--glass-b)}
.sp-dlg .head{display:flex;align-items:center;gap:14px}
.sp-portrait{--c:#c2593b;width:56px;height:56px;border-radius:50%;flex:none;display:flex;align-items:center;justify-content:center;font:500 20px var(--serif);color:rgba(255,255,255,.92);
  background:radial-gradient(circle at 32% 28%,color-mix(in srgb,var(--c) 70%,#fff),var(--c) 60%,color-mix(in srgb,var(--c) 55%,#000));box-shadow:0 0 0 2px rgba(255,255,255,.12),0 6px 18px rgba(0,0,0,.35)}
.sp-dlg .who b{display:block;font:400 21px/1.1 var(--serif)}
.sp-dlg .who small{display:block;margin-top:4px;font:600 10px var(--sans);letter-spacing:.22em;color:rgba(243,237,226,.66);text-transform:uppercase}
.sp-dlg .tags{margin-left:auto;margin-right:34px;display:flex;gap:8px}
.sp-tag{font:600 9.5px var(--sans);letter-spacing:.18em;padding:4px 9px;border-radius:999px;border:1px solid var(--glass-b);color:rgba(243,237,226,.75);text-transform:uppercase}
.sp-tag.mood{border-color:rgba(143,165,138,.5);color:var(--sage)}
.sp-tag.cons{border-color:rgba(207,227,255,.55);color:var(--frost);background:rgba(207,227,255,.1)}
.sp-dlg .body{min-height:78px;margin:14px 0 12px;padding:0 4px}
.sp-dlg .you{font:italic 400 13px/1.4 var(--serif);color:rgba(243,237,226,.55);margin-bottom:7px;min-height:0}
.sp-dlg .you:empty{display:none}
.sp-dlg .said{font:400 18.5px/1.5 var(--serif);font-variation-settings:'opsz' 36;color:#fbf6ec;min-height:28px;white-space:pre-wrap}
.sp-dlg .said .caret{display:inline-block;width:2px;height:1em;vertical-align:-.12em;margin-left:2px;background:var(--gold);animation:sp-blink 1s steps(2) infinite}
@keyframes sp-blink{50%{opacity:0}}
.sp-typing{display:none;gap:6px;padding:10px 0}
.sp-typing.on{display:flex}
.sp-typing i{width:7px;height:7px;border-radius:50%;background:var(--gold);opacity:.35;animation:sp-dots 1.2s ease-in-out infinite}
.sp-typing i:nth-child(2){animation-delay:.18s}.sp-typing i:nth-child(3){animation-delay:.36s}
@keyframes sp-dots{40%{opacity:1;transform:translateY(-4px)}}
.sp-chips{display:flex;gap:8px;flex-wrap:wrap;margin-bottom:11px;min-height:0}
.sp-chip{padding:7px 13px;border-radius:999px;border:1px solid rgba(233,201,143,.32);background:rgba(233,201,143,.07);font:500 12.5px var(--sans);transition:all .2s;animation:sp-in .35s ease both}
.sp-chip:hover{background:rgba(233,201,143,.2);border-color:var(--gold);transform:translateY(-1px)}
.sp-inp{display:flex;gap:9px;align-items:center}
.sp-inp input{flex:1;min-width:0;padding:11px 15px;border-radius:11px;border:1px solid var(--glass-b);background:rgba(0,0,0,.28);color:var(--paper);font:400 14.5px var(--sans);outline:none;transition:border-color .2s,box-shadow .2s}
.sp-inp input:focus{border-color:rgba(233,201,143,.7);box-shadow:0 0 0 3px rgba(233,201,143,.12)}
.sp-inp input::placeholder{color:rgba(243,237,226,.42)}
.sp-btn{padding:10px 16px;border-radius:11px;border:1px solid var(--glass-b);background:rgba(255,255,255,.06);font:600 12.5px var(--sans);letter-spacing:.06em;transition:all .2s;white-space:nowrap}
.sp-btn:hover{background:rgba(255,255,255,.13);border-color:rgba(255,255,255,.3)}
.sp-btn.gold,#ui-root .sp-btn.gold{background:var(--gold);color:#251c0d;border-color:transparent}
.sp-btn.gold:hover{background:#f3d9a6}
.sp-btn.think svg{width:12px;height:12px;vertical-align:-1px;margin-right:6px;fill:currentColor}
.sp-btn.think.active{background:rgba(207,227,255,.22);border-color:var(--frost);color:#fff}
.sp-btn[disabled]{opacity:.4;pointer-events:none}
/* frosted-over dialogue (time stopped) */
.sp-dlg.frosted{background:rgba(120,150,190,.2);border-color:rgba(207,227,255,.6);box-shadow:0 0 0 1px rgba(207,227,255,.2),0 0 60px rgba(160,200,255,.25),0 12px 44px rgba(0,0,0,.3),inset 0 0 40px rgba(207,227,255,.12)}
.sp-dlg.frosted::before{content:'';position:absolute;inset:0;border-radius:inherit;background-image:var(--frost-img);background-size:cover;opacity:.55;mix-blend-mode:screen;pointer-events:none}

/* ── Panels / scrim ──────────────────────────────────── */
.sp-scrim{position:absolute;inset:0;background:radial-gradient(ellipse at center,rgba(8,10,14,.48),rgba(8,10,14,.74));opacity:0;pointer-events:none;transition:opacity .35s ease;display:flex;align-items:center;justify-content:center}
.sp-scrim.on{opacity:1;pointer-events:auto}
.sp-panel{position:relative;width:min(940px,94vw);max-height:90vh;display:flex;flex-direction:column;padding:0;transform:translateY(14px) scale(.985);transition:transform .4s cubic-bezier(.2,.9,.2,1);overflow:hidden}
.sp-scrim.on .sp-panel{transform:none}
.sp-panel.narrow{width:min(520px,94vw)}
.sp-ph{display:flex;align-items:center;gap:18px;padding:18px 24px 12px;border-bottom:1px solid var(--glass-b)}
.sp-ph h2{margin:0;font:300 28px var(--serif);letter-spacing:.04em;font-variation-settings:'opsz' 96}
.sp-ph .sp{flex:1}
.sp-ph .x{width:32px;height:32px;border-radius:50%;border:1px solid var(--glass-b);background:transparent;font-size:18px;line-height:1}
.sp-ph .x:hover{background:rgba(255,255,255,.1)}
.sp-tabs{display:flex;gap:4px}
.sp-tabs button{padding:7px 14px;border-radius:8px;border:0;background:transparent;font:600 11px var(--sans);letter-spacing:.16em;text-transform:uppercase;opacity:.6}
.sp-tabs button.on{background:rgba(255,255,255,.1);opacity:1}
.sp-pb{padding:18px 24px 22px;overflow:auto;scrollbar-width:thin;scrollbar-color:rgba(255,255,255,.2) transparent}
.sp-empty{padding:34px 10px;text-align:center;font:italic 300 17px var(--serif);color:rgba(243,237,226,.55)}
.sp-quest-card{padding:14px 16px;border-radius:12px;background:rgba(255,255,255,.045);border:1px solid rgba(255,255,255,.07);margin-bottom:11px}
.sp-quest-card.done{opacity:.55}
.sp-quest-card h3{margin:0;font:400 18px var(--serif);display:flex;gap:10px;align-items:center}
.sp-quest-card .st{font:600 8.5px var(--sans);letter-spacing:.22em;padding:3px 8px;border-radius:999px;border:1px solid var(--gold);color:var(--gold)}
.sp-quest-card.done .st{border-color:var(--sage);color:var(--sage)}
.sp-quest-card.failed .st{border-color:var(--rust);color:var(--rust)}
.sp-quest-card p{margin:7px 0 0;font:400 13.5px/1.5 var(--sans);color:rgba(243,237,226,.8)}
.sp-steps{list-style:none;margin:9px 0 0;padding:0;font:400 13px/1.4 var(--sans)}
.sp-steps li{display:flex;gap:9px;padding:3px 0;color:rgba(243,237,226,.85)}
.sp-steps li::before{content:'';flex:none;width:11px;height:11px;margin-top:3px;border-radius:3px;border:1.5px solid rgba(243,237,226,.5)}
.sp-steps li.done{color:rgba(243,237,226,.45);text-decoration:line-through}
.sp-steps li.done::before{background:var(--sage);border-color:var(--sage)}
.sp-note{padding:12px 4px;border-bottom:1px solid rgba(255,255,255,.07);font:italic 300 16.5px/1.5 var(--serif)}
.sp-note small{display:block;margin-bottom:3px;font:600 9px var(--sans);letter-spacing:.22em;color:rgba(243,237,226,.45);font-style:normal}
.sp-map{display:block;width:100%;height:min(66vh,600px);border-radius:12px;cursor:grab;background:#10151c}
.sp-map:active{cursor:grabbing}
.sp-legend{display:flex;gap:16px;flex-wrap:wrap;margin-top:11px;font:500 11px var(--sans);letter-spacing:.08em;color:rgba(243,237,226,.65)}
.sp-legend i{display:inline-block;width:10px;height:10px;border-radius:3px;margin-right:6px;vertical-align:-1px}
.sp-menu{display:flex;flex-direction:column;gap:9px;padding:22px 26px 26px}
.sp-menu .sp-btn{padding:13px 18px;font-size:13.5px;letter-spacing:.1em;text-align:left;display:flex;justify-content:space-between}
.sp-menu .sp-btn small{opacity:.5;font-weight:500}
.sp-set h4{margin:22px 0 10px;font:600 10px var(--sans);letter-spacing:.28em;color:var(--gold);text-transform:uppercase}
.sp-set h4:first-child{margin-top:2px}
.sp-row{display:flex;align-items:center;gap:14px;padding:7px 0;font:400 13.5px var(--sans)}
.sp-row label{flex:0 0 150px;color:rgba(243,237,226,.85)}
.sp-row .ctl{flex:1;display:flex;align-items:center;gap:10px;min-width:0}
.sp-row output{font:500 11.5px var(--mono);color:rgba(243,237,226,.65);min-width:38px;text-align:right}
.sp-row input[type=range]{flex:1;accent-color:var(--gold);height:4px}
.sp-row input[type=text],.sp-row input[type=password],.sp-row select{flex:1;min-width:0;padding:8px 11px;border-radius:9px;border:1px solid var(--glass-b);background:rgba(0,0,0,.3);color:var(--paper);font:400 13px var(--sans);outline:none}
.sp-row select option{background:#171b23}
.sp-row input:focus,.sp-row select:focus{border-color:rgba(233,201,143,.6)}
.sp-sw{position:relative;width:40px;height:22px;border-radius:999px;background:rgba(255,255,255,.14);border:0;transition:background .25s;flex:none}
.sp-sw::after{content:'';position:absolute;left:3px;top:3px;width:16px;height:16px;border-radius:50%;background:#fff;transition:transform .25s}
.sp-sw.on{background:var(--gold)}.sp-sw.on::after{transform:translateX(18px);background:#2a2113}
.sp-hint{font:400 12px/1.5 var(--sans);color:rgba(243,237,226,.58);margin:4px 0 6px}
.sp-stat{display:grid;grid-template-columns:auto 1fr;gap:3px 14px;font:400 12px var(--mono);color:rgba(243,237,226,.75);margin:8px 0}
.sp-stat span:nth-child(odd){color:rgba(243,237,226,.5)}
.sp-dot{display:inline-block;width:9px;height:9px;border-radius:50%;margin-right:8px;background:var(--rust)}
.sp-dot.ok{background:var(--sage);box-shadow:0 0 10px var(--sage)}
.sp-bag{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:11px}
.sp-item{padding:14px;border-radius:12px;background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.08);transition:all .2s;position:relative}
.sp-item:hover{border-color:rgba(233,201,143,.5);background:rgba(233,201,143,.07)}
.sp-item .ic{font-size:30px;line-height:1}
.sp-item b{display:block;margin-top:9px;font:500 13.5px var(--sans)}
.sp-item p{margin:5px 0 10px;font:400 11.5px/1.4 var(--sans);color:rgba(243,237,226,.62)}
.sp-item .n{position:absolute;right:11px;top:9px;font:600 11px var(--mono);color:var(--gold)}

/* ── Choice ──────────────────────────────────────────── */
.sp-choice{width:min(520px,92vw);max-height:85vh;overflow-y:auto;padding:22px 24px 20px}
.sp-choice h3{margin:0 0 6px;font:400 22px/1.25 var(--serif)}
.sp-choice p{margin:0 0 14px;font:400 13px/1.5 var(--sans);color:rgba(243,237,226,.7)}
.sp-opt{display:flex;gap:12px;align-items:center;width:100%;margin-top:8px;padding:12px 15px;text-align:left;border-radius:11px;border:1px solid var(--glass-b);background:rgba(255,255,255,.045);font:500 14px var(--sans);transition:all .2s}
.sp-opt:hover,.sp-opt.sel{border-color:var(--gold);background:rgba(233,201,143,.12);transform:translateX(3px)}
.sp-opt kbd{width:22px;height:22px;border-radius:6px;display:inline-flex;align-items:center;justify-content:center;background:rgba(255,255,255,.1);font:600 11px var(--mono)}
.sp-opt small{display:block;margin-top:2px;font:400 11.5px var(--sans);color:rgba(243,237,226,.55)}

/* ── Title ───────────────────────────────────────────── */
/* Title and terrarium share glass-css.js. */
@keyframes sp-fadeup{from{opacity:0;transform:translateY(12px)}to{opacity:1;transform:none}}

/* ── Fade, letterbox, title cards ────────────────────── */
.sp-rest-clock{position:absolute;left:50%;bottom:14%;transform:translateX(-50%);background:#121929eb;color:#f4ecdb;padding:12px 18px;border-radius:10px;font:600 15px/1.4 system-ui;font-variant-numeric:tabular-nums;z-index:51;white-space:nowrap}
.sp-rest-clock button{pointer-events:auto!important;margin-left:12px;background:#e9bf80;color:#121929!important;font:600 13px system-ui;border:none;padding:4px 9px;border-radius:6px;cursor:pointer}
.sp-rest-clock progress{display:block;height:6px;width:100%;margin-top:8px;accent-color:#e9bf80}
.sp-fade{position:absolute;inset:0;background:#05070a;opacity:0;pointer-events:none!important;z-index:50}
.sp-lb{position:absolute;left:0;right:0;height:0;background:#000;transition:height 1s cubic-bezier(.4,0,.2,1);pointer-events:none!important;z-index:6}
.sp-lb.t{top:0}.sp-lb.b{bottom:0}
.sp-lb.on{height:11vh}
.sp-card{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;pointer-events:none!important;opacity:0;transition:opacity 1.2s ease;z-index:40;text-shadow:0 2px 30px rgba(0,0,0,.7)}
.sp-card.on{opacity:1}
.sp-card.chapter{inset:16px auto auto 50%;transform:translateX(-50%);background:rgba(14,23,29,.92);padding:11px 18px;border-radius:14px;max-width:65vw;text-align:center}
.sp-card.chapter h1{font-size:clamp(19px,2.1vw,33px);letter-spacing:.06em;margin:0}
body:has(.sp-card.chapter.on) .sp-clocks{visibility:hidden}
.sp-card h1{margin:0;font:200 clamp(34px,6vw,72px) var(--serif);letter-spacing:.3em;margin-right:-.3em}
.sp-card p{margin:14px 0 0;font:italic 300 clamp(15px,1.8vw,21px) var(--serif);letter-spacing:.1em;color:rgba(243,237,226,.8)}

@media (max-width:760px){
  .sp-age b{font-size:34px}.sp-drift .trk{width:90px}.sp-hints{display:none}.sp-tl{left:12px;top:12px}.sp-tr{right:10px;top:10px}
  .sp-quest{max-width:200px}.sp-row label{flex-basis:100px}.sp-dlg{bottom:10px;padding:14px 14px 12px}.sp-dlg .tags{display:none}
}
`;
