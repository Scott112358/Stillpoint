// The Merrowby Diary panel: cream and gold on dark glass, Fraunces titles, Inter body. Injected once by diary.js.
export const DIARY_CSS = `
.dy-scrim{position:fixed;inset:0;z-index:9;display:none;align-items:center;justify-content:center;background:radial-gradient(ellipse at 50% 40%,rgba(10,14,20,.55),rgba(6,8,12,.86));backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px)}
.dy-scrim.on{display:flex;animation:dyin .35s ease both}
@keyframes dyin{from{opacity:0}to{opacity:1}}
.dy{--dc:#f3ede2;--dg:#e9c98f;--dm:rgba(243,237,226,.58);--dl:rgba(233,201,143,.2);--df:#cfe3ff;--dr:#c2593b;--dsg:#8fa58a;--dsea:#6aa7b4;
  width:min(1080px,96vw);height:min(86vh,780px);display:grid;grid-template-columns:268px 1fr;color:var(--dc);border:1px solid var(--dl);border-radius:6px;overflow:hidden;position:relative;
  background:linear-gradient(160deg,rgba(24,29,38,.96),rgba(14,17,23,.97) 70%);box-shadow:0 30px 90px rgba(0,0,0,.6),0 0 0 6px rgba(233,201,143,.05),inset 0 1px 0 rgba(255,255,255,.06);font-family:var(--sans)}
.dy *{box-sizing:border-box}
.dy.frozen{box-shadow:0 30px 90px rgba(0,0,0,.6),0 0 0 6px rgba(207,227,255,.08),inset 0 0 120px rgba(207,227,255,.05)}
.dy-side{display:flex;flex-direction:column;border-right:1px solid var(--dl);background:rgba(8,10,14,.35);min-height:0}
.dy-mast{padding:20px 20px 14px;border-bottom:1px solid var(--dl)}
.dy-mast small{display:block;font:600 9.5px var(--sans);letter-spacing:.3em;color:var(--dg);text-transform:uppercase}
.dy-mast h2{margin:4px 0 0;font:400 25px/1.1 var(--serif);font-variation-settings:'opsz' 144,'SOFT' 40;letter-spacing:.01em}
.dy-mast h2 i{font-weight:300;color:var(--dg)}
.dy-days{overflow:auto;flex:1;padding:8px 8px 14px;scrollbar-width:thin;scrollbar-color:rgba(233,201,143,.3) transparent}
.dy-day{all:unset;box-sizing:border-box;display:grid;grid-template-columns:44px 1fr;gap:10px;width:100%;padding:10px 10px 10px 8px;border-radius:4px;cursor:pointer;align-items:start;border:1px solid transparent}
.dy-day:hover{background:rgba(233,201,143,.07)}
.dy-day:focus-visible{outline:2px solid var(--dg);outline-offset:-2px}
.dy-day.on{background:rgba(233,201,143,.12);border-color:var(--dl)}
.dy-day b{font:300 34px/1 var(--serif);text-align:center;color:var(--dg);font-variant-numeric:lining-nums}
.dy-day b small{display:block;font:600 8.5px var(--sans);letter-spacing:.18em;color:var(--dm);margin-top:3px;text-transform:uppercase}
.dy-day span{font:400 13.5px/1.35 var(--serif);color:var(--dc);display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}
.dy-day em{display:flex;align-items:center;gap:5px;font:500 10px var(--sans);letter-spacing:.12em;color:var(--dm);margin-bottom:3px;font-style:normal;text-transform:uppercase}
.dy-day em svg{width:13px;height:13px}
.dy-live{display:inline-block;width:7px;height:7px;border-radius:50%;background:var(--dg);box-shadow:0 0 0 0 rgba(233,201,143,.6);animation:dylive 2s infinite}
@keyframes dylive{70%{box-shadow:0 0 0 7px rgba(233,201,143,0)}100%{box-shadow:0 0 0 0 rgba(233,201,143,0)}}
.dy-main{display:flex;flex-direction:column;min-height:0;min-width:0;position:relative}
.dy-x{all:unset;position:absolute;top:14px;right:16px;width:28px;height:28px;border:1px solid var(--dl);border-radius:50%;text-align:center;line-height:26px;font:400 17px var(--sans);cursor:pointer;color:var(--dc);z-index:2}
.dy-x:hover{background:var(--dg);color:#14181f}
.dy-scroll{overflow:auto;padding:28px 44px 30px;flex:1;scrollbar-width:thin;scrollbar-color:rgba(233,201,143,.3) transparent}
.dy-date{display:flex;flex-wrap:wrap;gap:10px 14px;align-items:center;font:600 10.5px var(--sans);letter-spacing:.24em;text-transform:uppercase;color:var(--dg)}
.dy-date .wx{display:inline-flex;align-items:center;gap:6px;color:var(--df)}
.dy-date .wx svg{width:16px;height:16px}
.dy-date .held{color:var(--df);border:1px solid rgba(207,227,255,.4);padding:2px 7px;border-radius:2px;letter-spacing:.2em;font-size:9px}
.dy-head{margin:10px 40px 0 0;font:400 clamp(26px,3.6vw,40px)/1.12 var(--serif);font-variation-settings:'opsz' 144,'SOFT' 30;letter-spacing:-.005em;text-wrap:balance}
.dy-rule{height:1px;margin:18px 0 6px;background:linear-gradient(90deg,var(--dg),rgba(233,201,143,0) 85%)}
.dy-p{display:grid;grid-template-columns:34px 1fr;gap:6px 16px;padding:14px 0;border-bottom:1px solid rgba(233,201,143,.08)}
.dy-p:last-child{border-bottom:0}
.dy-ico{width:32px;height:32px;border:1px solid var(--dl);border-radius:50%;display:grid;place-items:center;color:var(--dg);background:rgba(233,201,143,.06);margin-top:2px}
.dy-ico svg,.dy-fact .dy-ico svg{width:17px;height:17px;fill:none;stroke:currentColor;stroke-width:1.5;stroke-linecap:round;stroke-linejoin:round}
.dy-ico.fire,.dy-ico.emergency,.dy-ico.closed{color:#e6866a;border-color:rgba(230,134,106,.35)}
.dy-ico.health{color:#e6a0a0}
.dy-ico.weather{color:var(--df);border-color:rgba(207,227,255,.3)}
.dy-ico.stranger{color:var(--df);border-color:rgba(207,227,255,.3);background:rgba(207,227,255,.06)}
.dy-ico.town,.dy-ico.rumour{color:#b9c9a6}
.dy-p p{margin:0;font:400 15.5px/1.66 var(--sans);color:rgba(243,237,226,.93);max-width:62ch;text-wrap:pretty}
.dy-rule+.dy-p p::first-letter{font:400 3.1em/.85 var(--serif);float:left;margin:.08em .1em 0 0;color:var(--dg)}
.dy-chips{display:flex;flex-wrap:wrap;gap:6px;margin-top:9px}
.dy-chip{all:unset;box-sizing:border-box;cursor:pointer;display:inline-flex;align-items:center;gap:6px;padding:3px 10px 3px 8px;border:1px solid var(--dl);border-radius:99px;font:500 11.5px var(--sans);color:var(--dc);letter-spacing:.02em}
.dy-chip svg{width:12px;height:12px;fill:none;stroke:var(--dg);stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
.dy-chip:hover{background:rgba(233,201,143,.14);border-color:var(--dg)}
.dy-chip:focus-visible{outline:2px solid var(--dg);outline-offset:1px}
.dy-chip.dim{opacity:.55}
.dy-foot{margin-top:18px;border-top:1px solid var(--dl);padding-top:12px;font:400 12px/1.5 var(--sans);color:var(--dm)}
.dy-foot summary{cursor:pointer;list-style:none;font:600 10px var(--sans);letter-spacing:.22em;text-transform:uppercase;color:var(--dg)}
.dy-foot summary::-webkit-details-marker{display:none}
.dy-foot summary:before{content:'+ '}
.dy-foot[open] summary:before{content:'\\2212 '}
.dy-fact{display:grid;grid-template-columns:30px 44px 1fr;gap:8px;align-items:center;padding:7px 0;border-bottom:1px solid rgba(233,201,143,.06)}
.dy-fact .dy-ico{width:26px;height:26px;margin:0}
.dy-fact .dy-ico svg{width:14px;height:14px}
.dy-fact time{font:500 11px var(--mono);color:var(--dm)}
.dy-fact div{font:400 12.5px/1.45 var(--sans);color:rgba(243,237,226,.85)}
.dy-fact div .dy-chips{margin-top:5px}
.dy-note{margin:10px 0 0;font:italic 300 12.5px var(--serif);color:var(--dm)}
.dy-empty{padding:60px 20px;text-align:center;font:italic 300 18px var(--serif);color:var(--dm)}
.dy-nav{position:absolute;bottom:12px;right:20px;display:flex;gap:8px;z-index:2}
.dy-nav button{all:unset;cursor:pointer;width:30px;height:30px;border:1px solid var(--dl);border-radius:50%;text-align:center;line-height:28px;background:rgba(14,17,23,.85);color:var(--dc)}
.dy-nav button:hover{background:var(--dg);color:#14181f}
.dy-nav button[disabled]{opacity:.3;pointer-events:none}
@media (max-width:760px){.dy{grid-template-columns:1fr;grid-template-rows:auto 1fr}.dy-side{max-height:150px}.dy-days{display:flex;overflow-x:auto}.dy-day{min-width:200px}.dy-scroll{padding:20px 20px 40px}}
@media (prefers-reduced-motion:reduce){.dy-scrim.on,.dy-live{animation:none}}
`;
