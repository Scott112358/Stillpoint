// Frozen-mind styles: a drifting silver-blue glass card with warm gold highlights, in keeping with the pause look.
export const THOUGHT_CSS = `
.th-quick{position:fixed;left:50%;bottom:92px;transform:translateX(-50%) translateY(8px);width:min(560px,92vw);padding:16px 22px 14px;z-index:7;opacity:0;pointer-events:none;transition:opacity .5s ease,transform .6s ease;
  color:#eaf2ff;background:linear-gradient(180deg,rgba(40,52,70,.62),rgba(20,26,36,.72));border:1px solid rgba(207,227,255,.28);border-radius:14px;backdrop-filter:blur(10px) saturate(.8);-webkit-backdrop-filter:blur(10px) saturate(.8);
  box-shadow:0 12px 50px rgba(0,0,0,.4),0 0 40px rgba(207,227,255,.1),inset 0 1px 0 rgba(255,255,255,.12);text-align:center}
.th-quick.on{opacity:1;transform:translateX(-50%) translateY(0);pointer-events:auto}
.th-quick small{display:block;font:600 9.5px var(--sans);letter-spacing:.3em;text-transform:uppercase;color:rgba(207,227,255,.72);margin-bottom:6px}
.th-quick q{display:block;quotes:none;font:italic 300 20px/1.4 var(--serif);font-variation-settings:'opsz' 72,'SOFT' 100;text-wrap:balance}
.th-quick button{all:unset;cursor:pointer;margin-top:10px;display:inline-block;font:600 10px var(--sans);letter-spacing:.24em;text-transform:uppercase;color:#e9c98f;border:1px solid rgba(233,201,143,.4);border-radius:99px;padding:5px 14px}
.th-quick button:hover,.th-quick button:focus-visible{background:rgba(233,201,143,.16);outline:none}
.th-deep{position:fixed;inset:0;z-index:9;display:none;align-items:center;justify-content:center;background:radial-gradient(ellipse at 50% 38%,rgba(120,150,190,.28),rgba(8,12,20,.88) 72%);backdrop-filter:blur(5px) saturate(.7);-webkit-backdrop-filter:blur(5px) saturate(.7)}
.th-deep.on{display:flex;animation:thin .6s ease both}
@keyframes thin{from{opacity:0;transform:scale(1.02)}to{opacity:1;transform:none}}
.th-deep:before{content:'';position:absolute;inset:0;pointer-events:none;background-image:radial-gradient(circle,rgba(207,227,255,.55) 0 1px,transparent 2px),radial-gradient(circle,rgba(233,201,143,.5) 0 1px,transparent 2px);background-size:140px 170px,230px 190px;background-position:0 0,60px 80px;opacity:.28;animation:thmotes 40s linear infinite}
@keyframes thmotes{to{background-position:0 -340px,60px -300px}}
.th-card{--tf:#cfe3ff;--tg:#e9c98f;position:relative;width:min(900px,94vw);max-height:90vh;overflow:auto;padding:30px 36px 26px;color:#eaf2ff;border-radius:16px;
  background:linear-gradient(170deg,rgba(38,50,70,.82),rgba(14,19,28,.9));border:1px solid rgba(207,227,255,.3);box-shadow:0 30px 90px rgba(0,0,0,.55),0 0 60px rgba(207,227,255,.1),inset 0 1px 0 rgba(255,255,255,.14);animation:thfloat 7s ease-in-out infinite alternate;scrollbar-width:thin}
@keyframes thfloat{to{transform:translateY(-4px)}}
.th-head{display:flex;align-items:baseline;gap:14px;flex-wrap:wrap}
.th-head h2{margin:0;font:400 30px/1.1 var(--serif);font-variation-settings:'opsz' 144,'SOFT' 50}
.th-head span{font:600 10.5px var(--sans);letter-spacing:.22em;text-transform:uppercase;color:var(--tf);opacity:.8}
.th-head .held{margin-left:auto;font-size:9px;border:1px solid rgba(207,227,255,.4);padding:2px 8px;border-radius:2px}
.th-quote{margin:16px 0 20px;padding:14px 0 14px 20px;border-left:2px solid var(--tg);font:italic 300 22px/1.45 var(--serif);font-variation-settings:'opsz' 72,'SOFT' 100;color:#f4f8ff;text-wrap:pretty}
.th-grid{display:grid;grid-template-columns:1fr 1fr;gap:14px 18px}
.th-sec{padding:14px 16px 12px;border:1px solid rgba(207,227,255,.16);border-radius:10px;background:rgba(207,227,255,.045);min-width:0}
.th-sec h3{margin:0 0 9px;font:600 9.5px var(--sans);letter-spacing:.3em;text-transform:uppercase;color:var(--tg)}
.th-sec ul{margin:0;padding:0;list-style:none;display:grid;gap:8px}
.th-sec li{font:400 13.5px/1.45 var(--sans);color:rgba(234,242,255,.92)}
.th-sec li .mk{display:block;margin-top:1px;font:italic 300 12px var(--serif);color:rgba(207,227,255,.55)}
.th-sec li .mk.drift{color:rgba(233,201,143,.8)}
.th-sec li .mk.false{color:#e6866a}
.th-sec li .tm{display:inline-block;min-width:42px;font:500 11px var(--mono);color:rgba(207,227,255,.6)}
.th-sec li.now{color:#fff}
.th-sec li.now .tm{color:var(--tg)}
.th-sec li b{font-weight:600;color:var(--tf);font-size:10.5px;letter-spacing:.14em;text-transform:uppercase;display:block;margin-bottom:1px}
.th-bar{position:relative;overflow:visible!important;height:4px;border-radius:2px;background:rgba(207,227,255,.18);margin-top:5px}
.th-bar u{position:absolute;top:-3px;width:2px;height:9px;background:#e6866a;text-decoration:none}
.th-pc{font:500 10px var(--mono);color:rgba(207,227,255,.55);margin-top:5px}
.th-bar i{display:block;height:100%;min-width:2px;border-radius:2px;background:#e9c98f}
.th-you .w{font:italic 300 17px/1.3 var(--serif);color:#f4f8ff;margin-bottom:6px}
.th-none{font:italic 300 13px var(--serif);color:rgba(207,227,255,.5)}
.th-foot{margin-top:16px;text-align:center;font:600 9.5px var(--sans);letter-spacing:.26em;text-transform:uppercase;color:rgba(207,227,255,.5)}
@media (max-width:700px){.th-grid{grid-template-columns:1fr}.th-card{padding:22px 18px}}
@media (prefers-reduced-motion:reduce){.th-card,.th-deep:before,.th-deep.on{animation:none}}
`;
