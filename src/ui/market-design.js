import { BUSINESSES,special } from '../town/market-goods.js';
import { styles } from '../pixel/art/market-stall.js';
import { add,btn,pounds,hours,duration,period,field,tile,heading } from './market-kit.js';

const trades=Object.fromEntries(Object.entries(BUSINESSES).map(([k,b])=>[k,b.name]));
const times=Object.fromEntries(Array.from({length:20},(_,i)=>[7.5+i*.5,hours(7.5+i*.5)]));
const rent=r=>pounds(r.ask)+' / '+duration(r);
const examples={jewellery:'Silver Tide',preserves:'Orchard Lane',woodwork:'Little Timber',vintage:'Twice Worn',
  art:'Pier & Ink',repairs:'Fix It',photography:'Harbour Light',gardening:'Green Shoots',books:'Last Page',gifts:'Tied Up',food:'Hot & Ready'};

export function application(v){
  const {M,row,content,run,canvas,choose}=v,app=M.application('player');
  heading(content,rent(row),row.type==='lease'?'Renews automatically every seven days if you can afford it.':
    'Trade until 17:00 today. Remaining stock stays with your trade.');
  if(M.of('player'))return add(content,'p','You already have a pitch. One business at a time.');
  if(app){
    if(app.id!==row.id)return btn(content,'Return to '+app.name,()=>choose(app.id),'mh-go');
    canvas.replaceChildren();
    tile(canvas,{...app,open:true,trade:app.business,products:BUSINESSES[app.business].products.map(x=>x.id)});
    heading(content,app.name+' · '+trades[app.business],hours(app.open)+'–'+hours(app.close)+' · Offer expires '+period(app.until));
    if(!app.bargained){
      const box=add(content,'div','','mh-inline');
      const amount=field(box,'Your rent offer (£)',(row.ask*.85).toFixed(2),{type:'number',step:'.01',min:'.01',max:row.ask-.01});
      btn(box,'Negotiate once',()=>run(M.negotiate('player',row.id,amount.valueAsNumber)));
    }
    add(content,'p','Rent is taken when you accept. Allow money for materials too.');
    btn(content,'Accept & pay '+pounds(app.rate),()=>run(M.accept('player',row.id),'Workshop'),'mh-go');
    btn(content,'Withdraw application',()=>run(M.cancel('player')));
    return;
  }
  if(!M.inHall('player')||!M.hall())return add(content,'p','Visit the Covered Market in person during trading hours to apply. Monday to Saturday, 07:30–17:00.');
  if(row.id===14&&M.U.wd()<4)return add(content,'p','Come back on Friday or Saturday for this weekend pitch.');
  design(v);
}

export function design({M,row,content,run,canvas,ctx}){
  const owner=row.owner==='player', fields=add(content,'div','','mh-fields');
  const business=field(fields,'Trade',owner?row.business:'jewellery',{options:trades});
  business.disabled=owner;
  const name=field(fields,'Sign (2–30 characters)',owner?row.name:'Silver Tide',{maxLength:30});
  const style=field(fields,'Awning',row.style,{options:styles});
  const colour=field(fields,'Canvas colour',owner?row.colour:'#24596a',{type:'color'});
  const from=field(fields,'Opens',owner?row.open:8,{options:times});
  const until=field(fields,'Closes',owner?row.close:17,{options:times});
  const stored=add(content,'div');
  const catalogue=add(content,'div','','mh-catalogue');
  const idea=add(content,'div');
  let variant=owner?row.variant:null, token=0, saved;
  function archives(){
    if(owner)return;
    const choices=M.archives('player',business.value);
    stored.replaceChildren();
    saved=choices[0];
    if(!saved)return;
    const options=Object.fromEntries(choices.map(s=>[s.serial,
      (s.name||'Previous pitch')+' · '+s.qty+' left · #'+s.serial]));
    const select=field(stored,'Resume stock and accounts',saved.serial,{options});
    select.onchange=()=>{
      saved=choices.find(s=>s.serial===Number(select.value));
      token++;variant=null;idea.replaceChildren();preview();
    };
  }
  const settings=()=>({business:business.value,name:name.value,style:style.value,colour:colour.value,
    open:+from.value,close:+until.value,archive:saved?.serial,
    variant:saved?.locked?saved.variant:variant||saved?.variant||null});
  function preview(){
    const data=settings(), lines=BUSINESSES[data.business].products, extra=special(data.business,data.variant);
    catalogue.replaceChildren();
    add(catalogue,'small',saved?.locked?'Sell the remaining special before changing its recipe.':
      'Display preview · Make batches at home');
    for(const p of [...lines,extra].filter(Boolean)){
      const line=add(catalogue,'div');
      add(line,'span',p.name);add(line,'b',pounds(p.price)+' each');
    }
    canvas.replaceChildren();
    tile(canvas,{id:row.id,...data,open:true,trade:data.business,products:lines.map(p=>p.id)});
  }
  business.onchange=()=>{
    token++;variant=null;idea.replaceChildren();
    archives();
    if(!name.value||Object.values(examples).includes(name.value))name.value=examples[business.value]||'';
    preview();
  };
  fields.oninput=preview;
  archives();
  preview();
  const feedback=add(content,'p','','mh-error');
  const submit=btn(content,owner?'Save changes':'Apply for this pitch',()=>{
    const result=owner?M.configure('player',row.id,settings()):M.apply('player',row.id,settings());
    if(!result.ok)feedback.textContent=result.msg;
    else run(result);
  },'mh-go');
  if(M.suggest){
    const ask=btn(content,'Suggest a special',async()=>{
      if(saved?.locked){idea.textContent='Sell the remaining special before changing its recipe.';return;}
      const seq=++token,key=business.value;
      ask.disabled=true;idea.textContent='Considering recipes…';
      try{
        const result=await M.suggest('player',key);
        if(!submit.isConnected||seq!==token||ctx.town.market!==M||row!==M.get(row.id))return;
        idea.textContent=result.msg;
        if(result.ok&&result.variant){
          const p=special(key,result.variant);
          if(p)btn(idea,'Add '+p.name,()=>{variant=result.variant;idea.replaceChildren();preview();});
        }
      }catch{if(seq===token)idea.textContent='No suggestion available right now.';}
      finally{ask.disabled=false;}
    });
  }
}
