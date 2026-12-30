import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// The cottage is static. Batch its coloured timber, ceramics and foliage by visibility group.
export function studio(T, root) {
  const parts = [], rgb = new T.Color(), pos = new T.Vector3(), rot = new T.Euler();
  const transform = new T.Matrix4(), quat = new T.Quaternion(), unit = new T.Vector3(1,1,1);
  const shape = (geo, colour, x, y, z, rx=0, ry=0, rz=0) => {
    transform.compose(pos.set(x,y,z), quat.setFromEuler(rot.set(rx,ry,rz)), unit);
    geo.applyMatrix4(transform);
    const tint = new Float32Array(geo.attributes.position.count*3);
    rgb.set(colour);
    for(let i=0;i<tint.length;i+=3) rgb.toArray(tint,i);
    geo.setAttribute('color',new T.BufferAttribute(tint,3));
    parts.push(geo);
  };
  const box = (x,y,z,w,h,d,c,...angles) => shape(new T.BoxGeometry(w,h,d),c,x,y,z,...angles);
  const turned = (x,z,path,c,n=32) => shape(new T.LatheGeometry(path.map(p=>new T.Vector2(...p)),n),c,x,0,z);
  const bead = (x,y,z,r,h,d,c,...angles) => shape(new T.SphereGeometry(1,10,6).scale(r,h,d),c,x,y,z,...angles);
  const flush = (keepUv=false) => {
    if (!parts.length) return;
    if(!keepUv)for(const geo of parts)geo.deleteAttribute('uv');
    const mesh = new T.Mesh(mergeGeometries(parts),new T.MeshStandardMaterial({
      vertexColors:true,roughness:.8,side:T.DoubleSide
    }));
    root.add(mesh);
    parts.length=0;
    return mesh;
  };
  const surface = (canvas,geo,x,y,z,opts={},lit=false) => {
    const map = new T.CanvasTexture(canvas);
    map.colorSpace=T.SRGBColorSpace;
    const Mat = lit ? T.MeshStandardMaterial : T.MeshBasicMaterial;
    const mesh = new T.Mesh(geo,new Mat({map,...opts}));
    mesh.position.set(x,y,z);
    root.add(mesh);
    return mesh;
  };
  return {T,root,shape,box,turned,bead,flush,surface};
}

export function paint(w,h,seed=498) {
  const canvas = document.createElement('canvas');
  canvas.width=w; canvas.height=h;
  // Paint once on the CPU, before WebGL uploads the finished material. This
  // keeps thousands of short grain strokes out of the browser's GPU queue.
  const g=canvas.getContext('2d',{willReadFrequently:true});
  const r=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
  const pick=a=>a[Math.floor(r()*a.length)];
  const rect=(x,y,w,h,c)=>{g.fillStyle=c; g.fillRect(Math.round(x),Math.round(y),Math.ceil(w),Math.ceil(h));};
  const oval=(x,y,w,h,c,a=0)=>{
    g.fillStyle=c; g.beginPath(); g.ellipse(x,y,w,h,a,0,Math.PI*2); g.fill();
  };
  const poly=(points,c)=>{
    g.fillStyle=c; g.beginPath();
    for(const [x,y] of points) g.lineTo(x,y);
    g.closePath(); g.fill();
  };
  const fade=(y1,y2,...colours)=>{
    const grad=g.createLinearGradient(0,y1,0,y2);
    colours.forEach((c,i)=>grad.addColorStop(i/(colours.length-1),c));
    return grad;
  };
  const glow=(x,y,size,...colours)=>{
    const grad=g.createRadialGradient(x,y,0,x,y,size);
    colours.forEach((c,i)=>grad.addColorStop(i/(colours.length-1),c));
    oval(x,y,size,size,grad);
  };
  return {canvas,g,r,pick,rect,oval,poly,fade,glow};
}
