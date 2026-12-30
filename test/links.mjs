import test from 'node:test';
import assert from 'node:assert/strict';
import { MindFile, normalise, toDisk, fromDisk, compact } from '../src/minds/store.js';
import { Links } from '../src/minds/links.js';
import { observeDetails, rememberedAd } from '../src/minds/notices.js';

function fixture(){
  const names=['Alf','Bea','Cat','Dan'];
  const people=Object.fromEntries(names.map(id=>[id,{id,life:{},name:id,first:id,age:32,rel:new Map()}]));
  const {Alf,Bea,Cat}=people;
  Alf.rel.set('Bea',{kind:'family',aff:20}); Alf.rel.set('Dan',{kind:'friend',aff:48});
  Alf.workPlace='bakery';Alf.job='Baker';
  const fs=Object.fromEntries(names.map(id=>[id,new MindFile(id,id)]));
  const listeners={}, ads=[];
  const ctx={npcs:{list:Object.values(people)},bus:{on:(k,f)=>listeners[k]=f},time:{paused:false},
    econ:{adverts:c=>ads.filter(a=>a.channel===c)}};
  const M={ctx,npc:id=>people[id],first:id=>id,file:id=>fs[id],closeness:()=>.5,now:()=>({t:10*86400,day:11}),
    add(id,m){return fs[id].add(normalise(m,M.now())).mem;}};
  const L=M.links=new Links(M);observeDetails(M);
  return {M,L,ctx,fs,Alf,Bea,Cat,ads,listeners};
}
test('the same event carries different weight for family, friends, colleagues and strangers',()=>{
  const {M,L}=fixture();
  for(const who of ['Bea','Dan','bakery']){
    const m=M.add('Alf',{about:[who],text:'Something has changed.'});
    M.add('Cat',m);
    assert.ok(L.describe(M.npc('Alf'),m,864000).score>L.describe(M.npc('Cat'),m,864000).score);
  }
  assert.equal(L.graph('Bea').count,0);
});
test('routine fades, a surprise stands out and a cue revives a minor note after disk restore',()=>{
  const {M,L,fs}=fixture();
  for(let i=0;i<15;i++)M.add('Alf',{kind:'work',text:'Did my shift.',about:['bakery']});
  M.add('Alf',{kind:'advert',text:'Gazette advert for guitar strings.',day:3,t:172800,about:['market']});
  M.add('Alf',{kind:'work',text:'Bea was suddenly taken to hospital.',about:['Bea','bakery'],valence:-.7});
  const prior=L.graph('Alf');
  assert.match(L.recall('Alf')[0].text,/hospital/);
  assert.equal(L.recall('Alf',{kind:'work'}).length,2);
  assert.equal(L.recall('Alf',{about:'Bea'}).length,1);
  assert.ok(prior.edges.some(e=>e.via.includes('bakery')));
  const obj=JSON.parse(JSON.stringify(toDisk(fs.Alf,{},'D11 00:00')));
  fs.Alf=new MindFile('Alf','Alf');fromDisk(obj,fs.Alf);
  assert.deepEqual(L.graph('Alf').edges,prior.edges);
  assert.match(L.recall('Alf',{cue:'Where can I find guitar strings?'})[0].text,/Gazette/);
  assert.ok(L.motivation('Alf').instrument>0);
});
test('only the listener stores a snippet and the link does not prove it true',()=>{
  const {listeners,Alf,Bea,L}=fixture();
  listeners['npc:chat']({a:Alf,b:Bea,lines:[{who:'Bea',text:'I think I saw a lost dog.'}]});
  assert.equal(L.recall('Alf')[0].source,'Bea');
  assert.deepEqual(L.recall('Alf')[0].heardFrom,['Bea']);
  assert.equal(L.recall('Bea').length,0);
  assert.ok(L.graph('Alf').nodes[0].why.includes('Heard from someone'));
});
test('a Gazette lead requires exposure, a matching need, available stock and an active offer',()=>{
  const {listeners,Alf,Cat,ads,fs}=fixture();
  ads.push({id:'a1',placeId:'market',channel:'paper',item:'bread',from:10,until:12,text:'Bread at the market'});
  const E={api:{adverts:()=>ads,goods:{bread:{cat:'food'}}},ctx:{minds:{noticed:(id,k)=>fs[id].find(k)}},clock:{day:11}};
  const shop={id:'market',items:new Map([['bread',{stock:4}]])};
  const score=(n=Alf,cat='food')=>rememberedAd(E,n,[cat],shop);
  assert.equal(score(),0);listeners['npc:arrived']({npc:Alf,place:'library'});
  assert.ok(score()>0);assert.equal(score(Cat),0);assert.equal(score(Alf,'drink'),0);
  shop.items.get('bread').stock=0;assert.equal(score(),0);
  shop.items.get('bread').stock=3;E.clock.day=13;assert.equal(score(),0);
});
test('compaction favours important connections, pruning does not leave dangling links',()=>{
  const {M,L,fs}=fixture();
  M.add('Alf',{kind:'health',about:['Bea'],text:'Bea is ill.',t:0,day:1});
  for(let i=0;i<460;i++)M.add('Alf',{kind:'routine',key:'bus'+i,text:'Took the bus.',day:5,t:345600});
  const weights=new Map(L.rank('Alf').map(r=>[r.m,r.score]));
  compact(fs.Alf,0,11,x=>x,{force:true,weights});
  assert.ok(fs.Alf.lineCount(0)<470);
  assert.ok(L.recall('Alf',{about:'Bea'}).length);
  const graph=L.graph('Alf');
  assert.ok(graph.edges.every(e=>graph.nodes[e.i]&&graph.nodes[e.j]));
});
