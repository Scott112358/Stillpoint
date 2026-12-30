import { country } from '../core/countryside.js';
import { parcels } from '../core/woodland.js';
import { speciesAt } from '../core/songbird.js';

// Resolve a saved subject against the public world. A personal note, a
// person's name or a changed title is never used as an interview prompt.
export function researchTitle(ctx,s){
  if(!s?.id||typeof s.id!=='string')return;
  const [key,place,item,extra]=s.id.split('/');
  if(extra||!place||place!==s.place||item&&key!=='prices')return;
  const p=parcels.find(p=>p.id===place),name=ctx.layout?.place?.(place)?.name;
  const matches=(topic,title)=>s.topic===topic&&title===s.title?title:undefined;
  if(key==='songbird'){
    if(p)return matches('birds','The '+speciesAt(ctx,p)+' at '+p.name);
    if(place==='school')return matches('birds','The robin in the playground');
  }
  if(key==='register'&&p)return matches('history','The land register at '+p.name);
  if(key==='archive'&&place==='library')return matches('history','Who reads the village history shelf?');
  if(key==='poll'&&place==='townhall')return matches('politics','The mayoral poll at the Village Hall');
  if(key==='front'&&name)return matches('architecture','Sketching the entrance to '+name);
  if(key==='sky'&&name)return matches('astronomy','Sun and moon heights from '+name);
  if(key==='machine'&&['barn','depot'].includes(place))
    return matches('machinery','The '+(place==='barn'?'tractors':'vans')+' of '+country[place].name);
  if(key==='prices'&&item&&ctx.econ?.shops?.[place]?.player&&ctx.econ.goods?.[item]?.name)
    return matches('economics',ctx.econ.goods[item].name+' prices at '+ctx.econ.shops[place].title);
  const animal={hare:'Hares',fox:'Foxes',doe:'Deer',duck:'Ducks',pigeon:'Pigeons',gull:'Gulls'}[key];
  if(animal&&(p||name))return matches(p?'wildlife':'birds',animal+' at '+(p?.name||name));
}
