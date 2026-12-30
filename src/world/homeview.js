// Home view state: whether the player is inside Flat 3, on which storey, and the cut height above the
// current storey (anything above it, such as the cat upstairs while you are downstairs, is hidden).
// activities/index.js reads `inside`; cat.js reads `inside` and `cutY`.
import { HS } from './houseplan.js';

export function makeHomeView(ctx, W) {
  const H = W.house; if (!H) return null;
  const { F, K } = H;
  const xi0 = HS.X0 + HS.T, xi1 = HS.X1 - HS.T, zb = HS.ZB + HS.T, zf = HS.ZF - HS.T;
  const view = {
    inside: false, level: 0, cutY: 1e5,
    isInside(x, z, y) { const [lx, lz] = F.toLocal(x, z); return lx > xi0 - 0.05 && lx < xi1 + 0.05 && lz > zb - 0.05 && lz < zf + 0.3 && (y == null || y < K + HS.EAVE); },
  };
  view.update = () => {
    const pl = ctx.player?.position;
    view.inside = !!pl && view.isInside(pl.x, pl.z, pl.y);
    if (view.inside) { const ly = pl.y - K; view.level = H.level(pl.y); view.cutY = K + Math.min(HS.C1 - 0.02, Math.max(2.45, ly + 2.45)); }
    else view.cutY = 1e5;
  };
  return view;
}
