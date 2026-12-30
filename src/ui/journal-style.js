// A small pen-and-ink headpiece. Inline art and grain work in the offline build.
export const COAST = `<svg aria-hidden="true" viewBox="0 0 300 80" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round">
  <circle cx="180" cy="39" r="22" fill="#bd753c" opacity=".32" stroke="none"/>
  <path d="M20 58h76l10-5 9 1 6-7 21-4 7 3 10-1 14 6 5-1 15 9 6-2 9 3h63 M44 63h45m17-3 13-5 10-1 10-6m-19 10 14-3 6-5m-4 7 10-7 8-1m-8 8 7-6 4 1m-4 5 8-4 12 4m-12-1 18 3m-2-5 10 4"/>
  <path d="m128 45 4-26h12l4 27m-16-25h12m-13 5 14 3m-15 3 16 4m-16-16h16v-3h-16zm3-3v-7h10v7m-12-7 7-5 7 5zm7-5V2m1 15v-7m-5 34v-6h4v5m14 2V34h13v13m-15-13 9-6 8 6zm9 1v10m3-8v3"/>
  <path d="M135 14 89 22m46-9L99 9m-18 23q5-1 9 3 2-6 8-6m-35-8q4 0 7 3 3-4 7-3m128 6q6-1 10 4 3-6 8-6m-37-12q4 0 7 3 2-5 7-5"/>
  <path d="M60 68h32m3-2h51m-12-4h34m6 3h29m8-1h39m-51 4h28m-86 2h43m-103 3h39m-13 4h32m-5-4h21m-4 4h15m12-4h22M68 54l-3-1h18l-3 3H69zm6-2V38l-8 12h6m4-8 5 8h-5"/>
</svg>`;

const grain = "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='164' height='164'%3E%3Cfilter id='n'%3E%3CfeTurbulence baseFrequency='.47' numOctaves='4' stitchTiles='stitch'/%3E%3CfeColorMatrix type='saturate' values='0'/%3E%3C/filter%3E%3Cpath filter='url(%23n)' d='M0 0h164v164H0z'/%3E%3C/svg%3E\")";
export const BOOK_CSS = `
#ui-root:has(.sp-scrim.on .sp-journal) .sp-subs{visibility:hidden}
.sp-panel.sp-journal{
  width:960px;height:670px;container-type:size;border-radius:20px;--wine:#792f24;--teal:#25534e;
  color:#3f3025;outline:none;background:${grain},linear-gradient(92deg,#59281d,#894a2c 5%,#703a22 42%,#401e15 44%,#69311f 47%,#85492d 95%,#55281a);
  background-blend-mode:overlay,normal;box-shadow:inset 0 2px 3px #ffdf9d99,inset 0 -5px 6px #210f09,0 8px 0 #230e08,0 24px 70px #0e0a09b3
}
.sp-journal .sp-pb{position:absolute;inset:8px 8px 11px;border:1.5px dashed #dab5859e;border-radius:14px;display:flex;flex-direction:column;padding:0 14px 18px;overflow:visible;font:14px var(--sans)}
.sp-journal [hidden]{display:none!important}
.sp-journal header,.sp-journal nav,.jb-top,.sp-journal footer{display:flex;align-items:center;justify-content:space-between}
.sp-journal header{flex:none;height:50px;padding:0 2px 0 12px;color:#ffe1ad}
.sp-journal nav{gap:7px;height:100%}
#ui-root .sp-journal button{font-size:13px;background:none;padding:6px;border:0;border-radius:4px}
#ui-root .sp-journal nav button{height:100%;font:600 14px var(--serif);padding:6px 18px;color:#ffebca;text-shadow:0 1px 2px #270e04}
#ui-root .sp-journal nav button[aria-pressed=true]{background:linear-gradient(90deg,#0003,#0000 6% 94%,#0003),linear-gradient(#193732,#2d655d);box-shadow:0 1px 4px #1006,inset 0 0 0 2px #ffffff14;border-radius:0;border-inline:1px solid #f3cf87ad}
.sp-journal nav button[aria-pressed=true]::before{content:'✦';color:#f8d996;margin-right:7px}
#ui-root .sp-journal .jb-close{font:26px/1 var(--serif);width:34px;height:34px;padding:0;border-radius:50%;border:1px solid #d4af76;background:#2b140c66}
.sp-journal :is(button,summary):hover{background-color:#a5804924!important;text-decoration:underline}
.sp-journal :focus-visible{outline:2px solid #235e77;outline-offset:2px}
.sp-journal header :focus-visible{outline-color:#fff1b6;outline-offset:-3px}
.jb-spread{display:grid;grid-template-columns:43% 57%;grid-template-rows:100%;flex:auto;min-height:0;background:#f9eed3;border-radius:8px;box-shadow:0 2px #a48b63,0 4px #e6d6b8,0 5px #7c593e,0 7px #c8ae83,0 9px 8px #250f0d}
.jb-spread,.jb-list,.jb-index{scrollbar-color:#957a51 transparent;scrollbar-width:thin;overscroll-behavior:contain}
.jb-spread section{min-width:0;overflow-wrap:anywhere;background-image:var(--shade),${grain};background-blend-mode:normal,soft-light;background-color:#f6ebd1}
.jb-index{border-radius:8px 0 0 8px;--shade:linear-gradient(90deg,#8e5c2c27,transparent 7% 77%,#87592615 88%,#5a320b33 96%,#4527126b);padding:25px 10% 20px 8%;overflow:auto;text-align:center}
.jb-name,.jb-list small,.jb-top span,.sp-journal footer span{font:650 11px/1.5 var(--sans);letter-spacing:.1em;text-transform:uppercase;color:var(--wine)}
.jb-name{letter-spacing:.26em}
.jb-index h2{font:italic 44px/1 var(--serif);margin:6px 0;color:var(--teal)}
.jb-index svg{width:92%;max-height:92px;color:#4f5946;margin-bottom:14px}
.jb-index form{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;padding:16px 0;border-block:1px solid #a17c4d70}
.jb-index input,.jb-index select{background:#fff8e478;border:1px solid #866841a8;padding:9px 7px;border-radius:4px;width:100%;min-width:0;font:14px var(--sans);color:inherit;user-select:text}
.jb-index input::placeholder{color:#715b45}
.jb-index input[type=search]{grid-column:1/-1;font:italic 17px var(--serif);padding:10px}
.jb-index label{text-align:left;font-size:12px;font-weight:600}
.jb-index label input{margin-top:4px}
.jb-index .jb-stars{grid-column:1/-1;text-align:center;cursor:pointer;color:var(--wine)}
.jb-stars input{width:auto;vertical-align:middle;margin:0 4px 2px 0;accent-color:var(--wine)}
#ui-root .sp-journal .jb-star{font:23px/1 var(--serif);float:right;padding:2px 4px;color:var(--wine)}
#ui-root .jb-index .jb-clear,#ui-root .jb-index .jb-ledger{color:var(--wine);text-decoration:underline;text-underline-offset:3px}
.jb-export{margin:13px 0 5px;font:13px/1.45 var(--sans)}
.sp-journal summary{color:var(--teal);cursor:pointer;font-weight:600}
.jb-export summary{padding:6px}
.jb-export div{margin:4px 0 10px}
#ui-root .jb-export button,#ui-root .jb-list .sp-btn{background:var(--teal);color:#fff7dc;padding:8px 16px}
.jb-page{border-radius:0 8px 8px 0;--shade:linear-gradient(90deg,#42240f75,#74451025 4%,transparent 16% 95%,#79521b21);padding:22px 6% 12px 8%;display:flex;flex-direction:column}
.jb-top{border-bottom:3px double #95673988;padding-bottom:10px;gap:8px}
.jb-top h3{margin:0;font:italic 28px/1.2 var(--serif);color:var(--teal)}
.jb-top span{letter-spacing:.04em;white-space:nowrap}
.jb-list{overflow:auto;flex:auto;padding:0 9px 12px 4px;user-select:text;min-height:0}
.jb-list h4{font:italic 21px var(--serif);margin:17px 0 6px;color:var(--wine)}
.jb-list article{padding:9px 0 12px;border-bottom:1px solid #99774847}
.jb-list small{letter-spacing:.09em;color:var(--teal)}
.jb-list p{margin:4px 0 0;font:17px/1.45 var(--serif);white-space:pre-wrap}
.jb-list .jb-empty{font-style:italic;margin:50px 7% 12px;text-align:center}
.jb-empty:before{content:'✧';display:block;color:var(--wine);font-size:34px;margin-bottom:14px}
.jb-list details{margin-top:7px;font-size:13px}
.jb-list details p{font:13px/1.5 var(--sans)}
#ui-root .jb-list .jb-link{color:var(--wine);text-decoration:underline;text-align:left}
.jb-list .jb-target{background:#d9aa5b33;outline-offset:-2px}
.sp-journal footer{border-top:1px solid #95673988;padding-top:7px}
#ui-root .sp-journal footer button{font:24px/1 var(--serif);padding:0 12px 4px;border:1px solid #ad9568}
.sp-journal button:disabled{opacity:.38;cursor:default!important}
.jb-list :is(.sp-quest-card p,.sp-steps li,.sp-empty,.st){color:inherit!important}
.jb-list .sp-quest-card h3{flex-wrap:wrap}
.jb-list .sp-steps li:before{border-color:var(--teal)}
@container (max-height:580px){
 .jb-index{padding-block:12px}.jb-index svg{max-height:54px;margin-bottom:5px}.jb-index h2{font-size:34px}
 .jb-index form{gap:7px;padding:9px 0}.jb-index input,.jb-index select{padding:6px}
 .jb-export{margin:5px 0}.jb-page{padding-block:12px 8px}
}
@container (max-width:720px) or (max-height:380px){
 .sp-journal .sp-pb{padding:0 6px 12px;inset:5px 5px 9px}
 .sp-journal header{padding:0 2px;height:44px}.sp-journal nav{gap:2px}
 #ui-root .sp-journal nav button{font-size:13px;padding:4px 7px}
 .sp-journal nav button[aria-pressed=true]:before{display:none}
 .jb-spread{display:block;overflow:auto}
 .jb-spread section{border-radius:6px;padding:14px;overflow:visible;--shade:linear-gradient(90deg,#8858241f,transparent 6% 94%,#8858241f)}
 .jb-index svg{display:none}.jb-index h2{font-size:30px}
 .jb-index form{gap:6px;padding:8px 0}.jb-index input,.jb-index select,.jb-index input[type=search]{padding:7px;font-size:13px}
 .jb-index .jb-export{margin:4px 0 0}.jb-top h3{font-size:22px}
 .jb-list{overflow:visible}.jb-list p{font-size:16px}
}
`;
