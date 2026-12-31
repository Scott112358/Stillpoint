import { strict as assert } from 'node:assert';
import test from 'node:test';
import { SPEC } from '../src/life/vehspec.js';
import { fire } from '../src/pixel/art/vehicles-big.js';
import { renderFrame, sheetGeom } from '../src/pixel/art/vehicles-raster.js';

test('fire engine body reaches its bumper and lamps at every heading', () => {
  const engine = fire();
  assert.equal(engine.len, SPEC.fire.len);
  const { fw, fh, ax, ay } = sheetGeom(engine);
  for (let phase = 0; phase < engine.phases; phase++) {
    const parts = engine.parts(phase);
    for (let dir = 0; dir < 16; dir++) {
      const { px } = renderFrame(parts, dir * Math.PI / 8, fw, fh, ax, ay);
      // The sprite has a transparent margin. Flood-fill all touching pixels
      // from one edge to catch floating trim even on diagonal headings.
      const pixels = px.d;
      const stack = [pixels.findIndex(Boolean)];
      assert.notEqual(stack[0], -1);
      while (stack.length) {
        const i = stack.pop();
        if (!pixels[i]) continue;
        pixels[i] = 0;
        for (const offset of [-fw - 1, -fw, -fw + 1, -1, 1, fw - 1, fw, fw + 1]) {
          if (pixels[i + offset]) stack.push(i + offset);
        }
      }
      assert.ok(!pixels.some(Boolean), `Detached pixels at heading ${dir}, flash ${phase}`);
    }
  }
});
