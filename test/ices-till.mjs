import test from 'node:test';
import assert from 'node:assert/strict';
import { installSeaside } from '../src/activities/seaside.js';
import { stallSpot } from '../src/npc/staffspot.js';
import { Ledger } from '../src/econ/ledger.js';

function kiosk({paused=false,hour=13,cash=10}={}){
  const player={position:{x:-62,z:167,y:.15},stats:{money:cash},addMoney(delta){this.stats.money+=delta;}};
  const time={day:1,hour,paused,clockString:()=>String(hour)};
  const data={};
  const bus={emit(){},on(){}};
  const spots={ices:{x:-62,z:166.4},pierFish:{},telescopes:[],seaRail:{z:171.6},claw:{}};
  const ctx={layout:{SEA_Z:172,PROMENADE:{z0:141}},time,bus,player,activities:{spots}};
  const position=stallSpot({ctx},'@ices');
  const vendor={id:'jordan',work:'@ices',position,goalBlock:{kind:'work'}};
  ctx.npcs={list:[vendor]};
  const ledger=new Ledger(ctx);
  ledger.open(vendor.id,'npc','Jordan',12);
  ledger.seal(149);
  ctx.econ={account:id=>ledger.acc.get(id),pay:(...args)=>ledger.pay(...args)};
  const a={ctx,spots,pl:()=>player,state:{forceGull:true},reg:o=>{if(o.id==='act_ices')data.item=o;},
    run:{start(s){data.sale=s;}},snd:{coin(){},squawk(){}},fx:{prop(){},emit(x){if(x.kind==='gull')data.gull=x;return x;}},
    say(t){data.line=t;},bump(){}};
  installSeaside(a);
  return {a,ctx,data,player,vendor,ledger,action:()=>data.item.acts()[0]};
}

test('A 99 pays the actual seller once, even if a gull steals it',()=>{
  const {action,ledger,data,player}=kiosk(),outside=ledger.outside;
  assert.match(action().label,/£2.50/);action().run();
  const s={t:3,data:{}};
  data.sale.tick(.1,s);
  const {x,y,z}=player.position;
  data.gull.tick({...data.gull,x,y:y+1.7,z});
  assert.equal(s.data.stolen,true);data.sale.onEnd(s);
  assert.equal(player.stats.money,7.5);assert.equal(ledger.balance('jordan'),14.5);
  assert.equal(ledger.playerTx.length,1);assert.equal(ledger.playerTx[0].other,'jordan');
  assert.equal(ledger.outside,outside);assert.equal(ledger.audit().grand,1192000);assert.equal(ledger.audit().drift,0);
});

test('Unstaffed, stale, closed and unaffordable orders never charge the player',()=>{
  for(const change of ['unavailable','short','closed','absent','missing']){
    const {ctx,action,ledger,data,player,vendor}=kiosk({cash:change==='short'?2.49:10});
    const press=action().run;
    if(change==='closed')ctx.time.hour=19;
    if(change==='absent')vendor.position.z+=10;
    if(change==='unavailable')vendor.hidden=true;
    if(change==='missing')vendor.id='departed';
    press();
    assert.equal(data.sale,undefined);assert.equal(player.stats.money,change==='short'?2.49:10);
    assert.equal(ledger.balance('jordan'),12);assert.equal(ledger.playerTx.length,0);
    assert.equal(ledger.audit().drift,0);
  }
});

test('Stopped time still requires a seller and leaves payment at that till',()=>{
  const k=kiosk({paused:true});
  k.vendor.hidden=true;k.action().run();
  assert.equal(k.ledger.playerTx.length,0);
  k.vendor.hidden=false;k.action().run();
  assert.equal(k.ledger.balance('jordan'),14.5);assert.equal(k.ledger.audit().drift,0);
});
