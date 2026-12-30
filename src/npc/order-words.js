import { ITEMS } from '../player/needs.js';
import { shareable } from './handover.js';

const aliases={
  tea:'teas?(?![ -](?:pots?|bags?|towels?|spoons?)\\b)|cuppas?',coffee:'coffees?|flat whites?',water:'waters?',cake:'cakes?|victoria sponge',
  sandwich:'(?:cheese (?:and|&) pickle )?sandwich(?:es)?',pastry:'pastr(?:y|ies)',fish_chips:'(?:fish|cod) (?:and|&) chips',
  ploughmans:"ploughman'?s",catfood:'cat food',chocolate:'chocolates?|choccy',
  newspaper:'gazette|newspapers?',groceries:'groceries|vegetable box',bbq:'barbecue box|bbq',
  eggs:'eggs?',jam:'jam|fruit preserve',bread:'bread|loaf',pint:'pints?(?: of bitter)?|bitter',
  pie:'(?:steak (?:and|&) ale )?pies?',scone:'(?:fruit )?scones?',chips:'chips',crisps:'crisps',
  umbrella:'umbrellas?',plasters:'plasters?',paracetamol:'paracetamol',flea_drops:'flea drops',
  magazine:'magazines?',paperback:'paperbacks?',scarf:'scar(?:f|ves)',socks:'socks'
};
const ids=[...new Set([...Object.keys(ITEMS).filter(shareable),...Object.keys(aliases)])].sort((a,b)=>b.length-a.length);
const patterns=ids.map(id=>[id,new RegExp('\\b(?:'+(aliases[id]||id.replaceAll('_',' ')+'s?')+')\\b','i')]);
const numbers=['zero','one','two','three','four','five','six','seven','eight','nine','ten','eleven','twelve'];
const count=/\b(\d+|zero|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\s*x?\b/;
const gift=/\b(?:here(?:'s|s| is| are| you (?:go|are)| ya go)|this is for you|(?:this|these|some|a|an|the|your) .{0,45} for you|you can have|i (?:give|hand|pass) you|take (?:this|these|my))\b/;
const order=/\b(?:(?:can|could|may) (?:i|we) (?:please )?(?:have|get|buy|order|take)|(?:i|we)(?:'d| would) like|(?:i|we)(?:'ll| will) (?:have|take)|(?:can|could|would|will) you (?:please )?(?:get|make|bring|serve|deliver|fetch|give)|(?:bring|serve|deliver|fetch|get|make) (?:me|us))\b/;
const asking=/\b(?:not|no|don't|dont|won't|can't|cannot|never|if|maybe|where|why|how much|how many|do you sell|do you have|do you want|would you like|can i give|can i offer|did you|should i|already|yesterday|tomorrow|recommend|tell me|costs?|prices?|think|remember|wonder|cancel|changed my mind|instead of|what is|what's|what about|when|was|were|said|is there)\b/;

// Prices and quantities are different questions. A pound sign, a concession
// or a proposed price must never turn into an instruction to buy.
export const pricing = /[£$€%]|\b(?:\d+p|pence|pounds?|how much|how dear|costs?|prices?|charge for|discounts?|deals?|cheaper|free of charge|refund|change for|afford)\b/i;
export function namedGoods(s){
  let rest=s;
  const matches=[];
  for(const [id,re] of patterns){
    if(!re.test(rest))continue;
    matches.push(id);rest=rest.replace(re,' ');
  }
  return {rest,matches};
}
export function quantity(s){
  const words=s.toLowerCase().replace(/\btable (?:number )?(?:\d+|one|two|three|four|five|six)\b/g,'table');
  const word=count.exec(words)?.[1];
  return /\b(?:a couple|a pair|one each)\b/.test(words)?2:word?Number.isNaN(+word)?numbers.indexOf(word):+word:1;
}

// Apply the same exclusions before the older pocket trade engine, too.
// It otherwise interprets "Did I give you tea?" as a request for tea back.
export function discussingGoods(text){
  const s=text.toLowerCase().replaceAll('’',"'");
  if(pricing.test(s)||/\b(?:perhaps|might|could have|in theory|say i|considering|thinking of|would it|would that|would you mind if|what if|later|next time|rather than|nevermind|nope|nah|forget it|decline|do you serve|have you got|in stock|only asking|just asking)\b/.test(s))return true;
  return asking.test(s)||/\b(?:did|didn'?t|could have|would have|should have|would i|could i give|will i|should we|shall i|might|suppose|imagine|hypothetically|earlier|last (?:time|night|week)|previously|gave|given|paid|ordered|bought|asked|forgot|meant|thought|told|never mind|no longer|do not|isn'?t|haven'?t|hasn'?t|would you mind if|i(?:'ve|ve| have) (?:just )?(?:got|had))\b/.test(s);
}

export function request(text,server){
  const s=String(text).toLowerCase().replaceAll('’',"'").replace(/\s+/g,' ').trim();
  if(!s||discussingGoods(s)||/\b(?:have you|has (?:he|she)|you (?:brought|delivered|served)|i had|you had|can i ask|just checking)\b/.test(s))return;
  const giving=gift.test(s)&&!s.includes('?')&&!/\b(?:bring|serve|deliver|order|can (?:i|we) (?:have|get)|(?:could|can|will|would) you|i (?:got|want|need|will)|i'?ll)\b/.test(s);
  const {rest,matches}=namedGoods(s);
  const table=/\b(?:table|sit(?:ting)?|seated|bring (?:it|them|that|those) over|eat in|drink in)\b/.test(s);
  const takeaway=/\b(?:take ?away|to go|take out|to take)\b/.test(s);
  const direct=order.test(s)||/^(?:please |pls )?(?:(?:i|we) want to order|bring|serve|deliver|order)\b/.test(s)||
    /\b(?:please|pls) (?:bring|deliver|serve)|\b(?:brought|delivered|served) (?:over|to|at)\b/.test(s);
  const bare=matches.length&&/^(?:\d+\s*x?|one|two|three|four|a|an|please|pls)\s+|\b(?:please|pls|to go|take ?away|for (?:me|us|the table))\b/.test(s)
    &&!rest.replace(/\b(?:\d+x?|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|a|an|x|couple|pair|cups?|mugs?|slices?|of|please|pls|to|take|go|away|takeaway|for|me|us|our|the|at|table|here|each|thanks|thank you)\b|[.,!?\s]/g,'');
  if(!giving&&(!server||!(bare||direct)||s.includes('menu')))return;
  if(giving&&!matches.length&&!/\b(?:here(?:'s|s| is| are) (?:your|the|a|an)|give you|hand you|pass you)\b/.test(s))return;
  const kind=giving?'give':'order',item=matches[0];
  if(matches.length!==1||/\b(?:and|or|plus|with (?:a|an|some|\d+|two|three|four))\b/.test(rest.replace(/\band (?:bring|deliver|serve|take)\b/g,'')))
    return {kind,error:matches.length?'One kind of item at a time, please.':'I can’t do that one. Could you name a single available item?'};
  const qty=quantity(s);
  if(!Number.isSafeInteger(qty)||qty<1||qty>12||/\d[.,]\d|[-+]\d|\b(?:dozen|hundred|thousand|\w+teen|\w+ty)\b/.test(s))
    return {kind,error:'Please ask for between one and twelve.'};
  return {kind,item,qty,table,takeaway};
}
