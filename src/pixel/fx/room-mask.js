// Room clips are shared between the atmosphere pass and street lighting.
// Coordinates are projected world metres, including any visible back wall.
import { Vector4 } from 'three';

const LIMIT=24;
export const ROOM_MASK=`
uniform int uCount;
uniform vec4 uOpen[${LIMIT}];
bool sheltered(vec2 p) {
  for(int i=0;i<uCount;i++){
    vec4 r=uOpen[i];
    if(all(greaterThanEqual(p,r.xy))&&all(lessThan(p,r.zw)))return true;
  }
  return false;
}`;

export function roomMask(){
  return {uCount:{value:0},uOpen:{value:Array.from({length:LIMIT},()=>new Vector4())}};
}
export function updateMask(mask,spans,view){
  const dx=view.W/(32*view.zoom),dz=view.H/(32*view.zoom);
  let count=0;
  for(const b of spans) {
    if(b.minX>view.cam.x+dx || b.maxX<view.cam.x-dx || b.minZ>view.cam.z+dz || b.maxZ<view.cam.z-dz)continue;
    mask.uOpen.value[count++].set(b.minX,b.minZ,b.maxX,b.maxZ);
    if(count===LIMIT)break;
  }
  mask.uCount.value=count;
}
