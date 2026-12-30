// Settings & onboarding wiring (one call from ui/index.js): styles, ctx.keys, the settings:changed bridge, text size,
// the "Things to try" tracking and the one-off tips. Panels (Controls, Save & load, Things to try) are registered by panels.js.
import { CSS_SETTINGS } from './css-settings.js';
import { createKeys } from './keybinds.js';
import { createTry } from './tryit.js';
import { createTips } from './tips.js';

// text size -> zoom on whole panels / HUD groups (see css-settings.js). The phone only grows as far as the screen is tall enough.
export const TEXT_SIZES = { small: 0.9, normal: 1, large: 1.15, xl: 1.3 };

export function setupOnboarding(ctx, ui, root) {
  const S = ctx.settings;
  const st = document.createElement('style'); st.id = 'sp-set-css'; st.textContent = CSS_SETTINGS; document.head.appendChild(st);
  createKeys(ctx);
  // anything (the map builder's pin colours, say) can listen: bus 'settings:changed' { key, value }
  S.onChange((key, value) => { ctx.bus.emit('settings:changed', { key, value }); if (key == null || key === 'textSize') applyTextSize(); });

  function applyTextSize() {
    const z = TEXT_SIZES[S.get('textSize')] ?? 1, r = document.documentElement.style;
    const H = Math.min(612, innerHeight - 40);
    r.setProperty('--sp-z', String(z)); r.setProperty('--sp-zh', String(z));
    r.setProperty('--sp-zp', String(Math.max(0.8, Math.min(z, (innerHeight - 40) / Math.max(H, 1)))));
    ctx.bus.emit('ui:textSize', { size: S.get('textSize'), zoom: z });
  }
  applyTextSize(); window.addEventListener('resize', applyTextSize);

  createTry(ctx, ui);
  createTips(ctx, ui, root);
}
