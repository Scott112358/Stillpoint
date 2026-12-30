import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import * as THREE from 'three';
import { makeShadows } from '../src/pixel/fx/shadows.js';
import { makeLights } from '../src/pixel/fx/lights.js';
import { makePausePass } from '../src/pixel/fx/pause.js';
import { makeWorldPass, FLAGS } from '../src/pixel/fx/world.js';
import { makeSea } from '../src/pixel/fx/sea.js';
import { makeBulbs } from '../src/pixel/fx/bulbs.js';

function scene(quality = 'low') {
  const draws = [], passes = new Set();
  const renderer = {
    setClearColor() {}, clear() {}, setRenderTarget(rt) { this.target = rt; },
    render(s) { draws.push({ target: this.target, scene: s }); },
  };
  const ctx = {
    quality, renderer, world: { W: {}, lamps: [{ x: 0, z: 0 }] },
    npcs: { list: [] }, rooms: { residents: new Map(), addresses: new Map() },
  };
  const view = { W: 194, H: 132, RW: 99, RH: 68, zoom: 2, cam: { x: 0, z: 0 }, rt: { textures: [{}, {}] } };
  const px = {
    view, PPM: 16, VSCALE: 1, entrances: { list: [] }, statics: { recs: [] },
    uniforms: {
      uRes: { value: new THREE.Vector2(view.RW, view.RH) }, uCamPx: { value: new THREE.Vector2() },
      uGlowK: { value: 1 }, uSimTime: { value: 1 }, uPause: { value: 0 },
      uPPM: { value: 16 }, uVScale: { value: 1 },
    },
    addPass(opts) { const p = { ...opts, remove() { passes.delete(this); } }; passes.add(p); return p; },
  };
  return { px, ctx, draws, passes };
}

test('single-channel shadow cache tracks both axes without a screen copy', () => {
  const { ctx, px, draws } = scene();
  const sh = makeShadows(ctx, px);
  const batches = [];
  const sprites = { counts: () => ({ static: 1 }), renderWith(r, cam, mat, options) { batches.push(options); } };
  sh.resize(99, 68);
  sh.set(new THREE.Vector2(1, 0), 1, true);
  sh.render(sprites);
  assert.equal(sh.rt.texture.format, THREE.RedFormat);
  assert.equal(sh.uniforms.tStaticShadow.value.format, THREE.RedFormat);
  assert.deepEqual(sh.uniforms.uShadowOffset.value.toArray(), [48, 48]);
  px.uniforms.uCamPx.value.set(-13, 6);
  sh.render(sprites);
  assert.deepEqual(sh.uniforms.uShadowOffset.value.toArray(), [35, 42]);
  assert.equal(draws.length, 1); // static box pass, no blit
  assert.deepEqual(batches.map(b => b.dynamic), [false, true, true]);
  px.uniforms.uCamPx.value.set(-48, 6);
  sh.render(sprites);
  assert.deepEqual(sh.uniforms.uShadowOffset.value.toArray(), [48, 48]);
});

test('Low keeps room lights full size, street reflections only draw on wet surfaces or water', () => {
  for (const q of ['low', 'med', 'high']) {
    const { ctx, px, draws } = scene(q);
    const car = { x: 0, z: 0, yaw: 0 };
    ctx.life = { traffic: { parked: [car, { ...car, driven: true }], vehicles: [car, { ...car, active: false }] } };
    const lights = makeLights(ctx, px);
    const render = reflective => {
      lights.update(px.view, 1, 1, reflective);
      lights.resize(99, 68);
      lights.render(px.view.rt.textures[1]);
    };
    render(false);
    assert.deepEqual([lights.rt.width, lights.rt.height], q === 'low' ? [50, 34] : [99, 68]);
    assert.equal(lights.stats.headlights, 2);
    const [pools, reflection] = draws[0].scene.children;
    assert.ok(pools.visible && !reflection.visible);
    assert.equal(px.view.rt.textures[1].minFilter, THREE.LinearFilter);
    ctx.rooms.visible = () => true;
    ctx.rooms.residents.set({}, { x: 1, z: 1, r: { b: { minX: 0, minZ: 0, maxZ: 4, w: 3 } } });
    render(true);
    assert.ok(reflection.visible);
    assert.equal(lights.stats.rooms, 1);
    assert.deepEqual([lights.rt.width, lights.rt.height], [99, 68]);
    px.uniforms.uGlowK.value = 0;
    lights.update(px.view, 0, 0, false);
    assert.ok(!lights.lit && !lights.glowOn);
    lights.setExtra(0.1);
    lights.update(px.view, 0, 0, false);
    assert.ok(lights.lit); // daytime fire
  }
});

test('bulb culling includes both raised dots and light spilling in from outside the view', () => {
  const { ctx, px, draws } = scene();
  ctx.world.W.bulbs = [[0, 10, 0]];
  let pools;
  const bulbs = makeBulbs(ctx, px, { uK: { value: 1 }, add(m) { pools = m; } });
  for (const [x, y, expected] of [[0, -160, true], [25, 0, true], [100, 0, false]]) {
    px.uniforms.uCamPx.value.set(x, y);
    draws.length = 0;
    bulbs.draw(ctx.renderer);
    assert.equal(!!draws.length, expected);
    assert.equal(pools.visible, expected);
  }
});

test('pause frost matches the original edges, crystal growth and sparkle seeds', () => {
  const { px } = scene();
  const pause = makePausePass(px);
  for (const [RW, RH, expected] of [
    [113, 79, '3e0f4c6533c769f6a8042595eb2da42aceba44e7be1cd70c669c7737023ee84b'],
    [481, 271, '22438cfe3392aee0e3bd63467711909ee7b39f999984283e196ef3f3b631cced'],
  ]) {
    Object.assign(px.view, { RW, RH });
    pause.use('FROST', true);
    const bytes = pause.u.tFrost.value.image.data.slice();
    for (let i = 0; i < bytes.length; i += 4) {
      if (!bytes[i + 1]) bytes[i + 2] = 0; // only crystal lines sparkle
      bytes[i + 3] = 0; // unused
    }
    assert.equal(createHash('sha256').update(bytes).digest('hex'), expected);
  }
});

test('shader variants stay bounded and toggling effects never leaves a second active pass', () => {
  for (const q of [0, 1, 2]) {
    const { px, passes } = scene();
    const world = makeWorldPass(px, q, {});
    for (let n = 0; n < 80; n++) {
      const flags = Object.fromEntries(FLAGS.map((f, i) => [f, n & (1 << i)]));
      world.use(flags);
      assert.equal(passes.size, world.count);
      assert.ok(passes.size <= (q === 0 ? 16 : 32));
      assert.deepEqual([...passes].filter(p => p.enabled), [world.pass]);
      world.use(flags, false);
      assert.ok([...passes].every(p => !p.enabled));
    }
  }
});

test('paused sea reuses the same buffer, redraws on time or camera movement', () => {
  const { ctx, px, draws } = scene();
  const sea = makeSea(ctx, px, 2, { sdf: {} });
  const draw = () => { sea.update(); sea.render({}); };
  draw();
  assert.equal(draws.length, 0);
  px.uniforms.uCamPx.value.set(0, 262 * 16);
  draw();
  const pos = draws[0].scene.children[0].geometry.getAttribute('position');
  const v = pos.version;
  draw();
  assert.equal(draws.length, 1);
  px.uniforms.uSimTime.value += 0.01;
  draw();
  assert.equal(draws.length, 2);
  assert.equal(pos.version, v);
  px.uniforms.uCamPx.value.x += 30;
  draw();
  assert.equal(draws.length, 3);
  assert.ok(pos.version > v);
});
