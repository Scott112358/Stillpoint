// Styles for the phone's Plans and People apps, quick replies, place autocomplete, location share and the typing
// line (ui/phone-*.js). Same dark glass as phones/phonecss.js; Inter for UI, Fraunces for names, JetBrains Mono for times.
export const PHONE_CSS2 = `
.ph-apps{display:grid;grid-template-columns:repeat(4,58px);justify-content:space-between;row-gap:10px;margin-top:12px;padding:0 6px}
.ph-apps .ph-app,.ph-dock .ph-app{width:58px;white-space:nowrap}
.ph-face{overflow:hidden;color:#14181f;font:600 14px var(--sans)}
.ph-face svg{width:84%;height:84%;margin-top:16%;image-rendering:pixelated}
.ph-row .ph-face{flex:none}
.ph-tyl{font-style:italic;color:var(--gold)}
.ph-typingrow{display:flex;align-items:center;gap:8px;align-self:flex-start}
.ph-typingrow small{font:italic 400 11px var(--serif);color:rgba(243,237,226,.6)}
.ph-typingrow .ph-b{align-self:auto}
/* quick replies + autocomplete, just above the box */
.ph-qr{display:flex;gap:6px;padding:6px 10px 2px;overflow-x:auto;scrollbar-width:none}
.ph-qr::-webkit-scrollbar{display:none}
.ph-qr.hide{display:none}
.ph-qr button{flex:none;background:rgba(233,201,143,.12);border:1px solid rgba(233,201,143,.38);color:var(--paper);border-radius:14px;padding:5px 10px;font:500 11.5px var(--sans);white-space:nowrap}
.ph-qr button:hover{background:rgba(233,201,143,.26)}
.ph-ac{display:none;gap:5px;align-items:center;padding:6px 10px 0;flex-wrap:wrap}
.ph-ac.on{display:flex}
.ph-ac button{background:rgba(63,127,140,.28);border:1px solid rgba(120,180,190,.4);color:#e6f2f2;border-radius:12px;padding:4px 9px;font:500 11.5px var(--sans)}
.ph-ac button.first{border-color:rgba(233,201,143,.7)}
.ph-ac small{font:600 8.5px var(--sans);letter-spacing:.12em;text-transform:uppercase;opacity:.45;margin-left:2px}
.ph-loc{width:34px;height:34px;flex:none;border-radius:50%;border:1px solid rgba(243,237,226,.18);background:rgba(243,237,226,.08);display:grid;place-items:center;padding:0;font-size:15px;line-height:1}
.ph-loc:hover{background:rgba(233,201,143,.2);border-color:rgba(233,201,143,.5)}
.ph-loc:disabled{opacity:.35}
.ph-inp button.ph-loc{background:rgba(243,237,226,.08)}
/* Plans */
.ph-plans{padding:8px 10px 28px;display:flex;flex-direction:column;gap:9px}
.pl-card{border-radius:18px;padding:10px 11px 9px;background:rgba(243,237,226,.07);border:1px solid rgba(243,237,226,.09)}
.pl-card.wait{border-color:rgba(233,201,143,.55);background:rgba(233,201,143,.1)}
.pl-card.go{border-color:rgba(120,180,190,.4)}
.pl-top{display:flex;gap:9px;align-items:center}
.pl-top .tx{flex:1;min-width:0}.pl-top b{display:block;font:600 13px var(--sans)}
.pl-top span{display:block;font:400 11.5px var(--sans);color:rgba(243,237,226,.7);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.pl-top em{font:500 10px var(--mono);font-style:normal;color:var(--gold)}
.pl-top .pl-st{display:block;white-space:normal;overflow:visible;flex:none;font:600 9.5px var(--sans);letter-spacing:.06em;text-transform:uppercase;padding:3px 7px;border-radius:9px;background:rgba(243,237,226,.1);color:rgba(243,237,226,.8);max-width:92px;text-align:center;line-height:1.25}
.pl-st.go{background:rgba(63,127,140,.4);color:#dff1f1}.pl-st.wait{background:rgba(233,201,143,.85);color:#14181f}.pl-st.met{background:rgba(143,165,138,.5);color:#f3ede2}.pl-st.soon{background:rgba(194,89,59,.35);color:#ffd9cb}
.pl-when{margin:7px 0 0 43px;font:400 11.5px var(--sans);color:rgba(243,237,226,.65)}
.pl-when b{font:600 11.5px var(--mono);color:var(--paper)}
.pl-note{margin:4px 0 0 43px;font:italic 400 11px var(--serif);color:var(--frost)}
.pl-btns{display:flex;gap:5px;margin-top:9px}
.pl-btns button{flex:1;min-width:0;padding:6px 0;border-radius:11px;border:1px solid rgba(243,237,226,.13);background:rgba(243,237,226,.08);color:var(--paper);font:500 11px var(--sans)}
.pl-btns button:hover{background:rgba(243,237,226,.18)}
.pl-btns button[data-pa=cancel]{color:#f2b3a3}.pl-btns button.sure{background:rgba(194,89,59,.55);color:#fff;border-color:rgba(194,89,59,.8)}
.pl-btns button[data-pa=late]{color:var(--gold)}
.pl-h{font:600 9.5px var(--sans);letter-spacing:.16em;text-transform:uppercase;opacity:.5;margin:8px 4px 0}
.pl-past{display:flex;gap:8px;align-items:baseline;padding:6px 6px;border-bottom:1px solid rgba(243,237,226,.06);font:400 11.5px var(--sans)}
.pl-past b{font-weight:600}.pl-past span{flex:1;min-width:0;color:rgba(243,237,226,.55);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.pl-past em{font-style:normal;font-weight:600;font-size:10.5px;color:rgba(243,237,226,.7)}
.pl-past.ok em{color:#b7d0ad}.pl-past.bad em{color:#f2a98f}
/* People */
.ph-search{padding:8px 12px 6px}
.ph-search input{width:100%;box-sizing:border-box;height:32px;border-radius:16px;border:1px solid rgba(243,237,226,.16);background:rgba(243,237,226,.08);color:var(--paper);font:400 12.5px var(--sans);padding:0 13px;outline:none}
.ph-search input:focus{border-color:rgba(233,201,143,.6)}.ph-search input::placeholder{color:rgba(243,237,226,.42)}
.ph-person{flex:1;overflow-y:auto;padding:12px 16px 28px}
.ph-people,.ph-view>.ph-list{padding-bottom:26px}
.ph-hint{bottom:0;padding:14px 0 6px;background:linear-gradient(180deg,rgba(16,21,28,0),rgba(16,21,28,.92) 55%);z-index:3;pointer-events:none}
.pp-head{display:flex;gap:13px;align-items:center;margin-bottom:12px}
.pp-head h4{margin:0;font:500 20px/1.15 var(--serif)}.pp-head small{font:500 11px var(--sans);color:rgba(243,237,226,.6)}
.pp-sec{padding:8px 0;border-top:1px solid rgba(243,237,226,.07)}
.pp-sec label{display:block;font:600 9px var(--sans);letter-spacing:.16em;text-transform:uppercase;opacity:.5;margin-bottom:3px}
.pp-sec p{margin:0;font:500 13px/1.4 var(--sans)}.pp-sec p i{font-weight:400;color:rgba(243,237,226,.6)}
.pp-sec small{display:block;font:400 11px var(--sans);color:rgba(243,237,226,.6);margin-top:2px}
.pp-q{font:italic 400 13px/1.4 var(--serif)!important}
.pp-rel{display:flex;align-items:center;gap:10px}.pp-rel b{font:600 12.5px var(--sans);flex:none}
.pp-bar{flex:1;height:6px;border-radius:3px;background:rgba(243,237,226,.12);overflow:hidden}.pp-bar i{display:block;height:100%;border-radius:3px}
.pp-btns{display:flex;gap:6px;margin-top:12px;flex-wrap:wrap}
.pp-btns button{flex:1;min-width:70px;padding:8px 0;border-radius:13px;border:1px solid rgba(243,237,226,.14);background:rgba(243,237,226,.09);color:var(--paper);font:500 12px var(--sans)}
.pp-btns button:hover:not(:disabled){background:rgba(243,237,226,.18)}.pp-btns button:disabled{opacity:.35}
.pp-btns button[data-th]{background:linear-gradient(160deg,#3f7f8c,#2f6672);border-color:transparent}
.ph-allpeople{display:flex;align-items:center;gap:8px;margin:8px 12px 2px;padding:8px 12px;border-radius:12px;background:rgba(243,237,226,.07);font:500 12px var(--sans);cursor:pointer}
.ph-allpeople span{flex:1}.ph-allpeople b{color:var(--gold);font-weight:600}
.ph-note-town{border-color:rgba(107,127,176,.45);background:rgba(107,127,176,.14)}
.ph-note-town small{color:#c9d4f2;opacity:.85}
.ph-view>.pg{position:absolute;inset:0}
.pq-card{padding:10px 11px 9px;border-radius:18px;background:rgba(243,237,226,.07);border:1px solid rgba(243,237,226,.09)}
.pq-card.on{border-color:#ffc93c;background:rgba(255,201,60,.1)}
.pq-top{display:flex;gap:8px;align-items:flex-start}
.pq-card .qi{flex:none;width:16px;text-align:center;font-size:15px;line-height:19px;color:#c2593b}
.pq-card.on .qi{color:#ffc93c}
.pq-card .tx{min-width:0;flex:1}
.pq-card b{display:block;font:400 15px/1.25 var(--serif)}
.pq-card .tx span{display:block;margin-top:1px;font:600 9.5px/1.35 var(--sans);letter-spacing:.07em;text-transform:uppercase;color:rgba(243,237,226,.5)}
.pq-card.on .tx span{color:#ffc93c}
.pq-card p{margin:6px 0 0;font:400 12px/1.35 var(--sans);color:rgba(243,237,226,.78)}
.pq-card em{display:block;margin-top:3px;font:italic 400 11px/1.3 var(--sans);color:rgba(243,237,226,.45)}
.pq-card .pl-btns button:disabled{color:#ffc93c;background:none;border-color:rgba(255,201,60,.4)}
`;
