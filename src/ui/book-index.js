// The subject index and the alphabetic desk copy lead to the same catalogue.
const topics=['Farming','Baking','Sci-fi','Maths','Science','Economy','Starting a business','Community events','Elections','Writing','School','Deliveries','Family'];
export const indexStyles=`
.br-top>div:first-child{min-width:0}
body:has(.br-scrim.on .br-read) .sp-toasts.low{visibility:hidden}
.br-top .br-x{color:inherit}
.br-top [data-index]{color:var(--gold)}
.br-list{grid-template-columns:repeat(auto-fill,minmax(min(280px,100%),1fr))}
.br-list.br-directory{display:flex;flex-direction:column;gap:7px}
.br-directory .br-card{display:grid;grid-template-columns:auto 1fr auto;gap:4px 10px;align-items:baseline;padding:10px 13px 11px 16px}
.br-directory .br-card h4,.br-directory .br-card .meta{margin:0}
.br-directory .br-card p{order:4;grid-column:1/-1;display:block;margin:0;font-size:13px;line-height:1.4;color:#e3ded4}
.br-directory .br-card .by{font-size:12px}
.br-directory .br-card .meta{white-space:nowrap}
@media(min-width:601px){
 .br-directory .br-card .new~.meta{padding-right:48px}
 .br-directory .br-card .new+h4{padding-right:0}
}
@media(max-width:1000px){
 .br-directory .br-card{grid-template-columns:1fr auto}
 .br-directory .br-card .by{grid-area:2/1/3/-1}
 .br-directory .br-card .meta{font-size:10px;white-space:normal;text-align:right}
}
@media(max-width:600px){
 .br-directory .br-card{display:flex;flex-direction:column;gap:3px}
 .br-directory .br-card .meta{order:5;text-align:left}
}
.br-find{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin:5px 0 10px}
.br-find input,.br-find select{box-sizing:border-box;min-width:0;border:1px solid #e9c98f45;border-radius:8px;padding:11px 13px;font:15px/1.25 var(--sans);background:#161e22;color:#fff7eb}
.br-find input{flex:2 1 230px}
.br-find select{flex:1 1 135px;max-width:100%}
.br-find input::placeholder{color:#cfc9bf}
.br-find input:focus-visible,.br-find select:focus-visible{outline:2px solid var(--gold)}
.br-find button,.br-top button{flex:none}
.br-topics{display:flex;gap:6px;flex-wrap:wrap}
.br-topics button{border:1px solid var(--glass-b);color:#f5e7cc;background:#ffffff08;border-radius:20px;padding:6px 11px;font:500 12px var(--sans)}
.br-topics button:hover,.br-topics button[aria-pressed=true]{border-color:#dfb874;background:#e9c98f1e;color:#ffdfac}
.br-results{font:600 10px var(--sans);letter-spacing:.16em;color:var(--gold);text-transform:uppercase;margin:18px 0 11px}
.br-paper .br-ref{width:100%;display:block;text-align:left;padding:10px 0;background:transparent;border:0;border-top:1px solid #926a4238;font:15px/1.4 var(--serif);color:#392418}
.br-ref strong,.br-ref small{display:block}
.br-ref strong{font:600 18px/1.24 var(--serif);color:#844329}
.br-ref small{font:12px/1.4 var(--sans);margin:3px 0}
.br-ref:disabled{opacity:.72}
.br-ref:hover strong{text-decoration:underline}
.br-paper .br-see{font:700 10px var(--sans);letter-spacing:.16em;text-transform:uppercase;color:#774328;margin:10px 0}
.br-top button,.br-paper .br-ref,.br-topics button{cursor:pointer}
.br-more{display:block;margin:16px auto}
@media(max-width:760px){
 .br-box{grid-template-columns:minmax(0,1fr);grid-template-rows:minmax(0,1fr);height:min(760px,94dvh)}
 .br-top{gap:6px;padding:11px 12px}
 .br-top small,.br-top .br-frozen{display:none}
 .br-top h3{font-size:17px;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
 .br-body{padding:3px 12px 12px}
 .br-find input{flex:1 0 100%;font-size:16px}
 .br-nav{gap:6px}.br-nav .sp-btn,.br-top .sp-btn,.br-find .sp-btn{font-size:12px;padding:8px 9px}
 .br-paper{box-sizing:border-box;padding:20px}.br-paper .txt{font-size:17px;line-height:1.45}
 .br-paper.cover{justify-content:safe center}.br-paper.cover h1{font-size:25px}
 .br-hint{display:none}
}
`;

export function subjects(body,lib,S,select){
  const form=document.createElement('div');
  form.className='br-find';
  form.innerHTML='<input type="search" placeholder="Search by title, author or subject" aria-label="Search the catalogue" maxlength="100"><select aria-label="Section"></select><button class="sp-btn" data-az>Open A to Z</button>';
  const input=form.firstChild,section=input.nextElementSibling;
  section.add(new Option('All shelves',''));
  for(const c of lib.categories)section.add(new Option(c.name,c.id));
  section.add(new Option('Local editions','local-editions'));
  section.add(new Option('New arrivals','new'));
  section.add(new Option('Most borrowed','popular'));
  input.value=S.query;section.value=S.cat||'';
  const chips=document.createElement('div');chips.className='br-topics';
  const status=document.createElement('div');status.className='br-results';status.setAttribute('role','status');
  const results=document.createElement('div');
  body.replaceChildren(form,chips,status,results);
  const run=()=>{
    S.query=input.value;S.cat=section.value||null;
    for(const b of chips.children)b.setAttribute('aria-pressed',String(b.textContent===S.query));
    select(results,status);
  };
  for(const topic of topics){
    const b=document.createElement('button');b.textContent=topic;chips.append(b);
    b.onclick=()=>{input.value=S.query===topic?'':topic;section.value='';run();};
  }
  input.oninput=section.onchange=run;
  run();
}

export function readingLinks(paper,lib,book,page,open){
  const ids=book.links?.[page];
  if(!ids&&page!==book.pages.length-1)return;
  const rows=ids?ids.map(id=>lib.get(id)).filter(Boolean):lib.related(book.id);
  if(!rows.length)return;
  const container=paper.querySelector('.txt');
  if(ids)container.replaceChildren();
  const heading=document.createElement('div');heading.className='br-see';
  heading.textContent=ids?'Alphabetical index  ·  '+rows[0].title[0]+' to '+rows.at(-1).title[0]:'Read on';
  container.append(heading);
  for(const b of rows){
    const button=document.createElement('button');
    button.className='br-ref';button.disabled=!lib.loans.canRead('player',b.id);
    const name=document.createElement('strong'),by=document.createElement('small');
    name.textContent=b.title+'  ›';
    const due=b.due??lib.loans.due(b.id);
    by.textContent=b.author+' · '+lib.catName(b.category)+(due?' · Due day '+due:button.disabled?' · At the library':'');
    button.append(name,by,document.createTextNode(lib.overview(b.id)));
    button.onclick=e=>{e.stopPropagation();open(b.id);};
    container.append(button);
  }
}
