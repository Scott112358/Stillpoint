import { hash } from './util.js';
import { BUSINESSES } from './market-goods.js';
import { freeWindows } from '../lives/ambitions-plan.js';
const byInterest={baking:'preserves',gardening:'gardening',painting:'art',knitting:'vintage',
  birds:'photography',reading:'books',stories:'books',diy:'woodwork',gaming:'repairs',music:'gifts'};
const options=Object.keys(BUSINESSES);
const colours=['#2a7f86','#b44539','#284260','#a06330','#772c5d','#246449'];
const styles=['stripe','scallop','plain','check'];
const key=n=>n.life?.hobbies?.map(h=>byInterest[h]).find(Boolean);
function ready(M,n){
  return n?.home&&n.plan?.length&&M.adult(n)&&!n.life?.collapsed&&!n.onBus&&!n.driving&&!n.override&&
    !n.chatWith&&!n.talkingToPlayer&&!n.carried&&!n.life?.today?.holiday&&!n.onPhone&&n.needs?.energy>=.22&&
    !(n.needs?.hunger>.73||M.ctx.justice?.isHeld?.(n.id));
}
function free(M,n,until,h=M.U.hour()){
  const {U,ctx}=M;
  return until>h+.05&&!U.busy(n,h,until)&&!ctx.town?.society?.reserved?.(n.id,h,until)&&
    ctx.town?.gatherings?.free?.(n.id,h,until)!==false&&
    !n.life?.acts?.some(b=>b.e>h&&b.s<until&&!b.leisure)&&
    freeWindows(n.plan,h,until).some(([s,e])=>s<=h+.02&&e>=until-.01);
}
function distance(M,n,r){
  if(r?.owner&&M.inHall(n,r)){
    const spot=M.spot(r,n.id===r.owner?'counter':'stand');
    if(spot)return .15+Math.hypot(n.position.x-spot.x,n.position.z-spot.z)*1.5*(M.ctx.time.timeScale||20)/(3600*(n.walkSpeed||1.25));
  }
  const p=M.ctx.layout?.placePos?.(r?.premises||'market');
  if(!p||!n.position)return 1;
  const m=Math.hypot(n.position.x-p.x,n.position.z-p.z);
  return .45+m*1.5*(M.ctx.time.timeScale||20)/(3600*(n.walkSpeed||1.25));
}
function tradeFor(M,n){
  const primary=key(n),salt=hash(M.identity(n)+'/maker');
  if(primary&&!M.rows.some(r=>r.business===primary))return primary;
  return primary&&salt%3?primary:options[salt%options.length];
}
function vacant(M,n){
  const booked=Object.values(M.visits).filter(v=>v.apply&&!v.done&&v.person!==M.identity(n));
  const rows=M.rows.filter(r=>!r.owner&&r.ask&&!booked.some(v=>v.id===r.id)&&(r.id!==14||M.U.wd()>=4));
  const preferCasual=M.U.hour()<11&&!n.life?.stall&&hash(n.id+'/small')%3===0;
  const vacant=rows.filter(r=>r.type===(preferCasual?'casual':'lease'));
  const pool=vacant.length?vacant:rows.filter(r=>M.U.hour()<12);
  return pool[hash(n.id)%pool.length];
}
function design(M,n,r){
  const v=M.suggest(n,r.business),serial=r.serial;
  M.pending.set(n.id,{v,serial});
  v.then(x=>{
    const p=M.pending.get(n.id);
    if(p?.v===v)p.answer=x;
  }).catch(()=>M.pending.delete(n.id));
}
function finishDesign(M,n,r){
  const q=M.pending.get(n.id);
  if(!q?.answer)return;
  M.pending.delete(n.id);
  const a=q.answer;
  if(!a.ok||q.serial!==r.serial||r.variant||M.of(n)!==r)return;
  if(!M.configure(n,r.id,{variant:a.variant}).ok)return;
  r.inspiration=a.src;
  M.log(r,r.name+' designed '+a.product.name+' ('+a.src+').');
}
function attempt(M,n,v){
  if(!n||!v||v.done||v.person!==M.identity(n))return;
  const r=M.get(v.id);
  if(M.U.hour()>=v.until||v.day!==M.U.day()||!r||r.serial!==v.serial){v.done=true;return;}
  if((v.from||0)>M.U.hour()||!n.settled||!M.inHall(n,r)||!ready(M,n))return;
  if(!M.at(n,r,v.side))return;
  if(v.apply){
    v.success=M.openBusiness(n,r);
    if(v.success){
      // The journey's remaining time still belongs to the applicant. Return
      // with the agreement, then make a first batch only on reaching home.
      const b=M.U.blockAt(n,M.U.hour());
      if(b?.act==='asking about a market pitch'&&b.e>M.U.hour()+.2)
        M.ctx.lives.divert(n.id,{kind:'home',place:n.home,until:b.e,reason:'making stock for the market'});
    }
  }else if(v.side==='stand'){
    // Someone may have set off for an advertised shift before the seller arrives.
    if(!M.seller(r))return;
    const x=M.trade.browse(n,r);
    v.success=x?.ok;v.result=x?.msg;
  }else{
    if(!M.isOpen(r)||M.seller(r)!==n)return;
    M.trade.open(r);v.success=true;r.attended=M.U.now();
  }
  v.done=true;
}
function trader(M,n,r){
  const {U,ctx}=M,h=U.hour();
  finishDesign(M,n,r);
  if(!ready(M,n))return;
  const home=ctx.town?.possessions?.atHome(n),block=U.blockAt(n,h);
  if(home&&h>=6&&h<=21&&(r.nextBatch||0)<=U.now()&&block?.amb!=='stall'&&
     (block?.act==='making stock for the market'||free(M,n,h+.15))){
    const a=M.trade.prepare(n,r);
    r.nextBatch=U.now()+(a?.ok?2700:900);
    if(a?.ok)r.latestBatch={t:U.now(),text:a.msg};
  }
  const testing=r.trade?.trial&&!r.trade.trial.made;
  if(!home&&h>=7&&h<19&&r.workDay!==U.day()&&!(M.visits[n.id]?.until>h)&&
     (testing||!r.trade?.lots?.some(x=>x.qty>0&&(!x.expires||x.expires>U.now())))){
    const until=h+distance(M,n,{premises:n.home})+.45;
    if(free(M,n,until)&&ctx.lives?.divert?.(n.id,{kind:'home',place:n.home,until,reason:'making stock for the market'}))
      r.workDay=U.day();
  }
  if(h>=r.close||r.attended>=U.at(U.day(),0)||M.visits[n.id]?.until>h||r.nextCheck>U.now())return;
  r.nextCheck=U.now()+600;
  if(!r.trade?.lots?.some(x=>x.qty>0&&(!x.expires||x.expires>U.now())))return;
  // Look ahead before a short optional activity consumes the only useful
  // window. Subtract chores, family plans and a booked employee's turn.
  const minimum=Math.max(.85,distance(M,n,r)+.25);
  const gaps=freeWindows(n.plan,Math.max(h+.02,r.open),r.close);
  for(const len of minimum<2?[2,minimum]:[minimum])for(const [start,end] of gaps){
    for(let from=start;from+len<=end;from+=.25){
      if(r.staff&&from>=r.staff.start&&from<r.staff.until)continue;
      const limit=Math.min(from+3,end,r.staff?.start>from?r.staff.start:24);
      for(let until=limit;until>=from+len;until=Math.max(from+len,until-.25)){
        if(free(M,n,until,from)&&M.plan(n,r,'counter',until,false,from))return;
        if(until===from+len)break;
      }
    }
  }
}

// A stocked, booked pitch advertises the shift, never a guaranteed sale.
// One visitor per stand at a time. Check actual service again on arrival.
function opening(M,r,h){
  if(!M.isOpen(r)||r.type==='keepsake')return;
  const serving=M.seller(r);
  const shift=M.visits[serving?.id||r.owner];
  const booked=shift?.side==='counter'&&shift.serial===r.serial&&shift.until>h&&shift.from<=h+1.5&&
    (serving||M.U.npc(r.owner)?.plan?.some(b=>b.tag==='pitch/counter/'+r.id&&b.e>=shift.until-.01));
  if(!serving&&!booked)return;
  if(!M.trade.offers(r).some(p=>p.stock||booked&&p.home))return;
  return booked?Math.min(shift.until,r.close):r.close;
}
export const marketDays={
  openBusiness(n,r=vacant(this,n)){
    if(this.of(n))return true;
    if(!r||!this.adult(n)||this.U.balance(n.id)<r.ask+50||!this.inHall(n))return false;
    const seed=hash(this.identity(n)),business=tradeFor(this,n);
    const title=(n.first||n.name?.split(' ')[0]||'Harbour')+'’s '+BUSINESSES[business].name;
    const name=this.rows.some(x=>x.name===title)?title.slice(0,25)+' '+(r.id+1):title.slice(0,30);
    const offer=this.apply(n,r.id,{business,name,open:8+seed%3,close:16+seed%2,style:styles[seed%4],colour:colours[seed%6]});
    if(!offer.ok)return false;
    if(this.U.has(n,['careful','assertive'])||seed%2)this.negotiate(n,r.id,Math.round(r.ask*80)/100);
    if(!this.accept(n,r.id).ok)return false;
    const competition=this.rows.some(x=>x!==r&&x.business===business);
    for(const p of BUSINESSES[business].products){
      const price=Math.max(p.min,Math.min(p.max,Math.round(p.price*(competition?.90:1+((seed%3)-1)*.04)*100)/100));
      this.trade.setPrice(n,r.id,p.id,price);
    }
    if(!r.variant)design(this,n,r);
    return true;
  },
  plan(n,r,side,until,apply=false,from=this.U.hour()+.02){
    if(!ready(this,n)||!free(this,n,until,from)||!this.spot(r,side))return false;
    if(r.staff&&side==='counter'&&n.id===r.owner&&r.staff.start<until&&r.staff.until>from)return false;
    if(r.premises?this.ctx.npcs?.fireClosed?.(r.premises):from<=this.U.hour()+.04&&!this.hall())return false;
    const reason=apply?'asking about a market pitch':side==='counter'?'selling at '+r.name:'visiting '+r.name;
    if(!this.ctx.lives?.divert?.(n.id,{from,until,kind:'leisure',reason,place:r.premises||'market',tag:'pitch/'+side+'/'+r.id}))return false;
    this.visits[n.id]={id:r.id,serial:r.serial,side,person:this.identity(n),day:this.U.day(),from,until,apply};
    return true;
  },
  businessDay(minute){
    const {U,ctx}=this,h=U.hour(),day=U.day();
    if(h<6||h>=22)return;
    for(const v of Object.keys(this.visits))attempt(this,U.npc(v),this.visits[v]);
    for(const r of this.rows){
      if(r.owner&&!r.trust&&r.owner!=='player'&&U.npc(r.owner))trader(this,U.npc(r.owner),r);
      if(this.isOpen(r)&&r.type!=='keepsake'&&this.seller(r))this.trade.open(r);
    }
    if(minute%10||h<8||h>16)return;
    const trading=this.rows.map(r=>({r,end:opening(this,r,h)})).filter(x=>x.end>h+.15);
    const busy=new Set(Object.values(this.visits).filter(v=>v.side==='stand'&&v.until>h).map(v=>v.id));
    const applicants=Object.values(this.visits).filter(v=>v.apply&&!v.done).length;
    let invites=0;
    for(const n of U.list()){
      if(this.visits[n.id]||this.of(n)||this.expansion?.employed?.(n)||!ready(this,n)||!free(this,n,h+.15))continue;
      const seed=hash([n.id,day,'enterprise']),amb=n.life?.stall;
      if(h<=13&&applicants+invites<2&&(amb||seed%100<(key(n)?11:4))&&U.balance(n.id)>=78&&this.hall()&&!this.expansion?.employed?.(n)){
        const r=vacant(this,n);
        if(r&&this.rows.filter(x=>x.type===r.type&&!x.owner).length>1&&
          this.plan(n,r,'stand',h+distance(this,n)+.4,true)){invites++;continue;}
      }
      if(!trading.length||U.balance(n.id)<48||seed%100>24&&n.at!=='market'&&
         !trading.some(({r})=>r.owner&&seed%100<42+(this.culture?.interest(n,r)||0)))continue;
      const near=trading.filter(({r,end})=>{
        if(busy.has(r.id))return false;
        const arrival=h+distance(this,n,r);
        // An advance booking is useful only if the visitor can overlap
        // the advertised shift. Avoid waiting at a closed counter.
        const start=this.visits[r.owner]?.from;
        return arrival<end&&(!r.owner||this.seller(r)||!start||arrival+.35>=start);
      });
      const pool=near.filter(({r})=>r.owner),choices=pool.length&&seed%5?pool:near;
      if(!choices.length)continue;
      const score=x=>this.culture?.interest(n,x.r)||0;
      const pick=choices.reduce((a,b)=>score(b)>score(a)?b:a,choices[seed%choices.length]);
      const {r,end}=pick,until=Math.min(end,h+distance(this,n,r)+.55);
      if(this.plan(n,r,'stand',until))busy.add(r.id);
    }
  }
};
