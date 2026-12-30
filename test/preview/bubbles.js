import { BUBBLE_CSS, fillBubble } from '../../src/pixel/art/bubbles.js';
import { paintPerson } from '../../src/pixel/art/people.js';
const st = document.createElement('style'); st.textContent = BUBBLE_CSS + '.npcb{position:relative!important;opacity:1!important;display:inline-block;margin:6px}'; document.head.appendChild(st);
const w = document.createElement('div'); w.style.cssText = 'padding:20px;background:#7f9a5c;display:flex;flex-direction:column;gap:22px;align-items:flex-start'; document.body.appendChild(w);
for (const [k, who, t] of [['speech', 'Mabel Finch', 'Morning! Lovely day for it, isn\'t it?'], ['speech', 'Dev Patel', 'The 7 is late again.'], ['shout', 'PC Hale', 'Oi! Stop right there!'], ['thought', 'Ada Quill', 'I wonder if the kettle is still warm...'], ['speech', 'Sid', 'Rain again. Typical.']]) {
  const el = document.createElement('div'); el.className = 'npcb on ' + k; fillBubble(el, { who, text: t, kind: k }); w.appendChild(el); }
window.__done = true;
