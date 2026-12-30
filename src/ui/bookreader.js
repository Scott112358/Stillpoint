import { villageText } from '../core/village-name.js';
import { archiveAtDesk } from './book-archive.js';
// Book reader: browse Merrowby Library by category, read any book page by page, read the library noticeboard.
// ui.openBookReader({ category?, view?: 'notices' | 'loans' | 'write', bookId? }) -> Promise (resolves on close). Holds the game clock
// like the other menus (time.hold), works while time is paused. Keys: arrows / A D / PageUp PageDown / Space turn
// pages, Backspace goes back to the shelf, Esc closes. Mouse: click the page edges or the arrows.
import { indexStyles, subjects, readingLinks } from './book-index.js';
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

const CSS = `
.br-scrim{position:absolute;inset:0;z-index:47;display:flex;align-items:center;justify-content:center;background:radial-gradient(ellipse at center,rgba(8,10,14,.45),rgba(8,10,14,.8));opacity:0;pointer-events:none;transition:opacity .3s}
.br-scrim.on{opacity:1;pointer-events:auto}
.br-box{position:relative;width:min(1020px,95vw);height:min(670px,90vh);display:grid;grid-template-columns:236px 1fr;overflow:hidden;transform:translateY(10px) scale(.985);transition:transform .35s cubic-bezier(.2,.8,.2,1)}
.br-scrim.on .br-box{transform:none}
.br-box.frozen{border-color:rgba(207,227,255,.4);box-shadow:0 12px 44px rgba(0,0,0,.35),0 0 0 1px rgba(207,227,255,.08),inset 0 0 60px rgba(207,227,255,.05)}
.br-rail{display:flex;flex-direction:column;border-right:1px solid var(--glass-b);background:rgba(8,10,14,.28);min-height:0}
.br-rail h2{margin:0;padding:20px 20px 4px;font:italic 500 22px/1.1 var(--serif);letter-spacing:.01em;font-variation-settings:'opsz' 72}
.br-rail .sub{padding:0 20px 14px;font:600 10px var(--sans);letter-spacing:.2em;color:rgba(243,237,226,.55);text-transform:uppercase}
.br-cats{flex:1;overflow:auto;padding:0 8px 12px;min-height:0}
.br-cat{display:flex;align-items:center;gap:10px;width:100%;padding:8px 12px;border:0;border-radius:9px;background:transparent;text-align:left;font:500 13px var(--sans);color:rgba(243,237,226,.82);transition:background .15s}
.br-cat:hover{background:rgba(255,255,255,.07)}
.br-cat.on{background:rgba(233,201,143,.16);color:#fff}
.br-cat i{width:9px;height:9px;border-radius:50%;flex:none;box-shadow:0 0 0 2px rgba(0,0,0,.25)}
.br-cat b{margin-left:auto;font:500 11px var(--mono);opacity:.55}
.br-cat.sep{margin-top:8px;border-top:1px solid var(--glass-b);border-radius:0 0 9px 9px;padding-top:12px}
.br-main{position:relative;display:flex;flex-direction:column;min-width:0;min-height:0}
.br-top{display:flex;align-items:center;gap:12px;padding:16px 20px 10px}
.br-top h3{margin:0;font:500 20px/1.2 var(--serif);font-variation-settings:'opsz' 48}
.br-top small{font:600 10px var(--sans);letter-spacing:.2em;color:rgba(243,237,226,.5);text-transform:uppercase}
.br-top .sp{flex:1}
.br-x{width:32px;height:32px;border-radius:50%;border:1px solid var(--glass-b);background:rgba(255,255,255,.06);font-size:17px;line-height:1}
.br-x:hover{background:rgba(255,255,255,.15)}
.br-body{flex:1;min-height:0;overflow:auto;padding:4px 20px 16px}
.br-list{display:grid;grid-template-columns:repeat(auto-fill,minmax(285px,1fr));gap:12px}
.br-card{position:relative;text-align:left;padding:14px 14px 12px 18px;border-radius:12px;border:1px solid var(--glass-b);background:rgba(255,255,255,.045);transition:transform .18s,background .18s,border-color .18s}
.br-card:hover{transform:translateY(-2px);background:rgba(255,255,255,.09);border-color:rgba(233,201,143,.5)}
.br-card::before{content:'';position:absolute;left:0;top:10px;bottom:10px;width:4px;border-radius:0 3px 3px 0;background:var(--c,#e9c98f)}
.br-card h4{margin:0 0 2px;font:500 17px/1.25 var(--serif);color:#fff}
.br-card .by{font:500 12px var(--sans);color:var(--gold)}
.br-card p{margin:8px 0 6px;font:400 12.5px/1.5 var(--sans);color:rgba(243,237,226,.72);display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}
.br-card .meta{font:500 10.5px var(--mono);letter-spacing:.04em;color:rgba(243,237,226,.48)}
.br-card .new+h4{padding-right:36px}
.br-card .new{position:absolute;right:10px;top:10px;font:700 9px var(--sans);letter-spacing:.16em;color:#251c0d;background:var(--gold);padding:2px 6px;border-radius:5px}
.br-empty{padding:60px 20px;text-align:center;font:italic 400 17px/1.6 var(--serif);color:rgba(243,237,226,.6)}
.br-note{padding:12px 14px;margin-bottom:10px;border-radius:11px;background:rgba(255,255,255,.05);border:1px solid var(--glass-b);font:400 13.5px/1.55 var(--sans)}
.br-note.archived{border-color:rgba(194,89,59,.55)}.br-note.published{border-color:rgba(143,165,138,.6)}
.br-note small{display:block;margin-bottom:3px;font:600 10px var(--sans);letter-spacing:.18em;color:rgba(243,237,226,.5);text-transform:uppercase}
.br-actions{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin:10px 0}
.br-top .sp-btn,.br-actions .sp-btn{padding:8px 12px;white-space:nowrap}
.br-top .br-x{flex:none}
.br-top h3,.br-card,.br-note,.br-paper{overflow-wrap:anywhere}
.br-card:disabled{opacity:.58;cursor:default}
.br-form :is(input,textarea,select){display:block;margin:6px 0 12px;width:100%;font:15px/1.45 var(--serif);padding:8px;background:#f3ede2;color:#251c0d;border:0;border-radius:6px}
.br-form textarea{min-height:150px;resize:vertical}
.br-read{display:flex;flex-direction:column;align-items:center;height:100%}
.br-paper{position:relative;width:min(640px,100%);flex:1;min-height:0;overflow:auto;padding:30px 46px 22px;border-radius:6px;color:#2a2118;background:linear-gradient(100deg,rgba(0,0,0,.07),transparent 6%,transparent 94%,rgba(0,0,0,.06)),#f3ede2;box-shadow:0 14px 40px rgba(0,0,0,.4);display:flex;flex-direction:column;animation:brTurn .35s ease both}
.br-paper.back{animation-name:brTurnBack}
@keyframes brTurn{from{opacity:0;transform:translateX(16px)}to{opacity:1;transform:none}}
@keyframes brTurnBack{from{opacity:0;transform:translateX(-16px)}to{opacity:1;transform:none}}
.br-paper .txt{flex:1;font:400 18px/1.68 var(--serif);font-variation-settings:'opsz' 18;hyphens:auto}
.br-paper .txt p{margin:0 0 .85em}
.br-paper .txt p:first-child::first-letter{font-size:2.5em;line-height:.9;float:left;padding:4px 8px 0 0;color:#8a3f2a;font-weight:500}
.br-paper.cover{justify-content:center;text-align:center}
.br-paper.cover h1{margin:0 0 10px;font:500 32px/1.15 var(--serif);font-variation-settings:'opsz' 96}
.br-paper.cover .by{font:italic 500 18px var(--serif);color:#6b4a32}
.br-paper.cover .cat{margin:22px auto 14px;font:700 10px var(--sans);letter-spacing:.26em;color:#8a3f2a;text-transform:uppercase}
.br-paper.cover p{max-width:420px;margin:0 auto;font:400 16px/1.6 var(--serif);color:#4a3b2c}
.br-paper.cover .go{margin-top:26px;font:600 11px var(--sans);letter-spacing:.2em;color:#8a7a68;text-transform:uppercase}
.br-pn{margin-top:10px;text-align:center;font:500 11px var(--mono);letter-spacing:.1em;color:#8a7a68}
.br-nav{flex:none;display:flex;align-items:center;gap:14px;margin-top:12px;width:min(640px,100%)}
.br-nav .bar{flex:1;height:3px;border-radius:3px;background:rgba(255,255,255,.14);overflow:hidden}.br-nav .bar i{display:block;height:100%;background:var(--gold);transition:width .3s}
.br-nav .sp-btn{padding:8px 16px}
.br-hint{flex:none;margin-top:6px;font:500 10.5px var(--sans);letter-spacing:.12em;color:rgba(243,237,226,.4)}
.br-frozen{display:inline-block;margin-left:8px;font:600 9px var(--sans);letter-spacing:.2em;color:var(--frost);border:1px solid rgba(207,227,255,.35);border-radius:5px;padding:2px 6px}
@media(max-width:760px){.br-box{grid-template-columns:1fr}.br-rail{display:none}.br-paper{padding:22px 22px 16px}}
`;

export function createBookReader(ctx, ui, root, lib) {
  if (!root || !ui || typeof ui.pushModal !== 'function') return;
  if (!document.getElementById('sp-bookreader-css')) { const st = document.createElement('style'); st.id = 'sp-bookreader-css'; st.textContent = CSS+indexStyles; document.head.appendChild(st); }
  ui.bookReaderOpen = false; let S = null; const resume = new Map(); // bookId -> last page the player reached
  const cats = () => [...lib.categories, ...lib.virtual];
  const colorOf = (id) => lib.categories.find((c) => c.id === id)?.color || '#e9c98f';
  function list(cat,all=lib.books()) {
    if (!cat) return all.sort((a, b) => a.title.localeCompare(b.title));
    if (cat === 'new') return all.filter(b=>!b.permanent).sort((a, b) => ((b.published?.day || 0) - (a.published?.day || 0))).slice(0, 12);
    if (cat === 'popular') return all.filter((b) => b.borrowed > 0).sort((a, b) => b.borrowed - a.borrowed).slice(0, 12);
    return all.filter((b) => b.category === cat).sort((a, b) => a.title.localeCompare(b.title));
  }
  function close() {
    if (!S) return; const s = S; S = null;
    window.removeEventListener('keydown', s.onKey, true); s.el.classList.remove('on');
    ctx.time.holdBy('bookreader', false); ui.popModal('bookreader'); ui.bookReaderOpen = false; ctx.audio?.play?.('close');
    setTimeout(() => s.el.remove(), 350); s.resolve(true);
  }
  ui.closeBookReader = close;
  for (const event of ['game:start', 'game:loaded']) ctx.bus.on(event, () => resume.clear());
  ui.openBookReader = (o = {}) => {
    if (S) close();
    return new Promise((resolve) => {
      const el = document.createElement('div'); el.className = 'br-scrim';
      const frozen = !!ctx.time.paused;
      el.innerHTML = `<div class="br-box sp-glass${frozen ? ' frozen' : ''}"><div class="br-rail"><h2>${esc(villageText("Merrowby Library"))}</h2><div class="sub" data-count></div><div class="br-cats" data-cats></div></div><div class="br-main"><div class="br-top"><div><small data-kicker></small><h3 data-title></h3></div><span class="sp"></span>${frozen ? '<span class="br-frozen">TIME IS STILL</span>' : ''}<button class="sp-btn" data-index>Index</button><button class="sp-btn" data-card>My card</button><button class="br-x" data-x title="Close (Esc)">×</button></div><div class="br-body" data-body></div></div></div>`;
      root.appendChild(el);
      S = { el, resolve, query:'',trail:[],view: ['loans','write','notices'].includes(o.view) ? o.view : o.category?'shelf':'index', cat: o.category === undefined ? null : o.category, book: null, page: -1, dir: 1 };
      const q = (sel) => el.querySelector(sel);
      const body = q('[data-body]'), titleEl = q('[data-title]'), kick = q('[data-kicker]');
      const desk = lib.loans;
      function show(view) { S.view = view; S.cat = null; S.book = null; S.trail=[];S.query='';paint(); }
      q('[data-index]').onclick=()=>{if(S.book)back();else show('index');};
      q('[data-card]').onclick = () => show('loans');
      function paintRail() {
        const books=lib.books();
        q('[data-count]').textContent = books.length+' titles';
        const box = q('[data-cats]'); box.innerHTML = '';
        const add = (label, key, n, color, sep) => { const b = document.createElement('button'); b.className = `br-cat${sep ? ' sep' : ''}${S.view === 'shelf' && S.cat === key ? ' on' : ''}`; b.innerHTML = `<i style="background:${color}"></i>${esc(label)}<b>${n ?? ''}</b>`; b.addEventListener('click', () => { S.view = 'shelf'; S.cat = key; S.book = null;S.trail=[];S.query=''; ctx.audio?.play?.('click'); paint(); }); box.appendChild(b); };
        const idx=document.createElement('button');idx.className='br-cat'+(S.view==='index'?' on':'');
        idx.textContent=villageText('✧   The Merrowby Index');idx.onclick=()=>show('index');box.append(idx);
        add('All books', null, books.length, '#e9c98f');
        for (const c of cats()) add(villageText(c.name), c.id, list(c.id,books).length, c.color || '#cfe3ff', c.id === 'new');
        const nb = document.createElement('button'); nb.className = `br-cat sep${S.view === 'notices' ? ' on' : ''}`; nb.innerHTML = `<i style="background:#c2593b"></i>Noticeboard<b>${lib.notices().length}</b>`; nb.addEventListener('click', () => { S.view = 'notices'; S.book = null; ctx.audio?.play?.('click'); paint(); }); box.appendChild(nb);
      }
      function paintShelf() {
        const indexed=S.view==='index';
        kick.textContent=indexed?villageText('Merrowby Library · Subject guide'):villageText(cats().find(c=>c.id===S.cat)?.blurb)||'The whole library';
        titleEl.textContent=indexed?villageText('The Merrowby Index'):villageText(cats().find(c=>c.id===S.cat)?.name)||'All books';
        if(indexed){
          subjects(body,lib,S,(box,status)=>{
            const hits=S.query.trim()?lib.search(S.query):lib.books().filter(b=>!b.desk);
            const items=S.cat==='local-editions'?hits.filter(b=>!b.permanent):S.cat?(S.query.trim()&&lib.categories.some(c=>c.id===S.cat)?hits.filter(b=>b.category===S.cat):list(S.cat,hits)):hits;
            status.textContent=items.length+' '+(items.length===1?'title':'titles')+(S.query?' · Closest matches first':'');
            display(items,box);
          });
          body.querySelector('[data-az]').onclick=()=>openBook(lib.index);
        }else display(list(S.cat),body);
      }
      function display(items,box){
        if(!items.length){box.innerHTML='<div class="br-empty">No titles found. Try another subject or shelf.</div>';return;}
        const day=ctx.time.day;box.innerHTML='<div class="br-list"></div>';const grid=box.firstChild;
        if(S.view==='index')grid.classList.add('br-directory');
        const more=document.createElement('button');more.className='sp-btn br-more';more.textContent='Show more titles';
        let i=0;
        function batch(){
          const end=Math.min(i+24,items.length);
          for(;i<end;i++){
            const b=items[i];
          const c = document.createElement('button'); c.className = 'br-card'; c.style.setProperty('--c', colorOf(b.category));
          const isNew = b.published && day - b.published.day <= 2 && !b.seed;
          c.innerHTML = `${isNew ? '<span class="new">NEW</span>' : ''}<h4>${esc(b.title)}</h4><div class="by">${esc(b.author)}</div><p>${esc(b.blurb)}</p><div class="meta">${b.pages} page${b.pages === 1 ? '' : 's'} · ${b.reads} read${b.reads === 1 ? '' : 's'} · ${esc(lib.catName(b.category))}</div>`;
          c.disabled = !desk.canRead('player', b.id);
          if (b.due) c.querySelector('.meta').textContent = (c.disabled ? 'On loan' : 'In your bag') + ' · due day ' + b.due;
          else if (c.disabled) c.querySelector('.meta').textContent = 'Available at the library';
          c.addEventListener('click', () => openBook(b.id)); grid.appendChild(c);
          }
          if(i<items.length)box.append(more);else more.remove();
        }
        more.onclick=batch;batch();
      }
      function paintDesk() {
        const { card, valid, loan, fine, overdue, debt } = desk.status();
        const here = desk.here(), open = desk.open(), pc = desk.atComputer();
        titleEl.textContent = 'My library card'; kick.textContent = villageText('Merrowby Library · day ') + ctx.time.day;
        body.innerHTML = '';
        const note = (head, text) => {
          const div = document.createElement('div'); div.className = 'br-note';
          div.innerHTML = '<small>' + esc(head) + '</small>' + esc(text) + '<div class="br-actions"></div>';
          body.appendChild(div); return div.lastChild;
        };
        const button = (row, label, run, gold = false) => {
          const b = document.createElement('button'); b.className = 'sp-btn' + (gold ? ' gold' : ''); b.textContent = label;
          b.onclick = run; row.appendChild(b);
        };
        const account = note(card ? 'Member ' + String(card.number).padStart(4, '0') : 'Membership',
          valid ? 'Valid through day ' + (card.expires - 1) + '.' :
          (card ? 'Card expired. ' : '') + 'Join for free at the library. A card lasts 28 days.');
        if (here && open && !valid) button(account, card ? 'Renew free' : 'Join free', () => {
          if (desk.issue().ok && S.requested) { const id = S.requested; S.requested = null; openBook(id); }
          else show(o.view === 'write' && pc ? 'write' : 'loans');
        }, true);
        button(account, villageText('The Merrowby Index'), () => show('index'));
        button(account, 'Noticeboard', () => show('notices'));
        archiveAtDesk(body,lib);
        if (pc && valid && open) button(account, 'Write a book', () => show('write'), true);
        if (o.view === 'write' && !pc) note('Computer in use', 'Try another seat or move closer to a computer.');
        if (here && !open) note('Closed', 'You can still return a book. Come back during opening hours to join, borrow or use a computer.');
        if (loan) {
          const row = note(loan.caseId ? 'Reported stolen' : overdue ? 'Overdue · £' + fine.toFixed(2) : 'In your bag',
            '“' + loan.title + '” · due day ' + loan.due + (here ? '' : '. Bring this copy back to the library.'));
          button(row, loan.page < 0 ? 'Start reading' : 'Continue reading', () => openBook(loan.book), true);
          if (here) button(row, 'Return book', () => { desk.giveBack(); paint(); });
        }
        if (debt) button(note('Outstanding fine', 'Clear this balance to borrow again.'), 'Pay £' + debt.toFixed(2), () => {
          const r = desk.pay(); ui.toast?.(r.text, { secs: 4 }); paint();
        });
        note('Borrowing', 'Take one book home for seven days. Press U to read it anywhere. A late return costs 50p a day, up to £5. After seven days overdue, unreturned books may be reported as stolen.');
        note(villageText('Merrowby Press'), 'Use a free computer at the library to write and publish your own book.');
      }
      function paintWriter() {
        if (!desk.atComputer() || !desk.open() || !desk.status().valid) { S.view = 'loans'; paintDesk(); return; }
        kick.textContent = 'Public computer'; titleEl.textContent = villageText('Merrowby Press');
        body.innerHTML = '<form class="br-note br-form"><label>Title<input required maxlength="80" name="bookTitle"></label>' +
          '<label>Section<select name="section">' + lib.categories.map(c => '<option value="' + esc(c.id) + '">' + esc(c.name) + '</option>').join('') +
          '</select></label><label>One sentence for the index (optional)<input name="summary" maxlength="160" placeholder="What will a reader find in your book?"></label>' +
          '<label>Manuscript<textarea required name="pages" maxlength="12000"></textarea></label>' +
          '<div class="br-actions"><button class="sp-btn gold">Publish</button><span role="status">Your draft stays here until you publish it.</span></div></form>';
        const form = body.firstChild, state = S;
        const draft = lib.manuscript(), fields = form.elements;
        fields.bookTitle.value = draft.title || '';
        fields.pages.value = draft.text || '';
        fields.summary.value = draft.blurb || '';
        if (draft.category) fields.section.value = draft.category;
        const values = () => ({ title: fields.bookTitle.value, category: fields.section.value, blurb: fields.summary.value, text: fields.pages.value });
        form.oninput = () => lib.saveManuscript(values());
        form.onsubmit = async e => {
          e.preventDefault();
          const submit = form.querySelector('button'), msg = form.querySelector('[role=status]');
          submit.disabled = true; msg.textContent = 'Sending to the desk…';
          const r = await lib.publishAtComputer(values())
            .catch(() => ({ ok: false }));
          if (S !== state || !form.isConnected) return;
          if (r.ok || r.queued) show('notices');
          else { submit.disabled = false; msg.textContent = r.why || 'Could not publish. Please try again.'; }
        };
      }
      function paintNotices() {
        kick.textContent = 'From the library staff'; titleEl.textContent = 'Noticeboard'; const ns = lib.notices();
        body.innerHTML = ns.length ? ns.map((n) => `<div class="br-note ${esc(n.kind)}"><small>Day ${n.day} · ${esc(n.clock)}</small>${esc(n.text)}</div>`).join('') : '<div class="br-empty">The noticeboard is empty today.</div>';
      }
      function openBook(id) { const b = lib.get(id); if (!b || !desk.canRead('player', id)) { show('loans'); return; }
        const loan = desk.status().loan;
        if(S.book)S.trail.push({book:S.book,page:S.page});
        S.book = b; S.page = loan?.book === id && loan.page >= 0 ? loan.page : resume.get(id) ?? -1; S.dir = 1; ctx.audio?.play?.('click'); paint(); }
      function back(){
        const last=S.trail.pop();S.book=last?.book||null;S.page=last?.page??-1;paint();
      }
      function paintBook() {
        const b = S.book; kick.textContent = `${lib.catName(b.category)} · ${b.author}`; titleEl.textContent = b.title;
        const n = b.pages.length, cover = S.page < 0;
        let page = '';
        if (cover) page = `<div class="br-paper cover${S.dir < 0 ? ' back' : ''}"><div class="cat">${esc(lib.catName(b.category))}</div><h1>${esc(b.title)}</h1><div class="by">by ${esc(b.author)}</div><p style="margin-top:20px">${esc(b.blurb || '')}</p><div class="go">${n} page${n === 1 ? '' : 's'} · press → to begin</div></div>`;
        else {
          const r = lib.read('player', b.id, S.page); resume.set(b.id, S.page);
          const paras = String(r?.text || '').split(/\n{2,}/).map((p) => `<p>${esc(p).replace(/\n/g, '<br>')}</p>`).join('');
          page = `<div class="br-paper${S.dir < 0 ? ' back' : ''}"><div class="txt">${paras}</div><div class="br-pn">${S.page + 1} / ${n}</div></div>`;
        }
        body.innerHTML = `<div class="br-read">${page}<div class="br-nav"><button class="sp-btn" data-prev>← Back</button><div class="bar"><i style="width:${cover ? 0 : ((S.page + 1) / n) * 100}%"></i></div><button class="sp-btn gold" data-next>${S.page >= n - 1 ? 'Close book' : 'Next →'}</button></div><div class="br-hint">← → turn pages · Backspace: shelf · Esc: close</div></div>`;
        const s = desk.status();
        if (!b.desk && desk.here() && !s.loan && desk.open()) {
          const action = document.createElement('button'); action.className = 'sp-btn';
          action.textContent = !s.valid ? 'Get card' : s.fine ? 'Pay fine' : 'Borrow';
          action.onclick = () => {
            S.requested = s.valid ? null : b.id;
            if (s.valid && !s.fine && desk.borrow('player', b.id).ok && S.page >= 0)
              lib.read('player', b.id, S.page);
            show('loans');
          };
          body.querySelector('.br-nav .bar').after(action);
        }
        body.scrollTop = 0;
        const p = body.querySelector('.br-paper');
        if(!cover)readingLinks(p,lib,b,S.page,openBook);
        p.addEventListener('click', (e) => { if(e.target.closest('button'))return;const r = p.getBoundingClientRect(); turn(e.clientX < r.left + r.width / 2 ? -1 : 1); });
        body.querySelector('[data-prev]').addEventListener('click', () => turn(-1)); body.querySelector('[data-next]').addEventListener('click', () => turn(1));
      }
      function turn(d) {
        if (!S.book) return; const n = S.book.pages.length; S.dir = d;
        if (d > 0 && S.page >= n - 1) { back(); return; }
        if (d < 0 && S.page < 0) { back(); return; }
        S.page += d; ctx.audio?.play?.('click'); paintBook();
      }
      function paint() {
        paintRail(); body.scrollTop = 0;
        q('[data-index]').textContent=S.book?'Return':'Index';
        if (S.book) paintBook();
        else if (S.view === 'loans') paintDesk();
        else if (S.view === 'write') paintWriter();
        else if (S.view === 'notices') paintNotices();
        else paintShelf();
      }
      S.onKey = (e) => {
        const k = e.code; let used = true;
        if (k === 'Escape') close();
        else if (S.book && (k === 'ArrowRight' || k === 'KeyD' || k === 'PageDown' || k === 'Space')) turn(1);
        else if (S.book && (k === 'ArrowLeft' || k === 'KeyA' || k === 'PageUp')) turn(-1);
        else if (k === 'Backspace' && S.book) { back(); }
        else used = false;
        if (used) e.preventDefault(); e.stopPropagation();
      };
      window.addEventListener('keydown', S.onKey, true);
      q('[data-x]').addEventListener('click', close); el.addEventListener('pointerdown', (e) => { if (e.target === el) close(); });
      ctx.time.holdBy('bookreader', true); ui.pushModal('bookreader', true); ui.bookReaderOpen = true; ctx.audio?.play?.('open');
      if (o.bookId && lib.get(o.bookId)) { S.cat = lib.get(o.bookId).category; openBook(o.bookId); } else paint();
      void el.offsetWidth; el.classList.add('on');
    });
  };
}
