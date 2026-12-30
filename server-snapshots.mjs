// Per-slot snapshots of the live memory folders (saves/minds/*.json, saves/library/*.json), used by server.mjs.
//   saves/snapshots/<slot1|manual1..3>-<id>.json   one per slot: { v, minds: {file: text}, library: {file: text} }. The id is in the save (d.snap.id)
//   saves/snapshots/before-load.json               what the last restore replaced (one level of undo)
//   saves/deleted/<manualN>-<ts>.snapshot.json     moved here with the slot file on delete
//   saves/backup/auto-*.snapshot.json              copied there with each rolling copy of the autosave (keepCopy)
// One bundle file rather than a folder of copies or hard links: on the target machine (Intel N95) creating a file or a link,
// or opening one, costs tens of ms when the disk is busy (see src/ui/NOTES-ui.md), but a stat costs almost nothing. So the
// server keeps the text of the live files in memory, checked by stat, and a snapshot is ~150 stats and one write; the old
// bundle goes in one unlink. All of it runs in this process, so the game's frames never wait on it.
// library/archive/ stays out: the game never reads it back, and it only grows.
import fs from 'node:fs';
import path from 'node:path';

const fsp = fs.promises;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
// Windows refuses a rename for a moment while a virus scanner or a reader has the target open
async function replaceFile(tmp, dst) {
  for (let i = 0; ; i++) {
    try { return await fsp.rename(tmp, dst); }
    catch (e) { if (i >= 5 || !['EPERM', 'EBUSY', 'EACCES'].includes(e.code)) throw e; await wait(15 + i * 25); }
  }
}
async function writeAtomic(file, text) { const tmp = `${file}.tmp`; await fsp.writeFile(tmp, text); await replaceFile(tmp, file); }
const okId = (s) => (/^[a-z0-9]{1,32}$/i.test(s || '') ? s : null);

export function createSnapshots({ saveDir, mindDir, libDir }) {
  const root = path.join(saveDir, 'snapshots'), dirs = { minds: mindDir, library: libDir };
  const file = (base, id) => path.join(root, `${base}-${id}.json`);
  const own = (base) => { try { return fs.readdirSync(root).filter((f) => f.startsWith(`${base}-`) && f.endsWith('.json')); } catch { return []; } };
  // every *.json in a live folder as { name: text }; a folder that isn't there yet reads as empty. Only files whose stat changed are opened.
  const cache = { minds: new Map(), library: new Map() };
  async function readPart(p) {
    let names = []; try { names = (await fsp.readdir(dirs[p])).filter((f) => f.endsWith('.json')); } catch (e) { if(e.code!=='ENOENT')throw e; }
    const c = cache[p], out = {}, keep = new Set(names); for (const f of c.keys()) if (!keep.has(f)) c.delete(f);
    await Promise.all(names.map(async (f) => {
      const fp = path.join(dirs[p], f), st = fs.statSync(fp), e = c.get(f);
      if (e && e.m === st.mtimeMs && e.s === st.size) { out[f] = e.text; return; }
      const text = await fsp.readFile(fp, 'utf8'); c.set(f, { m: st.mtimeMs, s: st.size, text }); out[f] = text;
    }));
    return out;
  }
  const note = (p, f, text) => { try { const st = fs.statSync(path.join(dirs[p], f)); cache[p].set(f, { m: st.mtimeMs, s: st.size, text }); } catch {} };
  // Check the entire requested set before changing a single live file.
  // Older bundles have no counts, but every requested part must be present.
  const partsOf=(raw,parts)=>{
    const records={};
    if(raw?.v!==1||!parts.length)throw Error('Invalid snapshot');
    for(const part of parts){
      const group=raw[part];
      if(!['minds','library'].includes(part)||!group||typeof group!=='object'||Array.isArray(group))throw Error('Missing snapshot part');
      const rows=Object.entries(group);
      if(raw.counts && raw.counts[part]!==rows.length)throw Error('Incomplete snapshot');
      const values=Object.create(null);
      for(const [name,text] of rows){
        if(!/^[\w-]{1,80}\.json$/.test(name)||typeof text!=='string')throw Error('Invalid snapshot entry');
        const value=JSON.parse(text),id=name.slice(0,-5);
        if(!value||typeof value!=='object'||Array.isArray(value))throw Error('Invalid snapshot record');
        if(part==='library'&&(value.id!==id||!Array.isArray(value.pages)))throw Error('Invalid shelf');
        values[id]=value;
      }
      records[part]=part==='library'?Object.values(values):values;
    }
    return records;
  };
  async function checked(base,id,parts){
    if(!okId(id))throw Error('Invalid snapshot id');
    const bundle=JSON.parse(await fsp.readFile(file(base,id),'utf8'));
    return {bundle,records:partsOf(bundle,parts)};
  }
  async function put(part,name,text){
    const fp=path.join(dirs[part],name);
    if(text==null){await fsp.rm(fp,{force:true});cache[part].delete(name);}
    else {await writeAtomic(fp,text);note(part,name,text);}
  }
  return {
    note, // a live file was just written: keeps the next snapshot from having to open it
    // Write the new snapshot beside the old one. `snap` is the save's {id, minds, library}. Returns the id, or null (none asked
    // for, or it failed: a requested snapshot must succeed before replacing the slot). commit() retires the old one.
    async take(base, snap) {
      const id = okId(snap?.id); if (!id || !(snap.minds || snap.library)) return null;
      try {
        const b={v:1,counts:{}},parts=['minds','library'].filter(p=>snap[p]);
        for(const p of parts){b[p]=await readPart(p);b.counts[p]=Object.keys(b[p]).length;}
        partsOf(b,parts);
        await fsp.mkdir(root, { recursive: true }); await writeAtomic(file(base, id), JSON.stringify(b));
        return id;
      } catch (e) { console.warn('snapshot failed:', e.message); return null; }
    },
    // the slot file now names `keep` (null if it names none): every other snapshot of that slot goes
    commit(base, keep) { for (const f of own(base)) if (f !== `${base}-${keep}.json`) { try { fs.unlinkSync(path.join(root, f)); } catch (e) { console.warn('snapshot cleanup failed:', e.message); } } },
    discard(base, id) { if (okId(id)) { try { fs.unlinkSync(file(base, id)); } catch {} } },
    // a backup of the slot keeps its own copy: a plain copy, at most once per 30 minutes. false: the save names no snapshot that exists
    keepCopy(base, id, dest) {
      if (!okId(id) || !fs.existsSync(file(base, id))) return false;
      fs.copyFileSync(file(base, id), `${dest}.tmp`); fs.renameSync(`${dest}.tmp`, dest); return true;
    },
    // Old clients cannot reject an incomplete success response. Check
    // the requested bundle before returning a save to those pages too.
    async verify(base,id,parts){await checked(base,id,parts);},
    async restore(base,id,parts,inline=false){
      const {bundle,records}=await checked(base,id,parts);
      const out={minds:false,library:false,written:0};
      if(inline)out.records=records;
      const undo={v:1},todo=[];
      for(const part of parts){
        const live=undo[part]=await readPart(part);
        const next=bundle[part];
        for(const [name,text] of Object.entries(next))if(live[name]!==text)todo.push([part,name,text]);
        for(const name of Object.keys(live))if(!Object.hasOwn(next,name))todo.push([part,name,null]);
        out[part]=true;
      }
      if(!todo.length)return out;
      await fsp.mkdir(root,{recursive:true});
      await writeAtomic(path.join(root,'before-load.json'),JSON.stringify(undo));
      for(const part of parts)await fsp.mkdir(dirs[part],{recursive:true});
      try {
        for(const row of todo){await put(...row);out.written++;}
      }catch(err){
        const failures=[];
        for(const [part,name] of todo.slice(0,out.written).reverse()){
          try{await put(part,name,undo[part][name]);}catch(e){failures.push(e);}
        }
        if(failures.length)throw Error('Restore failed. Previous files preserved in before-load.json');
        throw err;
      }
      return out;
    },
    // delete: the slot's snapshot moves to saves/deleted/ next to its save file
    trash(base, stamp) {
      for (const f of own(base)) { try { fs.mkdirSync(path.join(saveDir, 'deleted'), { recursive: true }); fs.renameSync(path.join(root, f), path.join(saveDir, 'deleted', `${base}-${stamp}.snapshot.json`)); } catch (e) { console.warn('snapshot move failed:', e.message); } }
    },
  };
}
