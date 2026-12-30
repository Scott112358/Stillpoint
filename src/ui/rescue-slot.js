// Last resort for browsers refusing IndexedDB whose legacy slot is too large.
// Only use this extra key if the normal paths already failed. Keep the JSON
// in full, including residents' memory files, and verify before committing.
const key = name => name + '.gzip';
function encode(bytes) {
  let data = '';
  for (let i = 0; i < bytes.length; i += 16384) {
    data += String.fromCharCode(...bytes.subarray(i, i + 16384));
  }
  return btoa(data);
}

async function inflate(s) {
  const bytes = Uint8Array.from(atob(s), c => c.charCodeAt(0));
  const zip = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Response(zip).text();
}

export async function writeRescue(storage, name, entry, json) {
  const source = new Blob([json]).stream().pipeThrough(new CompressionStream('gzip'));
  const body = encode(new Uint8Array(await new Response(source).arrayBuffer()));
  if (await inflate(body) !== json) throw new Error('Compressed save did not match.');
  storage.setItem(key(name), JSON.stringify(entry) + '\n' + body);
}

export function rescueEntry(storage, name) {
  try {
    const s = storage.getItem(key(name));
    if (s) return JSON.parse(s.slice(0, s.indexOf('\n')));
  } catch {}
  return null;
}

export async function readRescue(storage, name) {
  const s = storage.getItem(key(name));
  if (!s) return null;
  const data = JSON.parse(await inflate(s.slice(s.indexOf('\n') + 1)));
  if (data.savedAt !== rescueEntry(storage, name)?.savedAt) throw new Error('Save changed during load.');
  return data;
}

export function clearRescue(storage, name) {
  try { storage.removeItem(key(name)); return true; } catch { return false; }
}
