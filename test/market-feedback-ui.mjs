import test from 'node:test';
import assert from 'node:assert/strict';
import { feedbackBook, publicity, counterTalk, trialFirst } from '../src/ui/market-feedback.js';
import { marketView } from '../src/ui/market-view.js';
import { pitch } from '../src/town/market-leases.js';

class Element {
  constructor(tag){Object.assign(this,{tag,children:[],textContent:'',style:{},dataset:{},isConnected:true});}
  replaceChildren(){this.children=[];}
  focus(){}
  setAttribute(k,v){this[k]=v;}
  getContext(){return {fillRect(){},createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData(){}};}
  append(child){this.children.push(child);}
  add(o){this.append(o);}
  *all(){yield this;for(const child of this.children)yield*child.all();}
  text(){return [...this.all()].map(e=>e.textContent).join(' ');}
  click(label){
    const b=[...this.all()].find(e=>e.tag==='button'&&e.text().trim().includes(label));
    assert.ok(b,'Missing button '+label);b.onclick();
  }
}
function scene(t){
  const {document,Option}=globalThis;
  globalThis.document={createElement:tag=>new Element(tag),createDocumentFragment:()=>new Element('fragment')};
  globalThis.Option=class extends Element{constructor(text){super('option');this.textContent=text;}};
  t.after(()=>{for(const [k,v] of Object.entries({document,Option}))if(v)globalThis[k]=v;else delete globalThis[k];});
  const calls=[],content=new Element('div'),n={id:'artist',name:'Fran'};
  const row={...pitch(4),owner:'player',name:'Orchard Lane',business:'preserves',due:604800,
    brand:{motif:'Apple',name:'Apple · Orchard Lane',artist:'Fran',person:'secret-id'},
    trade:{sales:3,revenue:15,costs:2,promotion:9,lots:[],local:3,imported:1,
      trial:{name:'Sharp apple jelly',key:'apple',sold:1,made:2,revenue:3.25,cost:2}}};
  const offer=Object.freeze({channel:'paper',label:'Gazette · Sharp apple jelly',detail:'£6 on publication'});
  const M={list:()=>[row],of:()=>row,history:[],get:()=>row,isOpen:()=>true,seller:()=>'player',
    trade:{offers:()=>[{id:'trial',stock:1,home:0,price:3.25}]},
    culture:{
      review:()=>({attempts:2,turnouts:4,misses:1,heard:[{t:100,name:'Sharp apple jelly',text:'More apples please.'}],
        notes:[{t:120,text:'A visitor preferred not to comment.'}]}),
      customers:()=>[{id:'seen',name:'Al',canAsk:true},{id:'declined',name:'Bo',canAsk:false}],
      ask:(actor,r,id)=>calls.push(['ask',actor,r,id]),
      options:()=>[{key:'adopt',label:'Keep making',detail:'Use this recipe.'}],
      choose:(actor,r,k)=>calls.push(['choose',actor,r,k]),
      replies:()=>[{key:'later',label:'Just looking today.'}],
      feedback:(actor,r,k)=>calls.push(['feedback',actor,r,k]),
      list:()=>[{t:30,text:'A friend recommended a jar.',source:'secret-id'}],
      trends:()=>[{business:'preserves',count:3,name:'Summer strawberry jam'}]},
    voice:{view:(r,quote=true)=>{calls.push(['view',quote]);return {brand:r.brand,campaigns:[],offers:quote?[offer]:[]};},
      commit:q=>calls.push(['commit',q])}};
  const ctx={town:{market:M},npcs:{get:()=>n},time:{worldSeconds:300}};
  return {ctx,row,M,n,content,offer,calls,run(){},choose(){}};
}
test('Public replies show the label credit, with no customer names, private evidence or business figures',t=>{
  const v=scene(t);v.row.owner='merchant';
  counterTalk(v,false);
  assert.match(v.content.text(),/Label by Fran/);
  assert.doesNotMatch(v.content.text(),/More apples|A visitor|secret-id|sold|£/);
  v.content.click('Just looking');
  assert.deepEqual(v.calls,[['feedback','player',v.row,'later']]);
  v.M.seller=()=>null;v.content.replaceChildren();counterTalk(v,false);
  assert.doesNotMatch(v.content.text(),/Give feedback/);
});
test('The notebook distinguishes a declined question from a response and keeps trials first without repricing stock',t=>{
  const v=scene(t);feedbackBook(v);
  assert.match(v.content.text(),/1 sold of 2 made · £3.25 taken · £2.00 materials/);
  assert.match(v.content.text(),/More apples please/);
  assert.doesNotMatch(v.content.text(),/Ask Bo/);
  v.content.click('Ask Al');v.content.click('Keep making');
  assert.deepEqual(v.calls,[['ask','player',v.row,'seen'],['choose','player',v.row,'adopt']]);
  const input=[{id:'jam'},{id:'trial'}];
  assert.deepEqual(trialFirst(input),[input[1],input[0]]);
});
test('Paid campaigns require confirmation and commit the unmodified offer once',t=>{
  const v=scene(t);publicity(v);
  v.content.click('Gazette');
  assert.deepEqual(v.calls,[['view',true]]);
  v.content.click('Confirm · Gazette');
  assert.equal(v.calls.length,2);
  assert.equal(v.calls[1][1],v.offer);
});
test('Observer separates personal shopping, aggregate trends, experiments and promotion without generating offers',t=>{
  const v=scene(t);
  const view=focus=>marketView(v.ctx,v.n,{marketFocus:focus}).text();
  assert.match(view('stall'),/Trading profit · £4.00/);
  assert.match(view('people'),/friend recommended/);
  assert.match(view('trends'),/3 buyers/);
  assert.doesNotMatch(view('trends'),/friend recommended|secret-id/);
  assert.match(view('ideas'),/A visitor preferred not to comment/);
  assert.match(view('ads'),/Label by Fran/);
  assert.deepEqual(v.calls,[['view',false]]);
});
