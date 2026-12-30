import { villageText } from '../core/village-name.js';
import { goods } from '../rural/recipes.js';
import { GOODS } from './heirloom-goods.js';

// A proposed business selects a recipe, never arbitrary effects, prices or ledger IDs.
function line(id,name,price,input,units,qty,output,local=false){
  const food=typeof output==='number'?output:0, repair=output==='repair';
  const kind=food||repair?null:output;
  const description=food?'Eat at the stall · '+food+' hunger points.':
    repair?'Restore a carried household appliance to full working order.':
    GOODS[kind].name+' · '+GOODS[kind].description;
  const cost=Math.round(goods[input].price*units*100)/100;
  const source=units+' × '+goods[input].label+(local?' · local only':'');
  // Avoid buying a new piece here for less than the second-hand dealer would bid.
  const g=GOODS[kind];
  const floor=g?.price*(g?.category==='Keepsakes'?.8:.5)||0;
  const min=Math.max(.5,Math.ceil(price*2)/4,Math.ceil(floor*4+1)/4);
  return Object.freeze({id,get name(){return villageText(name);},price,input,units,qty,kind,food,repair,local,cost,source,get description(){return villageText(description);},min,max:price*2});
}
const shop=(name,...products)=>Object.freeze({name,products:Object.freeze(products)});
export const BUSINESSES=Object.freeze({
  jewellery:shop('Jewellery',
    line('thimble','Engraved silver thimble',8,'parts',2,1,'thimble'),
    line('locket','Pier silhouette locket',22,'parts',5,1,'locket'),
    line('ring','Signet ring with initials',65,'parts',14,1,'ring')),
  preserves:shop('Preserves',
    line('jamjar','Jar of orchard fruit jam',4,'fruit',5,2,'jamjar'),
    line('applejam','Spiced apple preserve on toast',2.5,'apple',6,3,16),
    line('berryjam','Strawberry jam tarts',3,'strawberries',3,3,19),
    line('chutney','Local orchard chutney bites',2,'fruit',4,3,14,true)),
  woodwork:shop('Timber toys & furniture',
    line('toyboat','Hand-carved Merrowby sailing boat',8,'planks',3,2,'toyboat'),
    line('blocks','Painted building blocks',5,'planks',2,2,'blocks'),
    line('trainset','Woodland branch line',10,'timber',2,1,'trainset',true),
    line('rocker','Hand-finished rocking chair',28,'planks',6,1,'rocker')),
  vintage:shop('Vintage clothing',
    line('scarf','Reworked striped scarf',6,'yarn',3,2,'scarf'),
    line('jacket','Recut tweed jacket',18,'clothes',1,1,'jacket'),
    line('cardigan','Restyled wool cardigan',10,'wool',2,1,'cardigan')),
  art:shop('Local art',
    line('sampler','Stitched skyline of Merrowby',9,'yarn',3,1,'sampler'),
    line('ship','Hand-painted harbour ship',10,'planks',2,1,'ship'),
    line('history','Illustrated history of the pier',6,'paper',6,2,'history')),
  repairs:shop('Appliance repairs',
    line('service','Appliance repair',6,'parts',2,1,'repair'),
    line('drivers','Small repair screwdriver set',4,'parts',1,1,'drivers'),
    line('toolbox','Reconditioned hand tools',12,'tools',1,1,'toolbox')),
  photography:shop('Photography',
    line('portrait','Market portrait in an album',7,'paper',4,1,'album'),
    line('postcards','Seafront postcard collection',4,'paper',4,2,'history'),
    line('camera','Restored box camera',15,'parts',4,1,'camera')),
  gardening:shop('Gardening',
    line('herbpot','Potted kitchen herbs',4,'seed',3,3,'herbpot'),
    line('garden','Allotment growing calendar',3,'paper',4,3,'garden'),
    line('birdbook','Garden wildlife guide',4,'paper',4,2,'birdbook'),
    line('smock','Gardener’s work smock',14,'clothes',1,1,'smock')),
  books:shop('Books & binding',
    Object.freeze({...line('used','Second-hand paperback',3,'paperback',1,1,'novel'),used:true,
      source:'Your own unprotected book',cost:0,description:'A physical copy with its previous owners and notes.'}),
    line('novel','Stitched railway mystery',5,'paper',5,2,'novel'),
    line('poems','Merrowby verse chapbook',4,'paper',5,2,'poems'),
    line('tales','Illustrated bedtime tales',7,'paperback',1,1,'tales',true)),
  gifts:shop('Personal gifts',
    line('recipebook','Family recipe notebook',6,'paper',6,1,'recipebook'),
    line('teddy','Hand-sewn teddy',8,'wool',2,1,'teddy'),
    line('musicbox','Carved music box',14,'planks',3,1,'musicbox')),
  food:shop('Street food',
    line('roast','Hot roast potatoes',3,'potato',5,3,29),
    line('fish','Grilled local catch',5,'fish',2,2,38,true),
    line('pie','Vegetable hand pies',3.5,'veg',5,3,30))
});

const motifs={pier:'Pier',robin:'Robin',orchard:'Orchard',lighthouse:'Lighthouse'};
export function special(business,variant){
  if(!variant||!Object.hasOwn(BUSINESSES,business)||!Object.hasOwn(motifs,variant.motif))return;
  const p=BUSINESSES[business].products.find(i=>i.id===variant.base);
  if(!p||p.used||!['pair','deluxe'].includes(variant.style))return;
  const pair=variant.style==='pair', title=motifs[variant.motif]+(pair?' pair':' deluxe')+' · '+p.name;
  const price=Math.max(p.min,Math.round(p.price*(pair?.9:1.25)*100)/100);
  const product=line('special',title,price,p.input,Math.ceil(p.units*(pair?2:1.5)),
    p.qty*(pair?2:1),p.food?p.food+(pair?0:3):p.repair?'repair':p.kind,p.local);
  return {...product,max:Math.round(product.max*100)/100,deluxe:!pair};
}

function grocery(id,name,food){
  return {id,name,food,legacy:true,qty:1,description:'Eat now · '+food+' hunger points.',source:'Covered Market shelves'};
}
export const ESTABLISHED={
  0:[grocery('fish','Market fish grill',32)],
  1:[grocery('groceries','Vegetable lunch box',26)],
  2:[grocery('apple','Apple',10),grocery('pear','Pear',10),grocery('banana','Banana',12),
    grocery('strawberries','Strawberries',14)],
  3:[line('cheese','Cheese tasting board',3,'cheese',1,3,17)],
  5:[line('bread','Fresh bread roll',1,'bread',3,3,15)],
  12:[line('tea','Milky tea',1.5,'milk',1,4,7)]
};
export function products(row){
  if(row?.type==='established')return ESTABLISHED[row.id]||[];
  if(!['lease','casual','shop'].includes(row?.type)||!Object.hasOwn(BUSINESSES,row.business))return [];
  const list=BUSINESSES[row.business].products, extra=special(row.business,row.variant);
  const trial=recipes(row.business).find(p=>p.key===row.trade?.trial?.key);
  const all=extra?[...list,extra]:list;
  return trial?[...all,trial]:all;
}

// Each prototype uses the same physical supplier and till as ordinary stock.
// The small runs below use one ingredient, in particular no generic orchard
// fruit silently turning into a strawberry preserve when the farm runs out.
const designs={
  preserves:[
    ['berry','jamjar','Summer strawberry jam',4.5,'strawberries',4,2],
    ['pear','jamjar','Golden pear preserve',3.5,'pear',9,2],
    ['apple','jamjar','Sharp apple jelly',3.25,'apple',8,2]],
  woodwork:[['dory','toyboat','Painted harbour dory',9,'planks',2],['reef','blocks','Stacking reef blocks',5,'timber',1]],
  vintage:[['cable','scarf','Cable knit muffler',7,'wool',1],['trim','cardigan','Contrast trim cardigan',11,'yarn',3]],
  art:[['tide','sampler','Stitched tide chart',10,'yarn',3],['sky','ship','Blue sky tall ship',12,'timber',1]],
  repairs:[['mini','drivers','Pocket driver kit',4,'parts',2],['bench','toolbox','Bench set in a timber chest',14,'timber',2]],
  photography:[['dusk','postcards','Dusk on the pier collection',5,'paper',3],['sepia','portrait','Sepia portrait album',8,'paper',5]],
  gardening:[['balcony','herbpot','Balcony herb selection',4,'seed',2],['birds','birdbook','Birds by the allotments',5,'paper',4]],
  books:[['rhyme','poems','Sea shanties in verse',4,'paper',3],['lantern','tales','Tales by lantern light',7,'paper',5]],
  gifts:[['patch','teddy','Patchwork bear',8,'clothes',1],['kitchen','recipebook','Kitchen garden journal',6,'paper',5]],
  food:[['wedge','roast','Crispy potato wedges',2.5,'potato',3,2,24],['pasties','pie','Mini garden pasties',3,'veg',3,2,26]],
  jewellery:[['wave','locket','Wave pattern locket',24,'parts',6],['leaf','thimble','Leaf engraved thimble',9,'parts',3]]
};
const ranges=new Map();
export function recipes(business){
  if(!Object.hasOwn(designs,business))return [];
  if(!ranges.has(business))ranges.set(business,designs[business].map(([key,base,name,price,input,units,qty=1,food])=>{
    const original=BUSINESSES[business].products.find(p=>p.id===base);
    return Object.freeze({...line('trial',name,price,input,units,qty,food||original.kind),key,base});
  }));
  return ranges.get(business);
}
