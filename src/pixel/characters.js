import { visibleOutfit } from '../econ/laundry.js';
import { animation, characterLook, drawVillager } from './art/villager.js';
import { expression } from './art/expressions.js';
import { hashString } from '../core/rng.js';
import { facing8,trackStride } from '../core/gait.js';
import { contactPose } from './art/animal-contact.js';

// The ground, shadows and depth sorting still run at one texel per village pixel.
// One reusable sheet holds only the current 4× drawing for each visible person.
// The final camera pass restores the detail wherever that person won the depth test.
const W=32,H=42,S=4;
// Use the existing tailoring on the rendered pose only. A change of layer
// invalidates that person's pose once, leaving the wardrobe and uniforms alone.
const pullover=(top,pattern)=>({top,pattern,topStyle:'jumper',sleeves:'long',coat:null,apron:null,tie:null});
const outer=(color,len,coatStyle)=>({coat:{color,len},coatStyle,apron:null});
const layers={
  scarf:{scarf:'#ac4034'},shawl:{scarf:'#8d588c'},apron:{apron:'#416983'},
  raincoat:outer('#efb82b',.61,'parka'),coat:outer('#496044',.55,'long'),
  jacket:outer('#87593a',.32,'short'),fleece:outer('#28778a',.26,'short'),
  overall:{...pullover('#3e598e','plain'),legs:'#364b74'},
  cardigan:pullover('#c27955','plain'),jumper:pullover('#86384d','check'),smock:pullover('#345a7e','stripe')
};
export function clothingLayer(ctx,n,isPlayer) {
  const O=ctx.town?.possessions,who=isPlayer?'player':n;
  const key=O?.commerce?.house?.cover?.get(isPlayer?'player':n.id);
  if(!key||!isPlayer&&['work','school','patient'].includes(n.goalBlock?.kind))return;
  const item=O.get(key);
  if(item?.equipped&&item.condition>=10&&item.place==='carried'&&O.owns(item,who))return layers[item.kind];
}
// Sitting has no stride or body lift. Only loose hair can sway. An idle
// torso returns to its starting height on beat two. Leave the animated
// drawing untouched and reuse a texture only for the same visible pose.
const sways=new Set(['long','wavy','bob','pony','braid']);
function visibleFrame(mode,hair,frame) {
  if (sways.has(hair)) return frame;
  if (mode==='sit' || mode==='kneel' || mode==='lie' || mode==='recline') return 0;
  return mode==='idle' && frame===2 ? 0 : frame;
}
function canvas(w,h) {
  const c=document.createElement('canvas');c.width=w;c.height=h;
  return c.getContext('2d',{willReadFrequently:true});
}
export function characterFrames(system,ctx) {
  const maxPoses=ctx.compactGraphics||ctx.quality==='low'?80:ctx.quality==='med'?128:192;
  const big=canvas(W*S,H*S),small=canvas(W,H),slots=new Map(),poses=new Map();
  let detail=null,frame=0,limit=128;
  function begin(){
    frame++;
    // Include the player. Loading a larger slot can increase the census
    // without rebuilding the renderer. Resize before the first pose upload.
    const needed=(ctx.npcs?.list.length || 0)+1;
    if(needed<=limit)return;
    limit=Math.min(256,16*Math.ceil(needed/16));
    if(detail){
      detail.tex.dispose();
      detail.reset('character-details',16*W*S,limit/16*H*S);
      for(const row of slots.values())row.fine=false;
    }
  }
  function reserve(id) {
    if(slots.size>=limit) {
      for(const [key,s] of slots)if(s.frame<frame){
        slots.delete(key);slots.set(id,{tile:s.tile,asset:s.asset,seed:hashString(id)%37/10});
        return slots.get(id);
      }
      return;
    }
    const tile=slots.size;
    const asset=system.asset('fitting:'+tile,()=>({canvas:small.canvas,ax:16,ay:39}));
    asset.frames[0].parts[0].gx=-2-tile;
    const row={tile,asset,seed:hashString(id)%37/10};slots.set(id,row);return row;
  }
  function draw(n,mode,yaw,time,isPlayer=false,umbrella=null,x=n.position?.x,z=n.position?.z) {
    const id=isPlayer?'player':n.id;
    const row=slots.get(id)||reserve(id);
    if(!row)return;
    row.frame=frame;
    const look=isPlayer?n.appearance:visibleOutfit(n);
    const version=isPlayer?look:n.lookV||0;
    const layer=clothingLayer(ctx,n,isPlayer);
    if(row.version!==version || row.source!==look || row.physical!==n.physical || row.layer!==layer) {
      row.version=version;row.source=look;
      row.physical=n.physical;row.look=characterLook(look,isPlayer,n.physical);
      row.layer=layer;
      if(layer)Object.assign(row.look,layer);
      row.key=JSON.stringify(row.look);
    }
    const dir=row.heading=facing8(yaw,row.heading);
    const gait=isPlayer?n.gaitCycles:trackStride(row,x,z,mode,row.look.H);
    const a=animation(mode,time,row.seed,gait),mood=expression(n,n.mood,isPlayer?ctx.wellbeing?.status?.(n):null);
    const dirty=n.dirtyFabric||0;
    const planted=mode==='carry'&&!n.moving;
    const blink=a.blink && !dir.startsWith('up') && mood!=='asleep' && mode!=='lie';
    const gesture=isPlayer&&mode==='kneel'?ctx.animalCare?.gesture:null;
    if(gesture)a.contact=contactPose(gesture);
    const key=row.key+'|'+[dir,mode,mood,visibleFrame(mode,row.look.hair,a.frame),blink,dirty,umbrella,planted,a.contact?.key].join('/');
    // The final blit samples fine portraits only above 1x. Never mark
    // a small-only pose as complete when zooming back in.
    const fine=system.view.zoom>1.5;
    if(row.pose===key && (!fine || row.fine))return row.asset;
    let pair=poses.get(key);
    if(pair)poses.delete(key);
    if(!pair || (fine && !pair[1])) {
      big.clearRect(0,0,W*S,H*S);
      const l=row.look;
      const scale=Math.max(15,Math.min(31,l.H*15.8))*S/108;
      big.save();big.translate(16*S,39*S);big.scale(scale,scale);
      drawVillager(big,{...l,dirty},{...a,dir,mode,mood,umbrella,planted});
      big.restore();
      small.clearRect(0,0,W,H);small.imageSmoothingQuality='high';
      small.drawImage(big.canvas,0,0,W,H);
      pair=[small.getImageData(0,0,W,H).data,fine?big.getImageData(0,0,W*S,H*S).data:null];
      if(poses.size>=maxPoses)poses.delete(poses.keys().next().value);
    }
    poses.set(key,pair);
    if(fine && !detail) {
      detail=system.atlas._newPage('character-details',16*W*S,limit/16*H*S);
      system.view.blitMat.uniforms.tPeople.value=detail.tex;
    }
    const p=row.asset.frames[0].parts[0];
    system.atlas.pages[p.page].rects.push([p.x,p.y,W,H,pair[0],W,0,0]);
    if(fine)detail.rects.push([row.tile%16*W*S,Math.floor(row.tile/16)*H*S,W*S,H*S,pair[1],W*S,0,0]);
    row.pose=key;row.fine=fine;
    return row.asset;
  }
  return {draw,begin};
}
