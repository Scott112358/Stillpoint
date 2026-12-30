// What happens in town becomes memories: story events, the player's doings, NPC-on-NPC moments,
// the economy, LIVES health and absences, PHONES texts and 999 calls, and the uncanny things people notice
// when time starts again. Witnesses within sight remember too, weighted by distance, persona and who's involved.
// NB: LIVES and PHONES add their own first-hand memories through minds.add; this file avoids duplicating them.
const OUTLOOK_UNCANNY = { conspiracy: ' Something\'s going on in this town.', spiritual: ' Gave me shivers. A sign of something.', superstitious: ' Touched wood after.', logical: ' Must have misjudged it.', devout: ' Said a little prayer.', philosophical: ' Makes you wonder what a moment is.' };
const UNCANNY_P = { conspiracy: 2, spiritual: 1.6, superstitious: 1.5, philosophical: 1.2, logical: 0.5, atheist: 0.7 };

export function medicalAccounts(M,id,kind,at,where) {
  const event=M.newSid();
  for(const n of M.sys?.list||[]){
    if(n.id===id||!n.position||Math.hypot(n.position.x-at.x,n.position.z-at.z)>18)continue;
    const mode=M.ctx.awareness.sense(n,{position:at},{sight:18,detail:11,hearing:6});
    if(!mode)continue;
    const full=mode==='seen', heard=mode==='heard';
    const known=full && id && n.rel?.has(id);
    const subject=known?M.first(id):'Someone';
    const what=heard?'There was a thud':!full?'Someone was on the ground':
      subject+(kind==='fall'?' fell':' collapsed');
    M.knowledge.record(n.id,{event,mode:heard?'heard':'seen',topic:full?kind:'commotion',kind:'accident',
      version:full?kind:mode,partial:!full,text:what+' '+where+'.',about:known?[id]:[],
      valence:full?-.65:-.2,private:!!known,confidence:full?.92:heard?.41:.58});
  }
  if(id)M.add(id,{kind:'health',text:'Had a '+kind+' '+where+'.',about:[id],valence:-.7,priority:'high',sid:event});
}

export function wireEvents(M) {
  const ctx = M.ctx, bus = ctx.bus, sys = () => M.sys;
  const moved = new Map();
  const pos = (p) => (p?.at && Number.isFinite(p.at.x) ? p.at : Number.isFinite(p?.x) ? p : p?.position && Number.isFinite(p.position.x) ? p.position : null);
  const near = (x, z) => { const s = sys(); if (!s) return 'in town'; const np = s.nearestPlaceTo(x, z); return np.dist < 45 ? `near ${np.place.name}` : 'in the street'; };
  const coat = 'the stranger'; // clothing-free: what you wore then is not what you wear now (core/describe.js)
  // people who could see (x,z): outdoors, visible, within r
  const witnesses = (x, z, r = 30, skip = []) => (sys()?.list || []).filter((n) => !n.hidden && !n.inside && !n.carried && !n.life?.collapsed && !n.life?.hospital && !n.life?.dead && !skip.includes(n.id) && Math.hypot(n.position.x - x, n.position.z - z) < r)
    .map((n) => ({ n, d: Math.hypot(n.position.x - x, n.position.z - z) })).sort((a, b) => a.d - b.d).slice(0, 18);
  // one event seen by many: same sid, priority by distance × salience × persona
  M.witnessed = (x, z, { kind, text, tell, about = [], valence = 0, sal = 0.5, r = 30, skip = [], sid, source = 'saw it' } = {}) => {
    sid = sid || M.newSid(); let k = 0;
    if((ctx.time.paused||ctx.time.hold)&&source!=='aftermath')return {sid,n:0};
    const boxes=ctx.world?.nearColliders?.(x,z,r);
    for (const { n, d } of witnesses(x, z, r, skip)) {
      if(n.departed||n.animMode==='sleep'||ctx.awareness?.canSeePoint?.(n,{x,z},boxes)===false)continue;
      const p = n.persona || {}; let s = sal * (d < 12 ? 1 : d < 22 ? 0.75 : 0.5);
      if (p.temperament === 'anxious' && valence < 0) s *= 1.3; if (p.temperament === 'self-centred') s *= 0.75; if (about.some((a) => a !== 'player' && M.closeness(n, a) > 0.4)) s *= 1.4;
      M.add(n.id, { kind, text: typeof text === 'function' ? text(n) : text, tell, about, valence, priority: s >= 0.55 ? 'high' : 'low', sid, source }); k++;
    }
    return { sid, n: k };
  };
  // ── the rescue (the prologue bus, any vehicle the player pulls someone away from, or a staged one) ──
  M.rescue = (victimId, { what = 'the 7:38 bus', where = 'on the High Street', staged = false, from, exclude } = {}) => {
    const v = M.npc(victimId); if (!v) return null;
    if(!staged && M.observeRescue)return M.observeRescue(v,what,from,exclude);
    const sid=M.newSid();
    const tell=staged ? coat+' pulled '+v.name+' back from '+what+' '+where :
      'Someone was suddenly clear of '+what+' '+where;
    const about=staged?['player',v.id]:[], source=staged?'saw it':'aftermath';
    M.add(v.id,{kind:'rescue',text:'Nearly went under '+what+' '+where+'. Next thing I knew I was on the pavement, safe.',tell,sid,about,valence:0.95,priority:'high',source});
    v.relationshipWithPlayer = Math.max(v.relationshipWithPlayer,45);
    const w=M.witnessed(v.position.x,v.position.z,{kind:'rescue',sid,tell,about,source,valence:0.7,sal:0.9,r:32,skip:[v.id],
      text:staged?'Saw '+tell+'.':"One moment someone was in front of "+what+", the next they were clear. I couldn't see how."});
    M.note(`RESCUE${staged ? ' (staged)' : ''}: ${v.name} ${where}; sid ${sid}; ${w.n} witnesses`);
    return sid;
  };
  bus.on('story:quest', (e) => { if (e?.id === 'prologue' && e.state === 'done') M.rescue('nell'); });
  // ── paused interference: who was moved, and from where ──
  bus.on('npc:dropped', (e) => {
    const n = e?.npc; if (!n || !ctx.time.paused) return; const from = e.from || n.movedFrom; if (!from) return;
    const prev = moved.get(n.id); moved.set(n.id, { n, from: prev?.from || from, to: { x: e.x, z: e.z }, danger: prev ? prev.danger : danger(from) });
  });
  const danger = (p) => { try { const v = ctx.life?.vehicleAt?.(p.x, p.z, 7); return v && (v.speed ?? 5) > 3 && ctx.layout.isOnRoad(p.x, p.z) ? (v.kind || 'car') : null; } catch { return null; } };
  bus.on('time:play', (e) => {
    if (e?.reason === 'load') { moved.clear(); return; } // nobody jumped: a save was loaded
    for (const { n, from, to, danger: veh } of moved.values()) {
      const d = Math.hypot(to.x - from.x, to.z - from.z); if (d < 1.2 || n!==M.npc(n.id)) continue;
      if (veh && !ctx.layout.isOnRoad(to.x, to.z)) { M.rescue(n.id, { what: veh === 'bus' ? 'a bus' : `a ${veh}`, where: near(from.x, from.z), from, exclude:[...moved.keys()] }); continue; }
      if(M.observeMove){M.observeMove(n,from,[...moved.keys()]);continue;}
      const sid = M.newSid(), tell = `${n.first} jumped ${d > 4 ? 'yards' : 'a step'} across the pavement ${near(to.x, to.z)} in the blink of an eye`;
      for (const { n: w } of witnesses(to.x, to.z, 18, [n.id, ...moved.keys()])) {
        if(ctx.awareness?.canSeePoint?.(w,to,ctx.world?.nearColliders?.(to.x,to.z,18))===false)continue;
        const p = w.persona || {}; if (M.rnd() > 0.35 * (UNCANNY_P[p.outlook] || 1)) continue;
        const tail = OUTLOOK_UNCANNY[p.outlook] || '';
        M.add(w.id, { kind: 'uncanny', text: `${M.closeness(w, n) > 0.25 ? n.first : 'Someone'} was suddenly ${d > 4 ? 'yards from' : 'a step from'} where they'd been, like I'd blinked.${tail}`, tell, sid, about: [n.id], valence: -0.1, priority: p.outlook === 'conspiracy' || p.outlook === 'spiritual' ? 'high' : 'low' });
      }
    }
    moved.clear();
  });
  // ── the player's doings ──
  bus.on('npc:gave', (e) => { if (e?.npc) M.add(e.npc.id, { kind: 'gift', text: `Gave the stranger ${e.item?.name?.toLowerCase() || 'something'}.`, about: ['player'], valence: 0.3, priority: 'low' }); });
  // ── the economy (ECON payloads carry text; ignore fast-forward sims) ──
  const econ = (ev, fn) => bus.on(ev, (e) => { if (!e || e.sim) return; try { fn(e); } catch (er) { console.warn('[minds]', ev, er); } });
  econ('econ:soldOut', (e) => { if (!e.npc) return; const f = M.file(e.npc), key = `soldout:${e.placeId}`, old = f?.find?.(key); M.add(e.npc, { kind: 'shop', key, text: `${cap(e.text)}.`, about: [e.placeId], valence: -0.35, priority: (old?.n || 1) >= 2 ? 'high' : 'low' }); });
  econ('econ:shortage', (e) => { for (const s of staffAt(M, e.placeId)) M.add(s.id, { kind: 'shop', key: `short:${e.placeId}:${e.item}`, text: `${cap(e.text)}.`, about: [e.placeId], valence: -0.3, priority: 'low' }); });
  econ('econ:comp', (e) => { if (e.staffId) M.add(e.staffId, { kind: 'comp', key: 'comp:player', text: `${cap(e.text || 'gave the stranger something on the house')}. Felt right.`, about: ['player', e.placeId], valence: 0.5, priority: 'low', tell: `they give ${coat} free tea at ${M.first(e.placeId) || 'the café'} now` }); });
  econ('econ:tillOver', (e) => { for (const id of e.staff || []) M.add(id, { kind: 'uncanny', key: `till:${e.placeId}`, text: e.text, about: [e.placeId], valence: -0.05, priority: 'low' }); });
  econ('econ:struggling', (e) => { if (e.npc) M.add(e.npc, { kind: 'news', text: `${cap(e.text)}. Didn't sleep.`, tell: `${M.first(e.npc)} is worried sick about money for the business`, about: [e.npc, e.placeId], valence: -0.7, priority: 'high' }); });
  econ('econ:wagesShort', (e) => { if (e.npc) M.add(e.npc, { kind: 'news', key: 'wagesShort', text: `${cap(e.text)}.`, tell: `${M.first(e.npc)} didn't get paid in full this week`, about: [e.npc], valence: -0.65, priority: 'high' }); });
  econ('econ:trade',e=>{
    const bad=['hours','closure','jobLoss','stallClosed','refusal'].includes(e.kind);
    for(const id of e.ids)M.add(id,{kind:'career',text:e.text,about:[...e.ids,e.placeId],
      priority:'high',valence:bad?-.7:.6});
  });
  econ('econ:backpay', e=>{
    if (!M.npc(e.npc)) return;
    const end=e.remaining>0?'There is still £'+e.remaining.toFixed(2)+' outstanding.':'That clears the balance.';
    M.add(e.npc,{kind:'money',key:'backpay',text:'I received £'+e.amount.toFixed(2)+' in back pay. '+end,
      about:[e.npc,e.payer],valence:.45,priority:'high'});
  });
  econ('econ:arrears', (e) => { for (const id of (e.members || []).filter((x) => (M.npc(x)?.age || 0) >= 18)) M.add(id, { kind: 'news', key: 'arrears', text: `We ${e.text || 'couldn\'t pay the bills'}.`, tell: `${M.first(id)}'s lot are behind on the bills`, about: [id], valence: -0.6, priority: 'high' }); });
  econ('econ:cantAfford', (e) => { if (e.npc) M.add(e.npc, { kind: 'news', key: `cantAfford:${e.category}`, text: `${cap(e.text)}.`, about: [e.npc], valence: -0.4, priority: 'low' }); });
  econ('econ:wentWithout', (e) => { if (e.npc) M.add(e.npc, { kind: 'news', key: 'wentWithout', text: e.text, about: [e.npc], valence: -0.4, priority: 'low' }); });
  // ── LIVES (it writes its own memories for sickness, hospital, childcare, promotions; here: colleagues and bystanders) ──
  const lv = (ev, fn) => bus.on(ev, (e) => { if (e?.sim) return; try { const id = e?.npc?.id || e?.npc; fn(e, id); } catch (er) { console.warn('[minds]', ev, er); } });
  lv('lives:absent', (e,id) => {
    const colleague=M.npc(id), place=e.placeId||colleague?.workPlace;
    if(!colleague||!place||ctx.time.paused||ctx.time.hold)return;
    for(const s of staffAt(M,place)){
      if(s.id===id||s.at!==place||s.life?.hospital||s.life?.collapsed||s.carried)continue;
      // Being short-handed doesn't tell a colleague why someone is away.
      const close=M.closeness(s.id,id)>.4;
      M.knowledge.record(s.id,{event:'absence/'+M.now().day+'/'+place+'/'+id,topic:'work',kind:'work',
        mode:'inferred',version:'short',about:[id],place,valence:-.25,confidence:.54,
        text:'We may be short-handed at '+(M.first(place)||'work')+' without '+colleague.first+'.',
        intent:close?'check':'verify',reaction:close?'I hope they’re all right.':'I should ask who is on shift.'});
    }
  });
  lv('lives:incident', (e, id) => { const at = pos(e); if (!at || e.indoors) return; if(e.source==='property')return;
    if(['collapse','fall'].includes(e.kind)&&ctx.awareness?.sense){
      medicalAccounts(M,id,e.kind,at,near(at.x,at.z)); return;
    }
    const who = id ? M.first(id) : 'someone'; M.witnessed(at.x, at.z, { kind: e.kind === 'theft' ? 'crime' : 'accident', tell: `${who} had a ${e.kind || 'turn'} ${near(at.x, at.z)}`, text: `Saw ${who} ${e.kind === 'collapse' ? 'collapse' : e.kind === 'fall' ? 'take a nasty fall' : `in trouble (${e.kind})`} ${near(at.x, at.z)}.`, about: id ? [id] : [], valence: -0.6, sal: 0.3 + 0.6 * (e.severity ?? 0.5), r: 28, skip: id ? [id] : [] }); if (id) M.add(id, { kind: 'health', text: `Had a ${e.kind || 'funny turn'} ${near(at.x, at.z)}.`, tell: `${who} had a ${e.kind || 'turn'} in town`, about: [id], valence: -0.7, priority: 'high' }); });
  // ── PHONES (it remembers 999 calls and family care itself; here: texts received, sirens seen) ──
  bus.on('phones:text', (e) => { const to = e?.to, from = e?.from; if (!to || to === 'player' || !e.text || e.meta?.account) return; const fam = M.closeness(to, from) >= 0.6; M.add(to, { kind: 'text', key: `text:${from}`, text: `${from === 'player' ? 'The stranger' : M.first(from) || 'Someone'} texted: "${String(e.text).slice(0, 90)}"`, about: [from], valence: 0, priority: fam && /hospital|sick|ill|come home|help|sorry/i.test(e.text) ? 'high' : 'low' }); });
}
const cap = (s) => { s = String(s || '').replace(/\.$/, ''); return s ? s[0].toUpperCase() + s.slice(1) : s; };
export function staffAt(M, placeId) {
  if (!placeId) return []; try { const s = M.ctx.lives?.staff?.(placeId); if (Array.isArray(s) && s.length) return s.map((x) => M.npc(x)).filter(Boolean); } catch {}
  return (M.sys?.list || []).filter((n) => n.workPlace === placeId && n.goalBlock?.kind === 'work');
}
