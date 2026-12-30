// The pixel camera and frame pipeline: integer zoom, smooth follow with whole-world-pixel snapping,
// the low-res scene MRT (colour, glow, data), low-res and screen post-pass chains, the nearest upscale
// blit with the sub-pixel remainder, and keeping ctx.camera consistent (pose + oblique projection) so
// every legacy `v.project(ctx.camera)`, frustum test and distance-to-camera check still means "on screen".
import * as THREE from 'three';
import { PPM, VSCALE } from './art/palette.js';
import { Z_NEAR, Z_FAR } from './sprites.js';

const CAM_H = 14; // metres: height of ctx.camera above the view centre (bubble distances, audio, LOD)

export class PixelView {
  constructor(ctx) {
    this.ctx = ctx; const r = ctx.renderer;
    this.U = {
      uCamPx: { value: new THREE.Vector2() }, uRes: { value: new THREE.Vector2(1, 1) }, uScreen: { value: new THREE.Vector2(1, 1) },
      uZoom: { value: 2 }, uPPM: { value: PPM }, uVScale: { value: VSCALE }, uZR: { value: new THREE.Vector2(Z_NEAR, Z_FAR) },
      uTime: { value: 0 }, uSimTime: { value: 0 }, uHour: { value: 12 }, uDaylight: { value: 1 }, uSunDir: { value: new THREE.Vector3(-0.4, 0.8, -0.4) },
      uSunElev: { value: 40 }, uNight: { value: 0 }, uLamps: { value: 0 }, uPause: { value: 0 }, uWet: { value: 0 }, uWeather: { value: new THREE.Vector4() },
      uPlayerPx: { value: new THREE.Vector2() }, uGlowK: { value: 1 }, uOffset: { value: new THREE.Vector2() },
    };
    this.zoom = 2; this.cam = { x: 0, z: 0 }; this.camPx = { x: 0, y: 0 }; // exact centre (world px)
    this.passes = []; this.layers = { afterGround: [], afterSprites: [] };
    this.ortho = new THREE.OrthographicCamera(-1, 1, 1, -1, -1, 1); // shaders project themselves; this is a dummy
    this.rt = null; this.ping = []; this.W = 0; this.H = 0; this.RW = 0; this.RH = 0;
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.quad.frustumCulled = false;
    this.quadScene = new THREE.Scene(); this.quadScene.add(this.quad);
    this.blitMat = new THREE.ShaderMaterial({
      uniforms: { tPeople:{value:null},tData:{value:null},tBase:{value:null},tInput: { value: null }, uRes: this.U.uRes, uZoom: this.U.uZoom, uOffset: this.U.uOffset, uScreen: this.U.uScreen },
      vertexShader: 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: `precision highp float; uniform sampler2D tInput, tPeople, tData, tBase; uniform vec2 uRes; uniform float uZoom; uniform vec2 uOffset; uniform vec2 uScreen;
uniform float lens;
void main() {
  vec2 s = vec2(gl_FragCoord.x - 0.5, uScreen.y - gl_FragCoord.y - 0.5); // device px from the top-left
  s = (s+.5-uScreen*.5)/lens+uScreen*.5-.5;
  vec2 t = floor((s + uOffset) / uZoom);
  ivec2 pixel=ivec2(t.x,uRes.y-1.-t.y);
  vec3 colour=texelFetch(tInput,pixel,0).rgb;
  if(uZoom*lens<.99){
    // The extended street covers more than one source texel. Filter only
    // on the descent, preserving crisp nearest pixels at ordinary scales.
    vec2 q=(s+uOffset+.5)/uZoom-.5,d=fract(q);
    ivec2 p=ivec2(floor(q));p.y=int(uRes.y)-1-p.y;
    colour=mix(mix(texelFetch(tInput,p,0).rgb,texelFetch(tInput,p+ivec2(1,0),0).rgb,d.x),
      mix(texelFetch(tInput,p-ivec2(0,1),0).rgb,texelFetch(tInput,p+ivec2(1,-1),0).rgb,d.x),d.y);
  }
  if(uZoom>1.5){
    vec4 meta=floor(texelFetch(tData,pixel,0)*255.+.5);
    if(meta.a>=254. && meta.g>=128. && meta.g<170.){
      vec2 origin=vec2(mod(meta.b,16.)*32.,floor(meta.b/16.)*42.);
      vec2 loc=vec2(meta.r,meta.g-128.)+fract((s+uOffset+.5)/uZoom);
      vec4 fine=texelFetch(tPeople,ivec2(floor((origin+loc)*4.)),0);
      vec3 base=texelFetch(tBase,pixel,0).rgb;
      // Retain the local light, weather and colour grade of the village.
      vec3 light=clamp((colour+.04)/(base+.04),.16,1.45);
      colour+=(fine.rgb-base)*light*fine.a;
    }
  }
  gl_FragColor=vec4(colour,1.0);
}`, depthTest: false, depthWrite: false,
    });
    this.blitMat.uniforms.lens={value:1};
    this.r = r; this.resize();
  }
  // Keep the native integer MRT for each step. Interpolate only the final
  // crop so a trackpad gesture never reallocates all three buffers per tick.
  magnify(factor){this.blitMat.uniforms.lens.value=factor}
  get factor(){return this.zoom*this.blitMat.uniforms.lens.value}
  // The fractional crop exposes only the centre of the next street band.
  // Keep a border for the 6.5 quarter-size halo taps, light and AO filters.
  // Pause distortion is deliberately unbounded so uses the full surface.
  clip(output){
    // The handover may need only the centre. Leave the full effect
    // border around that patch, including the texture filtering taps.
    const crop=output?.scissorTest?Math.max(output.scissor.z/this.W,output.scissor.w/this.H):1;
    const lens=this.blitMat.uniforms.lens.value/crop;
    const f=lens>1&&this.U.uPause.value===0&&!this.passes.some(p=>p.enabled&&p.name.startsWith('fx-pause'))
      ?(1-1/lens)*.5:0;
    const x=Math.max(0,Math.floor(this.RW*f)-36),y=Math.max(0,Math.floor(this.RH*f)-36);
    if(this.clipX===x&&this.clipY===y&&this.clipW===this.RW&&this.clipH===this.RH)return;
    this.clipX=x;this.clipY=y;this.clipW=this.RW;this.clipH=this.RH;
    for(const rt of [this.rt,...this.ping]){
      rt.scissorTest=!!(x||y);
      rt.scissor.set(x,y,this.RW-2*x,this.RH-2*y);
    }
  }
  // Start with enough samples for faces on desktop. Manual zoom still reaches 1×.
  defaultZoom() { const w = this.W || this.r.domElement.width; return Math.max(w>=1100?2:1, Math.min(8, Math.ceil((w - 100) / 1300))); }
  setZoom(z) { this.zoom = Math.max(1, Math.min(8, Math.round(z))); this.resize(); }
  extend(zoom){this.zoom=zoom;this.resize()}
  resize() {
    const sz = this.r.getDrawingBufferSize(new THREE.Vector2()); this.W = sz.x; this.H = sz.y;
    const RW = Math.ceil(this.W / this.zoom) + 2, RH = Math.ceil(this.H / this.zoom) + 2;
    this.U.uScreen.value.set(this.W, this.H); this.U.uZoom.value = this.zoom;
    if (this.screenPing) for (const p of this.screenPing) p.setSize(this.W, this.H);
    if (RW === this.RW && RH === this.RH && this.rt) return;
    this.RW = RW; this.RH = RH; this.U.uRes.value.set(RW, RH);
    const opt = { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false, depthBuffer: true, colorSpace: THREE.NoColorSpace };
    if (!this.rt) { this.rt = new THREE.WebGLRenderTarget(RW, RH, { ...opt, count: 3 }); this.ping = [new THREE.WebGLRenderTarget(RW, RH, { ...opt, depthBuffer: false }), new THREE.WebGLRenderTarget(RW, RH, { ...opt, depthBuffer: false })]; }
    else { this.rt.setSize(RW, RH); for (const p of this.ping) p.setSize(RW, RH); }
  }
  // centre (metres, ground plane) → snapped texel origin + sub-pixel blit offset
  setCenter(x, z) {
    this.cam.x = x; this.cam.z = z;
    const cx = x * PPM, cy = z * PPM; this.camPx.x = cx; this.camPx.y = cy;
    const ox = Math.floor(cx - this.W / (2 * this.zoom)) - 1, oy = Math.floor(cy - this.H / (2 * this.zoom)) - 1;
    this.U.uCamPx.value.set(ox, oy);
    const x0=(cx-this.W/(2*this.zoom)-ox)*this.zoom,y0=(cy-this.H/(2*this.zoom)-oy)*this.zoom;
    this.U.uOffset.value.set(this.zoom<1?x0:Math.round(x0),this.zoom<1?y0:Math.round(y0));
    this.syncCamera();
  }
  // world → CSS screen px (what DOM overlays use)
  project(x, y, z, out = {}) {
    const pr = this.r.getPixelRatio();
    const px = x * PPM, py = z * PPM - y * PPM * VSCALE;
    out.x = ((px - this.camPx.x) * this.factor + this.W / 2) / pr; out.y = ((py - this.camPx.y) * this.factor + this.H / 2) / pr;
    out.visible = out.x > -40 && out.y > -40 && out.x < this.W / pr + 40 && out.y < this.H / pr + 40;
    return out;
  }
  worldToTexel(x, y, z) { return { x: x * PPM - this.U.uCamPx.value.x, y: z * PPM - y * PPM * VSCALE - this.U.uCamPx.value.y }; }
  // screen CSS px → ground point (y = 0)
  unproject(sx, sy) { const pr = this.r.getPixelRatio(); return { x: ((sx * pr - this.W / 2) / this.factor + this.camPx.x) / PPM, z: ((sy * pr - this.H / 2) / this.factor + this.camPx.y) / PPM }; }
  // ctx.camera: straight down over the view centre, north up, with an oblique projection that maps
  // world points exactly where the pixel view draws them.
  syncCamera() {
    const cam = this.ctx.camera; if (!cam) return;
    cam.position.set(this.cam.x, CAM_H, this.cam.z); cam.rotation.set(-Math.PI / 2, 0, 0); cam.updateMatrixWorld(true);
    this.applyProjection();
  }
  applyProjection() {
    const cam = this.ctx.camera; if (!cam) return;
    const a = 2 * PPM * this.zoom / this.W, b = 2 * PPM * this.zoom / this.H, c = 2 * PPM * VSCALE * this.zoom / this.H;
    cam.projectionMatrix.set(a, 0, 0, 0, 0, b, c, c * CAM_H, 0, 0, -0.001, -0.5, 0, 0, 0, 1);
    cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
  }
  // post passes: { name, order, fragment, uniforms, screen } → handle
  addPass(o) {
    const U = this.U;
    const uni = { uPassOrigin: { value: new THREE.Vector2() }, tInput: { value: null }, tColor: { value: null }, tGlow: { value: null }, tData: { value: null }, ...U, ...(o.uniforms || {}) };
    const decl = Object.keys(U).map((k) => { const v = U[k].value; const t = typeof v === 'number' ? 'float' : v.isVector2 ? 'vec2' : v.isVector3 ? 'vec3' : v.isVector4 ? 'vec4' : null; return t ? `uniform ${t} ${k};` : ''; }).join('\n');
    // A pass that already writes display colours needs the same shader
    // on screen and in the zoom buffer. Omit Three's destination-specific
    // colour helpers and supply only the GLSL3 inputs it actually uses.
    const Material = o.sameOutput ? THREE.RawShaderMaterial : THREE.ShaderMaterial;
    const vertex = o.sameOutput ? 'precision highp float; in vec3 position; ' : '';
    const fragment = o.sameOutput ? 'precision highp int; precision highp sampler2D; ' : '';
    const mat = new Material({
      glslVersion: THREE.GLSL3, uniforms: uni, depthTest: false, depthWrite: false,
      vertexShader: vertex + 'out vec2 vUv; void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: fragment + `precision highp float; in vec2 vUv; uniform vec2 uPassOrigin; uniform sampler2D tInput, tColor, tGlow, tData; ${decl}
layout(location = 0) out highp vec4 oOut;
${o.fragment}
void main() { oOut = pass(${o.direct ? '(gl_FragCoord.xy + uPassOrigin) / uRes' : 'vUv'}); }`,
    });
    const h = { name: o.name || 'pass', order: o.order ?? 0, screen: !!o.screen, direct: !!o.direct, mat, enabled: true, remove: () => { this.passes = this.passes.filter((p) => p !== h); mat.dispose(); } };
    this.passes.push(h); this.passes.sort((p, q) => p.order - q.order);
    return h;
  }
  layer(name, fn) { const L = this.layers[name]; if (!L) throw new Error(`pixel layer ${name}?`); L.push(fn); return () => { const i = L.indexOf(fn); if (i >= 0) L.splice(i, 1); }; }
  _quad(mat, target) { this.quad.material = mat; this.r.setRenderTarget(target); this.r.render(this.quadScene, this.ortho); }
  // run the frame: draw(fn) renders the scene layers into the MRT, then passes + blit
  render(drawScene, output = null) {
    const r = this.r, rt = this.rt;
    this.clip(output);
    // the flat ground (drawScene's first draw) writes every texel of all three attachments, so with
    // `opaqueFirst` only depth needs clearing: a full 3-attachment colour clear is pure bandwidth on an iGPU
    r.setRenderTarget(rt); r.setClearColor(0x000000, 0); r.clear(!this.opaqueFirst, true, false);
    drawScene(r, rt);
    let src = rt.textures[0];
    let screens = 0, lastLow;
    for (const p of this.passes) if (p.enabled) {
      if (p.screen) screens++;
      else lastLow = p;
    }
    let pi = 0; const gs = this.ctx.perf?.gpuStages ? this.ctx.perf.gstage : null; // ?perf=gpu
    for (const p of this.passes) {
      if (!p.enabled || p.screen) continue;
      if (gs) gs(p.name);
      const u = p.mat.uniforms; u.tInput.value = src; u.tColor.value = rt.textures[0]; u.tGlow.value = rt.textures[1]; u.tData.value = rt.textures[2];
      // At 1× the last opaque pass can crop the two guard pixels itself.
      // Keep the normal blit for zoomed character detail and screen effects.
      if (p.direct && p === lastLow && this.factor === 1 && !screens) {
        const offset = this.U.uOffset.value;
        u.uPassOrigin.value.set(offset.x, this.RH - this.H - offset.y);
        this._quad(p.mat, output);
        if (gs) gs(null);
        return;
      }
      u.uPassOrigin.value.set(0, 0);
      const dst = this.ping[pi]; this._quad(p.mat, dst); src = dst.texture; pi ^= 1;
    }
    this.blitMat.uniforms.tInput.value = src;
    this.blitMat.uniforms.tData.value=rt.textures[2];
    this.blitMat.uniforms.tBase.value=rt.textures[0]; if (gs) gs('blit');
    if (!screens) { this._quad(this.blitMat, output); if (gs) gs(null); return; }
    if (!this.screenPing) { const o = { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false }; this.screenPing = [new THREE.WebGLRenderTarget(this.W, this.H, o), new THREE.WebGLRenderTarget(this.W, this.H, o)]; }
    this._quad(this.blitMat, this.screenPing[0]); let s = this.screenPing[0].texture, k = 1;
    for (const p of this.passes) {
      if (!p.enabled || !p.screen) continue;
      const u = p.mat.uniforms; u.tInput.value = s; u.tColor.value = rt.textures[0]; u.tGlow.value = rt.textures[1]; u.tData.value = rt.textures[2];
      if (gs) gs(p.name); const last = --screens === 0; this._quad(p.mat, last ? output : this.screenPing[k]); if (!last) { s = this.screenPing[k].texture; k ^= 1; }
    }
    if (gs) gs(null);
  }
}
