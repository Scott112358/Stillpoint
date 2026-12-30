import test from 'node:test';
import assert from 'node:assert/strict';
import { makeU } from '../src/town/util.js';
import { Streets } from '../src/town/streets.js';
import { crafts, cost } from '../src/town/street-works-ideas.js';

function fixture(){
  const people=['A','B'].map(id=>({id,name:'Resident '+id,home:id,at:id,age:35,role:'townsfolk',inside:true,
    life:{hobbies:['painting']},traits:[],kin:{parents:['ancestor']},rel:new Map(),balance:500}));
  const d={id:'one',name:'Harbour Street',residents:['A','B'],homes:['A','B'],pressure:0,solidarity:.5};
  const calls=[],signals=[],memory=[],outside={balance:0};
  const ctx={time:{day:1,hour:9},bus:{emit(){},on(){}},npcs:{list:people,get:id=>people.find(n=>n.id===id)},
    generations:{s:{memorial:[{id:'ancestor',name:'A. Forebear'}]}},
    econ:{account:id=>id==='outside'?outside:ctx.npcs.get(id),
      pay(from,to,cost){ctx.econ.account(from).balance-=cost;ctx.econ.account(to).balance+=cost;return cost;}}};
  const T={U:makeU(ctx),districts:{list:()=>[d],forHome:h=>d.homes.includes(h)?d:null,
    signal:(id,key)=>signals.push(key)},council:{
      choose(n,kind,question,options,fallback,details,apply){calls.push({n,kind,options,fallback,details,apply});}
    }};
  T.U.remember=(id,text)=>memory.push({id,text});
  const S=new Streets(T);
  function run(day,key){
    ctx.time.day=day;
    for(let h=9;h<=20;h++){ctx.time.hour=h;S.works.tick(day,h);}
    const c=calls.shift();
    if(key){
      assert.ok(c?.options[key],'missing '+key+' day '+day);
      c.apply(key,'jev');
    }
    return c;
  }
  return {S,d,people,run,ctx,outside,signals,memory};
}

test('all ten projects require host consent, a neighbour, and two distinct, paid stages across a save',()=>{
  for(const kind of Object.keys(crafts)){
    const {S,d,people,run,outside,signals}=fixture();
    const host=run(1,kind).n;
    assert.equal(S.works.view(d)[0].home,host.home);
    assert.notEqual(run(2,'yes').n.id,host.id);
    const first=run(3,'pay');
    assert.equal(S.all(d).length,0);
    assert.equal(outside.balance,crafts[kind][2]);
    S.load(S.serialize());
    const second=run(4,'pay');
    assert.notEqual(first.n.id,second.n.id);
    second.apply('pay','jev');
    const [a]=S.all(d);
    assert.equal(a.kind,kind);
    assert.equal(a.keeper,host.id);
    assert.equal(a.partners.length,2);
    assert.equal(a.source,'model');
    assert.equal(S.canPlace(host.home,'books'),false);
    assert.equal(S.works.view(d).length,0);
    assert.equal(outside.balance,cost(kind));
    assert.equal(people.reduce((v,n)=>v+n.balance,outside.balance),1000);
    assert.equal(signals.length,1);
    if(kind==='memorial')assert.equal(a.dedication,'A. Forebear');
  }
});

test('objection blocks work and a departed host invalidates a pending payment',()=>{
  const {S,d,run,outside}=fixture();
  run(1,'books');run(2,'no');
  assert.equal(S.works.view(d).length,0);
  assert.match(S.s.history.one[0].text,/1 in favour, 1 against/);
  const n=run(6,'stage').n;
  run(7,'yes');
  const sponsor=run(8);
  n.departed=true;
  sponsor.apply('pay','jev');
  assert.equal(outside.balance,0);
  assert.equal(S.all(d).length,0);
});

test('protection preserves authorship. A successor can repair it, then vote to clear it',()=>{
  const {S,run,people:[a,b],outside,memory}=fixture();
  const art=S.add('A','graffiti',b,2,'local',{painted:true});
  run(1,'protect');run(2,'yes');run(3,'pay');
  assert.equal(art.by,b.id);
  assert.equal(art.protected,true);
  assert.equal(art.keeper,a.id);
  assert.equal(outside.balance,4);
  a.home='B';b.home='A';
  S.change(art,{condition:39});
  run(10,'restore');run(11,'yes');run(12,'pay');
  assert.equal(art.condition,100);
  assert.equal(art.keeper,b.id);
  assert.equal(art.restored,1);
  assert.ok(memory.some(x=>x.text.includes('took over from Resident A')));
  run(34,'remove');run(35,'yes');run(36,'pay');
  assert.equal(S.get(art.id),undefined);
  assert.equal(outside.balance,13);
});

test('stale votes cannot replace a different piece and failed payments cannot mark art as protected',()=>{
  const {S,run,people:[a]}=fixture();
  const art=S.add('A','graffiti',a,3,'local');
  run(1,'protect');run(2,'yes');
  S.pay=()=>false;
  run(3,'pay');
  assert.equal(art.protected,false);
  const c=run(4);
  S.remove(art);
  const replacement=S.add('A','graffiti',a,1,'local');
  S.pay=()=>assert.fail('wrong item');
  c.apply('pay','jev');
  assert.equal(replacement.protected,false);
});

test('an interested resident can use and tend a work only while free on site',()=>{
  const {S,run,people:[a],outside}=fixture();
  const work=S.add('A','gallery',a,0,'local',{keeper:'A',condition:79});
  a.at='elsewhere';
  run(2);
  assert.equal(work.uses,undefined);
  a.at='A';a.plan=[{kind:'work',s:0,e:24}];
  run(3);
  assert.equal(work.uses,undefined);
  a.plan=[];
  for(let day=6;day<20&&!work.uses;day++)run(day);
  assert.equal(work.uses,1);
  assert.equal(work.lastUser,a.name);
  assert.equal(work.condition,83);
  assert.equal(outside.balance,0);
});


test('offline preferences distinguish a painting from a hurried tag, and real residents finish a project unaided',()=>{
  const {S,people:[a,b],run,d,outside}=fixture();
  const painting=S.add('A','graffiti',a,1,'local',{painted:true});
  const c=run(1);
  assert.equal(c.fallback,'protect');
  c.apply(c.fallback,'fallback');
  S.T.council.choose=(n,k,q,o,fallback,detail,apply)=>apply(fallback,'fallback');
  for(let day=2;day<=18;day++){S.s.calls=0;run(day);}
  assert.equal(painting.protected,true);
  assert.ok(S.all(d).some(item=>item.group==='public'));
  assert.equal(a.balance+b.balance+outside.balance,1000);
  const other=fixture();
  const [p,q]=other.people;
  p.traits=['careful','proud'];p.life.hobbies=[];
  other.S.add('A','graffiti',q,1,'local',{painted:false});
  assert.equal(other.run(1).fallback,'remove');
});

test('an abandoned job neither reverses supplier income nor takes another instalment',()=>{
  const {S,run,people,outside,d}=fixture();
  const host=run(1,'garden').n;
  run(2,'yes');
  run(3,'pay');
  host.departed=true;
  run(4);
  assert.equal(S.works.view(d).length,0);
  assert.equal(S.all(d).length,0);
  assert.equal(outside.balance,crafts.garden[2]);
  assert.equal(people.reduce((sum,n)=>sum+n.balance,outside.balance),1000);
  assert.match(S.s.history.one[0].text,/lapsed/);
});

// Keep the proposer and the potential receiving resident distinct.
function boardFixture(kind='graffiti',protectedArt=false){
  const f=fixture(),{S,ctx,people:[a,b]}=f;
  ctx.pixel={streetLife:{mount:()=> 'board',sync(){}}};
  const item=S.add('A',kind,a,2,'local',{reviewed:-30,painted:true,protected:protectedArt,
    keeper:a.id,keeperName:a.name,partners:[{name:'Original patron',paid:4}]});
  // A is the proposer, B can receive the work but is busy during nominations.
  b.override='errand';
  const nominate=key=>{
    const c=f.run(1,key);
    b.override=null;
    return c;
  };
  return {...f,item,nominate};
}

test('boards can move only by consent, vote and refitting, with the same identity after loading',()=>{
  for(const kind of ['graffiti','mural']){
    const {S,d,run,nominate,people:[a,b],item,outside}=boardFixture(kind,true);
    const c=nominate('move1');
    assert.ok(c.options.adopt&&c.options.remove);
    assert.equal(c.n,a);
    assert.equal(run(2,'accept').n,b);
    S.load(S.serialize());
    run(3,'yes');
    assert.equal(S.items('A').length,1);
    assert.equal(outside.balance,0);
    const pay=run(4,'pay');
    pay.apply('pay','jev');
    const after=S.get(item.id);
    assert.equal(S.items('A').length,0);
    assert.deepEqual(S.items('B'),[after]);
    assert.deepEqual(S.all(d),[after]);
    assert.equal(after.mount,'board');
    assert.equal(after.protected,true);
    assert.equal(after.by,a.id);
    assert.equal(after.keeper,b.id);
    assert.equal(after.partners[0].name,'Original patron');
    assert.equal(after.movedFrom,'A');
    assert.equal(after.moveSponsor.paid,5);
    assert.equal(outside.balance,5);
    assert.equal(a.balance+b.balance+outside.balance,1000);
    assert.equal(S.works.view(d).length,0);
    S.load(S.serialize());
    assert.equal(S.items('B')[0].id,item.id);
    assert.equal(S.get(item.id).milestones[0].to,'B');
  }
});

test('a refused site, a losing vote, or a site lost during an outstanding payment leaves the original untouched',()=>{
  for(const obstacle of ['decline','vote','move','site','space']){
    const {S,ctx,run,nominate,item,people:[a,b],outside}=boardFixture();
    nominate('move1');
    run(2,obstacle==='decline'?'decline':'accept');
    if(obstacle!=='decline')run(3,obstacle==='vote'?'no':'yes');
    if(!['decline','vote'].includes(obstacle)){
      const reply=run(4);
      if(obstacle==='move')b.home=a.home;
      if(obstacle==='site')S.add('B','garden',b,1,'local');
      if(obstacle==='space')ctx.pixel.streetLife.mount=()=>null;
      reply.apply('pay','jev');
    }
    assert.equal(outside.balance,0);
    assert.equal(S.get(item.id),item);
    assert.equal(item.home,'A');
  }
});

test('boards can be preserved in place or dismantled. Walls have no relocation choices',()=>{
  const {S,item,nominate,run,outside}=boardFixture('mural');
  nominate('protect');run(2,'yes');run(3,'pay');
  assert.equal(item.protected,true);
  assert.equal(item.home,'A');
  assert.equal(item.partners.length,2);
  assert.equal(outside.balance,4);
  run(20,'remove');run(21,'yes');run(22,'pay');
  assert.equal(S.get(item.id),undefined);
  assert.equal(outside.balance,8);
  const f=fixture();
  f.S.add('A','graffiti',f.people[0],2,'local',{mount:'wall'});
  assert.ok(!Object.keys(f.run(1).options).some(k=>k.startsWith('move')));
});

test('an old save resolves the mounting before a vote, including an existing proposal, while paused',()=>{
  const {S,ctx,run,people:[a]}=fixture();
  const old=S.add('A','graffiti',a,2,'local',{painted:true});
  run(1,'protect');
  const snapshot=JSON.parse(JSON.stringify(S.serialize()));
  assert.equal(snapshot.items[0].mount,undefined);
  S.load(snapshot);
  ctx.time.paused=true;
  const rendered=[];
  ctx.pixel={streetLife:{mount:()=> 'board',sync:items=>rendered.push(items[0].mount)}};
  S.tick();
  assert.deepEqual(rendered,['board']);
  assert.equal(S.works.state.one.plan.mount,'board');
  ctx.time.paused=false;
  run(2,'yes');run(3,'pay');
  assert.equal(S.get(old.id).protected,true);
  assert.equal(S.get(old.id).mount,'board');
});

test('a neighbour can nominate a board and volunteer their own address, without bypassing the vote',()=>{
  const {S,run,item,people:[a,b],outside}=boardFixture();
  b.override=null;a.override='busy';
  const proposer=run(1,'move1');
  assert.equal(proposer.n,b);
  assert.equal(S.works.state.one.plan.accepted,true);
  a.override=null;
  assert.equal(run(2,'no').kind,'streetVote');
  assert.equal(S.get(item.id).home,'A');
  assert.equal(outside.balance,0);
});
