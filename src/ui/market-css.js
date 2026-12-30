export const marketCss=`
.sp-panel.mh{--pine:#185348;--golden:#f5c475;--merlot:#802f36;--cream:#fff7e6;--edge:#d4bf9f;--ink:#332726;
  color:var(--ink);background:#173e39;border:1px solid #d0ad74;width:min(1010px,96vw);font:14px/1.4 system-ui;border-radius:16px}
.mh .sp-ph{padding:13px 22px;color:var(--cream);border-bottom:5px solid transparent;
  border-image:repeating-linear-gradient(90deg,#e3ad55 0 15px,#ffe9bc 15px 30px) 5}
.mh .sp-ph h2{font:700 25px/1 Georgia,serif;color:var(--cream)}
.mh .sp-pb{padding:0;background:#fcf2df;overflow:hidden;height:min(678px,79vh)}
.mh-root{height:100%;display:grid;grid-template-columns:39% 61%;min-height:0}
.mh-root :is(button,input,select){min-width:0;font:600 13px/1.35 system-ui;background:#fffaf0;border-radius:7px;padding:9px 12px;
  color:var(--ink);border:1px solid var(--edge);margin:3px 4px 3px 0}
.mh-root button:hover{background:#f7d8a5}
#ui-root .mh-root .mh-go,#ui-root .mh-root .mh-tabs button[aria-pressed=true]{color:var(--cream);background:var(--pine);border-color:transparent}
#ui-root .mh-root .mh-go:hover{background:#286c5d}
.mh-root button:disabled{opacity:.55;cursor:default}
.mh-root :is(input,button,select):focus-visible{outline:3px solid #cd622a;outline-offset:-2px}
.mh-root small{display:block;color:#675149;font:500 12px/1.4 system-ui;margin-top:3px}
.mh-board,.mh-page{min-width:0;overflow:auto;overscroll-behavior:contain;scrollbar-width:thin;scrollbar-color:#ae8a67 transparent}
.mh-board{background:#ede0c2;padding:12px 16px;border-right:1px solid var(--edge)}
.mh-sub b{font:700 19px/1.3 Georgia,serif}
.mh-plan{margin-top:8px;padding:6px;display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:4px;
 background:repeating-linear-gradient(0deg,#e0c798 0 18px,#dabd8a 18px 19px);border:2px solid #ae8152;border-bottom:0;border-radius:9px 9px 0 0}
.mh-root .mh-pin{padding:2px;background:#fff7e3aa;position:relative;margin:0;text-align:center;border:1px solid #cbab73;display:grid;justify-items:center}
.mh-pin canvas{width:100%;max-width:46px;image-rendering:pixelated}
.mh-arcade{display:grid;align-items:center;grid-template-columns:64px 1fr 64px;text-align:center;gap:6px}
.mh-arcade canvas{max-width:35px}
.mh-arcade .mh-pin b{font-size:10px}
.mh-pin b{font:700 11px/1.35 var(--mono)}
.mh-root .mh-pin.vacant{border:1px dashed var(--pine);background:#dce9d4}
.mh-root .mh-pin.mh-own{background:#ffe481}
.mh-root .mh-pin[aria-pressed=true]{background:#ffd895;outline:3px solid var(--merlot);z-index:1}
.mh-board .mh-entrance{background:#7d512e;color:var(--cream);margin:0 0 12px;text-align:center;border-radius:0 0 9px 9px;padding:4px;letter-spacing:.12em;text-transform:uppercase;font-size:10px}
.mh-choices{display:grid;grid-template-columns:1fr 1fr;gap:4px;margin:8px 0}
.mh-choices button{margin:0;font-size:12px;padding:5px}
.mh-page header{display:flex;align-items:center;gap:15px;padding:16px 22px;background:#fff9ee;border-bottom:1px solid var(--edge)}
.mh-page header h3{font:700 27px/1.15 Georgia,serif;margin:3px 0;color:var(--merlot);overflow-wrap:anywhere}
.mh-page header small:first-child{font-size:11px;letter-spacing:.12em;font-weight:700}
.mh-preview canvas{display:block;width:100px;image-rendering:pixelated}
.mh-money{margin-left:auto;font:700 18px var(--mono);color:var(--pine)}
.mh-content{padding:19px 23px 24px;overflow-wrap:anywhere}
.mh-content p{margin:9px 0}
.mh-tabs{display:flex;flex-wrap:wrap;padding:7px 16px;border-bottom:1px solid var(--edge)}
.mh-root .mh-tabs button{padding:8px;font-size:12px}
.mh-fields,.mh-ledger{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;margin:14px 0}
.mh-input{display:grid;gap:1px;min-width:0;font-weight:650;font-size:12px}
.mh-input input,.mh-input select{margin:0;height:38px;width:100%;box-sizing:border-box}
.mh-input input[type=color]{cursor:pointer;padding:3px}
.mh-catalogue,.mh-batch,.mh-item,.mh-ask:has(p){border-radius:10px;background:#fffaf0;border:1px solid var(--edge);padding:12px 14px;margin:12px 0}
.mh-catalogue>div,.mh-item{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-top:7px}
.mh-inline{display:flex;flex-wrap:wrap;align-items:end;gap:5px;margin:10px 0}
.mh-inline .mh-input{width:120px}
.mh-inline button{margin:0}
.mh-root .mh-cost{min-width:90px;max-width:41%;text-align:right}
.mh-item button{flex:none}
.mh-ledger{grid-template-columns:repeat(3,minmax(0,1fr))}
.mh-ledger div{background:#fff7e8;padding:11px;border:1px solid var(--edge);border-radius:9px}
.mh-ledger b{font-size:17px;color:var(--pine)}
.mh-msg,.mh-error:not(:empty){padding:10px 18px;background:#fee2ae;color:#692825}
.mh-root .mh-back{display:none}
.mh-seal,.mh-visitors{display:flex;align-items:center;gap:9px;margin:10px 0}
.mh-seal canvas{flex:none;border:2px solid #cca265;border-radius:5px}
.mh-seal b,.mh-print b{font:700 18px/1.3 Georgia,serif;color:var(--merlot)}
.mh-visitors{flex-wrap:wrap}
.mh-fold{margin:10px 0}
.mh-fold summary{cursor:pointer;color:var(--pine);font-weight:700;padding:6px 0}
.mh-entry{padding:7px 0;border-top:1px solid var(--edge)}
.mh-note,.mh-print{background:#fffaf0;margin:12px 0;padding:10px 14px;border-left:4px solid var(--pine)}
.mh-note blockquote{font:italic 19px/1.4 Georgia,serif;margin:4px 0}
.mh-print{border:1px solid var(--edge);border-top:4px double var(--merlot)}
.mh-root .mh-flag{font-weight:800;letter-spacing:.09em;text-transform:uppercase;color:var(--merlot);font-size:10px;margin:0 0 4px}
.mh-root .mh-choice{display:block;text-align:left;width:100%;margin:8px 0;padding:11px 13px}
.mh-choice:has(.mh-flag){border-color:var(--pine);background:#ecf3df}
.mh-choice small{font-weight:500}
.mh-item>div{min-width:0}
.mh-fold button,.mh-ask button,.mh-item button{white-space:normal;overflow-wrap:anywhere;max-width:100%}
.mh-item button{max-width:45%}
@media(max-width:810px){
 .mh-root{display:block}
 .mh-board,.mh-page{height:100%;padding:10px}
 .mh-root .mh-page,.mh-focus .mh-board{display:none}
 .mh-focus .mh-page,.mh-root .mh-back{display:block}
 .mh-preview canvas{width:66px}
 .mh-page header{gap:9px;padding:7px}
 .mh-page header h3{font-size:20px}
 .mh-money{font-size:13px}
 .mh-content,.mh-tabs{padding:8px}
 .mh-root button,.mh-root input,.mh-root select{font-size:12px;padding:8px}
 .mh-ledger,.mh-fields{gap:8px}
 .mh-tabs button{margin:1px 2px}
 .mh-item,.mh-batch{padding:9px}
 .mh-choices button{font-size:11px}
}
`;
