import { recipes, goods } from '../../rural/recipes.js';

const notes = [
  ['fell','The Marked Trunk','Managed forestry',
    'We used to mark the whole row. Now a single chalk ring does the job. At the end of the shift there are four lengths on the rack and one bare patch to see to.',
    'Choose an open managed grove in clear weather. Leave the reserves untouched. Only one tree can be cut here in 24 hours and the last stump must have a replacement.'],
  ['replant','A Peg for Next Fortnight','Managed forestry',
    'The planting team ties a date to each peg. A tree planted on day six joins the mature stand on day twenty. Until then it stays off the cutting list.',
    'Bring a pack of seed to the bare stump. Another mature trunk can be marked once the daily cutting interval ends.'],
  ['saw','Two Through the Saw','Sawmill',
    'Four lengths arrive together. We put two aside, saw the first pair into six boards and write the finishing time on a slate by the blade.',
    'Allow 45 minutes after the first run before another. The two runs together provide twelve planks, enough wood for three pieces of furniture.'],
  ['cabinet','The Empty Hinge Drawer','Workshop',
    'We had boards for three cupboards and fittings for one. The new apprentice looked in the hinge drawer before promising a date to the customer.',
    'Reserve four planks and one unit of metal parts for each piece of furniture. Wait two hours between runs.'],
  ['fabricate','Handles and Heads','Factory',
    'Three worn machines were waiting for kits. The last board in our yard was enough for all three, provided the parts arrived from the salvage yard.',
    'Pair two units of parts with one plank. Three tool kits leave the line and can travel separately to workshops needing repairs.'],
  ['gallery_print','Six Copies Before Tea','Gallery',
    'Our first little exhibition had no catalogue. At the next one, six readers left with a magazine each. We had put the ink on order a day earlier.',
    'Use one plank to frame the artwork on site, then three paper and one ink to publish six magazines. Allow an hour between runs.'],
  ['land_fish','Twelve at the Steps','Boathouse',
    'A catch brought in at six in the morning must find a kitchen before midnight. On foggy mornings we leave the landing list blank.',
    'A full landing supplies two batches of fish and chips. At 25 condition or below, refit the fishing boat with one plank and a tool kit for £6.'],
  ['wheat_sow','Grain in the Furrow','Wheat field',
    'A dry summer day usually sees a crop through. In winter we keep checking the field instead of promising a date to the miller.',
    'Sow an empty field with one seed pack. Ordinary rain helps the crop grow. Leave planting until the storm passes.'],
  ['wheat_harvest','A Sack for the Flock','Wheat field',
    'Twenty-four measures will keep the mill busy for six runs. Take four away to feed livestock and the miller gets five.',
    'Harvest within two days of ripening. Keep the seed pack apart from grain being dispatched.'],
  ['vegetables_sow','One Empty Bed','Vegetable beds',
    'An empty bed took one pack of seed. A neighbour with a half-grown crop offered to share a second pack, but there was nowhere left to put it.',
    'Wait until the last crop has been lifted or lost. A growing crop blocks the next planting shift.'],
  ['vegetables_harvest','Two Baskets Each','Vegetable beds',
    'The packing table had sixteen vegetables on one side and sixteen potatoes on the other. Five grocery batches would leave one of each for another order.',
    'Send vegetables first if space is tight. They keep for four days and potatoes for six.'],
  ['orchard_sow','Under the Blossom','Orchard',
    'The keeper keeps one seed pack by the gate after each picking. When the empty beds are ready, the next worker has everything to hand.',
    'Tend the orchard at the start of each growing cycle. Check the fruit before arranging a picking shift.'],
  ['orchard_harvest','Three Fruit Tickets','Orchard',
    'Ten measures of mixed fruit go on the first ticket. Fourteen apples go on the second and twelve pears on the third. The jam maker asks for the first ticket.',
    'Pick ripe fruit within two days. Mixed fruit keeps for three days after picking, pears for four and apples for five.'],
  ['sheep_feed','The Morning Trough','Sheep pasture',
    'An eight o’clock feeding shift leaves the next ration due no earlier than four the following morning. We check the wheat store before going home.',
    'Feed the flock with one wheat. Neglected animals yield less fleece and need care before shearing can resume.'],
  ['sheep_wool','Eight Fleeces on a Fine Day','Sheep pasture',
    'A well-fed flock gives eight fleeces. At half welfare we count four. By then the shepherd has a good reason to check who filled the troughs.',
    'Shear in dry weather and leave three days between collections. Full yield supplies four spinning runs.'],
];

export const gateBooks=notes.map(([recipe,title,site,example,lesson])=>{
  const job=recipes[recipe];
  const list=items=>Object.entries(items).map(([k,n])=>n+' × '+goods[k].label).join(', ');
  const card=[site+' · '+job.label,'At the gate, choose a paid shift and stay for 30 game minutes.'];
  if(list(job.inputs))card.push('From the store   '+list(job.inputs));
  if(list(job.outputs))card.push((recipe==='sheep_wool'?'At full welfare   ':'Into the store   ')+list(job.outputs));
  if(job.wear)card.push('Equipment wear   '+job.wear+' points');
  return {key:'recipe_'+recipe,recipe,title,category:'science',author:'The Gatehouse Papers',
    tags:[site.toLowerCase(),job.label.toLowerCase(),...Object.keys({...job.inputs,...job.outputs})],
    blurb:example,lesson,takeaways:[lesson],pages:[example,lesson,card.join('\n')]};
});
