import { villageText } from '../core/village-name.js';
import { add,btn,goods,icon,label,outlets,pounds,room,byTill,position } from './keepsake-kit.js';
import { itemDetail } from './keepsake-detail.js';
import { keepsakeCss } from './keepsake-css.js';
import { counterStock,stockDetail } from './counter-stock.js';

const infoOf=i=>i.retail||goods(i);

export function installKeepsakes(ctx) {
  if(!ctx.ui||!ctx.town?.possessions)return;
  ctx.ui.openKeepsakes=(place,back)=>{
    if(place&&!byTill(ctx,place))return ctx.ui.toast?.('Come to the counter first.');
    if(place&&place!=='market'&&ctx.ui.tillAt?.(place)?.ready()===false)
      return ctx.ui.toast?.('Return when someone is serving at the till.');
    ctx.ui.openPanel('keepsakes',{place,back});
  };
  const p=position(ctx,'market');
  if(p)ctx.interact?.register?.({
    id:'market_antiques',kind:'shop',radius:2.95,height:1.7,priority:2,
    getPosition:o=>o.copy(p),
    actions:()=>byTill(ctx,'market')?[{key:'E',label:'The Keepsake Exchange · Buy, sell or repair',
      run:()=>ctx.ui.openKeepsakes('market')}]:[]
  });
}

export function selection(items,filter,query) {
  const q=query.trim().toLowerCase();
  return items.filter(it=>{
    const g=infoOf(it);
    return (!filter||g.category===filter)&&[g.name,g.category,g.description,g.use].join(' ').toLowerCase().includes(q);
  });
}

export function keepsakePanel(ctx,opts) {
  let d,place,mode,filter,query,selected,active,scrolled;
  const O=()=>ctx.town.possessions;
  const button=(el,name,fn,pressed)=>{
    const b=btn(el,name,fn);
    b.setAttribute('aria-pressed',String(pressed));
  };
  function reset(tab) {
    mode=tab; filter=query=''; selected=active=null; scrolled=0;
  }
  function directions(root){
    const id=room(ctx), bar=add(root,'div','','ks-directions');
    for(const [key,[name,where]] of Object.entries(outlets)){
      const here=byTill(ctx,key);
      const b=btn(bar,here?'Browse here':name,()=>{
        if(here)return ctx.ui.openKeepsakes(key,'bag');
        const pt=(id===key&&position(ctx,key))||ctx.world.doorOf?.(key)||ctx.layout.place(key)?.entrance;
        if(!pt)return;
        ctx.ui.closePanel();
        if(ctx.ui.openPanelName==='bag')ctx.ui.closePanel();
        ctx.ui.setWaypoint?.({x:pt.x,z:pt.z,id:key,name});
        ctx.ui.toast?.(key==='market'?where:'Visit the till to buy, donate or repair.');
      });
      b.title=where;
      add(b,'small',here?name:key==='market'?'Buy · Sell · Repair':'Buy · Donate · Repair');
    }
  }
  function layout(msg){
    d.body.replaceChildren();
    const owned=O().list('player'), carried=owned.filter(i=>i.place==='carried');
    const head=add(d.body,'div','','ks-head');
    const caption=add(head,'div');
    add(caption,'b',place?outlets[place][0]:'Possessions & keepsakes');
    add(caption,'small',place?place!=='market'&&mode==='Donate'?'Clothes and possessions welcome. Sell for cash at the Keepsake Exchange instead.':outlets[place][1]:room(ctx)==='home'?'One item sits on the bookshelf. Family treasures take pride of place.':'Tuck in a note, make a gift or keep a family treasure.');
    const budget=add(head,'div','','ks-budget');
    add(budget,'b',pounds(ctx.player.stats.money));
    add(budget,'small',(carried.some(i=>goods(i).heavy)?'Trolley full':carried.length+' / 4 carried')+' · '+owned.length+' / 24 owned');
    if(msg)add(d.body,'div',msg,'ks-msg').setAttribute('role','status');
    const nav=add(d.body,'div','','ks-nav');
    if(place==='market'&&ctx.ui.openHall)btn(nav,'Market plan',()=>ctx.ui.openHall(8));
    for(const tab of place?['Buy',outlets[place][2],'Repair']:['All','Carried','At home','Heirlooms']){
      button(nav,tab,()=>{reset(tab);layout();},mode===tab);
    }
    const base=place?mode==='Buy'?O().commerce.stock(place):carried:owned.filter(it=>
      mode==='All'||(mode==='Heirlooms'?it.heirloom:mode==='Carried'?it.place==='carried':it.place==='home'));
    const entries=[...counterStock(ctx,place,mode),...base];
    const find=add(nav,'input');
    find.type='search';find.placeholder='Search items';find.value=query;find.setAttribute('aria-label','Search items');
    const cat=add(nav,'select');
    cat.setAttribute('aria-label','Department');
    for(const name of ['',...new Set(entries.map(it=>infoOf(it).category).sort())])
      add(cat,'option',name||'All departments').value=name;
    cat.value=filter;
    if(cat.selectedIndex<0)cat.value=filter='';
    const split=add(d.body,'div','','ks-split');
    const grid=add(split,'div','','ks-list'), details=add(split,'section','','ks-details');
    details.tabIndex=-1;
    if(!place)directions(d.body);
    function pick(item,explicit){
      selected=item?.id;
      if(explicit)active=selected;
      split.classList.toggle('ks-picked',!!active&&active===selected);
      for(const el of grid.children)el.setAttribute('aria-pressed',String(el.dataset.item===selected));
      details.replaceChildren();details.scrollTop=0;
      if(!item)return;
      btn(details,'‹ All results',()=>{
        split.classList.remove('ks-picked');active=null;
        Array.from(grid.children).find(b=>b.dataset.item===selected)?.focus();
      },'ks-back');
      const detail=item.retail?stockDetail:itemDetail;
      detail({ctx,place,mode,item,details,refresh:(msg,clear=false)=>{
        if(clear){selected=active=null;}
        scrolled=grid.scrollTop;
        layout(msg);
      }});
      if(explicit)details.focus({preventScroll:true});
    }
    function paint(){
      grid.replaceChildren();
      const items=selection(entries,filter,query);
      for(const item of items){
        const g=infoOf(item), card=btn(grid,'',()=>pick(item,true),'ks-card');
        card.dataset.item=item.id;
        if(item.retail)add(card,'span',item.retail.icon);else icon(card,item);
        const info=add(card,'span');
        add(info,'b',g.name);
        add(info,'small',[g.category,item.retail?g.use:Math.round(item.condition)+'%',g.heavy?'Bulky':''].filter(Boolean).join(' · '));
        const price=place&&(item.retail?g.price:O().commerce.price(item,place,mode.toLowerCase()));
        add(card,'em',place?item.retail?.tag||(mode==='Donate'?'Give':mode==='Repair'&&item.condition>=100?'As new':pounds(price)):
          (item.heirloom?'★ ':'')+label(item));
      }
      if(!items.length)add(grid,'p',query||filter?'No matching items. Try a different search.':
        place&&mode!=='Buy'?'Nothing to hand. Bring items from home to the counter.':
        mode==='Heirlooms'?'Mark something you own as a family treasure to see it here.':
        place?'The shelves are empty today.':'Nothing here yet. Visit a shop or collect something at home.','ks-empty');
      pick(items.find(it=>it.id===selected)||items[0],false);
      grid.scrollTop=scrolled;
    }
    cat.onchange=find.oninput=()=>{
      filter=cat.value;query=find.value;active=selected=null;scrolled=0;paint();
    };
    paint();
  }
  return {title:'Keepsakes',hard:true,
    init(panel){
      d=panel; d.el.classList.add('ks');
      add(d.el,'style',keepsakeCss);
    },
    render(){
      place=opts()?.place;
      if(place&&!byTill(ctx,place))place=null;
      d.el.querySelector('h2').textContent=villageText(place?'MERROWBY  /  SHOP COUNTER':'MERROWBY  /  OBJECTS & STORIES');
      reset(place?'Buy':'All');
      layout();
    },
    onClose(){d.body.replaceChildren();}
  };
}
