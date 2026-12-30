// Styles for the settings & onboarding round: tips, Things to try, Controls, Save slots, the saving indicator and text size.
// Text size works with CSS `zoom` on whole panels (--sp-z, set by ui/onboarding.js). It is NOT applied to anything placed
// from world coordinates (prompts, the waypoint marker, the minimap, the big map) so those never drift.
export const CSS_SETTINGS = `
.sp-role .sp-role-name{flex:0 0 150px;display:flex;gap:6px;align-items:center;justify-content:space-between}
.sp-role .sp-role-name label{flex:1}
#ui-root .sp-role .sp-info{flex:none;background:none;border:1px solid #e9c98f85;width:30px;height:30px;padding:0;border-radius:50%;font:italic 600 16px var(--serif);color:var(--gold);cursor:pointer}
#ui-root .sp-role .sp-info:hover,#ui-root .sp-role .sp-info[aria-expanded=true]{background:var(--gold);color:#221c13}
.sp-role .sp-info:focus-visible{outline:2px solid var(--paper);outline-offset:3px}
.sp-role p.sp-hint{border-left:2px solid var(--gold);padding:4px 10px;margin:0 0 6px;color:#f3ede2dc;font-size:13px}
.sp-decision{display:grid;gap:3px;overflow-wrap:anywhere;line-height:1.4;padding-left:10px}
.sp-decision small{font-size:12px;color:var(--gold)}
.sp-set .sp-route{color:#f3ede2bf}
@media(max-width:580px){
  .sp-role .sp-row,.sp-set .sp-row:has([data-key]){display:block}
  .sp-role .sp-role-name,.sp-set .sp-row:has([data-key]) label{margin-bottom:4px}
  .sp-set .sp-row:has([data-key]) label{display:block}
  #ui-root .sp-role .sp-info{width:34px;height:34px}
  .sp-decision{padding:0}
}
/* text size */
.sp-panel:not(.mapwide),.sp-dlg,.sp-choice,.sh-box,.sp-toasts,.sp-tip,.sp-saving{zoom:var(--sp-z,1)}
.sp-tr,.sp-tl .sp-clockcard{zoom:var(--sp-zh,1)}
.ph-wrap{zoom:var(--sp-zp,1);height:min(612px,calc((100vh - 40px) / var(--sp-zp,1)))!important}
.sp-panel:not(.mapwide),.sh-box,.sp-choice{max-width:calc(96vw / var(--sp-z,1))}
.sp-panel:not(.mapwide){max-height:calc(92vh / var(--sp-z,1))}
.sp-dlg{width:min(820px,calc(95vw / var(--sp-z,1)))}
.sp-toasts{width:min(360px,calc(80vw / var(--sp-z,1)))}
.sh-box{max-height:calc(88vh / var(--sp-z,1))}

/* tips: dark glass, cream text, above the minimap */
.sp-tip{position:absolute;left:22px;bottom:226px;z-index:42;width:300px;padding:13px 34px 13px 14px;border-radius:13px;display:flex;gap:12px;align-items:flex-start;
  background:rgba(15,19,26,.8);border:1px solid rgba(233,201,143,.4);border-left:3px solid var(--gold);box-shadow:0 10px 34px rgba(0,0,0,.4);backdrop-filter:blur(12px);
  opacity:0;transform:translateY(8px);transition:opacity .45s ease,transform .45s cubic-bezier(.2,.9,.2,1);pointer-events:none}
.sp-tip.on{opacity:1;transform:none;pointer-events:auto}
.sp-tip kbd{flex:none;min-width:30px;height:30px;padding:0 7px;border-radius:8px;background:var(--gold);color:#241c10;display:inline-flex;align-items:center;justify-content:center;font:700 13px var(--mono);box-shadow:0 1px 0 rgba(255,255,255,.5) inset}
.sp-tip b{display:block;font:400 16px/1.2 var(--serif);color:var(--paper)}
.sp-tip p{margin:4px 0 0;font:400 12.5px/1.45 var(--sans);color:rgba(243,237,226,.82)}
.sp-tip .x{position:absolute;right:7px;top:7px;width:22px;height:22px;border-radius:50%;border:0;background:transparent;font-size:15px;line-height:1;opacity:.55}
.sp-tip .x:hover{opacity:1;background:rgba(255,255,255,.1)}
.sp-tip .off{display:block;margin-top:7px;padding:0;border:0;background:none;font:500 10.5px var(--sans);letter-spacing:.05em;color:rgba(243,237,226,.45);text-decoration:underline}
.sp-tip .off:hover{color:var(--gold)}

/* Things to try */
.sp-try h4{margin:16px 0 6px;font:600 10px var(--sans);letter-spacing:.28em;color:var(--gold);text-transform:uppercase}
.try-bar{height:3px;border-radius:3px;background:rgba(255,255,255,.12);margin:6px 0 4px;overflow:hidden}
.try-bar i{display:block;height:100%;background:linear-gradient(90deg,var(--gold),var(--sage))}
.try-row{display:flex;gap:12px;align-items:flex-start;padding:7px 2px}
.try-box{flex:none;width:20px;height:20px;margin-top:1px;border-radius:6px;border:1.5px solid rgba(243,237,226,.45);display:flex;align-items:center;justify-content:center;font:700 13px var(--sans);color:#17210f}
.try-row.ok .try-box{background:var(--sage);border-color:var(--sage)}
.try-row b{display:block;font:500 13.5px var(--sans)}
.try-row.ok b{color:rgba(243,237,226,.6);text-decoration:line-through;text-decoration-color:rgba(243,237,226,.35)}
.try-row small{display:block;margin-top:2px;font:400 12px/1.4 var(--sans);color:rgba(243,237,226,.6)}

/* Controls */
.sp-keys h4{margin:16px 0 6px;font:600 10px var(--sans);letter-spacing:.28em;color:var(--gold);text-transform:uppercase}
.sp-keys h4:first-child{margin-top:2px}
.kb-row{display:flex;align-items:center;gap:12px;padding:5px 0;font:400 13.5px var(--sans)}
.kb-row>span{flex:1;color:rgba(243,237,226,.88)}
.kb-row small{font:400 11px var(--sans);color:rgba(243,237,226,.45)}
.kb-key{min-width:78px;padding:6px 12px;border-radius:9px;border:1px solid var(--glass-b);background:rgba(0,0,0,.28);font:600 12.5px var(--mono);text-align:center;color:var(--paper)}
button.kb-key:hover{border-color:var(--gold)}
.kb-key.fixed{opacity:.55;cursor:default;border-style:dashed}
.kb-key.wait{border-color:var(--gold);color:var(--gold);animation:sp-pulse 1.2s ease-in-out infinite}
.kb-key.custom{border-color:rgba(233,201,143,.55)}
.kb-warn{margin:6px 0 4px;padding:9px 12px;border-radius:10px;background:rgba(194,89,59,.16);border:1px solid rgba(194,89,59,.55);font:400 12.5px/1.45 var(--sans);display:flex;gap:10px;align-items:center;flex-wrap:wrap}
.kb-warn .sp-btn{padding:6px 12px;font-size:11.5px}

/* Save slots */
.sv-row{display:flex;align-items:center;gap:12px;padding:12px 14px;margin-bottom:9px;border-radius:12px;background:rgba(255,255,255,.045);border:1px solid rgba(255,255,255,.07)}
.sv-row.empty{opacity:.7}
.sv-row .nm{flex:1;min-width:0}
.sv-row .nm b{display:block;font:500 14px var(--sans)}
.sv-row .nm small{display:block;margin-top:3px;font:400 11.5px/1.4 var(--sans);color:rgba(243,237,226,.6)}
.sv-row .nm em{font:600 9px var(--sans);letter-spacing:.2em;color:var(--gold);font-style:normal;margin-left:8px}
.sv-row .sp-btn{padding:7px 12px;font-size:11.5px}
.sv-row .sp-btn.warn{border-color:var(--rust);color:#f0b9a8}
.sv-msg{min-height:20px;margin:2px 0 8px;font:400 12.5px var(--sans);color:var(--sage)}
.sv-msg.bad{color:#f0b9a8}

/* saving indicator, bottom-right so it never sits on the tips or the minimap */
.sp-saving{position:absolute;right:22px;bottom:18px;z-index:44;display:flex;align-items:center;gap:7px;padding:5px 11px;border-radius:999px;background:rgba(15,19,26,.6);border:1px solid var(--glass-b);
  font:500 11px var(--sans);letter-spacing:.08em;color:rgba(243,237,226,.75);opacity:0;transition:opacity .5s ease;pointer-events:none}
.sp-saving.on{opacity:1}
.sp-saving i{width:9px;height:9px;border-radius:50%;border:1.5px solid var(--gold);border-top-color:transparent;animation:sv-spin .8s linear infinite}
.sp-saving.ok i{animation:none;border:0;width:auto;height:auto;color:var(--sage);font-style:normal;font-weight:700}
.sp-saving.ok i::before{content:'\\2713'}
.sp-saving.bad{color:#f0b9a8}
@keyframes sv-spin{to{transform:rotate(360deg)}}

/* settings extras */
.sp-seg{display:flex;gap:4px}
.sp-seg button{padding:6px 11px;border-radius:8px;border:1px solid var(--glass-b);background:transparent;font:600 11.5px var(--sans);opacity:.7}
.sp-seg button.on{background:rgba(233,201,143,.18);border-color:var(--gold);opacity:1;color:var(--gold)}
.sp-seg button:hover{opacity:1}
`;
