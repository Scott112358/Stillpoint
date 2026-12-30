// Only the latest player line can authorise an errand. A model may choose
// whether to accept a recognised request, never invent an item or quantity.
import { ITEMS } from '../player/needs.js';
import { supportQuestion } from './support-talk.js';

const words=s=>s.toLowerCase().replaceAll('’',"'").replace(/\s+/g,' ').trim();
const alias={
  milk:'(?:(?:pints?|cartons?|bottles?) of )?milk',bread:'(?:loaf|loaves)(?: of bread)?|bread',
  water:'(?:(?:bottles?|packs?) of )?water',newspaper:'papers?|gazettes?|newspapers?',
  coffee:'coffee|flat white',tea:'tea|cuppa',pastry:'pastries|pastry',fish_chips:'(?:cod|fish) (?:and|&) chips',
  catfood:'cat food',groceries:'groceries|vegetable box',formula:'(?:infant|baby) formula',
  sandwich:'sandwich(?:es)?',crisps:'crisps',strawberries:'strawberries',bbq:'bbq|barbecue box'
};
const labels=Object.keys(ITEMS).filter(id=>/^[a-z_]+$/.test(id)&&
  (ITEMS[id].food>0||['formula','nappies','catfood','cat_treats','newspaper','groceries'].includes(id)));
const itemPatterns=labels.sort((a,b)=>(alias[b]||b).length-(alias[a]||a).length)
  .map(id=>[id,new RegExp('\\b(?:'+(alias[id]||id.replaceAll('_',' '))+')s?\\b','g')]);
const counts=['zero','one','two','three','four','five','six','seven','eight','nine','ten','eleven','twelve'];
const quantityList=/\b(?:a|an|the|some|a couple of|a pair of|\d+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\s+#/g;
const quantity=/\b(a couple of|a pair of|\d+|zero|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)(?: x|x)?\s*$/;
const namedPlaces=[
  [/\b(?:patel'?s?|corner ?shop)\b/,'cornershop'],[/\b(?:tidemark|supermarket)\b/,'supermarket'],
  [/\b(?:rise bakery|bakery)\b/,'bakery'],[/\b(?:café|cafe|kettle & crumb)\b/,'cafe'],
  [/\b(?:chippy|chip shop)\b/,'chippy'],[/\b(?:stopped clock|pub)\b/,'pub']
];
const home=/\b(?:on (?:your|the|ur) way (?:back|home)|(?:heading|go|going|walk|walking|head|get|come) home|after (?:work|your shift)|homeward|way back from work)\b/;
const ask=/\b(?:(?:can|could|will|would|wouldn'?t) (?:you|u|ya)|would you mind|any chance (?:of|you)|do (?:me|us) a favour|please|pls|mind (?:getting|picking|grabbing|fetching))\b/;
const shopping=/\b(?:pick(?:ing)? (?:me |us )?up|pick .* up|grabb?ing|grab|get(?:ting)?|buy(?:ing)?|fetch(?:ing)?|collect(?:ing)?|bring(?:ing)?|nip(?:ping)? (?:to|into)|pop(?:ping)? (?:to|into)|stop(?:ping)? (?:at|by)|swing(?:ing)? by|shop(?:ping)? for)\b/;
const give=/\b(?:give|pass|hand|bring|spare|save|keep|hold (?:on to|onto)|drop off)\b/;
const history=/\b(?:did (?:you|we)|have you|remember|already|yesterday|before|earlier|last time|i asked|have (?:we|i)|you said|promised|planned|i thought|we agreed|had you|used to)\b/;
const condition=/\b(?:what if|if (?:i|we|you|they|it)|would (?:it|that)|suppos(?:e|ing)|imagine|hypothetically|maybe|perhaps|would have|were to|might|should i|could i|why would|how (?:much|many)|where (?:can|would|could|do)|example|say that)\b/;
const no=/\b(?:don'?t|do not|not|never|can'?t|won'?t|shouldn'?t|wouldn'?t|no need|no thanks|without|forget|avoid|skip)\b/;
const cancel=/\b(?:cancel|call off|forget|scrap|stop|never ?mind|leave it|changed my mind|don'?t (?:bother|buy|pick|get|bring|grab|need)|no need|no longer need)\b/;
const revise=/\b(?:instead|actually|rather than|make (?:that|it)|change|swap|add|as well|too|also|another|on second thoughts?)\b/;
const query=/\b(?:how(?:'s| is| did| are)|what happened|where(?:'s| is| are)|what about|any (?:news|luck|update|progress)|still (?:on|going|trying|doing)|why|what(?:'s| is| did| do) (?:happening|the (?:plan|hold|problem)|left|unfinished|outstanding|you|your)|did you|have you|were you|do you remember|are you|update me|progress|what went wrong|when (?:will|can|are)|managed|where are we up to|remind me)\b/;

function basket(text){
  let rest=text;
  const items=[];
  for(const [id,re] of itemPatterns){
    rest=rest.replace(re,(word,start)=>{
      const amount=rest.slice(0,start).match(quantity)?.[1];
      const qty=!amount?1:amount.startsWith('a ')?2:counts.includes(amount)?counts.indexOf(amount):Number(amount);
      items.push({id,qty});
      return '#'.repeat(word.length);
    });
  }
  return {items,rest};
}

const same=(a,b)=>a.length===b.length&&a.every(i=>b.some(j=>j.id===i.id&&j.qty===i.qty));
const clarify=say=>({op:'say',say});
const ref=/\b(?:(?:the|my|our) shopping|shopping list|your list|errand|mission|favour|promise|our (?:deal|arrangement)|(?:that|my) (?:job|task|thing|request)|my stuff)\b/;
const ambiguous=/\b(?:tomorrow|tonight|next week|later this week|on (?:monday|tuesday|wednesday|thursday|friday|saturday|sunday)|at \d|by \d)\b/;

export function readFavour(ctx,n,input,channel='face'){
  const C=ctx.commitments;
  if(!C||!input||ctx.town?.support&&supportQuestion(input))return;
  const text=words(input);
  const active=C.active(n),current=active?.requester==='player'?active:null;
  const {items,rest}=basket(text);
  const match=r=>r?.items?.some(i=>items.some(j=>j.id===i.id));
  const refer=ref.test(text)||/\b(?:it|them|that|those|yours|what i asked)\b/.test(text);
  const goal=home.test(text)?'home':null;
  const explicit=shopping.test(text)||give.test(text);
  const asking=ask.test(text)||/^(?:pick|grab|get|buy|fetch|bring|collect|give|pass|hand|save|keep|nip|pop|swing|stop)\b/.test(text);
  const changing=current&&revise.test(text)&&(items.length||refer||goal)&&
    (asking||/^(?:actually(?:,| )+)?(?:change|swap|make (?:it|that)|add)\b/.test(text)||
      /\b(?:instead|as well|too|another)\b/.test(text)&&!/\b(?:i|i've|my|it's|is|was|were|you)\b/.test(text));
  const cancelAsked=current&&cancel.test(text)&&(match(current)||!items.length&&(refer||/^(?:please )?(?:cancel|never ?mind|don'?t bother|no need)[.! ]*$/.test(text)));
  if(cancelAsked&&!condition.test(text)&&!history.test(text)&&!query.test(text)&&
    !/\b(?:don'?t|do not|not|never) (?:cancel|forget|stop|scrap)|\bstop (?:by|at|off)|\b(?:do|can|could|should|would|must) (?:i|we|they)\b/.test(text))
    return {op:'cancel',id:current.id};
  if(current&&/\b(?:give|hand|pass|bring) (?:me|it|them|that)|\b(?:can|could|may) i have\b/.test(text)&&
      (match(current)||refer)&&!history.test(text)&&!condition.test(text)&&!no.test(text)&&!changing&&!goal)
    return {op:channel==='face'?'deliver':'status',record:current};
  const related=items.length||ref.test(text)||current&&(refer||/^(?:any (?:luck|news|update|progress)|how(?:'s| is) it going|what went wrong|what(?:'s| is) (?:left|unfinished|outstanding))\b/.test(text));
  if(current&&/\b(?:don'?t|do not) (?:forget|cancel|scrap)\b/.test(text)&&(match(current)||refer))return {op:'status',record:current};
  const receipt=/\b(?:who paid|what do i owe|have i paid|did i pay|who gave|was it me who gave|what did (?:it|that|this) cost|how much (?:do i owe|did you (?:pay|spend)|did (?:it|that|the .+) cost|was (?:it|that|the .+)))\b/.test(text);
  const followup=/\b(?:did you (?:manage to )?(?:get|buy|collect|pick up) (?:it|them)|have you (?:got|bought|collected) (?:it|them)|what happened (?:with|to) (?:it|that)|how did (?:it|that) go)\b/.test(text);
  const status=/\b(?:status|any updates|how far along|what remains)\b/.test(text);
  if((receipt||followup||related&&(query.test(text)||history.test(text)||status))&&(!asking||history.test(text))&&(!condition.test(text)||receipt)&&
      !/\b(?:i(?:'ve|ve| have)? (?:just |already )?(?:given|gave|handed)|got mine|is your tea)\b/.test(text)){
    const records=C.history(n).filter(r=>r.requester==='player'&&(!items.length||match(r)));
    const past=/\b(?:yesterday|last time|earlier|did you (?:buy|get|pick)|remember (?:getting|buying))\b/.test(text);
    const r=((past||receipt||followup)&&records.find(r=>r.status!=='declined'))||records[0];
    if(!items.length&&!ref.test(text)&&!current&&(!r||ctx.time.worldSeconds-r.updated>(followup?86400:3600)))return;
    if(r)return {op:'status',record:r};
    if(ref.test(text)||/\b(?:promised|i asked|go to the shop|pick up|did you buy)\b/.test(text))
      return clarify("I don't remember agreeing to that. What did you need?");
  }
  const marker=goal||/\b(?:from (?:the |a )?(?:shop|corner ?shop|bakery|supermarket)|pick(?:ing)? (?:me |us )?up|grab(?:bing)? me|shop(?:ping)? for|on your way|buy(?:ing)? (?:me|us)|while you|later|when you|for me|for us)\b/.test(text);
  const place=namedPlaces.find(([pattern])=>pattern.test(text))?.[1];
  const atCounter=channel==='face'&&n.inside&&n.spot?.kind==='counter';
  if(!changing&&(!asking||!explicit||atCounter&&!goal&&!place&&!/\blater\b/.test(text)))return;
  if(!marker&&!changing&&!place&&!(items.length&&/\b(?:pick .* up|get (?:me|us)|fetch|buy|collect|save|keep|drop off|grab|spare)\b/.test(text))&&
    !(items.some(i=>['milk','bread','eggs','groceries'].includes(i.id))&&/\b(?:get|getting|bring)\b/.test(text)))return;
  if(!items.length&&!changing&&!goal&&!/\b(?:pick up|shopping|errand|bring me something)\b/.test(text))return;
  if(history.test(text)||no.test(text)||condition.test(text)||/\b(?:i will|i'?ll|let me|i can|let'?s|shall we|come with me|with me|tell|text|ask (?:him|her|them))\b/.test(text))
    return current&&match(current)?{op:'status',record:current}:clarify("I haven't arranged a new errand. If you need something, just ask.");
  if(ambiguous.test(text))return clarify("I can't promise a timed delivery. Would you like me to try on my way home instead?");
  if(/\b(?:repay|pay you|pay back|owe|money|reimburse|charge|borrow|lend|loan|refund)\b|£/.test(text))
    return clarify("Let's leave money out of it. I can only offer a gift if I can afford it.");
  if(!items.length&&!changing)return clarify("Could you ask again with an item I can get, like milk or bread?");
  if(/\b(?:oat|almond|soy|soya|lactose[- ]free|skimmed|semi[- ]skimmed|coconut|powdered) milk\b/.test(text))
    return clarify("I only know where to buy ordinary milk. I wouldn't want to get the wrong one.");
  const masked=rest.replace(quantityList,' #').replace(/\band (?:get|buy|grab|fetch|pick up)\b/g,'');
  if(/\b(?:or|except)\b|\b(?:plus|and)\s+(?:[a-z]+)(?=\s|$|[?!.])|[a-z]\s+(?:and|plus)\s+#/.test(masked)||
    /\b(?:dozen|hundred|thousand|half|several|\w+teen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)\b|\d[.,]\d|[+-]\d/.test(rest)||
    items.some(i=>!Number.isInteger(i.qty)||i.qty<1||i.qty>12)||new Set(items.map(i=>i.id)).size!==items.length)
    return clarify("I didn't catch the full list. Could you give me the items and quantities again?");
  let list=items;
  if(changing){
    if(!items.length){
      const amt=text.match(/\b(?:make (?:it|that)|change it to) (\d+|one|two|three|four|five|six)\b/)?.[1];
      if(!amt||current.items.length!==1)return clarify('Could you repeat the new list for me?');
      list=[{id:current.items[0].id,qty:counts.indexOf(amt)>0?counts.indexOf(amt):Number(amt)}];
    }else if(items.length>1&&/\b(?:instead of|rather than|swap|change)\b/.test(text)){
      const reverse=/\b(?:instead of|rather than)\b/.test(text);
      const parts=text.split(reverse?/\b(?:instead of|rather than)\b/:/\b(?:for|to|with)\b/);
      const old=basket(parts[reverse?1:0]||'').items,added=basket(parts[reverse?0:1]||'').items;
      if(parts.length!==2||old.length!==1||!added.length||!current.items.some(i=>i.id===old[0].id))
        return clarify('Could you repeat the new list for me?');
      list=[...current.items.filter(i=>i.id!==old[0].id).map(({id,qty})=>({id,qty})),...added];
    }else if(/\b(?:too|also|add|as well|another)\b/.test(text)){
      list=current.items.map(({id,qty})=>({id,qty}));
      for(const item of items){
        const old=list.find(i=>i.id===item.id);
        if(old)old.qty+=item.qty;else list.push(item);
      }
    }
  }
  const fromPocket=give.test(text)&&!/\b(?:buy|pick|shop|fetch|grab|get)\b/.test(text)&&!goal&&!place;
  const kind=changing?current.kind:fromPocket?'give':'shop';
  const spec={kind,requester:'player',items:list,place:place||current?.shop||null,when:goal||current?.when||'soon'};
  if(current){
    if(same(list,current.items)&&spec.when===current.when&&(!place||place===current.shop))return {op:'status',record:current};
    if(!changing)return clarify("I've already got an errand for you. Do you want to add this or change it instead?");
    spec.replace=current.id;
  }
  return {op:'request',spec};
}
