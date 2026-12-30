import { tramSigns } from '../core/rail-line.js';
import { parcels, paths, wooded } from '../core/woodland.js';
import { season } from './village-life.js';
import { board } from './art/farmyard.js';
import { tramBoard } from './art/platform-sign.js';
import { wildlife, undergrowth, afterCut, waymark } from './art/woodland.js';
import { NATURE } from './art/nature.js';
import { makeRng } from '../core/rng.js';
import { songbird, playgroundBird } from '../core/songbird.js';
import { gardenBird } from './art/songbird.js';
import { leaf } from './art/garden-life.js';

const signs = [
  [-217,-146,'NORTH WALK'], [-186,-149,'BADGER HILL'], [-81,-152,'BEECH HALT'],
  [-11,-155,'ROOKERY WOOD'], [101,-153,'BLUEBELL HOLLOW'], [192,-148,'STAG WOOD'],
  [194,-120,'EAST WALK'], [194,-34,'FALLOW GLADE'], [194,39,'ORCHID BANK'],
  [194,129,'SEAWARD PINES'], [215,146,'EAST WALK'],
];


// Low plants survive redevelopment. Leave space for passing carts, signs,
// the station apron and the cottage drives, including at path junctions.
function plantMargins() {
  const rand=makeRng(27493), plants=[], samples=[];
  const kinds=['bush_berry_m','bush_low_l','bush_flowering_m','rock_mossy_m','tall_grass'];
  for (const path of paths) for (let i=1;i<path.length;i++) {
    const a=path[i-1],b=path[i], length=Math.hypot(b.x-a.x,b.z-a.z);
    for (let s=0;s<length;s++) samples.push({x:a.x+(b.x-a.x)*s/length,z:a.z+(b.z-a.z)*s/length});
  }
  for(const a of samples) {
    if(!rand.chance(.46))continue;
    const angle=rand()*Math.PI*2, r=rand.range(3,10);
    const x=a.x+Math.sin(angle)*r,z=a.z+Math.cos(angle)*r;
    if(x<-219 || x>247 || z<-168 || z>139) continue;
    if(x<199 && (z>-156 || (x>-62 && x<-28)))continue;
    if(x<232 && (Math.abs(z+44)<9 || Math.abs(z-29)<9))continue;
    if(parcels.some(p=>Math.abs(x-p.x)<9 && Math.abs(z-p.z)<7))continue;
    if(samples.some(p=>(x-p.x)**2+(z-p.z)**2<8))continue;
    if(plants.some(p=>(x-p.x)**2+(z-p.z)**2<3))continue;
    // The brush and its offset fronds extend beyond the planting point.
    // Keep the original scatter seed and mask only plants touching new walls.
    const edge=parcels.find(p=>x+2.6>p.x-8 && x-1.8<p.x+8 && z+.6>p.z-6 && z-2.7<p.z+6);
    plants.push({x,z,kind:rand.pick(kinds),seed:rand.int(0,3),edge:edge?.id});
  }
  // Hedge ends belong to the grove beside them. Reserve one sheltered
  // patch along each free western bank, independent of how many sample
  // points the public path uses. The whole clump yields to development.
  for(const p of parcels){
    const x=p.x-10.15;
    if(x < -219 || (x<199 && p.z>-155))continue;
    for(const dz of [1.5,-2.5,3.5,0]){
      const z=p.z+dz;
      if(z<-168 || parcels.some(q=>q!==p&&Math.abs(x-q.x)<11&&Math.abs(z-q.z)<8))continue;
      if(samples.some(q=>(x-q.x)**2+(z-q.z)**2<12))continue;
      if(plants.some(q=>(x-q.x)**2+(z-q.z)**2<4))continue;
      plants.push({x,z,kind:'bush_low_l',seed:Math.abs(p.x)%4,edge:p.id});
      break;
    }
  }
  return plants;
}

export function makeWoodland(ctx,S,skin) {
  const margins=plantMargins();
  return view=>{
    const cx=view.cam.x, cz=view.cam.z;
    const hw=view.W/(32*view.zoom)+5, hh=view.H/(32*view.zoom)+7;
    const sim=ctx.pixel?.uniforms?.uSimTime?.value??0;
    const near=(x,z)=>Math.abs(x-cx)<hw && Math.abs(z-cz)<hh;
    const draw=(key,paint,x,z,opts,y=0)=>{
      if(near(x,z)) S.draw(S.asset('grove:'+key,paint),0,x,y,z,opts);
    };
    for(const {kind,position:p,scale=1} of ctx.animals?.wild||[]){
      draw(kind+p.frame+'@'+scale,()=>wildlife(kind,p.frame,scale),p.x,p.z,{flip:p.flip},p.lift||0);
    }
    const yard=playgroundBird(ctx);
    if(yard)draw(yard.species+yard.mode,()=>gardenBird(yard.species,yard.mode),
      yard.position.x,yard.position.z,{flip:yard.flip},yard.position.y);
    if (cx+hw<174 && cz-hh>-120 && (cx-hw>-190 || cz+hh<93)) return;
    const target=ctx.observer?.target?.position||ctx.player?.position;
    const quarter=season(ctx.time.day), wind=ctx.world?.weatherState?.wind??.3;
    for(const p of parcels) {
      if(Math.abs(p.x-cx)>hw+10 || Math.abs(p.z-cz)>hh+10) continue;
      const land=ctx.town?.land?.get(p.id);
      if(!wooded(land)) continue;
      const notice=ctx.town?.land?.s?.pending?.id===p.id;
      draw('post'+p.protected+notice,()=>waymark(p.protected,notice),p.x-2,p.z+5.7);
      const bird=songbird(ctx,p);
      if(bird){
        const {species,mode,position:{x,y,z},flip}=bird;
        draw(species+mode,()=>gardenBird(species,mode),x,z,{flip},y);
      }
      for(const {x,z,kind,size,index} of p.trees) {
        if(!near(x,z)) continue;
        const cut=land?.cuts?.[index];
        const seed=(Math.round(x*7+z*13)&3)+1;
        if(index%2===0) draw('herbs'+seed,()=>undergrowth(seed),x+1.3,z+.4);
        if(cut) {
          const age=cut.planted==null?0:1+Math.floor((ctx.time.day-cut.planted)/5);
          const stage=Math.min(3,Math.max(0,age));
          draw('stump'+stage,()=>afterCut(stage),x,z);
          continue;
        }
        const autumn=kind===3 ? 0 : quarter===1 ? .84 : quarter===2 ? -1 : 0;
        const art=S.asset(`tree:${kind}:${size}:${seed}:${autumn}`,()=>skin.tree(kind,size,seed,autumn));
        const frame=wind<.12?1:[1,2,1,0][Math.floor(sim*(.6+wind*2.2)+index)&3];
        const behind=target && z>target.z && z-target.z<7*size && Math.abs(x-target.x)<2.8*size;
        const alpha=behind ? (ctx.graphics?.level>=1 ? .19 : .38) : 1;
        S.draw(art,frame,x,0,z,{alpha,tint:quarter===2 && kind!==3?0xc9dcf0:0xffffff});
        ctx.pixel?.fx?.canopy?.tree(x,z,art,alpha);
        if(quarter===1 && kind!==3 && ctx.graphics?.level>=1){
          const loose=S.asset('loose-leaf:'+seed%3,()=>leaf(seed%3));
          const phase=(sim*(.085+wind*.084)+index*.617+seed*.202)%1;
          const fall=Math.min(1,phase/.86), flutter=Math.sin(phase*14+seed);
          S.draw(loose,Math.floor(phase*16)%3,x+(wind*2.8+.35)*fall+flutter*.49,
            (1-fall)*4.2*size,z+.48+fall,{bias:.04});
          S.draw(loose,index%3,x+Math.sin(index*1.7),0,z+.64,{bias:-.14});
        }
      }
    }
    for(const {x,z,kind,seed,edge} of margins) {
      if(!near(x,z)||edge&&!wooded(ctx.town?.land?.get(edge)))continue;
      draw(kind,NATURE[kind],x,z);
      draw('herbs'+seed,()=>undergrowth(seed),x+1,z+.5);
    }
    for(const [x,z,name] of signs)draw(name,()=>board(name),x,z);
    for (const {stop,x,z,span} of tramSigns) draw(stop.id,()=>tramBoard(stop,span),x,z);
  };
}
