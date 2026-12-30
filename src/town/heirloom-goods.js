import { villageText } from '../core/village-name.js';
// Prices are guide prices for a sound example. Stock, wear and notes belong to each object.
export const GOODS = {};
const functions = {
  clean: ['Clean the room',4,'Clear household dust and lift spirits.'],
  wash: ['Run a quick wash',4,'Take up to an hour off a current laundry load.'],
  cook: ['Set out for cooking',2,'Make the next home-cooked meal more satisfying.'],
  wear: ['Put on',2,'Protect clothes underneath from everyday dirt.'],
  play: ['Play',2,'Lift spirits and share play with a child at home.'],
  mend: ['Mend something',8,'Improve a worn household possession by 15 points.'],
  read: ['Read',1,'Unwind with a good read.'],
  rest: ['Take a break',3,'Catch your breath and regain energy.'],
  remember: ['Reminisce',1,'Lift spirits and strengthen a personal attachment.'],
  watch: ['Watch the garden',2,'Slow down and unwind with a view of wildlife.']
};
function range(category,effect,items){
  const [use,wear,description]=functions[effect];
  for(const [kind,name,price,heavy=false] of items){
    GOODS[kind]=Object.freeze({get name(){return villageText(name);},price,heavy,category,effect,use,wear,description});
  }
}

range('Home','clean',[
  ['vacuum','Cylinder vacuum cleaner',7,true],['upright','Upright bagless vacuum',12,true],
  ['sweeper','Carpet sweeper',3],['brush','Beech dustpan and brush',1]
]);
range('Home','wash',[
  ['washer','6 kg washing machine',24,true],['tub','Twin-tub washer',18,true],
  ['washerdryer','Slimline washer-dryer',36,true]
]);
range('Home','rest',[
  ['chair','Fireside armchair',14,true],['quilt','Hand-pieced patchwork quilt',7],
  ['blanket','Welsh wool blanket',10],['footstool','Needlepoint footstool',5,true],
  ['cushion','Faded velvet cushion',2],['rocker','Oak rocking chair',22,true]
]);
range('Kitchen','cook',[
  ['recipebook','Handwritten family recipe book',4],['baking','Cakes for the village fête',1],
  ['supper','One-pot suppers',2],['fishbook','Cooking the north-west catch',2],
  ['pan','Cast-iron frying pan',5],['scales','Brass kitchen scales and weights',8],
  ['dish','Enamel pie dish',2],['bowl','Cane mixing bowl',3],
  ['pot','Lidded casserole',4],['mixer','Retro stand mixer',15,true]
]);
range('Kitchen','rest',[
  ['teapot','Brown Betty teapot',3],['mug','Stoneware seaside mug',1],['flask','Tartan vacuum flask',2]
]);
range('Clothing','wear',[
  ['scarf','Hand-knitted striped scarf',2],['coat','Waxed cotton coat',9],
  ['cardigan','Cable-knit cardigan',4],['apron','Striped butcher’s apron',2],
  ['smock','Fisherman’s smock',5],['raincoat','Yellow rain mac',4],
  ['jumper','Fair Isle jumper',5],['fleece','Walking fleece',3],
  ['jacket','Tweed hacking jacket',8],['shawl','Crocheted shawl',3],
  ['overall','Blue boiler suit',5]
]);
range('Toys','play',[
  ['teddy','Threadbare jointed teddy',2],['trainset','Wooden train set',5],
  ['blocks','Tin of building blocks',2],['puppet','Badger hand puppet',1],
  ['doll','Rag doll in gingham',2],['marbles','Bag of glass marbles',1],
  ['farm','Painted wooden farm',4],['engine','Clockwork steam engine',7],
  ['jigsaw','Merrowby pier jigsaw',1],['rockinghorse','Dapple grey rocking horse',18,true]
]);
range('Books','read',[
  ['annual','Dog-eared comic annual',1],['novel','Railway mystery paperback',1],
  ['atlas','Clothbound county atlas',4],['poems','Pocket book of poems',2],
  ['history','Merrowby through postcards',3],['tales','Illustrated bedtime stories',2],
  ['garden','Allotment almanac',1],['seabirds','Gulls, terns and waders',2],
  ['walks','Canal walks in Cheshire',2]
]);
range('Workshop','mend',[
  ['toolbox','Steel toolbox and hand tools',8],['drivers','Stubby screwdriver set',2],
  ['sewing','Wicker sewing basket',3],['machine','Hand-cranked sewing machine',16,true],
  ['darning','Darning mushroom and wool',1],['joiner','Joiner’s tool roll',6],
  ['spanners','Set of ring spanners',4]
]);
range('Outdoors','watch',[
  ['binoculars','Leather-cased binoculars',10],['scope','Brass pocket telescope',18],
  ['birdbook','Garden bird spotter’s guide',1],['camera','Box camera',9]
]);
range('Outdoors','rest',[
  ['deckchair','Striped folding deckchair',6,true],['rug','Picnic rug',3]
]);
range('Keepsakes','remember',[
  ['locket','Silver oval locket',22],['pocketwatch','Engraved pocket watch',42],
  ['album','Photograph album with tissue leaves',5],['ring','Gold signet ring',65],
  ['clock','Chiming mantel clock',32],['letters','Bundle of seaside letters',3],
  ['brooch','Whitby jet brooch',16],['thimble','Silver thimble',7],
  ['musicbox','Inlaid musical box',13],['ship','Clipper in a bottle',8],
  ['medal','Enamel swimming medal',4],['sampler','Framed alphabet sampler',9],
  ['tin','Coronation biscuit tin',2],['dog','Staffordshire spaniel',11]
]);
range('Leisure','play',[
  ['chess','Boxwood chess set',4],['cards','Twin pack of playing cards',1],
  ['dominoes','Double-six dominoes',2],['draughts','Folding draughts board',3],
  ['bowls','Tabletop bowls',2]
]);
range('Leisure','rest',[
  ['radio','Portable transistor radio',6],['gramophone','Wind-up gramophone',35,true],
  ['player','Portable record player',18,true],['guitar','Three-quarter acoustic guitar',12]
]);
// Produced by a trader. These enter resale stock only when a real owner parts with them.
for(const [id,name,price,category,effect,use,wear,description] of [
  ['toyboat','Hand-carved wooden sailing boat',6,'Toys','play','Play',2,'Sail the toy boat and share a game at home.'],
  ['jamjar','Homemade preserve jar',3,'Kitchen','spread','Have a helping',1,'Three helpings of fruit preserve. Keep the jar afterwards.'],
  ['herbpot','Windowsill herb pot',4,'Outdoors','tend','Tend the herbs',2,'Tend daily. Harvest fresh leaves every third tending.']
])GOODS[id]=Object.freeze({name,price,category,effect,use,wear,description,heavy:false,marketOnly:true});
Object.freeze(GOODS);
