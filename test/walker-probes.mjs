import test from 'node:test';
import assert from 'node:assert/strict';
import {runInNewContext} from 'node:vm';
import {bus} from '../src/core/events.js';
import {Ledger} from '../src/econ/ledger.js';
import {classify} from './walkers/probes.cjs';
import {watchFare,paidOnce} from './walkers/bus.cjs';
import {options,exitCode,schedule,evidence} from './walkers/report.cjs';
import {markdown} from './walkers/summary.cjs';

test('all scheduled tasks can be replayed with the same clock and seed',()=>{
  assert.equal(options([]).time,'11:45');
  for(const time of ['0:00','24:00','16:62','', '00:00:00'])
    assert.throws(()=>options(['--time',time]));
  assert.throws(()=>options(['--seed','2147483500','--repeat','2']));
  for(const time of ['00:00','23:59']){
    const plan=options(['--seed','2147483499','--repeat','2','--time',time,'--population','150','--pixels']);
    for(const task of schedule(plan)){
      const line=evidence({...task,steps:[]},50);
      const [again]=schedule(options(line.replay.split(' ').slice(2)));
      assert.deepEqual(again,{...task,id:again.id});
    }
  }
});

test('only injected discrepancies triggering the intended check count as detections',()=>{
  const cases={blocked:'obstructed',prompt:'prompt',receipt:'receipt'};
  const results=[];
  for(const [scenario,code] of Object.entries(cases)){
    const check=(extra={})=>{
      const r={scenario,status:'failed',adversarial:true,steps:[],faults:[],
        outcomes:[{label:'injected',data:code}],issue:{code,expected:'Expected mismatch'},...extra};
      classify(r);
      return r;
    };
    assert.equal(check().status,'detected');
    assert.equal(check({outcomes:[]}).status,'failed');
    assert.equal(check({faults:['game error']}).issue.code,'system');
    assert.equal(check({issue:{code:'missed-probe'}}).status,'failed');
    assert.equal(check({issue:{code:'deadline'}}).status,'failed');
    results.push(evidence(check(),40));
  }
  assert.equal(exitCode(results),4);
  assert.equal(exitCode([...results,{status:'failed'}]),1);
  assert.equal(exitCode([...results,{status:'inconclusive'}]),3);
  assert.equal(exitCode([...results,{status:'error'}]),2);
  const report=markdown({results,exit:4,planned:3});
  assert.match(report,/3 deliberate faults detected/);
  assert.match(report,/0 failed/);
});

test('fare observer isolates the actual transfer and rejects a diversion despite a correct journal',()=>{
  const player={stats:{money:42.5},addMoney(n){this.stats.money+=n}};
  const ledger=new Ledger({player,time:{day:1,clockString:()=> '12:00'}});
  ledger.open('council','org','Council',100);
  ledger.seal();
  const g={bus,debug:{econ:{E:{ledger}}}};
  const trace=runInNewContext('('+watchFare.toString()+')()',{g});
  ledger.pay('outside','council',3,'other income');
  bus.emit('life:busDestination',{stopId:'home'});
  ledger.pay('player','council',1.8,'bus fares');
  bus.emit('life:busBoarded',{paid:true});
  ledger.pay('council','outside',4,'other spending');
  assert.equal(paidOnce(trace),true);
  assert.equal(trace.before.council,10300);
  assert.equal(trace.after.council,10480);
  const {before,after}=trace;
  assert.equal(paidOnce({before,after:{...after,council:before.council,outside:after.outside+180}}),false);
});
