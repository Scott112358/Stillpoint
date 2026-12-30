// Only offer seats on real benches. The furniture registry can also supply indoor chairs.

export function scanBenches(ctx) {
  const out = [];
  const w = ctx.world;
  const src = w?.benches || w?.furniture?.benches;
  if (Array.isArray(src)) for (const b of src) {
    const p = b.position || b;
    out.push({ x: p.x, z: p.z, width: b.width, busStop: b.busStop, seatH: b.seatH, rotY: b.rotY ?? b.rotation?.y ?? b.facing ?? 0, radial:b.radial });
  }
  return out;
}
