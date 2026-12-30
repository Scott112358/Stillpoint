// Typed rows in the resident's own file. Keep provenance out of the free-text
// gist, reputation and gossip paths. The same 500-line budget still applies.
const limits = { accounts: 20, told: 14 };
// Older saves contain free-text notes about the same experiences. They
// were not written as public statements. Explicit promises and corrections
// still use their own delivery and consent checks.
const sensitive=new Set(['health','hospital','family','money','career','care','gift','trade','commitment','text','attachment']);
export const ordinaryMemory=m=>!!m&&!m.private&&!m.mode&&!m.account&&!sensitive.has(m.kind)&&
  !(m.kind==='news'&&(/^(arrears|wagesShort|wentWithout|cantAfford)/.test(m.key||'')||
    /worried sick about money|didn.t sleep|behind on the bills/i.test(m.tell||m.text)));
export function clearAccounts(file) { file.accounts = []; file.told = []; }
export function accountLines(f) {
  return (f.accounts.length ? 2 + f.accounts.length : 0) + (f.told.length ? 2 + f.told.length : 0);
}
export function encodeAccounts(f) {
  const out = {};
  for (const k of Object.keys(limits)) if (f[k]?.length) out[k] = f[k].map(a=>JSON.stringify(a));
  return out;
}
export function decodeAccounts(f,d) {
  clearAccounts(f);
  for (const [k,cap] of Object.entries(limits)) {
    if (!Array.isArray(d?.[k])) continue;
    for (const line of d[k].slice(-cap)) {
      if (typeof line !== 'string' || line.length > 6000) continue;
      try {
        const a=JSON.parse(line);
        if (!a?.event || !a.version || typeof a.text!=='string' || !Number.isFinite(a.t)) continue;
        if (k==='accounts' && (!Array.isArray(a.about) || !Array.isArray(a.chain) ||
          !Number.isFinite(a.confidence) || !['heard','seen','inferred'].includes(a.mode))) continue;
        f[k].push(a);
      } catch {} // a damaged note needn't cost someone the rest of their memories
    }
  }
}
export function retain(f,k,row) {
  const rows=f[k];
  if (rows.length>=limits[k]) {
    // Keep recent important and disputed accounts through a run of small observations.
    const expendable=a=>a.corrected || a.withheld || a.everyday || a.kind==='stock' || a.legacy || (a.kind==='street' && !a.intent);
    let index=rows.findIndex(a=>expendable(a) || row.day-a.day>12);
    if(index<0)index=rows.findIndex(a=>!a.lie&&!a.challenged&&
      !(a.mode==='seen' && !a.partial && (a.kind==='crime'||Math.abs(a.valence)>=.6)));
    if(index<0&&expendable(row))return;
    rows.splice(Math.max(0,index),1);
  }
  rows.push(row);
  f.dirty=true;
}
