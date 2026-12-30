import { add,btn,pounds,room,pitchNumber,rowName,vacancies,hours,traders,tile,heading,ask } from './market-kit.js';
import { stallView } from '../pixel/market-hall.js';
import { application,design } from './market-design.js';
import { management } from './market-management.js';
import { marketCss } from './market-css.js';
import { unitPrice } from '../town/market-premises.js';
import { counterTalk,feedbackBook,publicity,trialFirst } from './market-feedback.js';
import { message } from './counter-stock.js';

const layout=[[0,1,12,2,3],[4,5,null,6,7],[8,9,null,10,11],[null,13,null,14,null]];
export function installMarketHall(ctx){
  const M=ctx.town?.market,W=ctx.world;
  if(!M||!ctx.ui)return;
  ctx.ui.openHall=(id,tab,back)=>ctx.ui.openPanel('coveredMarket',{id,tab,back});
  function register(id,p,radius,actions,place='market'){
    if(!p)return;
    ctx.interact.register({id,kind:'shop',priority:id==='hall_directory'?0:2,radius,height:1.6,getPosition:o=>o.copy(p),
      actions:()=>room(ctx)===place?actions().map(action=>({...action,run:()=>{
        const q=ctx.player.position;
        if(room(ctx)===place&&Math.hypot(q.x-p.x,q.z-p.z)<=radius)action.run();
      }})):[]});
  }
  for(const r of M.list()){
    const id=r.id;
    if(id===5||id===8)continue;
    register('hall_stand_'+id,M.spot(r,'stand'),2.4,()=>{
      const row=M.get(id);
      return [{key:'E',label:pitchNumber(id)+' · '+rowName(row),run:()=>ctx.ui.openHall(id)}];
    },r.premises);
    if(['casual','lease','shop'].includes(r.type))register('hall_counter_'+id,M.spot(r,'counter'),1.45,()=>
      M.get(id)?.owner==='player'?[{key:'E',label:'Run '+M.get(id).name,run:()=>ctx.ui.openHall(id,'Counter')}]:[],r.premises);
  }
  const origin=W.interiors?.market?.center;
  if(origin)register('hall_directory',{x:origin.x,y:ctx.layout.KERB_H,z:origin.z+11.8},2.2,()=>
    [{key:'E',label:'Covered Market · Stalls & applications',run:()=>ctx.ui.openHall()}]);
}

export function marketBag(ctx,grid) {
  if(!ctx.ui.openHall)return;
  const M=ctx.town.market;
  const b=btn(grid.parentNode,M.of('player')?'My market stall  ›':'Covered Market · Find a pitch  ›',
    ()=>ctx.ui.openHall(null,null,'bag'),'sp-btn');
  b.style.margin='0 8px 12px 0';
  grid.before(b);
}

function board(v) {
  const {ctx,M,row,root}=v;
  const side=add(root,'section','','mh-board');
  const count=M.list().filter(vacancies).length;
  heading(side,'Market plan',count+' vacant · Select a pitch');
  const plan=add(side,'div','','mh-plan');
  const pin=(el,id)=>{
    const r=id===null?null:M.get(id);
    if(!r){add(el,'span');return;}
    const b=btn(el,'',()=>v.choose(id),'mh-pin');
    b.dataset.pitch=id;
    b.title=rowName(r);
    b.setAttribute('aria-label',pitchNumber(id)+' '+rowName(r));
    b.setAttribute('aria-pressed',String(id===row.id));
    if(vacancies(r)||r.type==='shop'&&!r.owner)b.classList.add('vacant');
    if(r.owner==='player')b.classList.add('mh-own');
    tile(b,stallView(ctx,r));
    add(b,'b',r.type==='shop'?'Unit '+(id-14):pitchNumber(id));
  };
  for(const line of layout)for(const id of line)pin(plan,id);
  add(side,'small','↑  South entrance','mh-entrance');
  const arcade=add(side,'div','','mh-arcade');
  pin(arcade,15);
  const title=add(arcade,'div');
  add(title,'b','Market Arcade');
  add(title,'small','Permanent shops');
  pin(arcade,16);
  const vacanciesNow=M.list().filter(vacancies);
  const choices=add(side,'div','','mh-choices');
  for(const r of vacanciesNow)btn(choices,pitchNumber(r.id)+' · '+(r.type==='lease'?'Lease':'Day')+' · '+pounds(r.ask),()=>v.choose(r.id));
  if(!count)add(choices,'small','Every pitch is taken today. Check back for new openings.');
  const mine=M.of('player'),app=M.application('player');
  if(mine)btn(side,'My stall · '+mine.name,()=>v.choose(mine.id),'mh-go');
  if(app)btn(side,'My offer · '+app.name,()=>v.choose(app.id),'mh-go');
  btn(side,'Mark on map  ↗',()=>{
    const place=row.premises||'market';
    const q=room(ctx)===place?M.spot(row,row.owner==='player'?'counter':'stand'):ctx.world.doorOf(place);
    if(!q)return;
    ctx.ui.closePanel();
    if(ctx.ui.openPanelName==='bag')ctx.ui.closePanel();
    ctx.ui.setWaypoint?.({x:q.x,z:q.z,id:place,name:(row.premises?'Market Arcade':'Pitch '+pitchNumber(row.id))+' · '+rowName(row)});
  });
}

function counter(v) {
  const {ctx,M,row,content,run}=v;
  if(row.type==='shop'&&!row.owner){
    heading(content,'Permanent shop · '+pounds(unitPrice),'Build up a weekly stall first. Find the purchase conditions on your People tab.');
    const mine=M.of('player');
    if(mine)btn(content,'See my business',()=>v.choose(mine.id,'People'),'mh-go');
    return;
  }
  if(row.trust)return heading(content,'Held in trust','Closed until the new owner reaches adulthood.');
  const sale=row.sale;
  if(sale&&M.expansion&&!M.of('player')){
    const cost=pounds(sale.price);
    ask(content,'Buy business · '+cost,'Pay '+cost+' to '+traders(ctx,row.owner)+' and take over '+row.name+'?',
      ()=>run(M.expansion.buy('player',row,sale),'Counter'));
  }
  if(row.type==='keepsake'){
    add(content,'p','Browse second-hand pieces, sell an item or have one repaired. At the antiques counter press E.');
    if(M.at('player',row,'stand'))btn(content,'Browse antiques',()=>ctx.ui.openKeepsakes('market'),'mh-go');
    return;
  }
  const seller=M.seller(row);
  if(row.id===5){
    const desk=ctx.ui.tillAt?.('market');
    if(desk){
      const all=desk.items(),ready=desk.ready();
      const fruit=new Set(['apple','banana','pear','strawberries']);
      for(const [label,items] of [['Takeaway fruit',all.filter(i=>fruit.has(i.id))],
          ['Clothing & sundries',all.filter(i=>!fruit.has(i.id))]]){
        if(!items.length)continue;
        heading(content,label,'Goes into your bag.');
        for(const item of items){
          const card=add(content,'div','','mh-item');
          add(card,'b',item.name);
          if(ready&&!item.soldOut)btn(card,'Buy · '+pounds(item.price),()=>{
            run({msg:message(desk.buy(item),'Bought '+item.name+'.')});
          },'mh-go');
          else add(card,'small',item.soldOut?'Sold out':'Visit this staffed till · '+pounds(item.price));
        }
      }
      heading(content,'Bread','For eating here.');
    }
  }
  const mine=row.owner==='player';
  const help=mine?'Stand behind your counter to bring stock from home and serve customers.':
    M.at('player',row,'stand')?'Choose a product below.':'Walk to the customer side of the counter to buy.';
  heading(content,seller?'Serving · '+(seller==='player'?'You':seller.name||traders(ctx,seller)||row.name):
    M.isOpen(row)?'Waiting for a trader':'Closed',help);
  if(row.owner)counterTalk(v,mine);
  for(const product of trialFirst(M.trade.offers(row))){
    const card=add(content,'div','','mh-item');
    const info=add(card,'div');
    if(product.id==='trial')add(info,'small',row.trade.trial.adopted?'House line':row.trade.trial.ending?'Last batch':'Trial batch','mh-flag');
    add(info,'b',product.name);
    add(info,'small',product.description);
    add(info,'small',product.stock+' on display'+(mine?' · '+product.home+' at home':''));
    const q=mine?null:M.trade.quote('player',row.id,product.id);
    if(q?.ok)btn(card,'Buy one · '+pounds(q.price),()=>run(M.trade.commit(q)),'mh-go');
    else{
      const cost=add(card,'div','','mh-cost');
      add(cost,'b',Number.isFinite(product.price)?pounds(product.price)+' each':'Unavailable');
      if(!mine)add(cost,'small',q?.msg);
    }
  }
}

export function marketPanel(ctx,opts) {
  let d,id,tab,mobile;
  const panel={title:'Covered Market',hard:true,
    init(p){d=p;d.el.classList.add('mh');add(d.el,'style',marketCss);},
    render(){
      const M=ctx.town.market;
      id=opts()?.id??M.of('player')?.id??M.application('player')?.id??M.list().find(vacancies)?.id??0;
      tab=opts()?.tab;
      mobile=opts()?.id!=null||Boolean(tab)||Boolean(M.of('player'));
      paint();
    },
    onClose(){d.body.replaceChildren();}
  };
  function paint(msg){
    const M=ctx.town.market,row=M.get(id);
    if(!row)return;
    const choose=(key,to)=>{id=key;tab=to;mobile=true;paint();};
    const run=(result,to)=>{
      if(result?.ok&&to)tab=to;
      paint(result?.msg||'Check availability at the counter.');
    };
    const own=row.owner==='player',vacant=vacancies(row);
    if(own&&M.seller(row)==='player')M.trade.open(row);
    d.body.replaceChildren();
    const root=add(d.body,'div','','mh-root'+(mobile?' mh-focus':''));
    const v={ctx,M,row,root,run,choose,tab};
    board(v);
    const page=add(root,'section','','mh-page');
    btn(page,'‹ Market plan',()=>{mobile=false;paint();},'mh-back');
    const head=add(page,'header');
    const canvas=add(head,'div','','mh-preview');
    const display=stallView(ctx,row);
    tile(canvas,display);
    const titles=add(head,'div');
    add(titles,'small',row.type==='shop'?'MARKET ARCADE · UNIT '+(id-14):
      'PITCH '+pitchNumber(id)+' · '+({keepsake:'ANTIQUES',established:'ESTABLISHED',lease:'WEEKLY',casual:'DAY PITCH'})[row.type]);
    add(titles,'h3',rowName(row));
    if(id===5&&display.open&&!display.products.length)
      add(titles,'small','Bread sold out · Check fruit and sundries below.');
    add(titles,'small',vacant?(id===14?'Friday & Saturday only':'Applications at the market'):[traders(ctx,row.owner),hours(row.open)+'–'+hours(row.close)].filter(Boolean).join(' · '));
    add(head,'b',pounds(ctx.player.stats.money),'mh-money');
    const tabs=own?['Counter','Feedback & trials','Workshop','Publicity','Design','People','Accounts']:[];
    if(!tabs.includes(tab))tab='Counter';
    if(tabs.length){
      const nav=add(page,'div','','mh-tabs');
      for(const t of tabs)btn(nav,t,()=>choose(id,t)).setAttribute('aria-pressed',String(tab===t));
    }
    if(msg)add(page,'div',msg,'mh-msg').setAttribute('role','status');
    Object.assign(v,{tab,content:add(page,'div','','mh-content'),canvas});
    if(vacant)application(v);
    else if(tab==='Design')design(v);
    else if(tab==='Counter')counter(v);
    else if(tab==='Feedback & trials')feedbackBook(v);
    else if(tab==='Publicity')publicity(v);
    else management(v);
  }
  return panel;
}
