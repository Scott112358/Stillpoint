// Only public milestones. No plan motives, personal messages, health records,
// arbitrary dialogue, raw memory text, newspaper rewrites or model prompts.
const civic = {fire:'Fire', town:'Council', stranger:'Incident', money:'Economy'};
const groups = new Set(['found','lead','close']);
const joint = new Set(['bought','ready','sale','closed','extended','legacy']);
const society = {
  wedding:'Family', school:'Family', arrival:'Community', retirement:'Work',
  closure:'Business', reopening:'Business', startup:'Business', takeover:'Business'
};
const topics = new Set(['history','wildlife','birds','economics','astronomy',
  'architecture','machinery','politics']);
const project = id => /^(?:association|partnership)-\d+$/.test(id) ? id : undefined;

export function observeChanges(ctx,add) {
  const on = (key,fn) => ctx.bus.on(key,e=>{ if (e && !e.sim) fn(e); });
  const people = ids => {
    const peopleIds=[...new Set(ids||[])].filter(id=>typeof id==='string' && id!=='player' && ctx.npcs?.get?.(id)?.name);
    return {peopleIds,people:peopleIds.map(id=>ctx.npcs.get(id).name)};
  };
  on('justice:report',e=>{
    if (!/^case-\d+$/.test(e.caseId)) return;
    add({kind:'Report',eventId:e.caseId,text:'Police received a report ('+e.caseId+').',
      reason:'A report was made. No finding of guilt is implied.'});
  });
  on('diary:changed',({what,item:i})=>{
    if (!['add','merge'].includes(what) || !i || !Object.hasOwn(civic,i.kind)) return;
    if (i.w<2.6 || i.kind==='stranger' && !i.key?.startsWith('story:') ||
        i.kind==='money' && !/^(shock|strug):/.test(i.key)) return;
    const eventId=i.kind==='fire'||i.key?.startsWith('town:project:') ?
      i.key?.match(/^(fire:[\w-]+|town:project:[\w-]+)/)?.[0] : undefined;
    add({kind:civic[i.kind],text:i.text,place:i.place,clock:i.clock,eventId,
      source:'Diary event',reason:'A significant public incident or decision.',...people(i.npcs)});
  });
  on('society:event',e=>{
    const firstSale=e.kind==='venture' && e.text?.endsWith(' made its first sale.');
    if (!firstSale && !Object.hasOwn(society,e.kind)) return;
    const eventId=/^venture_\d+$/.test(e.place) ? e.place : undefined;
    const text=e.kind==='retirement' ? e.text?.replace(/ \([^()]+\)\.$/,'.') : e.text;
    add({kind:firstSale?'Business':society[e.kind],text,eventId,...people(e.npcs),
      reason:'A change in village life or local trade.'});
  });
  on('research:published',e=>{
    const n=ctx.npcs?.get?.(e.id);
    if (!n || n.age<18) return;
    add({kind:'Research',text:n.name+' published research'+(topics.has(e.topic)?' on '+e.topic:'')+'.',
      ...people([e.id]),reason:'The work reached publication.'});
  });
  on('agency:record',e=>{
    const owner=ctx.npcs?.get?.(e.id);
    if (!owner || owner.age<18) return;
    const announcement=e.type==='joint' && joint.has(e.kind);
    const action=['done','step'].includes(e.type) && e.outcome==='done';
    const launch=action && e.kind==='launch';
    const club=(action || e.type==='group') && groups.has(e.kind);
    if (!announcement && !launch && !club) return;
    const eventId=project(club ? e.group : announcement ? e.link : e.project);
    const text=club && !e.text?.startsWith(owner.name) ? owner.name+' · '+e.text : e.text;
    add({kind:club?'Association':'Partnership',eventId,text,
      ...people(announcement ? [e.id,e.person] : [e.id]),
      origin:e.source,source:'Resident action',reason:launch?'A resident committed funds to a shared project.':
        club?'An association formed, changed leader or closed.':'A shared project reached a milestone.'});
  });
}
