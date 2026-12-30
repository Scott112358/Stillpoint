import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BrainService } from '../src/core/brain.js';
import { modelRows, decisionStatus } from '../src/ui/model-settings.js';

test('each text role and the separate decision model have linked, initially closed explanations',()=>{
  const html=modelRows();
  for(const role of ['chat','think','ambient','decide']){
    assert.ok(html.includes('aria-controls="sp-model-'+role+'-help" aria-expanded="false"'));
    assert.ok(html.includes('id="sp-model-'+role+'-help" class="sp-hint" hidden'));
  }
  assert.equal(html.match(/data-model=/g).length,3);
  assert.match(html,/overhear/);assert.match(html,/Jev/);
});
test('decision status distinguishes disabled, offline, unsupported, configured and previously answered',()=>{
  const jev={enabled:true,available:true,stats:{}};
  const brain={provider:'offline',serverInfo:{decide:true}},ctx={brain,life:{jev}};
  assert.match(decisionStatus(ctx),/Offline/);
  brain.provider='sample';assert.match(decisionStatus(ctx),/Unavailable/);
  brain.provider='server';assert.match(decisionStatus(ctx),/no replies yet/);
  jev.stats.answered=1;assert.match(decisionStatus(ctx),/1 reply/);
  jev.enabled=false;assert.match(decisionStatus(ctx),/Switched off/);
  jev.enabled=true;brain.fastForward=true;assert.match(decisionStatus(ctx),/Waiting/);
  brain.fastForward=false;brain.serverInfo.decide=false;assert.match(decisionStatus(ctx),/Unavailable/);
  brain.provider='openrouter';assert.match(decisionStatus(ctx),/OpenRouter/);
  brain.stats={cost:2};brain.sessionBudgetUsd=1;assert.match(decisionStatus(ctx),/limit/);
});
test('distinct direct model edits persist independently when switching providers',async t=>{
  const store=new Map();
  t.mock.method(globalThis,'fetch',async url=>{
    assert.equal(url,'/api/health');
    return {ok:true,json:async()=>({hasKey:true,decide:true,models:{chat:'server-chat',decide:'server-choice'}})};
  });
  const stub=(key,value)=>{
    const old=Object.getOwnPropertyDescriptor(globalThis,key);
    Object.defineProperty(globalThis,key,{value,configurable:true});
    t.after(()=>old?Object.defineProperty(globalThis,key,old):delete globalThis[key]);
  };
  stub('location',{protocol:'http:'});
  stub('localStorage',{getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)});
  const b=new BrainService({mode:'server'});
  for (const key of ['chat','ambient','think'])b.saveConfig({models:{[key]:'test-'+key}});
  await b.init();assert.equal(b.models.chat,'server-chat');assert.equal(b.models.decide,'server-choice');
  b.saveConfig({mode:'offline'});await b.reconnect();
  assert.equal(b.models.decide,undefined);
  const reload=new BrainService();
  assert.deepEqual(reload.models,{chat:'test-chat',ambient:'test-ambient',think:'test-think'});
  reload.saveConfig({models:{think:undefined}});
  assert.notEqual(reload.models.think,'test-think');
  assert.equal(reload.models.think,new BrainService().models.think);
  assert.equal(reload.models.ambient,'test-ambient');
});
