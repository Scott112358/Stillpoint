export const OVERSIGHT_CSS=`
.sp-observer.ob-economy :is(.ob-portrait,.ob-pick,.ob-job){display:none}
.sp-observer.ob-economy nav{margin-top:8px}
@media(max-width:680px) and (min-height:511px){.sp-observer.ob-economy aside{max-height:72%}}
.sp-oversight{--ec-edge:#e9d6a72c;--ec-green:#b7e6d0;--ec-muted:#c3d2cf;color:#fff3de;font:400 14px/1.42 var(--sans);font-variant-numeric:tabular-nums;overflow-wrap:anywhere;text-align:left}
.pg .sp-oversight{font-size:12px}
.ec-top,.ec-line,.ec-trend,.ec-actions{display:flex;align-items:baseline;gap:6px;justify-content:space-between}
.ec-top time{font:500 .88em var(--mono);color:var(--ec-muted)}
#ui-root .sp-oversight button{font:600 1em var(--sans);border:0;padding:7px 0;background:none;color:var(--ec-green)}
.ec-title{font:500 1.65em/1.15 var(--serif);margin:4px 0 6px}
.ec-note{margin:4px 0;color:var(--ec-muted)}
.ec-warning{color:#ffd5aa;border-left:2px solid #e3a569;padding-left:8px;margin:6px 0}
.ec-kicker{font-size:.86em;letter-spacing:.12em;text-transform:uppercase;color:var(--gold);font-weight:650;margin:14px 0 5px}
.ec-proposal{margin:10px 0;padding:10px 12px;background:#1521269c;border:1px solid #edcc8c61;border-radius:10px}
.ec-proposal .ec-kicker{margin-top:0}
.ec-line{margin:4px 0}
.ec-line b{text-align:right;max-width:55%;flex-shrink:0;font-weight:550}
.ec-actions{margin-top:10px}
.ec-course{padding:5px 0;border-bottom:1px solid var(--ec-edge)}
.ec-course progress,.sp-oversight [data-part=homes] progress{display:block;width:100%;height:8px;accent-color:var(--ec-green)}
.ec-growth{padding:4px 9px;border-radius:7px;background:#a7ddbf14}
.sp-oversight [hidden]{display:none!important}
#ui-root .sp-oversight .ec-actions button{flex:1;padding:9px 3px;border:1px solid #b7e6d08a;border-radius:6px;background:#549f871a}
#ui-root .sp-oversight :is(button,summary):hover{color:#ffe2a6}
#ui-root .sp-oversight :is(button,summary):focus-visible{outline:2px solid var(--gold);outline-offset:-2px}
.sp-oversight [role=status]{color:var(--ec-green)}
.sj select{color:#fff3de;background:#203638;border:1px solid var(--ec-edge);width:100%;padding:9px;border-radius:6px;font:500 1.2em var(--serif)}
.sj-tabs{display:flex;gap:4px;border-bottom:1px solid var(--ec-edge);margin:10px 0}
#ui-root .sj .sj-tabs button{flex:1;padding:9px 0;text-align:center;color:var(--ec-muted);font-size:.92em}
#ui-root .sj .sj-tabs [aria-pressed=true]{color:var(--gold);border-bottom:2px solid currentColor}
.sj-heading{font-size:1.13em;font-family:var(--serif)}
#ui-root .sj .sj-card,#ui-root .sj .sj-entry{margin:12px 0;padding:11px 13px;background:#bcd7c609;border-radius:4px}
.sj-card{border-left:3px solid var(--swatch)}
.sj-card .ec-note{font-size:.92em}
.sj-meta{font-size:.82em;font-weight:600;color:var(--swatch,var(--gold));letter-spacing:.045em;margin-bottom:5px}
#ui-root .sj .sj-body button{display:block;padding:2px 0 5px;font-size:1.08em;color:var(--ec-green)}
.ec-stats{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));margin:12px 0 6px;gap:6px}
.ec-stat{background:#bcd7c610;border-radius:8px;padding:8px 9px;color:var(--ec-muted);font-size:.95em}
.ec-stat strong{display:block;font:500 1.35em var(--serif);font-variant-numeric:tabular-nums;color:#fff0d0;margin-top:2px}
.ec-trend{align-items:center;color:var(--ec-green);margin-top:5px}
.ec-trend svg{width:53%;height:18px;flex-shrink:1;min-width:24px}
.ec-trend polyline{fill:none;stroke:currentColor;stroke-width:1.6;vector-effect:non-scaling-stroke}
.ec-trend span{text-align:right;font-size:.94em;white-space:nowrap}
.pg .ec-trend{flex-wrap:wrap;gap:2px}
.pg .ec-trend svg{flex:1 1 24px}
.pg .ec-trend span{margin-left:auto}
.sp-oversight details{border-top:1px solid var(--ec-edge);padding:2px 0}
.sp-oversight [data-property]{font-size:12px;padding:4px 10px;margin:1px 0 9px}
.sp-oversight [data-part=orders]{margin-bottom:12px}
.sp-oversight summary{padding:8px 2px;color:var(--ec-green);font-weight:550;cursor:pointer}
.sp-oversight [data-part=areas] summary b{float:right;font-family:var(--mono)}
.sp-oversight .ec-area-description{display:block;font-size:.93em;color:var(--ec-muted);font-weight:400;padding-top:3px}
.sp-oversight [data-part=areas] .ec-trend svg{height:32px}
.sp-oversight summary b{color:#fff1d8;font-weight:550}
.sp-oversight summary .ec-note{font-weight:400;margin-bottom:0}
`;
