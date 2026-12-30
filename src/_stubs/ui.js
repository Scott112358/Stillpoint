// STUB — replaced by the ui agent.
export async function init(ctx) {
  const root = document.getElementById('ui-root');
  const hud = document.createElement('div'); hud.style.cssText = 'position:absolute;top:16px;left:50%;transform:translateX(-50%);font:600 20px JetBrains Mono,monospace;text-align:center;text-shadow:0 1px 4px #000;pointer-events:none';
  root.appendChild(hud);
  ctx.audio = { play() {}, setPausedMix() {} };
  return { openDialogue() {}, closeDialogue() {}, toast() {}, subtitle() {}, showChoice: async (o) => o.options[0]?.value, setQuests() {}, fade: async () => {}, prompt() {}, notify() {}, showTitle() {},
    update(dt, ctx) { const t = ctx.time; hud.innerHTML = `AGE ${Math.floor(t.ageYears)} · LIVED ${t.livedYears.toFixed(3)} YEARS<br>${t.weekday} ${t.clockString()} ${t.paused ? '❚❚ PAUSE' : '▶ PLAY'}`; } };
}
