export const keepsakeCss=`
.sp-panel.ks{--ink:#30262a;--paper:#f7efdf;--teal:#1c594f;--line:#d9c8ad;--damson:#632e44;background:#173e3b;border:1px solid #b49a74;border-radius:15px;color:var(--ink);width:min(925px,94vw);font:14px/1.45 system-ui,sans-serif}
.ks .sp-ph{padding:9px 19px;border:0;color:#f6e3bf}
.ks .sp-ph h2{font:700 11px/1.25 system-ui;letter-spacing:.16em;color:inherit}
.ks .sp-ph button{color:#f6e3bf}
.ks .sp-pb{display:flex;flex-direction:column;padding:0;background:var(--paper);height:min(680px,78vh);overflow:hidden}
.ks-head,.ks-directions,.ks-card,.ks-nav,.ks-feature,.ks-actions,.ks-condition,.ks-line{display:flex;align-items:center;gap:10px}
.ks .ks-head{background:linear-gradient(110deg,#173e3b,#245952);color:var(--paper);padding:4px 20px 17px;justify-content:space-between}
.ks-head b,.ks h3{font:700 27px/1.08 Georgia,serif;color:inherit;margin:0}
.ks small{display:block;font:500 12px/1.4 system-ui;color:#685954;margin-top:3px}
.ks-head small{color:#e5d8c5}
.ks-budget{text-align:right}
.ks-budget b{font:600 19px/1.2 var(--mono);color:#ffda92}
.ks button:not(.x),.ks input,.ks select,.ks textarea,.ks summary{font:600 13px/1.3 system-ui;color:var(--ink);min-width:0;background:#fffaf0;border:1px solid var(--line);padding:9px 11px;border-radius:7px;cursor:pointer;transition:background .16s}
.ks button:not(.x):hover,.ks summary:hover{background:#f3ddbd}
#ui-root .ks .ks-nav button[aria-pressed=true],#ui-root .ks button.ks-primary{background:var(--teal);color:#fff7e4;border-color:var(--teal)}
#ui-root .ks button.ks-primary:hover{background:#307568}
.ks button:disabled{opacity:.62;cursor:default}
.ks :is(button,select,input,summary,textarea):focus-visible{outline:3px solid #cf802b;outline-offset:-2px}
.ks-nav{padding:11px 16px;flex-wrap:wrap;border-bottom:1px solid var(--line);gap:6px}
.ks .ks-nav input{margin-left:auto;width:160px;cursor:text}
.ks-split{display:grid;grid-template-columns:1fr 1fr;min-height:0;flex:1}
.ks-list,.ks-details{overflow:auto;overscroll-behavior:contain;scrollbar-width:thin;scrollbar-color:#b09777 transparent}
.ks-list{padding:12px}
.ks button.ks-card{width:100%;text-align:left;margin-bottom:6px;padding:10px;min-height:68px;color:var(--ink)}
.ks button.ks-card[aria-pressed=true]{background:#ffe7bb;box-shadow:inset 4px 0 #953f43;border-color:#bf9055}
.ks-card em{font:600 12px/1.2 var(--mono);color:var(--damson);margin-left:auto;text-align:right}
.ks canvas{width:38px;height:38px;image-rendering:pixelated;flex:none}
.ks-details{border-left:1px solid var(--line);padding:20px 24px;outline:none;background:linear-gradient(#fff7e7,#f9f0df);overflow-wrap:anywhere}
.ks-feature canvas{width:68px;height:68px;padding:7px;background:#ead5ae;border:1px solid #c6a375;border-radius:8px}
.ks-feature small,.ks h4{margin:0 0 4px;text-transform:uppercase;font-size:11px;letter-spacing:.1em;font-weight:700;color:var(--damson)}
.ks h4{margin-top:18px;border-top:1px solid var(--line);padding-top:14px}
.ks p{margin:10px 0}
.ks-condition{margin:14px 0 8px;font-size:12px}
.ks-condition div{flex:1;height:6px;border-radius:5px;background:#d8c4a7;overflow:hidden}
.ks-condition i{display:block;height:100%;background:var(--teal)}
.ks-actions{flex-wrap:wrap;gap:7px;margin:9px 0}
.ks-line{align-items:baseline;border-bottom:1px dotted var(--line);padding-bottom:6px}
.ks-line small{flex:none}
.ks-slip{margin:10px 1px;padding:9px 16px;background:#ffebbe;border-left:3px solid #cb9856;box-shadow:1px 2px 3px #59371722}
.ks-slip p{font:italic 17px/1.45 Georgia,serif;white-space:pre-line}
.ks .ks-slip button{padding:5px 8px;font-size:12px}
.ks-write{margin-top:12px}
.ks textarea{width:100%;font-weight:400;margin-top:6px;resize:vertical;cursor:text}
.ks-directions{border-top:1px solid var(--line);padding:9px 12px;align-items:stretch}
.ks-directions button{flex:1;text-align:left}
#ui-root .ks .ks-directions button{color:var(--teal)}
.ks-msg,.ks-warning,.ks-empty{padding:10px 15px;background:#f9e0b5;color:#70311f}
.ks .ks-back{display:none}
@media(max-width:730px){
 .ks-split{display:block}
 .ks .ks-list,.ks .ks-details{height:100%}
 .ks .ks-details{display:none;padding:14px}
 .ks-picked .ks-details,.ks .ks-back{display:block}
 .ks .ks-back{margin-bottom:10px}
 .ks-picked .ks-list,.ks:has(.ks-picked) .ks-directions{display:none}
 .ks-head b,.ks h3{font-size:21px}
 .ks .ks-head,.ks .ks-nav,.ks .ks-directions{padding:8px;gap:4px}
 .ks .ks-directions small{display:none}
 .ks .ks-nav input,.ks .ks-nav select{width:46%;flex:auto}
 .ks button:not(.x),.ks input,.ks select{padding:8px;font-size:12px}
 .ks .ks-budget{min-width:88px}
 .ks .ks-head small{font-size:11px}
}
@media(max-height:540px){.ks .sp-pb{height:auto;overflow:auto}.ks .ks-split{min-height:65vh}.ks .ks-head small{display:none}}
`;
