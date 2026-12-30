// Keep steering and walking steps short when the observer speeds up the clock.
// Schedules see the total elapsed time once. Painting, input and UI run once.
export function advanceSystem(ctx, name, sys, dt, pedestrians = null) {
  const t = ctx.time;
  if ((name !== 'life' && name !== 'npcs') || t.simDt <= 0.05) return sys.update(dt, ctx);
  const sim = t.simDt, world = t.worldDt;
  const steps = Math.ceil(sim / 0.1);
  t.frameRealDt = dt;
  t.simDt = sim / steps; t.worldDt = world / steps;
  try {
    for (let i = 0; i < steps; i++) {
      t.subFrame = i < steps - 1;
      sys.update(t.simDt, ctx);
      pedestrians?.update(t.simDt, ctx);
    }
  } finally {
    t.subFrame = false; t.frameRealDt = null; t.simDt = sim; t.worldDt = world;
  }
}
