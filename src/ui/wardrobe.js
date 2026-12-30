// The wardrobe (shops round): the clothes you actually own. Per slot: what you are wearing (Take off, for a coat,
// scarf or hat, or a bag) and the garments for that slot in your bag (Wear). Hair and face still restyle freely through
// the creator, but clothes are things you bought, were given or brought with you. ui.openWardrobe() -> Promise.
// Uses the shop popup's styling (ui/shop.js classes).
import { mirror } from './looking-glass.js';
import { garment,playerFields } from '../econ/clothes.js';
import { drawVillager,characterLook } from '../pixel/art/villager.js';
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const SLOT_NAME = { coat: 'Coat', top: 'Top', legs: 'Legs', shoes: 'Shoes', accessory: 'Scarf, hat or glasses', bag: 'Bag' };

// Use the actual cloth dye, including custom colours from New Game.
const shapes={
  top:'M8 3 Q12 8 16 3 L22 7 19 12 17 11 V21 H7 V11 L5 12 2 7Z',
  coat:'M8 2 L12 6 16 2 21 5 23 17 19 18 17 10 19 22 H5 L7 10 5 18 1 17 3 5Z M12 6 V22',
  legs:'M5 2 H19 L21 22 H14 L12 9 10 22 H3Z M5 5 H19',
  skirt:'M6 3 H18 L22 20 Q12 23 2 20Z M6 6 H18',
  shoes:'M3 5 H12 L14 12 21 15 Q23 16 22 20 H2Z M2 18 H22',
  scarf:'M5 3 Q13 6 19 3 L20 9 15 11 17 21 H11 L10 12 6 19 2 17 7 10 4 8Z',
  beanie:'M3 15 Q3 5 10 5 C8 0 16 0 14 5 Q21 5 21 15 H22 V21 H2 V15Z M3 15 H21',
  glasses:'M2 8 H10 V12 C10 19 2 19 2 12Z M14 8 H22 V12 C22 19 14 19 14 12Z M10 10 H14',
  bag:'M7 11 C7 1 17 1 17 11 M3 8 H21 V21 H3Z M3 12 L12 15 21 12'
};
function icon(item){
  const g=garment(item?.id);
  if(!g)return '·';
  const d=shapes[g.style]||shapes[g.sub];
  return `<svg width="26" height="26" viewBox="0 0 24 24" aria-hidden="true"><path d="${d}" fill="${g.color}" stroke="#f2e2caaa" stroke-linejoin="round" stroke-width="1.1"/></svg>`;
}

export function createWardrobe(ctx, ui, root) {
  let S = null;
  function close() {
    if (!S) return; const s = S; S = null;
    window.removeEventListener('keydown', s.onKey, true); s.el.classList.remove('on');
    ctx.time.holdBy('wardrobe', false); ui.popModal?.('wardrobe'); ctx.audio?.play?.('close');
    setTimeout(() => s.el.remove(), 350); s.resolve(true);
  }
  ui.closeWardrobe = close;
  ui.openWardrobe = ({mirrorOpen=false}={}) => {
    const P = ctx.player; if (!P?.setAppearance || !P.wornItems) return Promise.resolve(null);
    if (S) close();
    return new Promise((resolve) => {
      const el = document.createElement('div'); el.className = 'sh-scrim';
      el.innerHTML = `<div class="sh-box sp-glass wr-box"><div class="sh-top"><div><h2>Wardrobe</h2><p>Dirty clothes go straight into a two-hour wash when you change at home.</p></div></div><div class="wr-content"><div class="wr-side"><canvas width="340" height="500"></canvas><span></span><div class="wr-wash"></div></div><div class="sh-list"></div></div><div class="lg-mirror" hidden></div><div class="sh-msg info" role="status"></div><div class="sh-foot"><button class="sp-btn" data-hair>Hair &amp; face…</button><button class="sp-btn" data-mirror>Mirror</button><span class="sp"></span><span>Esc to close</span><button class="sp-btn" data-x>Done</button></div></div>`;
      root.appendChild(el);
      const list = el.querySelector('.sh-list'), msg = el.querySelector('.sh-msg');
      S = { el, resolve };
      const say = (t, ok) => { msg.className = `sh-msg${ok ? ' ok' : ''}`; msg.textContent = t || ''; };
      const cv=el.querySelector('canvas'),g=cv.getContext('2d');
      const show=(item=null)=>{
        const fields=item?playerFields(item.id):null;
        const l={...P.appearance,...fields};
        if(fields?.top){l.coat='none';l.pattern=P.laundry.pattern(item.id);}
        const drawing=characterLook(l,true,P.physical);
        drawing.dirty=fields?0:P.dirtyFabric;
        g.clearRect(0,0,cv.width,cv.height);g.save();
        g.translate(170,464);g.scale(3.65,3.65);
        g.beginPath();g.ellipse(0,.5,27,4,0,0,Math.PI*2);g.fillStyle='#081b248a';g.fill();
        drawVillager(g,drawing);g.restore();
        el.querySelector('.wr-side span').textContent=item?'Preview · '+item.name:'Wearing now';
      };
      const paint = () => {
        show();
        const laundry=P.laundry?.inspect();
        const clean=P.laundry?.atHome()?laundry.clean.map(garment).filter(Boolean).map(g=>({...g,wear:g,home:true})):[];
        const wash=el.querySelector('.wr-wash');wash.replaceChildren();
        for(const row of laundry?.loads||[]){
          const line=document.createElement('p');
          line.textContent=(garment(row.id)?.name||'Laundry')+' · '+(row.minutes==null?'Waiting for a wash':row.minutes+' min left');
          wash.append(line);
        }
        const worn = P.wornItems(); const bag = [...clean,...(P.inventory?.list() || []).filter((it) => it.wear)];
        list.innerHTML = '';
        for (const sub of Object.keys(SLOT_NAME)) {
          const w = worn.find((x) => x.sub === sub); const mine = bag.filter((it) => it.wear.sub === sub);
          if (!w && !mine.length && sub !== 'coat') continue;
          const head = document.createElement('div'); head.className = 'sh-item'; head.style.background = 'rgba(255,255,255,.04)';
          head.innerHTML = `<div class="sh-ic">${icon(w)}</div><div class="sh-tx"><b>${esc(SLOT_NAME[sub])}: ${esc(w ? w.name : 'nothing')}</b><span>${w ? laundry?.wear[sub]||'Wearing it' : 'Nothing on'}</span></div>${w?.canOff ? '<button class="sp-btn">Take off</button>' : ''}`;
          head.querySelector('button')?.addEventListener('click', () => { const r = P.takeOff(sub); say(r.ok ? (r.wash?'In the wash.':w.name+' goes in your bag.') : r.msg, r.ok); ctx.audio?.play?.(r.ok ? 'pickup' : 'deny'); paint2(); });
          list.appendChild(head);
          for (const it of mine) {
            const row = document.createElement('div'); row.className = 'sh-item';
            row.innerHTML = `<div class="sh-ic">${icon(it)}</div><div class="sh-tx"><b>${esc(it.name)}${it.qty > 1 ? ` ×${it.qty}` : ''}</b><span>${it.home?'Fresh from the wardrobe':'In your bag'}</span></div><button class="sp-btn gold">Wear</button>`;
            row.onmouseenter=row.onfocusin=()=>show(it);
            row.onmouseleave=row.onfocusout=()=>show();
            row.querySelector('button').addEventListener('click', () => { const r = P.wearItem(it.id,!!it.home); say(r.msg, r.ok); ctx.audio?.play?.(r.ok ? 'pickup' : 'deny'); paint2(); });
            list.appendChild(row);
          }
        }
        if (!bag.length) { const n = document.createElement('div'); n.className = 'sp-empty'; n.textContent = 'No spare clothes here. Try the village shops for something new or second-hand.'; list.appendChild(n); }
      };
      const paint2 = () => { const keep = msg.textContent, cls = msg.className; paint(); msg.textContent = keep; msg.className = cls; };
      const toggle=el.querySelector('[data-mirror]'),host=el.querySelector('.lg-mirror'),main=el.querySelector('.wr-content');
      const home=P.laundry?.atHome()&&!!ctx.wellbeing?.appearance;
      toggle.hidden=!home;
      function view(on){
        host.hidden=!on;main.hidden=on;msg.textContent='';
        toggle.textContent=on?'Wardrobe':'Mirror';
        el.querySelector('h2').textContent=on?'The bathroom mirror':'Wardrobe';
        el.querySelector('.sh-top p').textContent=on?'Your hair grows as village time passes.':'Dirty clothes go straight into a two-hour wash when you change at home.';
        if(on)mirror(ctx,host,say);else paint();
      }
      toggle.onclick=()=>view(host.hidden);
      view(!!home&&mirrorOpen);
      el.querySelector('[data-hair]').addEventListener('click', async () => {
        close();
        const l = await ui.openCreator?.({ initial: P.appearance, mode: 'wardrobe' });
        if (l) { const before=P.appearance; P.setAppearance({ ...P.appearance, ...Object.fromEntries(['body','skin','face','eyeColor','detail','brows','beard','hair','hairColor'].map(k=>[k,l[k]])) }); ctx.wellbeing?.appearance?.restyled(before,P.appearance); ui.toast?.('A new look. The clothes stay the same.', { kind: 'good', secs: 2.4 }); }
      });
      S.onKey = (e) => { if (e.code === 'Escape') { close(); e.preventDefault(); } e.stopPropagation(); };
      window.addEventListener('keydown', S.onKey, true);
      el.querySelector('[data-x]').addEventListener('click', close); el.addEventListener('pointerdown', (e) => { if (e.target === el) close(); });
      ctx.time.holdBy('wardrobe', true); ui.pushModal?.('wardrobe', true); ctx.audio?.play?.('open');
      void el.offsetWidth; el.classList.add('on');
    });
  };
}
