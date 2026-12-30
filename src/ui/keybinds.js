// Key bindings: the one table of actions and keys, and ctx.keys.match(action, event) for every key handler.
// Rebinds are stored in ctx.settings 'keys' ({ action: code }) so they survive a reload. Keys that other systems read
// straight from KeyboardEvent.code (interact E/F/G on the prompts, Space for jump and the handbrake, Z/C indicators,
// X-ray, zoom, F9) are listed on the Controls page as fixed.
export const ACTIONS = [
  { id: 'moveUp', label: 'Walk north', group: 'Moving', def: 'KeyW', alt: ['ArrowUp'] },
  { id: 'moveDown', label: 'Walk south', group: 'Moving', def: 'KeyS', alt: ['ArrowDown'] },
  { id: 'moveLeft', label: 'Walk west', group: 'Moving', def: 'KeyA', alt: ['ArrowLeft'] },
  { id: 'moveRight', label: 'Walk east', group: 'Moving', def: 'KeyD', alt: ['ArrowRight'] },
  { id: 'sprint', label: 'Run (hold)', group: 'Moving', def: 'ShiftLeft', alt: ['ShiftRight'] },
  { id: 'jump', label: 'Jump / handbrake', group: 'Moving', def: 'Space', fixed: true },
  { id: 'interactE', label: 'Interact (first choice)', group: 'Doing', def: 'KeyE', fixed: true },
  { id: 'interactF', label: 'Interact (second choice)', group: 'Doing', def: 'KeyF', fixed: true },
  { id: 'interactG', label: 'Interact (third choice)', group: 'Doing', def: 'KeyG', fixed: true },
  { id: 'pause', label: 'Stop / start time', group: 'Doing', def: 'KeyQ' },
  { id: 'indL', label: 'Indicate left (driving)', group: 'Doing', def: 'KeyZ', fixed: true },
  { id: 'indR', label: 'Indicate right (driving)', group: 'Doing', def: 'KeyC', fixed: true },
  { id: 'map', label: 'Map', group: 'Panels', def: 'KeyM' },
  { id: 'journal', label: 'Journal', group: 'Panels', def: 'KeyJ' },
  { id: 'bag', label: 'Bag', group: 'Panels', def: 'KeyI' },
  { id: 'village', label: 'Village life', group: 'Panels', def: 'KeyU' },
  { id: 'ledger', label: 'The Merrowby Ledger', group: 'Panels', def: 'KeyL' },
  { id: 'phone', label: 'Phone', group: 'Panels', def: 'KeyP' },
  { id: 'diary', label: 'The Merrowby Diary', group: 'Panels', def: 'KeyN' },
  { id: 'menu', label: 'Menu / back out', group: 'Panels', def: 'Escape', fixed: true },
  { id: 'bottle', label: 'Terrarium view', group: 'View', def: 'KeyV' },
  { id: 'observe', label: 'Observe villagers', group: 'View', def: 'KeyO' },
  { id: 'xray', label: 'X-ray (roofs off)', group: 'View', def: 'KeyX', fixed: true },
  { id: 'zoom', label: 'Zoom in / out', group: 'View', def: '+ / -', fixed: true, shown: '+ / − or wheel' },
  { id: 'perf', label: 'Performance overlay', group: 'View', def: 'F9', fixed: true },
];
const BY = Object.fromEntries(ACTIONS.map((a) => [a.id, a]));
const NAMES = { Space: 'Space', ShiftLeft: 'Shift', ShiftRight: 'Shift', ControlLeft: 'Ctrl', Escape: 'Esc', Enter: 'Enter', Tab: 'Tab', Backspace: 'Backspace',
  ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Backquote: '`', Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']',
  Semicolon: ';', Quote: "'", Comma: ',', Period: '.', Slash: '/', Backslash: '\\' };
export const codeName = (c) => NAMES[c] || (/^Key[A-Z]$/.test(c) ? c.slice(3) : /^Digit\d$/.test(c) ? c.slice(5) : /^Numpad/.test(c) ? 'Num ' + c.slice(6) : c);
// codes nobody may take: menu / navigation / typing keys and the fixed ones above
export const RESERVED = new Set(['Escape', 'Enter', 'Tab', 'Backspace', 'Space', 'KeyE', 'KeyF', 'KeyG', 'KeyZ', 'KeyC', 'KeyX', 'F9', 'ShiftRight', 'Equal', 'Minus', 'NumpadAdd', 'NumpadSubtract', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);

export function createKeys(ctx) {
  const S = ctx.settings;
  const mine = () => S.get('keys') || {};
  const K = {
    ACTIONS,
    // the main key for an action (what the user chose, else the default)
    code: (id) => { const a = BY[id]; return a ? (a.fixed ? a.def : mine()[id] || a.def) : ''; },
    codes: (id) => { const a = BY[id]; if (!a) return []; return [K.code(id), ...(a.alt || [])]; },
    match: (id, e) => { const a = BY[id]; return !!a && !!e && (e.code === K.code(id) || (a.alt || []).includes(e.code)); },
    label: (id) => { const a = BY[id]; return !a ? '' : a.shown || codeName(K.code(id)); },
    isCustom: (id) => !!mine()[id],
    // who already uses `code`? (an action id, or null). Alt keys (arrows, right shift) count.
    holder(code, exceptId) { for (const a of ACTIONS) if (a.id !== exceptId && !a.shown && K.codes(a.id).includes(code)) return a.id; return null; },
    canTake: (code) => !RESERVED.has(code) && !/^(Meta|Alt|Control|Caps)/.test(code) && !/^F\d+$/.test(code),
    set(id, code) {
      const a = BY[id]; if (!a || a.fixed) return false;
      const keys = { ...mine() }; if (code === a.def) delete keys[id]; else keys[id] = code;
      S.set('keys', keys); ctx.bus.emit('keys:changed', { id, code }); return true;
    },
    // swap with whoever has the key (both must be rebindable)
    swap(id, code) {
      const other = K.holder(code, id); if (!other || BY[other].fixed) return false;
      const mineOld = K.code(id); K.set(id, code); K.set(other, mineOld); return true;
    },
    reset() { S.set('keys', {}); ctx.bus.emit('keys:changed', {}); },
  };
  ctx.keys = K;
  return K;
}
