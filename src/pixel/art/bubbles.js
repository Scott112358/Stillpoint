// bubbles.js: the Smallville-style speech/thought tag look for the pixel view, as CSS + a tiny DOM helper.
// Drop-in for src/npc/bubbles.js (same class names: .npcb-root, .npcb, .npcb.on, .npcb.thought, .npcb.shout, .who).
//
// Integration (engine side, ~6 lines in npc/bubbles.js):
//   import { BUBBLE_CSS, fillBubble } from '../pixel/art/bubbles.js';
//   style.textContent = BUBBLE_CSS;                      // instead of the local CSS string
//   in show():  el.className = `npcb ${kind}`; fillBubble(el, { who, text, kind, icon });   // instead of the manual who/text nodes
//   positioning is unchanged (translate(-50%,-100%) above the sprite's head: use headTopY = ay - sheet.dims.height - 4 px).
// Pixel view: scale the transform by the camera zoom as before; the CSS is resolution independent but uses hard 2 px steps.
//
// fillBubble(el, { who?, text, kind='speech'|'thought'|'shout', icon? }) -> el
//   who  : name or initials; shown as the tag chip "AB" (initials of a two-word name) before the icon
//   icon : optional emoji; if omitted one is guessed from the text by guessIcon()
//   text : trimmed to ~64 chars with an ellipsis
export const BUBBLE_CSS = `
.npcb-root{position:fixed;inset:0;pointer-events:none;z-index:5;overflow:hidden}
.npcb{--bg:#f6efdf;--ink:#2a2420;--edge:#2a2420;--tag:#c2593b;--tagInk:#fff6e2;--lite:#fffaf0;--sh:#d9cdb3;
 position:absolute;left:0;top:0;max-width:210px;padding:4px 8px 5px;background:var(--bg);color:var(--ink);
 font:600 12px/1.25 ui-monospace,"Cascadia Mono","SF Mono",Menlo,Consolas,monospace;letter-spacing:.01em;text-align:left;white-space:normal;
 opacity:0;transition:opacity .25s steps(4);will-change:transform;image-rendering:pixelated;
 box-shadow:0 -2px 0 0 var(--edge),0 2px 0 0 var(--edge),-2px 0 0 0 var(--edge),2px 0 0 0 var(--edge),
  inset 0 2px 0 0 var(--lite),inset -2px -2px 0 0 var(--sh),0 5px 0 -1px rgba(20,24,31,.28)}
.npcb::before{content:'';position:absolute;left:-2px;top:-2px;width:2px;height:2px;background:var(--bg);box-shadow:0 0 0 0 transparent}
.npcb::after{content:'';position:absolute;left:50%;bottom:-8px;width:6px;height:2px;margin-left:-3px;background:var(--bg);
 box-shadow:-2px -2px 0 0 var(--bg),2px -2px 0 0 var(--bg),0 2px 0 0 var(--bg),-2px 0 0 0 var(--edge),2px 0 0 0 var(--edge),0 4px 0 0 var(--edge),-4px -2px 0 0 var(--edge),4px -2px 0 0 var(--edge),0 2px 0 0 var(--bg),-2px 2px 0 0 var(--edge),2px 2px 0 0 var(--edge)}
.npcb.on{opacity:1}
.npcb .who{display:inline-block;vertical-align:1px;margin:0 5px 0 0;padding:0 4px;background:var(--tag);color:var(--tagInk);font:700 10px/14px ui-monospace,"Cascadia Mono",Menlo,Consolas,monospace;
 letter-spacing:.06em;text-transform:uppercase;box-shadow:-1px 0 0 0 var(--edge),1px 0 0 0 var(--edge),0 -1px 0 0 var(--edge),0 1px 0 0 var(--edge)}
.npcb .ic{display:inline-block;margin-right:4px;font-size:13px;line-height:1;vertical-align:-1px;font-family:"Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",sans-serif}
.npcb .tx{display:inline}
.npcb.shout{--bg:#fff1c9;--tag:#b8352c;--lite:#fffbe8;--sh:#e8c98a;font-weight:800;font-size:13px;transform-origin:50% 100%}
.npcb.thought{--bg:rgba(20,30,48,.9);--ink:#e4f0ff;--edge:#9fc4ee;--tag:#3f7f9a;--tagInk:#eaf6ff;--lite:rgba(160,196,238,.3);--sh:rgba(10,16,28,.6);
 font-style:italic;font-weight:500;background:var(--bg);box-shadow:0 -2px 0 0 var(--edge),0 2px 0 0 var(--edge),-2px 0 0 0 var(--edge),2px 0 0 0 var(--edge),0 0 22px rgba(159,196,238,.3)}
.npcb.thought::after{content:'';width:4px;height:4px;margin-left:-2px;bottom:-10px;background:var(--bg);box-shadow:-5px 5px 0 -1px var(--bg),-8px 9px 0 -2px var(--bg),0 0 0 2px var(--edge)}
.npcb.thought .who{font-style:normal}
.npcb.faint{opacity:0}
`;

export function initials(name) {
  if (!name) return '';
  const w = String(name).replace(/\b(Mr|Mrs|Ms|Dr|PC|Rev)\.?\s+/i, '').trim().split(/\s+/);
  return (w.length > 1 ? w[0][0] + w[w.length - 1][0] : w[0].slice(0, 2)).toUpperCase();
}
const ICONS = [[/\b(hello|hi|morning|evening|hiya|hey)\b/i, '\u{1F44B}'], [/\b(tea|coffee|cuppa|kettle|latte)\b/i, '☕'], [/\b(bus|train|late|station)\b/i, '\u{1F68C}'], [/\b(rain|wet|umbrella|drizzle)\b/i, '☔'],
  [/\b(fish|chips|lunch|dinner|bread|bake|hungry|breakfast)\b/i, '\u{1F37D}'], [/\b(pint|pub|beer|cheers)\b/i, '\u{1F37B}'], [/\b(dog|walkies|cat|puss)\b/i, '\u{1F43E}'], [/\b(sea|boat|gull|tide|harbour)\b/i, '\u{1F30A}'],
  [/\b(tired|sleep|yawn|bed)\b/i, '\u{1F4A4}'], [/\b(sorry|oh no|ouch|help)\b/i, '\u{1F61F}'], [/\b(love|lovely|nice|thanks|thank)\b/i, '\u{1F499}'], [/\?$/, '❓'], [/!$/, '❗']];
export function guessIcon(text, kind) {
  for (const [re, ic] of ICONS) if (re.test(text)) return ic;
  return kind === 'thought' ? '\u{1F4AD}' : '\u{1F4AC}';
}
export function snippet(text, max = 64) { const t = String(text || '').replace(/\s+/g, ' ').trim(); return t.length > max ? t.slice(0, max - 1).trimEnd() + '…' : t; }

export function fillBubble(el, { who = null, text = '', kind = 'speech', icon = undefined } = {}) {
  while (el.firstChild) el.removeChild(el.firstChild);
  const tag = who ? initials(who) : '';
  if (tag) { const w = document.createElement('span'); w.className = 'who'; w.textContent = tag; w.title = String(who); el.appendChild(w); }
  const ic = icon === null ? '' : (icon || guessIcon(text, kind));
  if (ic) { const i = document.createElement('span'); i.className = 'ic'; i.textContent = ic; el.appendChild(i); }
  const t = document.createElement('span'); t.className = 'tx'; t.textContent = snippet(text); el.appendChild(t);
  return el;
}
