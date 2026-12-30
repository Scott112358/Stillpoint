// Weather state machine in sim time: blends toward a preset (clear, rain, fog, storm), wetness, and
// lightning (a flash caught by a pause stays lit). The pixel view draws rain, fog and the flash (fx/).

const PRESETS = {
  clear: { rain: 0, fog: 0.0, overcast: 0.08, wind: 0.25 },
  rain: { rain: 1, fog: 0.25, overcast: 0.85, wind: 0.5 },
  fog: { rain: 0, fog: 1, overcast: 0.55, wind: 0.08 },
  storm: { rain: 1.6, fog: 0.35, overcast: 1, wind: 1, storm: 1 },
};

export function makeWeather(ctx) {
  const rng = ctx.rng.fork(91);
  const st = { kind: 'clear', rain: 0, fog: 0, overcast: 0.08, wind: 0.25, wet: 0, flash: 0, storm: 0, target: { ...PRESETS.clear }, rate: 1 };
  const setWeather = (kind, secs = 20) => {
    if (!PRESETS[kind]) return;
    st.kind = kind; st.target = { storm: 0, ...PRESETS[kind] }; st.rate = 1 / Math.max(0.01, secs);
    ctx.bus.emit('world:weather', { weather: kind });
  };
  let nextStrike = 8;
  const approach = (cur, tgt, k) => cur + (tgt - cur) * Math.min(1, k);
  function update(simDt) {
    // weather blends only while the world runs
    const k = simDt * st.rate * 3;
    for (const f of ['rain', 'fog', 'overcast', 'wind', 'storm']) st[f] = approach(st[f], st.target[f] ?? 0, k);
    st.wet = approach(st.wet, st.rain > 0.25 ? 1 : 0, simDt * (st.rain > 0.25 ? 0.03 : 0.006));
    if (st.storm > 0.5) { nextStrike -= simDt; if (nextStrike <= 0) { st.flash = 1; nextStrike = 5 + rng() * 14; ctx.bus.emit('world:lightning', {}); } }
    if (simDt > 0) st.flash = Math.max(0, st.flash - simDt * (st.flash > 0.5 ? 2.5 : 1.2) + (st.flash > 0.4 && rng() < 0.1 ? 0.3 : 0));
  }
  return { st, setWeather, update, PRESETS };
}
