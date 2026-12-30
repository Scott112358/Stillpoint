import { money, DAY, hash } from './util.js';
import { BUSINESSES, special } from './market-goods.js';

const shops=['Fish counter','Market greens','Fruit stall','Cheese counter',null,'Bread stall',null,null,'The Keepsake Exchange',null,null,null,'Market tea room'];
const colours=['#1f3a5f','#2f6d4f','#c98a2b','#d2a656',null,'#8c6040',null,null,'#5d656f',null,null,null,'#2a7f86'];
export const actorId=a=>typeof a==='string'?a:a?.id;
export const rentable=r=>r?.type==='lease'||r?.type==='casual';
export const result=(ok,msg)=>({ok,msg});
const fail=msg=>result(false,msg);
export function pitch(id){
  if(id===15||id===16)return {id,type:'shop',premises:'arcade'+(id-14),name:'Unit '+(id-14),
    owner:null,business:null,ask:0,rate:0,rent:0,wages:0,open:8,close:17,style:'stripe',colour:'#867567'};
  const type=id===8?'keepsake':shops[id]?'established':[11,13,14].includes(id)?'casual':'lease';
  const ask=type==='lease'?10+id%5:type==='casual'?3+id%2:0;
  return {id,type,ask,name:shops[id]||'',colour:colours[id]||'#867567',style:'stripe',
    owner:null,business:null,rate:0,open:7.5,close:17,rent:0,wages:0};
}
const clean=s=>String(s||'').trim().replace(/\s+/g,' ');
function settings(M,id,x){
  const name=clean(x.name);
  if(!/^[\p{L}\p{M}0-9 &’.!,'-]{2,30}$/u.test(name)||!/[\p{L}]/u.test(name))return fail('Choose a name of 2 to 30 letters and simple punctuation.');
  if(/^Unit [12]$/i.test(name)||M.rows.some(r=>r.id!==id&&r.name.toLowerCase()===name.toLowerCase())||
    Object.values(M.stores).some(s=>s.trust&&s.name.toLowerCase()===name.toLowerCase()))
    return fail('Another business already has that name.');
  if(!Object.hasOwn(BUSINESSES,x.business))return fail('Choose a trade.');
  if(!Number.isFinite(x.open)||!Number.isFinite(x.close)||x.open<7.5||x.close>17||x.close-x.open<1)
    return fail('Allow at least an hour between 07:30 and 17:00.');
  if(!/^#[a-f0-9]{6}$/i.test(x.colour)||!['plain','check','stripe','scallop'].includes(x.style))
    return fail('Choose a colour and an awning.');
  const variant=x.variant;
  if(variant&&!special(x.business,variant))return fail('The recipe has to use real supplies.');
  return {ok:true,value:{name,open:x.open,close:x.close,colour:x.colour,style:x.style,
    business:x.business,variant:variant?{base:variant.base,motif:variant.motif,style:variant.style}:null}};
}

function eligible(M,a,r){
  if(!M.adult(a)||!M.inHall(a)||!M.hall())return 'Apply in person at the open Covered Market.';
  if(!rentable(r)||r.owner)return 'This pitch is unavailable.';
  if(M.of(a)||M.expansion?.employed?.(a))return 'One pitch or job per trader.';
  if(r.id===14&&M.U.wd()<4)return 'This pitch is for the weekend, from Friday.';
  if(r.type==='casual'&&M.U.hour()>=16)return 'Too late to fit in a trading hour today.';
}

// Keep each business's accounts and recipes together. A subsequent takeover
// never absorbs the recipient's independent batches, even in the same trade.
function records(M,key){
  const saved=M.stores[key];
  if(!saved)return [];
  const {others=[],...first}=saved;
  return [first,...others];
}
function saveRecords(M,key,all){
  if(!all.length){delete M.stores[key];return;}
  const [first,...others]=all;
  M.stores[key]=others.length?{...first,others}:first;
}
export function archive(M,r,person=r.person){
  if(!r.trade)return;
  const key=person+'/'+r.business;
  r.trade.lots=r.trade.lots.filter(b=>b.id!=='used'&&!b.copy);
  for(const lot of r.trade.lots)lot.counter=false;
  saveRecords(M,key,[{name:r.name,serial:r.serial,trade:r.trade,variant:r.variant,brand:r.brand,
    rent:r.rent,wages:r.wages,t:M.U.now()},...records(M,key)]);
}
export const leaseMethods={
  archives(actor,business){
    const now=this.U.now();
    return records(this,this.identity(actor)+'/'+business).map(s=>{
      const lots=s.trade.lots.filter(b=>b.qty>0&&(!b.expires||b.expires>now));
      return {serial:s.serial??0,name:s.name,qty:lots.reduce((sum,b)=>sum+b.qty,0),
        variant:s.variant,locked:lots.some(b=>b.id==='special')};
    }).sort((a,b)=>Number(b.qty>0)-Number(a.qty>0));
  },
  application(actor){
    const v=this.forms[actorId(actor)];
    return v&&v.person===this.identity(actor)&&v.until>this.U.now()&&!this.get(v.id)?.owner?v:null;
  },
  cancel(actor){
    delete this.forms[actorId(actor)];
    return result(true,'Application withdrawn.');
  },
  apply(actor,id,opts={}){
    const r=this.get(id),why=eligible(this,actor,r);
    if(why)return fail(why);
    if(this.application(actor))return fail('Finish or withdraw your other application first.');
    const data=settings(this,id,{open:8,close:17,style:'stripe',colour:'#2a7f86',...opts});
    if(!data.ok)return data;
    if(r.type==='casual'&&data.value.close<this.U.hour()+.5)return fail('Allow time to trade before closing.');
    const choices=this.archives(actor,data.value.business),archive=opts.archive??choices[0]?.serial;
    const saved=choices.find(s=>s.serial===archive);
    if(archive!=null&&!saved)return fail('Choose an available set of batches.');
    if(saved?.locked)data.value.variant=saved.variant;
    this.forms[actorId(actor)]={...data.value,archive,id,rate:r.ask,person:this.identity(actor),bargained:false,
      until:Math.min(this.U.now()+3600,this.U.at(this.U.day(),17))};
    return result(true,'The rent is '+money(r.ask)+(r.type==='lease'?' each week.':' for today.')+' You can make a counteroffer.');
  },
  negotiate(actor,id,price){
    const f=this.application(actor),r=this.get(id);
    if(!f||f.id!==id||eligible(this,actor,r))return fail('Make a current application at this pitch first.');
    if(f.bargained||!Number.isFinite(price)||price<=0||price>=r.ask||Math.round(price*100)/100!==price)
      return fail('Make one lower offer, in pounds and pence.');
    // More room to move in a quieter hall. No fresh random roll by cancelling and reapplying.
    const vacancies=this.rows.filter(x=>x.type===r.type&&!x.owner).length;
    const floor=Math.ceil(r.ask*(.91-.035*vacancies+.02*(hash(f.person+'/'+this.U.day())%4))*10)/10;
    f.rate=Math.max(price,Math.min(r.ask,floor));f.bargained=true;
    return result(true,(price===f.rate?'Agreed at ':'Final counteroffer of ')+money(f.rate)+'. Accept to pay.');
  },
  accept(actor,id){
    const f=this.application(actor),r=this.get(id),who=actorId(actor);
    if(!f||f.id!==id)return fail('The offer is no longer available.');
    const why=eligible(this,actor,r),data=settings(this,id,f);
    if(why||!data.ok)return fail(why||data.msg);
    if(r.type==='casual'&&f.close<=this.U.hour())return fail('Those trading hours have passed.');
    const key=f.person+'/'+f.business,all=records(this,key);
    const stock=f.archive==null?all[0]:all.find(s=>(s.serial??0)===f.archive);
    if(f.archive!=null&&!stock)return fail('Those batches are no longer available.');
    if(stock?.trade.lots.some(b=>b.id==='special'&&b.qty>0&&(!b.expires||b.expires>this.U.now())))
      data.value.variant=stock.variant;
    if(!this.payRent(who,f.rate))return fail('Not enough money for the pitch.');
    const now=this.U.now(),due=r.type==='lease'?now+7*DAY:this.U.at(this.U.day(),17);
    Object.assign(r,data.value,{owner:who,person:f.person,rate:f.rate,rent:Math.round(((stock?.rent||0)+f.rate)*100)/100,wages:stock?.wages||0,due,since:now,
      serial:++this.sequence,trade:stock?.trade,brand:stock?.brand,variant:data.value.variant||stock?.variant||null});
    saveRecords(this,key,all.filter(s=>s!==stock));
    for(const [k,a] of Object.entries(this.forms))if(a.id===id)delete this.forms[k];
    this.log(r,r.name+' took pitch '+(id+1)+' for '+money(r.rate)+'.');
    return result(true,'Pitch '+(id+1)+' is yours. '+money(r.rate)+' paid to the market.');
  },
  payRent(who,amount){
    const E=this.ctx.econ;
    return !!(E?.account('market')?.kind&&E.account(who)?.balance>=amount&&E.pay(who,'market',amount,'Covered Market rent')===amount);
  },
  configure(actor,id,next={}){
    const r=this.get(id);
    if(!r?.owner||r.trust||r!==this.of(actor)||!this.adult(actor))return fail('Only the current owner can do that.');
    const data=settings(this,id,{...r,...next,business:r.business});
    if(!data.ok)return data;
    if(JSON.stringify(r.variant)!==JSON.stringify(data.value.variant)&&this.trade.offers(r).some(x=>x.id==='special'&&x.stock+x.home>0))
      return fail('Sell the remaining special batch before changing its recipe.');
    Object.assign(r,data.value);
    this.log(r,r.name+' updated the stall.');
    return result(true,'Stall details updated.');
  },
  close(actor,id){
    const r=this.get(id);
    if(!r?.owner||r.trust||r!==this.of(actor)||!this.adult(actor))return fail('Only the current owner can do that.');
    this.release(r,'closed voluntarily');
    return result(true,(r.premises?'Shop surrendered without a refund.':'Pitch returned. No rent refund.')+
      ' Remaining batches retained for the same trade.');
  },
  release(r,why){
    if(!r?.owner||r!==this.get(r.id))return;
    this.expansion?.release(r);
    this.voice?.clear(r);
    archive(this,r);
    this.log(r,r.name+' '+why+'.');
    this.rows[r.id]=pitch(r.id);
  },
  handover(r,next){
    const n=typeof next==='string'&&next!=='player'?this.U.npc(next):next;
    if(!this.adult(n)||this.of(n)||!r.owner||r!==this.get(r.id))return false;
    this.voice?.clear(r);
    r.owner=actorId(n);r.person=this.identity(n);r.serial=++this.sequence;
    if(r.trade)r.trade.lots=r.trade.lots.filter(b=>b.id!=='used');
    delete this.forms[r.owner];
    this.log(r,r.name+' changed hands.');
    return true;
  },
  renew(){
    const now=this.U.now();
    for(const [k,v] of Object.entries(this.forms))if(v.until<=now)delete this.forms[k];
    for(const r of this.rows)if(r.owner&&!r.trust){
      if(r.owner!=='player'&&(!this.U.npc(r.owner)||r.person!==this.identity(r.owner))){
        this.release(r,'lost its tenant');continue;
      }
      if(r.due>now)continue;
      if(r.type==='casual'){this.release(r,'finished trading for the day');continue;}
      if(now-r.due>=7*DAY){this.release(r,'lapsed after a missed renewal');continue;}
      const report=this.trade.report(r);
      if(r.owner!=='player'&&(!report?.revenue||this.U.balance(r.owner)<65+r.rate)){
        this.release(r,'declined another week');continue;
      }
      if(!this.payRent(r.owner,r.rate)){this.release(r,'could not renew');continue;}
      r.rent=Math.round(100*(r.rent+r.rate))/100;
      r.due+=7*DAY;this.log(r,r.name+' renewed for '+money(r.rate)+'.');
    }
  }
};
