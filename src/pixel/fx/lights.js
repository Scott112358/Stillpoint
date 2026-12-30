// Night light map (1 texel = 1 art pixel, 2×2 on Low outdoors), read by the world pass:
//   RGB = illumination × 0.5 (sodium pools under every street lamp, car headlight cones)
//   A   = reflection streaks (each lamp's head mirrored below its base: shown on water and wet streets)
// plus a quarter-res "glow light" from the scene's emissive buffer: a soft halo round lit windows and lamp
// heads with extra spill falling down the screen (shopfront light on the pavement in front).
// The world pass quantises all of it into stepped, Bayer-dithered bands.
import * as THREE from 'three';
import { PROJ } from './glsl.js';
import { makeLocalLights } from './local-lights.js';
import { ROOM_MASK } from './room-mask.js';

const LAMP_VERT = /* glsl */`${PROJ}
uniform float uMode; in vec4 iL; in vec4 iL2; out vec2 vQ, vCone;
out vec2 vWorld;
void main() {
  vec2 c = position.xy; vec2 t0 = floor(texelOf(iL.xyz)) + 0.5;
  vCone=vec2(0.);
  vWorld=vec2(0.);
  if (uMode < 0.5) {
    float height=max(.35,iL2.x*uVScale);
    vec2 offset=c*vec2(iL.w,max(iL.w*.82,height+.12));
    vQ=offset/vec2(iL.w,iL.w*.82);
    vCone=vec2(offset.x,offset.y+height)/height;
    vWorld=(uCamPx+t0)/uPPM+offset;
    gl_Position=clipOf(t0+offset*uPPM);
  }
  else { float hp = iL2.x * uPPM * uVScale; vQ = vec2(c.x, c.y * 0.5 + 0.5); gl_Position = clipOf(t0 + vec2(c.x * 6.0, vQ.y * hp * 2.4)); }
}`;
const LAMP_FRAG = /* glsl */`precision highp float;
${ROOM_MASK}
in vec2 vWorld;
uniform float uMode, uMist; uniform float uK; uniform vec3 uCol; in vec2 vQ, vCone; layout(location = 0) out highp vec4 oC;
void main() {
  if (uMode < 0.5) {
    float d=length(vQ);
    float edge=abs(vCone.x)/max(.07,vCone.y*.52+.045);
    float veil=(1.-smoothstep(.52,1.,edge))*(1.-smoothstep(.0,1.2,vCone.y))*smoothstep(.0,.09,vCone.y);
    float I=pow(max(0.,1.-d),1.7)+veil*uMist;
    if(I<.001||sheltered(vWorld))discard;
    oC=vec4(uCol*I*uK*.5,0.);
  }
  else { float y = vQ.y; float I = (1.0 - abs(vQ.x) * 0.8) * (exp(-pow((y - 0.46) / 0.2, 2.0)) + 0.35 * (1.0 - y)) * uK; oC = vec4(0.0, 0.0, 0.0, I * 0.85); }
}`;
const HEAD_VERT = /* glsl */`${PROJ}
in vec2 aUV; out vec2 vUV,vWorld; void main() { vUV = aUV; vWorld=position.xz; gl_Position = clipOf(texelOf(position)); }`;
const HEAD_FRAG = /* glsl */`precision highp float;
${ROOM_MASK}
in vec2 vWorld;
uniform float uK; in vec2 vUV; layout(location = 0) out highp vec4 oC;
void main() { if(sheltered(vWorld))discard; float I = pow(1.0 - vUV.x, 1.3) * (1.0 - vUV.y * vUV.y) * uK; oC = vec4(vec3(1.0, 0.93, 0.74) * I * 0.5, 0.0); }`;

const QUAD_VERT = 'out vec2 vUv; void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const DOWN_FRAG = /* glsl */`precision highp float; precision highp int;
uniform sampler2D tGlow; in vec2 vUv; layout(location = 0) out highp vec4 oC;
void main() {
  // Sprites and bulbs emit either opaque light or transparent black.
  // Four bilinear 2x2 averages cover the same 4x4 footprint, clamped at the edges.
  vec2 inv = 1.0 / vec2(textureSize(tGlow, 0));
  vec2 b = floor(gl_FragCoord.xy) * 4.0;
  vec3 s = texture(tGlow, (b + vec2(1.,1.)) * inv).rgb + texture(tGlow, (b + vec2(3.,1.)) * inv).rgb
         + texture(tGlow, (b + vec2(1.,3.)) * inv).rgb + texture(tGlow, (b + vec2(3.,3.)) * inv).rgb;
  oC = vec4(min(s * (2.6 / 4.0), vec3(1.0)), 1.0);
}`;
const BLUR_FRAG = /* glsl */`precision highp float;
uniform sampler2D tSrc; uniform vec2 uTex; in vec2 vUv; layout(location = 0) out highp vec4 oC;
void main() {
  vec3 s = texture(tSrc, vUv).rgb * 0.16;
  s += (texture(tSrc, vUv + vec2(uTex.x * 1.5, 0.0)).rgb + texture(tSrc, vUv - vec2(uTex.x * 1.5, 0.0)).rgb + texture(tSrc, vUv + vec2(0.0, uTex.y * 1.5)).rgb + texture(tSrc, vUv - vec2(0.0, uTex.y * 1.5)).rgb) * 0.09;
  s += (texture(tSrc, vUv + uTex * vec2(2.2, 2.2)).rgb + texture(tSrc, vUv + uTex * vec2(-2.2, 2.2)).rgb + texture(tSrc, vUv + uTex * vec2(2.2, -2.2)).rgb + texture(tSrc, vUv + uTex * vec2(-2.2, -2.2)).rgb) * 0.045;
  // spill: light from emitters above falls onto the ground below them (up the screen = +v)
  s += (texture(tSrc, vUv + vec2(0.0, uTex.y * 3.0)).rgb * 0.16 + texture(tSrc, vUv + vec2(0.0, uTex.y * 4.5)).rgb * 0.12 + texture(tSrc, vUv + vec2(0.0, uTex.y * 6.5)).rgb * 0.08);
  oC = vec4(s, 1.0);
}`;

export function makeLights(ctx, px, mask) {
  const U = px.uniforms, r = ctx.renderer, W = ctx.world;
  const near = { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false, depthBuffer: false, colorSpace: THREE.NoColorSpace };
  const lin = { ...near, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter };
  const glow = px.view.rt.textures[1];
  glow.minFilter = glow.magFilter = THREE.LinearFilter; // before the MRT is first bound
  const low = ctx.quality === 'low';
  const rt = new THREE.WebGLRenderTarget(4, 4, low ? lin : near);
  const bA = new THREE.WebGLRenderTarget(4, 4, lin), bB = new THREE.WebGLRenderTarget(4, 4, lin);
  const base = { ...mask, uCamPx: U.uCamPx, uRes: U.uRes, uPPM: U.uPPM, uVScale: U.uVScale };
  const add = { blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor, depthTest: false, depthWrite: false, transparent: true, side: THREE.DoubleSide };
  const uK = { value: 0 }, uHK = { value: 0 }, uMist={value:0};

  // ── street lamps: one instanced quad per lamp, drawn twice (pool, reflection) ──
  const lamps = (W?.lamps || []).filter((l) => (l.r ?? 8) >= 6);
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
  const a1 = new Float32Array(lamps.length * 4), a2 = new Float32Array(lamps.length * 4);
  const elev = (y) => (y > 0.3 ? y : Math.max(0, y - 0.15) * 2);
  lamps.forEach((l, i) => { a1.set([l.x, elev(l.y ?? 0), l.z, Math.max(3.6, Math.min(7.5, (l.r ?? 8) * 0.68))], i * 4); a2.set([l.h ?? 5, i, 0, 0], i * 4); });
  g.setAttribute('iL', new THREE.InstancedBufferAttribute(a1, 4)); g.setAttribute('iL2', new THREE.InstancedBufferAttribute(a2, 4));
  g.instanceCount = lamps.length; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e9);
  const lampMat = (mode) => new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: LAMP_VERT, fragmentShader: LAMP_FRAG, uniforms: { ...base, uMode: { value: mode }, uK, uMist, uCol: { value: new THREE.Color(1.0, 0.6, 0.24) } }, ...add });
  const pools = new THREE.Mesh(g, lampMat(0)), refl = new THREE.Mesh(g, lampMat(1));

  // ── headlights: a cone ahead of every moving car, rebuilt each frame ──
  const MAXV = 48, hp = new Float32Array(MAXV * 4 * 3), huv = new Float32Array(MAXV * 4 * 2), hidx = [];
  for (let i = 0; i < MAXV; i++) { const v = i * 4; hidx.push(v, v + 1, v + 2, v, v + 2, v + 3); }
  const hg = new THREE.BufferGeometry();
  const hpA = new THREE.BufferAttribute(hp, 3).setUsage(THREE.DynamicDrawUsage); hg.setAttribute('position', hpA);
  hg.setAttribute('aUV', new THREE.BufferAttribute(huv, 2)); hg.setIndex(hidx);
  for (let i = 0; i < MAXV; i++) huv.set([0, -1, 0, 1, 1, 1, 1, -1], i * 8);
  const heads = new THREE.Mesh(hg, new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: HEAD_VERT, fragmentShader: HEAD_FRAG, uniforms: { ...base, uK: uHK }, ...add }));
  const scene = new THREE.Scene(); scene.matrixWorldAutoUpdate = false;
  for (const m of [pools, refl, heads]) { m.frustumCulled = false; m.matrixAutoUpdate = false; scene.add(m); }

  // ── glow → quarter-res soft light (halo + downward spill) ──
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); quad.frustumCulled = false;
  const qScene = new THREE.Scene(); qScene.add(quad);
  const downMat = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: QUAD_VERT, fragmentShader: DOWN_FRAG, uniforms: { tGlow: { value: null } }, depthTest: false, depthWrite: false });
  const blurMat = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: QUAD_VERT, fragmentShader: BLUR_FRAG, uniforms: { tSrc: { value: bA.texture }, uTex: { value: new THREE.Vector2() } }, depthTest: false, depthWrite: false });

  // perf: compile the glow downsample + blur now (in the background), not on the first frame with glow (dusk)
  try {
    const sc = new THREE.Scene(), m1 = new THREE.Mesh(quad.geometry, downMat), m2 = new THREE.Mesh(quad.geometry, blurMat); m1.frustumCulled = m2.frustumCulled = false; sc.add(m1, m2);
    if (r.extensions?.has?.('KHR_parallel_shader_compile')) { // (without it compileAsync blocks: no gain)
      const prev = r.getRenderTarget(); r.setRenderTarget(bA); r.compileAsync?.(sc, px.view.ortho)?.catch?.(() => {}); r.setRenderTarget(prev);
    }
  } catch {}
  const local = makeLocalLights(ctx,px,scene,base,add,lamps);
  function updateHeads(view) {
    const T = ctx.life?.traffic; let n = 0;
    if (T && uHK.value > 0.01) {
      const hw = view.W / (2 * view.zoom * 16) + 14, hh = view.H / (2 * view.zoom * 16) + 14;
      for (let group = 0; group < 2 && n < MAXV; group++) {
        const vehicles = group === 0 ? T.parked : T.vehicles;
        if (!vehicles) continue;
        for (const v of vehicles) {
          if (n >= MAXV) break;
          if (!group && !v.driven) continue;
          if (v.active === false || v.x == null || Math.abs(v.x - view.cam.x) > hw || Math.abs(v.z - view.cam.z) > hh) continue;
          const fx = Math.sin(v.yaw), fz = Math.cos(v.yaw), rx = fz, rz = -fx, half = (v.len || 4.2) / 2, L = v.kind === 'bus' ? 14 : 11;
          const ax = v.x + fx * half, az = v.z + fz * half;
          hp.set([ax - rx * 0.75, 0, az - rz * 0.75, ax + rx * 0.75, 0, az + rz * 0.75, ax + fx * L + rx * 3.4, 0, az + fz * L + rz * 3.4, ax + fx * L - rx * 3.4, 0, az + fz * L - rz * 3.4], n * 12);
          n++;
        }
      }
    }
    hg.setDrawRange(0, n * 6);
    if (n) { hpA.needsUpdate = true; hpA.clearUpdateRanges(); hpA.addUpdateRange(0, n * 12); }
    heads.visible = n > 0;
    local.stats.headlights = n;
  }

  let lit = false, glowOn = false, extra = 0; // extra: other light-map geometry that is lit now (fx/firelight.js)
  return {
    rt, bloom: bB, uK, stats:local.stats,
    add(mesh) { scene.add(mesh); }, // extra light-map geometry (festoon bulb pools); additive, RGB = light × 0.5
    setExtra(k) { extra = k; }, // > 0.01 draws the light map even with the lamps off (a fire by day)
    get lit() { return lit; }, get glowOn() { return glowOn; },
    resize(w, h) {
      // Smooth pools can be interpolated before dithering. Keep the hard
      // clipping at room walls pixel-accurate, including in X-ray view.
      const half = (ctx.graphics ? ctx.graphics.level===0 : low) && !local.stats.rooms && !local.stats.panes;
      const lw = half ? Math.ceil(w / 2) : w, lh = half ? Math.ceil(h / 2) : h;
      if (rt.width !== lw || rt.height !== lh) rt.setSize(lw, lh);
      const qw = Math.ceil(w / 4), qh = Math.ceil(h / 4);
      if (bA.width !== qw || bA.height !== qh) { bA.setSize(qw, qh); bB.setSize(qw, qh); blurMat.uniforms.uTex.value.set(1 / qw, 1 / qh); }
    },
    update(view, lampK, headK, reflections, sun=0) {
      uK.value = lampK; uHK.value = headK;
      const ws=ctx.world.weatherState;
      uMist.value=.18+.4*(ws?.fog||0)+.22*(ws?.rain||0);
      lit = local.update(view,U.uGlowK.value,sun) || lampK > 0.01 || headK > 0.01 || extra > 0.01;
      pools.visible = lampK > 0.01;
      refl.visible = pools.visible && reflections;
      updateHeads(view); glowOn = U.uGlowK.value > 0.01;
    },
    render(glowTex) {
      r.setClearColor(0x000000, 0);
      // the world pass reads tLight only in its FX_LIGHT variant (lit), so an unlit map is never cleared or drawn (perf)
      if (lit) { r.setRenderTarget(rt); r.clear(true, false, false); r.render(scene, px.view.ortho); }
      if (glowOn) {
        downMat.uniforms.tGlow.value = glowTex; quad.material = downMat; r.setRenderTarget(bA); r.render(qScene, px.view.ortho);
        quad.material = blurMat; r.setRenderTarget(bB); r.render(qScene, px.view.ortho);
      }
    },
  };
}
