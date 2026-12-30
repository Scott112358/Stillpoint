export const EXCHANGE_CSS = `
.vx{flex:1;min-height:0;margin:0 0 22px;padding:0 13px 12px;overflow-y:auto;overscroll-behavior:contain;scrollbar-width:thin;scrollbar-color:#ffffff38 transparent;font:400 12px/1.48 var(--sans);overflow-wrap:anywhere}
.vx p{margin:6px 0 10px}
.vx h4{margin:13px 0 5px;font:500 21px/1.12 var(--serif)}
.vx h5,.vx .eyebrow{margin:15px 0 5px;color:var(--gold);font:600 10px/1.35 var(--sans);text-transform:uppercase;letter-spacing:.11em}
.vx small{display:block;font:500 11px/1.4 var(--sans);color:#c0cdd4}
.vx .strip{display:flex;justify-content:space-between;align-items:center;gap:4px;padding:9px 1px 8px;font:500 11px var(--mono);color:#d2e5df}
.vx .strip b{color:var(--gold)}
.vx button{cursor:pointer;border:0;background:transparent;padding:0;font:600 12px/1.4 var(--sans);text-align:left}
.vx button:focus-visible{outline:2px solid var(--gold);outline-offset:-2px}
.vx .tabs{display:flex;gap:3px;padding:3px;background:#0b101869;border-radius:12px;margin-bottom:10px}
.vx .tabs button{flex:1 0 auto;text-align:center;font-size:11px;padding:7px 6px;border-radius:9px}
.vx button[aria-pressed=true]{background:#346d75;box-shadow:inset 0 1px #ffffff2e}
.vx .row{display:flex;align-items:center;width:100%;gap:9px;padding:10px 2px;border-bottom:1px solid #ffffff1b}
.vx .row .txt{flex:1;min-width:0}
.vx .row b{font-weight:600;display:block}
.vx .amt{font:600 11.5px/1.4 var(--mono);text-align:right;color:#ffe1a9}
.vx .amt small{font-size:10px}
.vx .icon{display:grid;place-items:center;flex:none;width:34px;height:34px;border-radius:10px;color:#fff1dd;background:linear-gradient(155deg,#488991,#26555e)}
.vx .icon.book{background:linear-gradient(155deg,#c57252,#8b402c)}
.vx .icon.paper{background:linear-gradient(155deg,#8192ac,#455269)}
.vx .icon.art{background:linear-gradient(155deg,#aa7392,#784761)}
.vx .icon svg{width:21px;fill:none;stroke:currentColor;stroke-width:1.65;stroke-linecap:round;stroke-linejoin:round}
.vx .print{border-radius:10px;overflow:hidden}
.vx .print svg{display:block;width:100%}
.vx .banner svg{margin:-5% 0 -20%}
.vx .panel{border-radius:12px;background:#ffffff0d;padding:12px;margin:10px 0}
.vx .panel h4,.vx .panel h5,.vx .panel p:first-child{margin-top:0}
.vx .panel p:last-child{margin-bottom:0}
.vx .news{display:block;width:100%;border-left:2px solid #8ec1bd;padding-left:9px;margin:9px 0;font-weight:400}
.vx .notice{background:#284c48;color:#d7fff2;padding:10px;border-radius:9px;margin:4px 0}
.vx .error{background:#663833;color:#ffe0d2}
.vx .cta{display:block;width:100%;text-align:center;padding:10px 6px;border-radius:11px;margin:8px 0;background:#ffffff12}
#ui-root .vx button.primary{background:var(--gold);color:#27221b}
.vx .pair{display:flex;align-items:center;gap:6px;justify-content:space-between;margin:8px 0}
.vx .pair button{margin:0;flex:1}
.vx .pair small{white-space:nowrap}
.vx .reading{font:400 15px/1.56 var(--serif);padding:14px;border-radius:9px;background:var(--paper);color:#222b32;white-space:pre-wrap}
.vx .reading h4{margin:0 0 10px;padding-bottom:8px;border-bottom:3px double #473f36}
.vx .weather{display:grid;grid-template-columns:1fr 2fr;gap:7px;align-items:center}
.vx meter{width:100%}
.vx details{margin:10px 0}
.vx summary{font-weight:600;cursor:pointer}
.vx details p{font-weight:400}
.vx button:disabled{opacity:.38;cursor:default}
.vx button:hover:not(:disabled){background-color:#ffffff1c;filter:brightness(1.09)}
#ui-root .vx button.primary:hover{background:#ffe0ab}
`;
