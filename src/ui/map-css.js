// Styles for the big map (layout rules override the older ones in css-r2.js). Injected once by map.js.
export const MAP_CSS = `
/* Chapter titles and popups can otherwise cover the current route or the stop picker. */
body:has(.sp-scrim.on .sp-maprow,.mp-scrim) :is(.sp-card,.sp-toasts,.sp-subs,.sp-clocks){visibility:hidden}

.sp-maprow .mapcol{display:flex;flex-direction:column;gap:8px;position:static}
.sp-maprow .sp-map{height:min(calc(100vh - 322px),580px);min-height:270px}
.mp-scrim .mp-box{max-height:96vh;overflow-y:auto}
.mp-body .sp-map{height:clamp(175px,100vh - 270px,560px);min-height:0}
@media (min-width:650px){
  .mp-body .sp-maprow{flex-direction:row}
  .mp-body .sp-mapside{width:clamp(180px,25vw,236px)}
  .mp-body .sp-mapside .sp-maplist{flex-flow:column nowrap;max-height:clamp(215px,100vh - 220px,600px)}
  .mp-body .sp-mapitem{flex:none}
}
@media (max-width:649px){
  .mp-body{padding:0 12px}
  .mp-body .sp-maprow{gap:6px}
  .mp-body .sp-map{height:clamp(165px,100vh - 405px,330px)}
  .mp-body .sp-mapside .sp-maplist{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));max-height:180px}
  .mp-body .sp-maplist h5{grid-column:1/-1;margin:0}
  .mp-body .sp-mapitem{gap:4px;padding:4px;font-size:11.5px}
  .mp-body .sp-mapitem .nm b{white-space:normal}
  .mp-box .mp-foot{margin-top:6px;letter-spacing:normal}
}
.sp-maptop{display:flex;gap:8px;align-items:center;flex-wrap:wrap;min-height:34px}
.sp-maptop .sp-maptools{position:static;display:flex;gap:6px;align-items:center;flex-wrap:wrap}
.sp-maptop .sp-btn{padding:6px 11px;font-size:10.5px;background:rgba(255,255,255,.06)}
.sp-maptop .sp-btn.sp-paths{color:var(--gold);min-width:94px}
#ui-root .mapcol.paths .sp-btn.sp-paths{color:#201b13;background:var(--gold)}
.mapcol.paths .sp-mapbar{display:none}
.sp-maptop .sp-btn:focus-visible{outline:2px solid var(--gold);outline-offset:2px}
.sp-maptop .sp-maptools .wp{background:rgba(233,201,143,.1);padding:6px 10px;max-width:190px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.sp-maptop .sp-mapcode{position:static;margin-left:auto;display:flex;gap:6px;align-items:center}
.sp-maptop .sp-mapcode:empty{display:none}
.sp-maptop .sp-mapcode .code{background:rgba(207,227,255,.08);padding:4px 10px}
.sp-maptop .sp-mapcode .sp-btn{background:rgba(255,255,255,.06)}
.sp-maptop .sp-mapcode .sp-btn.gold,#ui-root .sp-maptop .sp-mapcode .sp-btn.gold{background:var(--gold);color:#251c0d;border-color:transparent}
.sp-mapbar{margin-top:0;gap:4px 6px;font-size:10.5px;letter-spacing:.03em}
.sp-mapbar .lg{margin-right:0;padding:2px 7px 2px 3px;border-radius:99px;border:1px solid transparent;background:transparent;gap:5px;font:500 10.5px var(--sans);color:inherit}
.sp-mapbar button.lg{cursor:pointer;transition:all .12s}
.sp-mapbar button.lg:hover{background:rgba(255,255,255,.08)}
.sp-mapbar button.lg.off{opacity:.38;text-decoration:line-through}
.sp-mapbar button.lg.off canvas{filter:grayscale(1)}
.sp-mapbar .lg canvas{width:16px;height:16px}
.sp-mapbar .showall{margin-left:auto;padding:3px 10px;font-size:10px}
.sp-mapside{width:236px;flex:none;display:flex;flex-direction:column;gap:8px;min-height:0}
.sp-mapside .sp-maplist{width:auto;flex:1;max-height:min(calc(100vh - 360px),620px)}
.sp-mapsearch{position:relative}
.sp-mapsearch input{width:100%;box-sizing:border-box;padding:8px 28px 8px 30px;border-radius:10px;border:1px solid rgba(255,255,255,.16);background:rgba(255,255,255,.06);color:var(--paper,#f3ede2);font:500 12.5px var(--sans);outline:none}
.sp-mapsearch input:focus{border-color:var(--gold);background:rgba(233,201,143,.08)}
.sp-mapsearch input::placeholder{color:rgba(243,237,226,.66)}
.sp-mapsearch:before{content:'';position:absolute;left:11px;top:10px;width:8px;height:8px;border:1.6px solid rgba(243,237,226,.55);border-radius:50%}
.sp-mapsearch:after{content:'';position:absolute;left:19px;top:20px;width:5px;height:1.6px;background:rgba(243,237,226,.55);transform:rotate(45deg)}
.sp-mapsearch .clr{position:absolute;right:4px;top:4px;width:24px;height:24px;border-radius:50%;padding:0;line-height:1;font-size:15px;color:rgba(243,237,226,.6);background:transparent;border:0;cursor:pointer}
.sp-mapsearch .clr[hidden]{display:none}
.sp-mapitem .dot{width:8px;height:8px;border-radius:50%;flex:none;margin-left:auto;background:rgba(243,237,226,.2)}
.sp-mapitem .dot.open{background:var(--mp-open,#8fd19e)}
.sp-mapitem .dot.closed{background:var(--mp-shut,#e0705f)}
.sp-mapitem .dot.maybe{background:var(--mp-maybe,#e9c98f)}
.sp-mapitem .nm{flex:1;min-width:0}
.sp-mapitem .nm b{display:block;font-weight:500;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.sp-mapitem .nm b.local-place{white-space:normal;line-height:1.23;overflow-wrap:anywhere}
.sp-mapitem .nm .local-place bdi{display:block;white-space:nowrap;text-overflow:ellipsis;overflow:hidden;color:#decda9;font-size:11px}
.sp-panel:has(.sp-maprow) .sp-ph h2{min-width:0;overflow-wrap:anywhere}
.sp-panel:has(.sp-maprow) .sp-ph .x{flex:none}
.sp-maptop .sp-mapcode,.sp-maptop .sp-mapcode .code{min-width:0;max-width:100%;overflow-wrap:anywhere}
@media(min-width:680px) and (max-width:900px){
  .sp-panel .sp-maprow{flex-direction:row;gap:10px}
  .sp-panel .sp-maprow .sp-mapside{width:clamp(190px,27vw,235px)}
  .sp-panel .sp-maprow .sp-mapside .sp-maplist{flex-flow:column nowrap;max-height:clamp(164px,100vh - 254px,500px)}
  .sp-panel .sp-mapitem{flex:none}
  .sp-panel .sp-maprow .sp-map{min-height:160px;height:clamp(160px,100vh - 320px,480px)}
  .sp-panel:has(.sp-maprow) .sp-ph{padding:10px 14px}
  .sp-panel:has(.sp-maprow) .sp-pb{padding:10px 14px}
}
@media(max-width:679px){
  .sp-panel:has(.sp-maprow) .sp-ph{padding:12px 14px;gap:8px}
  .sp-panel:has(.sp-maprow) .sp-ph h2{font-size:20px;line-height:1.17}
  .sp-panel:has(.sp-maprow) .sp-pb{padding:10px 12px}
  .sp-panel .sp-maprow .sp-mapside .sp-maplist{flex-flow:column nowrap;flex:auto;max-height:176px}
  .sp-panel .sp-mapitem{flex:none}
  .sp-panel .sp-maprow .sp-map{min-height:154px;height:clamp(154px,28vh,276px)}
  .sp-panel .sp-maprow{gap:9px}
  .sp-panel .sp-mapbar{max-height:68px;overflow-y:auto}
  .sp-panel .sp-maptop .sp-btn{padding:7px 9px}
}
.sp-mapitem .nm small.st{display:none}
.sp-mapitem:hover .nm small.st,.sp-mapitem.hot .nm small.st{display:block}
.sp-mapitem.person .pi{width:22px;height:22px;border-radius:50%;flex:none;display:grid;place-items:center;font:700 11px var(--sans);color:#251c0d;background:var(--gold)}
.sp-mapitem.nowhere{opacity:.5;cursor:default}
.sp-maplist .none{padding:10px 4px;font:400 12px var(--sans);color:rgba(243,237,226,.5)}
.sp-maprow .sp-hint{margin-top:-2px}
.sp-panel .sp-maprow .mapcol.paths .sp-map{height:clamp(172px,100vh - 232px,680px)}
.mapcol.paths:has(.sp-mapcode:not(:empty)) .wp{display:none}
@media(max-width:679px), (max-height:600px){
  #ui-root:has(.sp-panel .sp-maprow) .sp-heldchip{top:2px;white-space:nowrap;width:max-content;max-width:96vw;padding:3px 9px}
  .sp-panel .sp-mapcode .code{overflow-wrap:normal;white-space:normal}
  .sp-panel .sp-mapcode .code small{overflow-wrap:anywhere}
}
.sp-panel .sp-maprow .mapcol.paths:has(.sp-mapcode:not(:empty)) .sp-map{height:clamp(165px,100vh - 320px,580px)}
@media(max-width:679px){
  .sp-panel .sp-maprow .mapcol.paths .sp-map{height:clamp(150px,100vh - 390px,360px)}
  .sp-panel .sp-maprow .mapcol.paths:has(.sp-mapcode:not(:empty)) .sp-map{height:clamp(150px,100vh - 448px,310px)}
}
@media(max-width:800px){
  .sp-panel .sp-maptools{gap:4px}
  .sp-panel .sp-maptools .sp-btn{padding:7px 8px}
}
@media (max-width:900px){.sp-mapside{width:auto}.sp-mapside .sp-maplist{max-height:170px}}
`;
