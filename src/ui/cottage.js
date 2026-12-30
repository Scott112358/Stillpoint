import {studio} from './cottage/studio.js';
import {valley} from './cottage/valley.js';
import {ledge,casement} from './cottage/joinery.js';
import {teatime,bindings,vine} from './cottage/keepsakes.js';
import {parlour} from './cottage/parlour.js';
import {light} from './cottage/light.js';

export function cottageLight(T,scene){
  const root=new T.Group();scene.add(root);
  return light(studio(T,root));
}

export function makeCottage(T,scene) {
  const group=()=>{const node=new T.Group();scene.add(node);return studio(T,node);};
  const outside=group(), morning=valley(outside), sash=group(), plant=group();
  const reverse=ledge(group());
  casement(sash);
  teatime(group());
  bindings(group(),-2.51,-.5);
  vine(plant);
  plant.root.scale.y=.83;
  const fire=parlour(group());
  return {update(frame) {
    const {camera}=frame;
    // A dollhouse cutaway. Lower the sash into the return across a short
    // arc so the camera never flies through a solid, suddenly absent frame.
    const slide=T.MathUtils.smoothstep(-camera.position.z,.32,1.68);
    sash.root.position.y=-5.15*slide;
    sash.root.visible=slide<1;
    reverse(T.MathUtils.smoothstep(-camera.position.z,.14,1.28));
    outside.root.visible=camera.position.z>-3.1;
    morning(frame);
    return fire(frame);
  }};
}
