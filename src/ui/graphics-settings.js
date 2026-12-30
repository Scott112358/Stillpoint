import { tiers } from '../core/graphics.js';

const labels = { auto: 'Auto', low: 'Low', med: 'Medium', high: 'High', ultra: 'Ultra' };
const detail = {
  low: 'Gentler on your device, with simple water highlights.',
  med: 'Detailed surfaces and simplified reflections in the miniature.',
  high: 'Live water reflections and shafts of sunlight in the miniature.',
  ultra: 'Sharper reflections and finer light shafts. Uses the most graphics memory.'
};

export function graphicsSettings() {
  return `<h4>Graphics</h4>
    <div class="sp-row"><label for="sp-quality">Quality</label><div class="ctl">
      <select id="sp-quality" data-q>${['auto', ...tiers].map(key => `<option value="${key}">${labels[key]}</option>`).join('')}</select>
    </div></div>
    <div class="sp-hint" data-quality-status role="status"></div>
    <div class="sp-hint">Effects change straight away. Display resolution and graphics memory limits update next time you open the game.</div>`;
}

export function bindGraphics(controls, graphics) {
  const choice = controls.querySelector('[data-q]');
  const status = controls.querySelector('[data-quality-status]');
  function show(saved) {
    choice.value = graphics.mode;
    const active = document.createElement('b');
    active.textContent = 'Active quality · ' + labels[graphics.quality];
    status.replaceChildren(active);
    status.append(' · ' + detail[graphics.quality]);
    if (graphics.mode === 'auto') {
      status.append(' Auto adjusts detail during play.');
    }
    if (!saved) status.append(' This change applies to this session only.');
  }
  show(true);
  choice.addEventListener('change', () => {
    const saved = graphics.setMode(choice.value);
    // A quality preset in a launch link must not override a later explicit choice.
    try {
      const url = new URL(location.href);
      if (url.searchParams.has('q')) {
        url.searchParams.delete('q');
        history.replaceState(history.state, '', url);
      }
    } catch {}
    show(saved);
  });
}
