// Driving feel extras for the player's car: indicators (Z left, C right, self-cancelling after the turn, with
// the relay tick and the car's own lamps blinking), a smoothed yaw rate for the chase camera's swing, and the
// procedural engine / tyre voice (ctx.audio.carVoice). Called once per frame from driving.js while driving.
const angDiff = (a, b) => ((a - b + Math.PI * 3) % (Math.PI * 2)) - Math.PI;

export function createDriveFeel(ctx, player, input) {
  const f = { ind: 0, turned: 0, yawRate: 0, lastYaw: null, told: false };
  f.frame = (v, dt, sdt, ax) => {
    // yaw rate (for the camera) from the car's actual heading
    if (f.lastYaw == null) f.lastYaw = v.yaw;
    const dy = angDiff(v.yaw, f.lastYaw); f.lastYaw = v.yaw;
    if (sdt > 0) f.yawRate += (dy / sdt - f.yawRate) * (1 - Math.exp(-8 * dt));
    // indicators
    const pr = input.pressed;
    if (ax && pr) {
      if (pr.has('KeyZ')) { f.ind = f.ind === 1 ? 0 : 1; f.turned = 0; }
      if (pr.has('KeyC')) { f.ind = f.ind === -1 ? 0 : -1; f.turned = 0; }
    }
    if (f.ind) {
      f.turned += dy;
      // self-cancel once a turn the indicated way is done and the wheel comes back to centre
      if (Math.abs(f.turned) > 0.55 && Math.sign(f.turned) === f.ind && Math.abs(ax?.x ?? 0) < 0.15) f.ind = 0; // left turns increase yaw
      if (Math.abs(f.turned) > 1.4) f.ind = 0;
    }
    v.ind = f.ind;
    if (!f.told && v.speed > 4) { f.told = true; ctx.ui?.toast?.('Z / C to indicate left / right', { secs: 3.5 }); }
    ctx.audio?.carVoice?.(dt, { on: true, speed: v.speed, throttle: ax ? ax.y : 0, slip: sdt > 0 ? (v.slip || 0) : 0, ind: f.ind, paused: sdt === 0 });
  };
  return f;
}
