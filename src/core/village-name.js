// One running village per game window (and a separate copy in the painting worker).
// Only save metadata persists this name. A new game always starts with a fresh draft.
export const DEFAULT_VILLAGE = 'Merrowby';
export const VILLAGE_LIMIT = 32;
const segments = typeof Intl.Segmenter === 'function' && new Intl.Segmenter(undefined, { granularity:'grapheme' });
let current = DEFAULT_VILLAGE;

export function villageDraft(raw) {
  const text = typeof raw === 'string' ? raw.slice(0, 2048).normalize('NFC')
    .replace(/[\p{Cc}\p{Cs}\u2028\u2029\u202a-\u202e\u2066-\u2069]/gu,'').replace(/\s+/gu,' ').trim() : '';
  let name = '', count = 0, trimmed = false;
  for (const part of segments ? segments.segment(text) : text) {
    const cluster = part.segment ?? part;
    if (count === VILLAGE_LIMIT || name.length + cluster.length > 512) { trimmed = true; break; }
    name += cluster;
    count++;
  }
  if (!/[^\p{Cf}\p{M}\s]/u.test(name)) name = '';
  return { name: name.trimEnd() || DEFAULT_VILLAGE, count: name ? count : 0, trimmed };
}
export const villageName = () => current;
export const villageInitial = () => segments ? segments.segment(current).containing(0).segment : [...current][0];
// Only for an HTML text node or a quoted attribute. Plain text and canvas use villageName().
export const villageHTML = () => current.replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function setVillageName(raw) { current = villageDraft(raw).name; return current; }

// For authored labels only. Never reprocess player messages, manuscripts or save JSON.
// A callback keeps literal dollar signs intact, and a single pass avoids expanding
// a village named, for example, "New Merrowby" twice.
export function villageText(text) {
  if (current === DEFAULT_VILLAGE || typeof text !== 'string') return text;
  return text.replace(/Merrowby|MERROWBY/g, token => token === 'MERROWBY' ? current.toUpperCase() : current);
}
