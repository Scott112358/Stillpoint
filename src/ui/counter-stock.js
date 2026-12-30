import { add,btn,pounds } from './keepsake-kit.js';

// Bag goods still belong to the retail supply system. Present them alongside
// the individually owned stock without creating any new possession records.
export function counterStock(ctx,place,mode){
  if(!place||place==='market'||mode==='Repair')return [];
  const desk=ctx.ui?.tillAt?.(place);
  if(!desk)return [];
  const buying=mode==='Buy';
  const donations=buying?null:ctx.econ?.donations?.();
  const wrap=(it,worn=false)=>{
    const category=worn?'Wearing':buying&&!it.def?.wear?'Books & bric-a-brac':'Clothes rail';
    const tag=worn?'Wearing':!buying?'Give':it.soldOut?'Sold out':pounds(it.price);
    const use=worn?'Take off first':buying?'Bag item':'In your bag × '+it.qty;
    return {id:'retail/'+(worn?'worn/'+it.slot:it.id),original:it,worn,
      retail:{name:it.name,category,description:it.desc||'',use,price:it.price,icon:it.icon||'◆',tag}};
  };
  return buying?desk.items().map(i=>wrap(i)):
    [...(donations?.bag||[]).map(i=>wrap(i)),...(donations?.worn||[]).map(i=>wrap(i,true))];
}

export function message(result,success){
  return result===true?success:typeof result==='string'?result:result?.msg||'That item is unavailable.';
}

export function stockDetail({ctx,place,mode,item,details,refresh}){
  const desk=ctx.ui.tillAt(place),it=item.original,g=item.retail;
  add(details,'small',g.category+' · '+g.use);
  add(details,'h3',g.name);
  if(g.description)add(details,'p',g.description);
  if(!desk.ready())return add(details,'p','Please return to a staffed till.','ks-warning');
  const act=(text,fn)=>btn(details,text,()=>refresh(fn()),'ks-primary');
  if(mode==='Buy'){
    if(it.note&&!it.soldOut)add(details,'p',it.note);
    if(it.soldOut)return add(details,'small','Sold out');
    if(it.was)add(details,'p','Previously '+pounds(it.was));
    add(details,'p',it.def?.wear?'Wear this from your bag or wardrobe.':'Goes into your bag.');
    return act('Buy for '+pounds(it.price),()=>message(desk.buy(it),'Bought '+it.name+' for '+pounds(it.price)+'.'));
  }
  if(item.worn){
    if(!it.canOff)return add(details,'p','Change into something else first.');
    return act('Take off first',()=>{
      if(!desk.ready())return 'Please return to a staffed till.';
      const worn=ctx.econ.donations().worn.find(w=>w.slot===it.slot&&w.id===it.id&&w.canOff);
      if(!worn)return 'Your outfit has changed.';
      const result=ctx.player.takeOff(worn.slot);
      return result.ok?'Folded up and ready to donate.':result.msg;
    });
  }
  add(details,'p','Give one item for the clothes rail. Expected resale price '+pounds(it.price)+'.');
  act('Donate one',()=>message(desk.donate(it),'Donated '+it.name+'.'));
}
