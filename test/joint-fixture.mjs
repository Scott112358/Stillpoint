import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { Ledger } from '../src/econ/ledger.js';
import { Supply } from '../src/econ/supply.js';
import * as layout from '../src/core/layout.js';
import { JointProjects } from '../src/town/joint-projects.js';
import { DAY } from '../src/town/util.js';

export function village(capacity=4){
  const list=['Jo','Sam','Al','Tess'].map((id,i)=>({id,name:id,age:30+i,role:'townsfolk',
    life:{health:1,happy:.65},persona:{want:i?'to make music':'to buy back a printing press my family sold'},
    position:{x:0,z:0},plan:[],at:'library',inside:true,settled:true,rel:new Map()}));
  const clock={day:1,hour:10,worldSeconds:36000};
  const events=[],inbox=[],memories=[];
  const ctx={time:clock,bus:new EventEmitter(),npcs:{get:id=>list.find(n=>n.id===id),list},world:{weather:'clear'},
    layout,minds:{add:(id,m)=>memories.push([id,m.text])},town:{},lives:{divert:()=>false},
    phones:{contacts:()=>[list[1]],text:async(from,to,t)=>{inbox.push([from,to,t]);return {read:true};}}};
  const ledger=new Ledger(ctx),supply=new Supply({ctx,ledger});
  for(const n of list)ledger.open(n.id,'npc',n.name,1000);
  for(const id of ['market','cornershop'])ledger.open(id,'business',id,500);
  ledger.seal(capacity);
  ctx.econ={account:id=>({balance:ledger.balance(id)}),pay:ledger.pay.bind(ledger),localDelivery:supply.localDelivery.bind(supply)};
  const board=new JointProjects(ctx,(...args)=>events.push(args));
  const time=(day,h=10)=>{clock.day=day;clock.hour=h;clock.worldSeconds=(day-1)*DAY+h*3600;board.tick();};
  const run=(i,s)=>board.run(list[i],s,{link:'choice-'+i,source:i?'local':'model',goal:'Print books together'});
  const proposal={kind:'launch',title:'Garden of words',lot:'lot-press-Jo',amount:120,person:'Sam'};
  const start=()=>{assert.equal(run(0,proposal).status,'done');return board.rows[0];};
  const fund=()=>{
    const p=start();
    assert.equal(run(1,{kind:'back',project:p.id,amount:100}).status,'done');
    assert.equal(run(2,{kind:'back',project:p.id,amount:42}).status,'done');
    assert.equal(p.stage,'repair');
    return p;
  };
  const work=(p,i,day,kind='restore')=>{
    const s={kind,project:p.id};
    time(day);assert.equal(run(i,s).status,'wait');
    for(let k=1;k<=3;k++){time(day,10+k/6);assert.equal(run(i,s).status,k===3?'done':'wait');}
  };
  return {ctx,list,ledger,supply,board,run,time,proposal,start,fund,work,inbox,events,memories};
}
