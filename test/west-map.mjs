import test from 'node:test';
import assert from 'node:assert/strict';
import * as layout from '../src/core/layout.js';
import { country, fields } from '../src/core/countryside.js';
import { mapPlaces, WORLD_RECT } from '../src/ui/mapart.js';
import { searchPlaces } from '../src/ui/map-search.js';
import { countryInfo } from '../src/ui/map-country.js';

test('West Lane searches point to actual gates and track plot conversions',()=>{
  const ctx={layout,time:{hour:8},town:{rural:{s:{plots:{}},name(id){return this.s.plots[id]?.title;}}}};
  const pins=mapPlaces(ctx),west=pins.filter(p=>p.cat==='country');
  assert.equal(west.length,Object.keys(country).length);
  assert.equal(new Set(pins.map(p=>p.id)).size,pins.length);
  for(const p of west){
    assert.deepEqual(p.door,layout.place(p.id).center);
    assert.equal(p.door.x,country[p.id].x);
    assert.ok(p.x>WORLD_RECT(layout).x0);
  }
  assert.ok(fields.every(f=>f.x0>=WORLD_RECT(layout).x0));
  for(const [word,id] of [['sheep','pasture'],['farm shop','farmshop'],['windmill','mill'],['bees','apiary'],['tractor','barn'],['farm','farm']]){
    assert.ok(searchPlaces(pins,word,()=>'').some(x=>x.id===id));
  }
  ctx.town.rural.s.plots.plot1={type:'orchard',stage:'open',title:'New Orchard'};
  assert.equal(mapPlaces(ctx).find(p=>p.id==='plot1').name,'New Orchard');
  assert.equal(countryInfo(ctx,'farmshop').state,'open');
  ctx.time.hour=19;
  assert.equal(countryInfo(ctx,'farmshop').state,'closed');
});
