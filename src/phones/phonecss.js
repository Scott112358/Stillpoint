// Styles for the player's phone (ui/phone.js). Same tokens as ui/css.js: ink, paper, gold, rust, sage, sea,
// frost; Fraunces for display, Inter for UI, JetBrains Mono for clocks.
export const PHONE_CSS = `
body.ph-open .sp-toasts{right:calc(clamp(16px,4vw,64px) + 316px);transition:right .4s ease}
.ph-wrap{position:absolute;right:clamp(16px,4vw,64px);bottom:clamp(14px,4vh,40px);width:300px;height:min(612px,calc(100vh - 40px));z-index:30;
  transform:translateY(calc(100% + 60px)) rotate(4deg);opacity:0;transition:transform .5s cubic-bezier(.2,.9,.25,1.08),opacity .35s ease;pointer-events:none}
.ph-wrap.on{transform:none;opacity:1;pointer-events:auto}
.ph-body{position:absolute;inset:0;border-radius:44px;padding:11px;background:linear-gradient(150deg,#3a3f47,#15181d 46%,#262a31);
  box-shadow:0 30px 80px rgba(0,0,0,.55),0 0 0 1px rgba(255,255,255,.08),inset 0 1px 1px rgba(255,255,255,.25),inset 0 -2px 3px rgba(0,0,0,.6)}
.ph-body::before{content:'';position:absolute;right:-3px;top:120px;width:3px;height:56px;border-radius:2px;background:#2a2e35}
.ph-screen{position:relative;width:100%;height:100%;border-radius:34px;overflow:hidden;color:var(--paper);font-family:var(--sans);
  background:radial-gradient(ellipse 90% 60% at 20% 0%,rgba(233,201,143,.28),transparent 60%),radial-gradient(ellipse 80% 60% at 100% 100%,rgba(63,127,140,.45),transparent 65%),linear-gradient(170deg,#1d2733,#121820 60%,#1c1720)}
body.sp-paused .ph-screen{background:radial-gradient(ellipse 90% 60% at 20% 0%,rgba(207,227,255,.22),transparent 60%),radial-gradient(ellipse 80% 60% at 100% 100%,rgba(120,150,190,.35),transparent 65%),linear-gradient(170deg,#1b2430,#121820 60%,#181c26)}
.ph-island{position:absolute;left:50%;top:9px;transform:translateX(-50%);width:86px;height:24px;border-radius:14px;background:#050608;z-index:5}
.ph-status{position:absolute;left:0;right:0;top:0;height:42px;display:flex;align-items:center;justify-content:space-between;padding:4px 22px 0 26px;font:600 12px var(--sans);z-index:4}
.ph-status .sig{display:flex;align-items:flex-end;gap:2px;height:11px}.ph-status .sig i{display:block;width:3px;background:var(--paper);border-radius:1px}
.ph-status .sig.off i{background:rgba(243,237,226,.25)}
.ph-status .bat{width:22px;height:11px;border:1.4px solid rgba(243,237,226,.8);border-radius:3px;position:relative;margin-left:6px}.ph-status .bat::after{content:'';position:absolute;inset:1.5px;right:5px;background:var(--paper);border-radius:1px}
.ph-status .r{display:flex;align-items:center;gap:6px}.ph-status .net{font:500 10px var(--sans);letter-spacing:.06em;opacity:.8}
.ph-view{position:absolute;inset:42px 0 0 0;display:flex;flex-direction:column}
.ph-home{padding:26px 22px 18px;display:flex;flex-direction:column;height:100%}
.ph-clock{font:300 64px/1 var(--serif);font-variation-settings:'opsz' 144;letter-spacing:-.01em;text-align:center;margin-top:8px}
.ph-date{text-align:center;font:600 11px var(--sans);letter-spacing:.22em;color:rgba(243,237,226,.72);margin-top:8px;text-transform:uppercase}
.ph-still{margin:12px auto 0;font:500 10.5px var(--sans);letter-spacing:.06em;color:var(--frost);text-align:center;max-width:220px;line-height:1.45;display:none}
body.sp-paused .ph-still{display:block}
.ph-notes{margin-top:18px;display:flex;flex-direction:column;gap:8px;flex:1;overflow:hidden}
.ph-note{background:rgba(243,237,226,.09);border:1px solid rgba(243,237,226,.08);border-radius:16px;padding:9px 12px;cursor:pointer;backdrop-filter:blur(6px)}
.ph-note b{display:block;font:600 11.5px var(--sans);margin-bottom:2px}.ph-note span{font:400 12px/1.35 var(--sans);color:rgba(243,237,226,.82);display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.ph-note small{float:right;font:500 10px var(--mono);opacity:.6}
.ph-dock{display:flex;justify-content:space-around;padding:12px 6px;background:rgba(243,237,226,.08);border-radius:26px;margin-top:10px}
.ph-app{display:flex;flex-direction:column;align-items:center;gap:5px;background:none;border:0;font:500 10px var(--sans);color:var(--paper);position:relative}
.ph-app .ic{width:50px;height:50px;border-radius:15px;display:grid;place-items:center;box-shadow:0 4px 14px rgba(0,0,0,.3),inset 0 1px 0 rgba(255,255,255,.25)}
.ph-app .ic svg{width:26px;height:26px;fill:none;stroke:#fff;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
.ph-app .badge{position:absolute;top:-4px;right:-2px;min-width:19px;height:19px;padding:0 5px;border-radius:10px;background:var(--rust);font:700 11px/19px var(--sans);text-align:center;box-shadow:0 0 0 2px #15181d}
.ph-bar{display:flex;align-items:center;gap:8px;padding:6px 14px 10px;border-bottom:1px solid rgba(243,237,226,.08)}
.ph-bar button{background:none;border:0;color:var(--gold);font:500 14px var(--sans);padding:4px 2px}
.ph-bar h3{flex:1;margin:0;text-align:center;font:500 17px var(--serif);letter-spacing:.01em}
.ph-bar .sp{width:46px}
.ph-list{flex:1;overflow-y:auto;padding:4px 0}
.ph-row{display:flex;gap:11px;align-items:center;padding:10px 16px;cursor:pointer;border-bottom:1px solid rgba(243,237,226,.05)}
.ph-row:hover{background:rgba(243,237,226,.05)}
.ph-av{width:38px;height:38px;border-radius:50%;display:grid;place-items:center;font:600 14px var(--sans);flex:none;color:#14181f}
.ph-row .tx{flex:1;min-width:0}.ph-row b{display:block;font:600 13px var(--sans)}.ph-row span{display:block;font:400 12px var(--sans);color:rgba(243,237,226,.62);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ph-row small{font:500 10px var(--mono);opacity:.55;align-self:flex-start;margin-top:3px}
.ph-row .dot{width:8px;height:8px;border-radius:50%;background:var(--gold);flex:none}
.ph-empty{padding:40px 26px;text-align:center;font:400 13px/1.5 var(--serif);font-style:italic;color:rgba(243,237,226,.6)}
.ph-chat{flex:1;overflow-y:auto;padding:10px 12px 6px;display:flex;flex-direction:column;gap:6px}
.ph-day{align-self:center;font:500 9.5px var(--mono);letter-spacing:.1em;opacity:.5;margin:6px 0 2px}
.ph-b{max-width:80%;padding:8px 12px;border-radius:18px;font:400 13px/1.38 var(--sans);word-wrap:break-word}
.ph-b.them{align-self:flex-start;background:rgba(243,237,226,.12);border-bottom-left-radius:6px}
.ph-b.me{align-self:flex-end;background:linear-gradient(160deg,#3f7f8c,#2f6672);border-bottom-right-radius:6px}
.ph-b.ctl{align-self:stretch;max-width:none;background:rgba(194,89,59,.18);border:1px solid rgba(194,89,59,.35);border-radius:12px;font-size:12px}
.ph-b small{display:block;font:500 9px var(--mono);opacity:.55;margin-top:3px}
.ph-chips{display:flex;flex-direction:column;gap:6px;padding:8px 12px 14px}
.ph-chip{background:rgba(233,201,143,.14);border:1px solid rgba(233,201,143,.4);color:var(--paper);border-radius:16px;padding:8px 12px;text-align:left;font:500 12.5px var(--sans)}
.ph-chip:hover{background:rgba(233,201,143,.26)}
.ph-dial{flex:1;display:flex;flex-direction:column;align-items:center;padding:10px 22px 16px}
.ph-num{height:52px;font:300 34px var(--serif);letter-spacing:.06em;margin:4px 0 6px;min-width:10px}
.ph-keys{display:grid;grid-template-columns:repeat(3,64px);gap:12px 20px}
.ph-key{width:64px;height:64px;border-radius:50%;border:0;background:rgba(243,237,226,.13);color:var(--paper);font:300 26px/1 var(--sans);display:flex;flex-direction:column;align-items:center;justify-content:center}
.ph-key small{font:600 8px var(--sans);letter-spacing:.18em;opacity:.6;margin-top:2px}
.ph-key:active,.ph-key:hover{background:rgba(243,237,226,.24)}
.ph-callbtn{margin-top:16px;width:64px;height:64px;border-radius:50%;border:0;background:#3fae5d;display:grid;place-items:center;box-shadow:0 6px 20px rgba(63,174,93,.35)}
.ph-callbtn svg,.ph-hang svg{width:28px;height:28px;fill:#fff}
.ph-hang{background:#d64545;box-shadow:0 6px 20px rgba(214,69,69,.35)}
.ph-sos{margin-top:12px;background:none;border:1px solid rgba(214,69,69,.6);color:#ffb3a8;border-radius:14px;padding:6px 14px;font:600 11px var(--sans);letter-spacing:.12em}
.ph-call{flex:1;display:flex;flex-direction:column;align-items:center;padding:30px 20px 22px;text-align:center}
.ph-call .who{font:400 26px var(--serif);margin-top:10px}.ph-call .st{font:500 12px var(--sans);color:rgba(243,237,226,.7);margin-top:6px;letter-spacing:.04em}
.ph-call .big{width:92px;height:92px;border-radius:50%;display:grid;place-items:center;background:rgba(214,69,69,.22);border:1px solid rgba(214,69,69,.5);font:700 22px var(--sans);color:#ffd2cc;animation:ph-pulse 1.6s ease-in-out infinite}
@keyframes ph-pulse{50%{box-shadow:0 0 0 14px rgba(214,69,69,0),0 0 30px rgba(214,69,69,.35)}0%,100%{box-shadow:0 0 0 0 rgba(214,69,69,.35)}}
.ph-opts{display:flex;flex-direction:column;gap:8px;width:100%;margin-top:18px}
.ph-opt{display:flex;align-items:center;gap:12px;padding:12px 14px;border-radius:16px;border:1px solid rgba(243,237,226,.12);background:rgba(243,237,226,.07);color:var(--paper);font:500 14px var(--sans);text-align:left}
.ph-opt:hover{background:rgba(243,237,226,.15)}.ph-opt i{font-style:normal;width:30px;height:30px;border-radius:10px;display:grid;place-items:center;font:700 13px var(--sans)}
.ph-live{margin-top:16px;width:100%;padding:10px 12px;border-radius:14px;background:rgba(0,0,0,.25);font:500 11.5px/1.5 var(--mono);text-align:left;color:rgba(243,237,226,.85)}
.ph-live b{color:var(--gold);font-weight:600}
.ph-note-still{font:italic 400 12.5px/1.45 var(--serif);color:var(--frost);margin-top:14px;max-width:230px}
.ph-chips small{font:600 9px var(--sans);letter-spacing:.14em;text-transform:uppercase;opacity:.5;margin-left:4px}
.ph-chips{padding-bottom:6px}
.ph-inp{display:flex;gap:6px;align-items:center;padding:8px 10px 26px;border-top:1px solid rgba(243,237,226,.08);background:rgba(0,0,0,.18)}
.ph-inp input{flex:1;min-width:0;height:34px;border-radius:17px;border:1px solid rgba(243,237,226,.18);background:rgba(243,237,226,.08);color:var(--paper);font:400 13px var(--sans);padding:0 13px;outline:none}
.ph-inp input:focus{border-color:rgba(233,201,143,.65);background:rgba(243,237,226,.12)}
.ph-inp input::placeholder{color:rgba(243,237,226,.45)}
.ph-inp button{height:34px;padding:0 13px;border-radius:17px;border:0;background:linear-gradient(160deg,#3f7f8c,#2f6672);color:#fff;font:600 12px var(--sans)}
.ph-inp button:disabled,.ph-inp input:disabled{opacity:.4}
.ph-inp-note{padding:5px 14px 0;font:italic 400 11px/1.35 var(--serif);color:var(--frost)}
.ph-typing{display:flex;gap:4px;align-items:center;padding:11px 13px}
.ph-typing i{width:6px;height:6px;border-radius:50%;background:rgba(243,237,226,.7);animation:ph-dot 1.1s infinite ease-in-out}
.ph-typing i:nth-child(2){animation-delay:.15s}.ph-typing i:nth-child(3){animation-delay:.3s}
@keyframes ph-dot{0%,80%,100%{opacity:.3;transform:translateY(0)}40%{opacity:1;transform:translateY(-3px)}}
.ph-callmini{width:32px;height:32px;border-radius:50%;border:0;background:rgba(63,174,93,.22);display:grid;place-items:center;flex:none}
.ph-callmini svg{width:16px;height:16px;fill:#7fd69a}
.ph-callmini:hover{background:rgba(63,174,93,.4)}
.ph-npc{padding:22px 0 18px}.ph-npc .big{width:76px;height:76px;font:600 22px var(--sans);color:#14181f;animation:none}
.ph-npc .ph-calllog{width:100%;margin-top:12px;flex:1;min-height:0;text-align:left}
.ph-npc .ph-inp{width:100%;padding-bottom:10px;box-sizing:border-box}
.ph-npc .ph-hang{margin-bottom:4px}
.ph-prefill{margin:8px 12px 2px;padding:8px 10px;border-radius:12px;background:rgba(233,201,143,.12);border:1px solid rgba(233,201,143,.35);font:500 12px/1.4 var(--sans);color:#f3ede2;display:flex;gap:8px;align-items:center}
.ph-prefill b{font:600 11.5px var(--mono);color:var(--gold);word-break:break-all}
.ph-prefill span{flex:1}
.ph-prefill button{background:none;border:0;color:rgba(243,237,226,.6);font:600 13px var(--sans);padding:0 2px}
.ph-hint{position:absolute;left:0;right:0;bottom:6px;text-align:center;font:500 9.5px var(--sans);letter-spacing:.14em;color:rgba(243,237,226,.4)}
`;
