import test from 'node:test';
import assert from 'node:assert/strict';
import { perspectives } from '../src/ui/perspectives.js';

// Minimal text tree for this reader. Keyboard, layout and the Observer's
// refresh cycle are exercised separately in Chrome.
class Element {
  constructor(){this.dataset={};this.children=[];this.textContent='';}
  append(...parts){this.children.push(...parts);}
  read(){return [this.textContent,...this.children.map(c=>c.read())].join(' ');}
}
globalThis.document={createElement:()=>new Element(),createDocumentFragment:()=>new Element()};
globalThis.Option=class extends Element{constructor(caption){super();this.textContent=caption;}};

function scenario(){
  const [anna,bea,cara,secret]=['Anna','Bea','Cara','Secret'].map((first,i)=>({id:'npc_'+i,name:first,first}));
  const roster=[anna,bea,cara];
  const entry={event:'case-5',version:'theft',topic:'theft',mode:'seen',text:'A missing bag.',
    confidence:.96,t:3600,day:1,chain:[],reaction:'I should help.',private:true,about:[secret.id]};
  const heard={...entry,mode:'heard',chain:[cara.id,secret.id],source:cara.id,private:false,
    text:'It was a purse.',reaction:'I wonder.',conflict:true,doubted:true};
  const minds=new Map([[anna.id,[entry]],[bea.id,[heard]]]),sent=new Map();
  const reads=[];
  const knowledge={
    list(id,{event}={}){reads.push(id);return (minds.get(id)||[]).filter(a=>!event||event===a.event);},
    told(id,other,event){return (sent.get(id)||[]).filter(a=>!event||event===a.event);}
  };
  const ctx={minds:{knowledge},time:{worldSeconds:3700},npcs:{list:[...roster,secret]}};
  const view=(state={},note)=>perspectives(ctx,anna,roster,state,note).read();
  return {anna,bea,cara,secret,entry,heard,minds,sent,reads,ctx,view};
}
test('Only a selected peer contributes personal details, and only for that event',()=>{
  const {bea,cara,minds,reads,entry,view}=scenario();
  minds.get(bea.id).push({...entry,event:'case-6',text:'Unrelated incident.'});
  const state={};
  const own=view(state);
  assert.match(own,/Private/);
  assert.doesNotMatch(own,/It was a purse|I wonder|Secret|npc_|case-/);
  state.other=bea.id;
  const both=view(state);
  assert.match(both,/From someone else → Cara/);
  assert.match(both,/It was a purse/);
  assert.match(both,/Doubts this · Conflicting accounts/);
  assert.doesNotMatch(both,/Secret|Unrelated incident|npc_|case-/);
  assert.equal(reads.filter(id=>id===cara.id).length,1);
  assert.ok(!reads.includes('player'));
});
test('Speaker can recall a refusal and a lie without quoting a withheld account',()=>{
  const {anna,bea,entry,sent,view}=scenario();
  sent.set(anna.id,[{...entry,to:bea.id,text:'Suppressed detail.',withheld:true,reason:'unease'},
    {...entry,to:'player',lie:true,quote:'Nothing happened.',channel:'call',challenged:true}]);
  const text=view();
  assert.match(text,/To Bea/);
  assert.match(text,/Held back · Motive · unease/);
  assert.match(text,/To the visitor/);
  assert.match(text,/Chose to lie · Challenged/);
  assert.match(text,/Nothing happened/);
  assert.doesNotMatch(text,/Suppressed detail/);
});
test('Graph focus selects the matching event; only linked plans and outcomes appear',()=>{
  const {ctx,anna,minds,entry,view}=scenario();
  minds.get(anna.id).push({...entry,t:5400,event:'other',text:'Another account.'});
  const plan={day:1,goal:'Go and ask.',link:'ask',status:'failed',evidence:[{event:entry.event}]};
  const prior={...plan,goal:'Unrelated plan.',evidence:[{event:'other'}]};
  ctx.town={agency:{of:()=>({plan,prior,log:[{link:'other',outcome:'done',text:'Unrelated success.'},
    {link:'ask',outcome:'failed',text:'Nobody was there.'}]})}};
  const text=view({},'account/case-5/theft/'+anna.id);
  assert.match(text,/Blocked Go and ask/);
  assert.match(text,/Nobody was there/);
  assert.doesNotMatch(text,/Unrelated/);
});
test('An expired memory cannot silently switch the comparison to another event',()=>{
  const {anna,minds,entry,view}=scenario();
  const state={};view(state);
  minds.set(anna.id,[{...entry,event:'next'}]);
  assert.match(view(state),/account has faded/);
  minds.clear();
  assert.match(view(state),/No personal accounts yet/);
});
