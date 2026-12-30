import * as T from 'three';
import {LOW,clamp} from './voyage-path.js';

// Keep a full-size street crop around the live player as the outskirts
// come into view. The small native street target never has to cover town.
export function crossing(span,soft=false){
 const start=span,end=Math.min(LOW,span+.9);
 return {start,end,steps:soft?3:4};
}

// A busy renderer may skip several camera updates. Budget the crossing
// against submitted frames, in either direction, so it is still visible.
export function approach(last,next,{start,end,steps}){
 const stride=(end-start)/steps;
 if(last<end&&next>start&&next>last)return Math.min(next,Math.max(start,last)+stride);
 if(last>start&&next<end&&next<last)return Math.max(next,Math.min(end,last)-stride);
 return next;
}

// Follow the zoom during a long move. If the wheel stops halfway,
// finish at the same magnification with just one live renderer.
export function transfer(current,sent,level,target,{start,end,steps},dt){
 const progress=clamp((level-start)/(end-start),0,1);
 const delta=steps===3?1/3:dt*3.45;
 if(target>start&&level>start){
   return Math.min(1,sent+1/steps,Math.max(progress,current+delta));
 }
 if(target<=start&&level<end){
   if(level<=start&&sent<1/steps+1e-6&&steps===3)return 0;
   return Math.max(0,sent-1/steps,Math.min(current,progress),current-delta);
 }
 return current;
}

export function handover(){
 const rt=new T.WebGLRenderTarget(1,1,{depthBuffer:false,stencilBuffer:false});
 const uniforms={street:{value:rt.texture},amount:{value:1},coverage:{value:1},crop:{value:1}};
 const material=new T.ShaderMaterial({uniforms,transparent:true,depthWrite:false,depthTest:false,
   vertexShader:`varying vec2 v;
   uniform float coverage;
   void main(){v=uv;gl_Position=vec4(position.xy*coverage,0.,1.);}`,
   fragmentShader:`varying vec2 v;
   uniform sampler2D street;
   uniform float amount,crop;
   void main(){
     // A round retreating edge. Keep the centre sharp until the last
     // few metres and never leave overlapping faces at rest.
     vec2 q=abs(v*2.-1.);
     float edge=mix(max(q.x,q.y),length(q),smoothstep(0.,.36,amount));
     float alpha=smoothstep(0.,.01+.32*smoothstep(0.,.32,amount),1.-edge);
     gl_FragColor=vec4(texture2D(street,.5+(v-.5)*crop).rgb,alpha*(1.-smoothstep(.55,1.,amount)));
   }`});
 const scene=new T.Scene(),camera=new T.OrthographicCamera(-1,1,1,-1,0,1);
 scene.add(new T.Mesh(new T.PlaneGeometry(2,2),material));
 return {
   capture(view,draw,amount=0){
     rt.setSize(view.W,view.H);
     const lens=view.factor/view.zoom;
     // The street renderer already scissors its invisible border. Reuse
     // that crop so the last small patch costs fewer shaded texels.
     const crop=Math.max(.08,1-amount*amount);
     const x=Math.max(0,Math.floor(view.W*(1-crop)/2)-2);
     const y=Math.max(0,Math.floor(view.H*(1-crop)/2)-2);
     rt.scissorTest=!!(x||y);
     rt.scissor.set(x,y,view.W-2*x,view.H-2*y);
     uniforms.crop.value=crop;
     uniforms.coverage.value=Math.min(1,lens)*crop;
     uniforms.amount.value=amount;
     view.magnify(Math.max(1,lens));
     try{draw(rt)}finally{view.magnify(lens)}
   },
   blend(renderer){
     renderer.autoClear=false;
     renderer.setRenderTarget(null);
     renderer.render(scene,camera);
   },
   release(){rt.setSize(1,1)}
 };
}
