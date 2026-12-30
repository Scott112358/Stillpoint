// Offline pixel signs and map search. Exercise real canvas lettering without
// a renderer, saves, a server or a running simulation.
const {chromium}=require('playwright');
const {build}=require('esbuild');
const assert=require('node:assert/strict');

async function check(){
  const source=await build({write:false,bundle:true,format:'iife',stdin:{resolveDir:__dirname,contents:`
    import * as layout from '../src/core/layout.js';
    import { setVillageName } from '../src/core/village-name.js';
    import { mapPlaces, landmarkResults } from '../src/ui/mapart.js';
    import { searchPlaces } from '../src/ui/map-search.js';
    import { nearbyLabel } from '../src/ui/location.js';
    import { paintPierArch, paintPlatform } from '../src/pixel/art/landmarks.js';
    import { refreshLandmarkSigns } from '../src/pixel/art/landmarks-town.js';
    import { signLetters } from '../src/pixel/art/sign-letters.js';
    import { paintBuilding } from '../src/pixel/art/buildings.js';
    const platform={x0:-70,x1:60,z0:1.9,z1:9};
    const world={rail:{platforms:[platform],z:0}};
    const ctx={layout,world};
    const signs=[{...paintPierArch(),id:'pier_arch'},{...paintPlatform(platform,{edge:'n'}).canopy,id:'platform_canopy'}];
    function hash(sprite) {
      let h=1; const c=sprite.canvas;
      for(const v of c.getContext('2d').getImageData(0,0,c.width,c.height).data)h=(Math.imul(h,31)+v)|0;
      return h;
    }
    window.testSigns=(input)=>{
      const name=setVillageName(input);
      refreshLandmarkSigns(world,signs);
      const items=[...mapPlaces(ctx),...landmarkResults(ctx)];
      const search=q=>searchPlaces(items,q,()=> '').map(i=>i.name);
      const labels=[name+' Pier',name+' Central tram stop',name+' Savings Bank'];
      const pier=layout.place('pier');
      let inside=true,ink=0;
      const label=signLetters('MERROWBY CENTRAL',75,7);
      if(label){
        const target={
          set(x,y){ink++; if(x<0||x>=75||y<0||y>=7)inside=false;},
          rect(x,y,w,h){this.set(x,y);this.set(x+w-1,y+h-1);}
        };
        label(target,37.5,0,'#ffffff');
      }
      const bank=paintBuilding({id:'bank',type:'bank',w:30,d:24,h:12,facing:'s'});
      return {hashes:[...signs.map(hash),hash(bank)],ink,inside,labels,full:search(name),
        station:search('Central'), pier:search('Pier'), unicode:search('梅'),
        canonical:pier.name, nearby:nearbyLabel([], [pier],pier.center.x,pier.center.z)};
    };` }});
  const browser=await chromium.launch({headless:true});
  try{
    const page=await browser.newPage({offline:true});
    await page.addScriptTag({content:source.outputFiles[0].text});
    const run=name=>page.evaluate(v=>testSigns(v),name);
    const initial=await run(null);
    for(const name of ['New Merrowby','Saint Bartholomew-on-the-Meadows','梅の森 & Cwm Dŵr']){
      const t=await run(name);
      assert.equal(t.canonical,'Merrowby Pier');
      assert.equal(t.nearby,'Near '+name+' Pier');
      assert(t.inside&&t.ink>0);
      for(const label of t.labels)assert(t.full.includes(label),label);
      assert(t.pier.includes(t.labels[0]));
      assert(t.station.includes(t.labels[1]));
      if(name.includes('梅'))assert(t.unicode.includes(t.labels[1]));
      t.hashes.forEach((h,i)=>assert.notEqual(h,initial.hashes[i],name+' sprite '+i));
      assert.deepEqual((await run(null)).hashes,initial.hashes);
      assert.deepEqual((await run(name)).hashes,t.hashes);
    }
    assert.deepEqual(await run(null),initial);
    console.log('Village lettering, repeated switches and map search passed');
  }finally{await browser.close();}
}
check().catch(e=>{console.error(e);process.exitCode=1;});
