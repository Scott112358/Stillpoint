// The Merrowby Ledger: newsprint styles (injected once by ledger.js). Ink on paper, Fraunces mastheads, Inter body,
// JetBrains Mono figures; rust for bad news, sage for good, gold for adverts; frost when the world is stopped.
export const LEDGER_CSS = `
.sp-panel.ldg{--lp:#f3ede2;--li:#14181f;--lm:rgba(20,24,31,.62);--lh:rgba(20,24,31,.16);--lr:#b4492d;--ls:#4f6b45;--lsea:#2a6470;--lg:#c99a45;
  width:min(1180px,96vw);height:min(92vh,960px);max-height:none;color:var(--li);border-radius:3px;border:1px solid rgba(20,24,31,.4);backdrop-filter:none;-webkit-backdrop-filter:none;
  background:repeating-linear-gradient(97deg,rgba(120,96,60,.025) 0 1px,transparent 1px 5px),repeating-linear-gradient(3deg,rgba(120,96,60,.02) 0 1px,transparent 1px 7px),radial-gradient(ellipse at 28% 0%,#f9f5ec,#efe6d5 72%,#e8dcc6);
  box-shadow:0 30px 80px rgba(0,0,0,.55),0 2px 0 rgba(255,255,255,.4) inset,0 0 0 6px rgba(243,237,226,.06)}
.sp-panel.ldg>.sp-ph{display:none}
.sp-panel.ldg>.sp-pb{padding:0;display:flex;flex-direction:column;overflow:hidden;flex:1;min-height:0}
.ldg *{box-sizing:border-box}
.ldg-top{padding:12px 26px 0;flex:none}
.ldg-strip{display:flex;align-items:center;gap:14px;font:600 9.5px var(--sans);letter-spacing:.22em;color:var(--lm);text-transform:uppercase;padding-bottom:6px;border-bottom:1px solid var(--lh)}
.ldg-strip .sp{flex:1}
#ui-root .ldg-strip .x{all:unset;cursor:pointer;width:26px;height:26px;border:1px solid rgba(20,24,31,.35);border-radius:50%;text-align:center;line-height:24px;font:400 16px var(--sans);color:var(--li);letter-spacing:0}
#ui-root .ldg-strip .x:hover{background:var(--li);color:var(--lp)}
.ldg-mast{display:flex;align-items:center;justify-content:center;gap:18px;padding:6px 0 2px}
.ldg-mast h1{margin:0;font:400 clamp(30px,4.6vw,56px)/1 var(--serif);font-variation-settings:'opsz' 144,'SOFT' 30;letter-spacing:.05em;text-transform:uppercase;white-space:nowrap}
.ldg-mast h1 i{font-style:italic;font-weight:300;text-transform:none;letter-spacing:0;font-size:.62em;vertical-align:.18em;margin:0 .1em}
.ldg-mast svg{width:34px;height:34px;flex:none;stroke:var(--li);fill:none;stroke-width:1.3}
.ldg-motto{text-align:center;font:italic 300 12px var(--serif);color:var(--lm);margin:-2px 0 6px}
.ldg-nav{display:flex;align-items:stretch;border-top:3px double var(--li);border-bottom:1px solid var(--li);gap:0}
#ui-root .ldg-nav button{all:unset;cursor:pointer;padding:7px 16px 6px;font:600 10.5px var(--sans);letter-spacing:.2em;text-transform:uppercase;color:var(--lm);border-right:1px solid var(--lh)}
#ui-root .ldg-nav button:hover{color:var(--li);background:rgba(20,24,31,.04)}
#ui-root .ldg-nav button.on{color:var(--lp);background:var(--li)}
.ldg-nav .sp{flex:1}
.ldg-nav .mood{display:flex;align-items:center;gap:8px;padding:0 14px;font:italic 400 14px var(--serif);border-left:1px solid var(--lh)}
.ldg-nav .mood small{font:600 9px var(--sans);letter-spacing:.2em;font-style:normal;color:var(--lm);text-transform:uppercase}
.ldg-page{flex:1;min-height:0;overflow:auto;padding:16px 26px 20px;scrollbar-width:thin;scrollbar-color:rgba(20,24,31,.3) transparent}
.ldg-grid{display:grid;grid-template-columns:repeat(12,minmax(0,1fr));column-gap:22px;row-gap:16px}
.ldg-c{min-width:0}
.ldg-rule{border-left:1px solid var(--lh);padding-left:20px}
.ldg-k{font:700 9.5px var(--sans);letter-spacing:.24em;text-transform:uppercase;color:var(--lr);margin-bottom:4px}
.ldg-h{font:500 clamp(24px,2.9vw,38px)/1.06 var(--serif);font-variation-settings:'opsz' 144;margin:0 0 10px;letter-spacing:-.005em;text-wrap:balance}
.ldg-lede{font:400 15.5px/1.58 var(--serif);margin:0;max-width:68ch}
.ldg-lede::first-letter{font:600 46px/.86 var(--serif);float:left;margin:4px 7px 0 0}
.ldg-by{font:600 9.5px var(--sans);letter-spacing:.18em;text-transform:uppercase;color:var(--lm);margin-top:8px}
.ldg-sec{font:600 10px var(--sans);letter-spacing:.24em;text-transform:uppercase;border-top:2px solid var(--li);padding-top:5px;margin:0 0 8px;display:flex;align-items:baseline;gap:8px}
.ldg-sec span{font:italic 400 12px var(--serif);letter-spacing:0;text-transform:none;color:var(--lm)}
.ldg-big{font:500 44px/1 var(--mono);letter-spacing:-.02em}
.ldg-big small{font:500 13px var(--mono);margin-left:6px}
.up{color:var(--lr)}.dn{color:var(--ls)}.gd{color:var(--ls)}.bd{color:var(--lr)}
.ldg-idx{border:1px solid var(--li);padding:10px 12px 8px;background:rgba(255,255,255,.22)}
.ldg-idx p{margin:6px 0 0;font:400 12px/1.4 var(--sans);color:var(--lm)}
.ldg-stats{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));border-top:1px solid var(--li);border-bottom:1px solid var(--li)}
.ldg-stat{padding:9px 12px 8px;border-left:1px solid var(--lh)}
.ldg-stat:first-child{border-left:0;padding-left:0}
.ldg-stat b{display:block;font:500 24px/1.1 var(--mono);letter-spacing:-.01em}
.ldg-stat label{font:600 9px var(--sans);letter-spacing:.2em;text-transform:uppercase;color:var(--lm)}
.ldg-stat em{display:block;font:400 11.5px/1.3 var(--sans);font-style:normal;color:var(--lm);margin-top:2px}
.ldg-chart{width:100%;height:150px;display:block}
.ldg-chart.tall{height:190px}
.ldg-chart.short{height:110px}
.ldg-note{font:400 11.5px/1.45 var(--sans);color:var(--lm);margin:4px 0 0}
.ldg-board{width:100%;border-collapse:collapse;font:400 12px var(--sans)}
.ldg-board td,.ldg-board th{padding:4px 4px;border-bottom:1px solid var(--lh);text-align:left;vertical-align:baseline}
.ldg-board th{font:600 8.5px var(--sans);letter-spacing:.18em;text-transform:uppercase;color:var(--lm)}
.ldg-board td.n{font:500 11.5px var(--mono);text-align:right;white-space:nowrap}
.ldg-wire{list-style:none;margin:0;padding:0}
.ldg-wire li{display:grid;grid-template-columns:66px 1fr;gap:8px;padding:5px 0;border-bottom:1px dotted rgba(20,24,31,.25);font:400 12.5px/1.35 var(--serif)}
.ldg-wire li small{font:500 10px var(--mono);color:var(--lm);padding-top:2px}
.ldg-wire li.bad{color:#5a2418}.ldg-wire li.good{color:#2d4428}.ldg-wire li.player{color:#6b4a14}
.ldg-cards{display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:0;border-top:2px solid var(--li)}
.ldg-card{padding:12px 14px 12px;border-right:1px solid var(--lh);border-bottom:1px solid var(--lh);cursor:pointer;transition:background .2s;position:relative;min-width:0}
.ldg-card:hover{background:rgba(20,24,31,.035)}
.ldg-card h3{margin:0;font:500 18px/1.15 var(--serif);font-variation-settings:'opsz' 72;padding-right:16px}
.ldg-card .own{font:400 11px/1.3 var(--sans);color:var(--lm);margin:2px 0 6px}
.ldg-card .dot{position:absolute;right:14px;top:16px;width:8px;height:8px;border-radius:50%;background:var(--ls);box-shadow:0 0 0 2px rgba(79,107,69,.2)}
.ldg-card .dot.shut{background:transparent;border:1.5px solid var(--lm);box-shadow:none}
.ldg-card .fig{display:flex;align-items:baseline;gap:8px;font:500 19px var(--mono)}
.ldg-card .fig small{font:400 10.5px var(--sans);color:var(--lm)}
.ldg-card canvas.sk{width:100%;height:34px;display:block;margin:4px 0 6px}
.ldg-best{list-style:none;margin:0 0 6px;padding:0;font:400 11.5px var(--sans)}
.ldg-best li{display:grid;grid-template-columns:1fr auto;gap:6px;padding:1px 0;position:relative}
.ldg-best li{padding:1px 4px}.ldg-best li i{position:absolute;left:0;top:1px;bottom:1px;background:var(--li);opacity:.075;border-radius:0 2px 2px 0}
.ldg-best li b{font:500 10.5px var(--mono)}
.ldg-chip{display:inline-block;font:600 8.5px var(--sans);letter-spacing:.14em;text-transform:uppercase;padding:2px 6px 1px;border:1px solid currentColor;border-radius:2px;margin:0 4px 4px 0}
.ldg-chip.out{color:var(--lr)}.ldg-chip.low{color:#8a5a14}.ldg-chip.ai{color:var(--lsea)}.ldg-chip.rules{color:var(--lm)}.ldg-chip.eng{color:var(--ls)}
.ldg-q{font:italic 400 13px/1.4 var(--serif);margin:6px 0 2px;padding-left:10px;border-left:2px solid var(--li)}
.ldg-q small{display:block;font:600 9px var(--sans);font-style:normal;letter-spacing:.14em;text-transform:uppercase;color:var(--lm);margin-top:2px}
.ldg-ad{margin-top:8px;border:1.5px dashed rgba(20,24,31,.55);padding:7px 9px 6px;background:rgba(233,201,143,.28);text-align:center}
.ldg-ad b{display:block;font:700 14px/1.15 var(--serif);letter-spacing:.01em}
.ldg-ad small{font:600 8.5px var(--sans);letter-spacing:.16em;text-transform:uppercase;color:var(--lm)}
#ui-root .ldg-back{all:unset;cursor:pointer;font:600 10px var(--sans);letter-spacing:.2em;text-transform:uppercase;color:var(--lm);margin-bottom:8px;display:inline-block}
#ui-root .ldg-back:hover{color:var(--li)}
.ldg-meter{display:inline-block;width:52px;height:5px;background:var(--lh);vertical-align:middle;position:relative;margin-left:4px}
.ldg-meter i{position:absolute;left:0;top:0;bottom:0;background:var(--li)}
.ldg-meter.low i{background:var(--lr)}
.ldg-hero{font:400 clamp(40px,5vw,64px)/1 var(--serif);font-variation-settings:'opsz' 144;letter-spacing:-.01em}
.ldg-say{font:400 14px/1.5 var(--serif);margin:0 0 8px}
.ldg-say b{font-weight:600}
.ldg-empty{font:italic 400 13px/1.5 var(--serif);color:var(--lm);padding:6px 0}
.ldg-tape{flex:none;height:30px;border-top:3px double var(--li);background:var(--li);color:var(--lp);overflow:hidden;position:relative;display:flex;align-items:center}
.ldg-tape .lab{flex:none;z-index:2;background:var(--lr);color:#fff;font:700 9.5px var(--sans);letter-spacing:.24em;padding:0 12px;height:100%;display:flex;align-items:center;text-transform:uppercase}
.ldg-tape .run{display:flex;white-space:nowrap;animation:ldg-run var(--dur,60s) linear infinite;will-change:transform}
.ldg-tape .run span{font:400 13px var(--serif);padding:0 18px;opacity:.92}
.ldg-tape .run span small{font:500 10px var(--mono);opacity:.6;margin-right:7px}
.ldg-tape .run span.bad b{color:#f2ab83}.ldg-tape .run span.good b{color:#b3c6ac}.ldg-tape .run span.player b{color:var(--gold)}
.ldg-tape .run span b{font-weight:600;margin-right:7px}
@keyframes ldg-run{to{transform:translateX(-50%)}}
.ldg-tip{position:fixed;z-index:60;pointer-events:none;background:var(--li,#14181f);color:#f3ede2;font:400 11.5px/1.35 var(--sans);padding:6px 9px;border-radius:3px;box-shadow:0 6px 18px rgba(0,0,0,.3);opacity:0;transition:opacity .12s;max-width:260px}
.ldg-tip.on{opacity:1}
.ldg-tip b{font-family:var(--mono);font-weight:600}
.ldg-stamp{position:absolute;right:30px;top:44px;z-index:5;transform:rotate(-7deg);border:3px double #3e6f9e;color:#3e6f9e;padding:6px 14px 5px;font:700 13px var(--sans);letter-spacing:.24em;text-transform:uppercase;opacity:0;pointer-events:none;transition:opacity .6s;mix-blend-mode:multiply;text-align:center}
.ldg-stamp small{display:block;font:italic 400 12px var(--serif);letter-spacing:0;text-transform:none}
.ldg.frozen .ldg-stamp{opacity:.85}
.ldg::after{content:'';position:absolute;inset:0;pointer-events:none;background:radial-gradient(ellipse at 50% 40%,rgba(207,227,255,0),rgba(170,200,240,.28));box-shadow:inset 0 0 60px rgba(160,195,240,.45);opacity:0;transition:opacity .8s}
.ldg.frozen::after{opacity:1}
.ldg.frozen .ldg-tape .run{animation-play-state:paused}
.ldg.frozen .ldg-tape{background:#24344a}
.ldg-live{display:inline-block;width:6px;height:6px;border-radius:50%;background:var(--lr);margin-right:6px;vertical-align:1px;animation:ldg-blink 1.6s ease-in-out infinite}
.ldg.frozen .ldg-live{animation:none;background:#3e6f9e}
@keyframes ldg-blink{50%{opacity:.25}}
.ldg-legend{display:flex;gap:14px;font:400 11px var(--sans);color:var(--lm);margin:2px 0 4px}
.ldg-legend i{display:inline-block;width:14px;height:8px;margin-right:5px;vertical-align:0}
@media (max-width:860px){.ldg-grid>.ldg-c{grid-column:1/-1!important}.ldg-rule{border-left:0;padding-left:0}.ldg-stats{grid-template-columns:repeat(2,minmax(0,1fr))}.ldg-stat:nth-child(3){border-left:0;padding-left:0}}
@media (max-width:760px){.ldg-top,.ldg-page{padding-left:14px;padding-right:14px}#ui-root .ldg-nav button{padding:7px 9px 6px;letter-spacing:.12em}.ldg-nav .mood{display:none}.ldg-lede{columns:1}}
@media (max-height:700px){.ldg-mast h1{font-size:30px}.ldg-mast svg{width:26px;height:26px}.ldg-mast{padding:3px 0 3px}.ldg-motto{display:none}.ldg-top{padding-top:8px}.ldg-strip{padding-bottom:3px}.ldg-page{padding-top:12px}.ldg-h{font-size:26px}.ldg-hero{font-size:44px}}
/* phone: Money app */
.ph-money{padding:8px 14px 14px;overflow:auto;height:100%;color:#f3ede2}
.ph-money .pm-h{font:600 9px var(--sans);letter-spacing:.24em;text-transform:uppercase;opacity:.6;margin:12px 0 4px}
.ph-money .pm-big{display:flex;align-items:baseline;gap:8px;font:500 32px/1 var(--mono)}
.ph-money .pm-big small{font:500 12px var(--mono)}
.ph-money canvas{width:100%;height:46px;display:block;margin:6px 0 2px}
.ph-money .pm-row{display:grid;grid-template-columns:1fr auto;padding:6px 0;border-bottom:1px solid rgba(255,255,255,.08);font:400 12.5px var(--sans)}
.ph-money .pm-row b{font:500 12.5px var(--mono)}
.ph-money .pm-w{font:400 12px/1.35 var(--serif);padding:6px 0;border-bottom:1px solid rgba(255,255,255,.08)}
.ph-money .pm-w small{font:500 9.5px var(--mono);opacity:.55;margin-right:6px}
@media (max-width:520px){
  .ldg-mast h1{font-size:6.4vw;letter-spacing:.025em}
  .ldg-mast svg{display:none}
  #ui-root .ldg-nav button{padding:7px 5px 6px;font-size:clamp(9px,2.55vw,11px);letter-spacing:.04em}
  .ldg-motto{font-size:clamp(10px,2.9vw,12px)}
}
.ph-money .pm-open{width:100%;margin-top:12px;padding:10px;border-radius:10px;border:1px solid rgba(233,201,143,.5);background:rgba(233,201,143,.14);color:#e9c98f;font:600 12px var(--sans);letter-spacing:.06em;cursor:pointer}
.ph-money .pm-paper{background:#f3ede2;color:#14181f;border-radius:10px;padding:10px 12px;margin-top:6px}
.ph-money .pm-paper .k{font:700 8.5px var(--sans);letter-spacing:.22em;color:#b4492d;text-transform:uppercase}
.ph-money .pm-paper h4{margin:3px 0 0;font:500 16px/1.15 var(--serif)}
`;
