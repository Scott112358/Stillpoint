// Styles for the "Merrowby Community" group chat (ui/phone-group.js). Same tokens and feel as the phone
// (phones/phonecss.js): ink, paper, gold, rust, sage, sea, frost; Fraunces display, Inter UI, JetBrains Mono clocks.
export const TOWN_CSS = `
.pg{position:absolute;inset:0;display:flex;flex-direction:column;color:var(--paper,#f3ede2);font-family:var(--sans,Inter,system-ui,sans-serif)}
.pg-bar{display:flex;align-items:center;gap:6px;padding:6px 10px 9px;border-bottom:1px solid rgba(243,237,226,.08);flex:none}
.pg-bar .pg-back{background:none;border:0;color:var(--gold,#e9c98f);font:500 14px var(--sans,Inter);padding:4px 2px;cursor:pointer}
.pg-ttl{flex:1;min-width:0;text-align:center}.pg-ttl b{display:block;font:500 13.5px/1.12 var(--serif,Fraunces,serif);letter-spacing:0;white-space:normal;overflow-wrap:anywhere}
.pg-ttl span{display:block;font:500 9.5px var(--sans,Inter);letter-spacing:.06em;opacity:.55;margin-top:1px}
.pg-crest{width:26px;height:26px;border-radius:50%;flex:none;display:grid;place-items:center;font:700 11px var(--serif,Fraunces);color:#14181f;background:radial-gradient(circle at 35% 30%,#f3e1b8,#c98a2b);box-shadow:inset 0 -2px 3px rgba(0,0,0,.25)}
.pg-card{margin:8px 10px 2px;padding:9px 11px 9px;border-radius:16px;background:rgba(243,237,226,.08);border:1px solid rgba(233,201,143,.22);flex:none;max-height:44%;overflow-y:auto}
.pg-card.council{max-height:64%;scrollbar-width:thin;overscroll-behavior:contain}
.pg-card.council .st:empty{display:none}
.pg-card.mini{padding:6px 10px;cursor:pointer;max-height:none}
.pg-minis{position:relative;padding-right:14px}.pg-chev{position:absolute;right:0;top:50%;transform:translateY(-50%);font-style:normal;font-size:10px;color:var(--gold,#e9c98f);opacity:.8}
.pg-mini{display:flex;align-items:center;gap:6px;font:400 10.5px/1.5 var(--sans,Inter);min-width:0}.pg-mini+.pg-mini{margin-top:2px}
.pg-mini b{font:600 10.5px var(--sans,Inter);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0;flex:0 1 auto}
.pg-mini .bar{flex:1 0 34px;height:4px;border-radius:2px;background:rgba(243,237,226,.14);overflow:hidden}.pg-mini .bar i{display:block;height:100%;background:linear-gradient(90deg,#c98a2b,#e9c98f)}
.pg-mini .n{font:500 9.5px var(--mono,monospace);opacity:.75;white-space:nowrap;margin-left:auto}
.pg-mini-sub{font:500 9.5px var(--sans,Inter);color:var(--frost,#cfe3ff);margin-top:1px}
.pg-civic{width:100%;display:flex;justify-content:space-between;border:0;border-top:1px solid #e9c98f24;background:none;color:#e9c98f;padding:7px 0 3px;margin-top:4px;font:600 11px var(--sans,Inter);cursor:pointer}
.pg-civic span{color:#d9dfdb;font-weight:400}
.pg-rule{display:flex;align-items:center;gap:6px;margin-top:5px}.pg-rule .pg-sub{flex:1}
.pg-rule .pg-acts{margin:0}
.pg-reason{margin-top:3px;color:#e9c98f;font-size:10.5px;line-height:1.35}
.pg-sec .pg-cand em{white-space:normal;opacity:.83;margin-top:2px}
.pg-sec .pg-sub+.pg-sub{margin-top:5px}
.pg-less{text-align:center;font:600 9px var(--sans,Inter);letter-spacing:.12em;text-transform:uppercase;color:var(--gold,#e9c98f);opacity:.7;margin-top:6px;cursor:pointer}
.pg-sec+.pg-sec{margin-top:8px;padding-top:8px;border-top:1px solid rgba(243,237,226,.08)}
.pg-h{display:flex;align-items:center;gap:6px;cursor:pointer}
.pg-h small{font:700 8.5px var(--sans,Inter);letter-spacing:.16em;text-transform:uppercase;color:var(--gold,#e9c98f)}
.pg-h .st{margin-left:auto;font:600 8.5px var(--sans,Inter);letter-spacing:.1em;text-transform:uppercase;padding:2px 7px;border-radius:9px;background:rgba(63,127,140,.45)}
.pg-h .st.day{background:rgba(194,89,59,.7)}.pg-h .st.done{background:rgba(143,165,138,.5)}
.pg-name{font:500 14px/1.25 var(--serif,Fraunces);margin:3px 0 2px}
.pg-sub{font:400 11px/1.4 var(--sans,Inter);color:rgba(243,237,226,.7)}
.pg-prog{height:6px;border-radius:3px;background:rgba(243,237,226,.12);margin:7px 0 3px;overflow:hidden}
.pg-prog i{display:block;height:100%;border-radius:3px;background:linear-gradient(90deg,#c98a2b,#e9c98f)}
.pg-nums{display:flex;justify-content:space-between;font:500 10px var(--mono,'JetBrains Mono',monospace);opacity:.75}
.pg-acts{display:flex;flex-wrap:wrap;gap:5px;margin-top:7px}
.pg-acts button{background:rgba(233,201,143,.14);border:1px solid rgba(233,201,143,.4);color:var(--paper,#f3ede2);border-radius:13px;padding:4px 9px;font:500 11px var(--sans,Inter);cursor:pointer}
.pg-acts button:hover{background:rgba(233,201,143,.28)}.pg-acts button.alt{border-color:rgba(63,127,140,.7);background:rgba(63,127,140,.25)}
.pg-task{margin-top:6px;font:500 10.5px/1.4 var(--sans,Inter);color:var(--frost,#cfe3ff)}
.pg-cand{display:flex;align-items:center;gap:7px;margin-top:5px;font:400 11px/1.3 var(--sans,Inter)}
.pg-cand i{width:20px;height:20px;border-radius:50%;flex:none;display:grid;place-items:center;font:700 9.5px var(--sans,Inter);font-style:normal;color:#fff}
.pg-cand span{flex:1;min-width:0}.pg-cand em{display:block;font-style:italic;opacity:.6;font-size:10px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.pg-cand b{font-weight:600}.pg-cand .v{font:600 10px var(--mono,monospace);opacity:.8}
.pg-list{flex:1;min-height:0;overflow-y:auto;padding:8px 10px 6px;-webkit-mask-image:linear-gradient(transparent,#000 14px);mask-image:linear-gradient(transparent,#000 14px);display:flex;flex-direction:column;gap:3px;scrollbar-width:thin}
.pg-day{align-self:center;font:500 9px var(--mono,monospace);letter-spacing:.12em;opacity:.45;margin:8px 0 3px}
.pg-m{display:flex;gap:6px;align-items:flex-end;max-width:88%}
.pg-m .av{width:24px;height:24px;border-radius:50%;flex:none;display:grid;place-items:center;font:700 10px var(--sans,Inter);color:#14181f}
.pg-m .av.blank{visibility:hidden}
.pg-b{padding:6px 10px 5px;border-radius:15px;border-bottom-left-radius:5px;background:rgba(243,237,226,.11);font:400 12.5px/1.36 var(--sans,Inter);word-wrap:break-word;min-width:0}
.pg-b .who{display:block;font:600 10.5px var(--sans,Inter);margin-bottom:1px}
.pg-b small{float:right;margin:4px 0 0 8px;font:500 8.5px var(--mono,monospace);opacity:.5}
.pg-m.cont{margin-top:-1px}.pg-m.first{margin-top:5px}
.pg-m.me{align-self:flex-end;flex-direction:row-reverse}.pg-m.me .pg-b{background:linear-gradient(160deg,#3f7f8c,#2f6672);border-radius:15px;border-bottom-right-radius:5px}
.pg-b.project{box-shadow:inset 3px 0 0 rgba(233,201,143,.75)}.pg-b.election{box-shadow:inset 3px 0 0 rgba(194,89,59,.8)}
.pg-b.rumour{font-style:italic;background:rgba(90,78,140,.28)}.pg-b.news{box-shadow:inset 3px 0 0 rgba(143,165,138,.8)}
.pg-sys{align-self:stretch;margin:6px 4px;padding:7px 10px;border-radius:12px;background:rgba(194,89,59,.16);border:1px solid rgba(194,89,59,.35);font:400 11.5px/1.4 var(--sans,Inter)}
.pg-sys b{display:block;font:700 8.5px var(--sans,Inter);letter-spacing:.16em;text-transform:uppercase;color:#f0b59f;margin-bottom:2px}
.pg-sys small{float:right;font:500 8.5px var(--mono,monospace);opacity:.5}
.pg-still{flex:none;text-align:center;font:italic 400 11px var(--serif,Fraunces);color:var(--frost,#cfe3ff);padding:3px 10px;display:none}
body.sp-paused .pg-still{display:block}
.pg-inp{flex:none;display:flex;gap:6px;align-items:center;padding:8px 10px 22px;border-top:1px solid rgba(243,237,226,.08);background:rgba(0,0,0,.18)}
.pg-inp input{flex:1;min-width:0;height:33px;border-radius:17px;border:1px solid rgba(243,237,226,.18);background:rgba(243,237,226,.08);color:var(--paper,#f3ede2);font:400 12.5px var(--sans,Inter);padding:0 12px;outline:none}
.pg-inp input:focus{border-color:rgba(233,201,143,.55)}
.pg-inp button{height:33px;padding:0 13px;border-radius:17px;border:0;background:#3f7f8c;color:#fff;font:600 12px var(--sans,Inter);cursor:pointer}
.pg-float{position:fixed;right:clamp(16px,4vw,64px);bottom:clamp(14px,4vh,40px);width:300px;height:min(612px,calc(100vh - 40px));z-index:40;border-radius:44px;padding:11px;
  background:linear-gradient(150deg,#3a3f47,#15181d 46%,#262a31);box-shadow:0 30px 80px rgba(0,0,0,.55),0 0 0 1px rgba(255,255,255,.08),inset 0 1px 1px rgba(255,255,255,.25)}
.pg-float .pg-scr{position:relative;width:100%;height:100%;border-radius:34px;overflow:hidden;
  background:radial-gradient(ellipse 90% 60% at 20% 0%,rgba(233,201,143,.28),transparent 60%),radial-gradient(ellipse 80% 60% at 100% 100%,rgba(63,127,140,.45),transparent 65%),linear-gradient(170deg,#1d2733,#121820 60%,#1c1720)}
.pg-float .pg-isl{position:absolute;left:50%;top:9px;transform:translateX(-50%);width:86px;height:24px;border-radius:14px;background:#050608;z-index:5}
.pg-float .pg-stat{position:absolute;left:0;right:0;top:0;height:42px;display:flex;align-items:center;justify-content:space-between;padding:4px 24px 0 28px;font:600 12px var(--sans,Inter);color:var(--paper,#f3ede2)}
.pg-float .pg{top:42px}
`;
