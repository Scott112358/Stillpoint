// Labels such as "friend 0.65" are a readable, rounded summary. Rebuilding
// feelings from them loses familiarity, hostility and relationships beyond
// the summary limit. Keep the underlying values with their own save slot.
export function saveTies(people) {
  const roster=people.filter(n=>n.rel instanceof Map);
  const index=new Map(roster.map((n,i)=>[n.id,i]));
  return roster.map(n=>[
    n.id,n.name,
    [...n.rel].filter(([id])=>index.has(id))
      .map(([id,r])=>[index.get(id),r.aff,r.fam,r.kind]),
    (n.friends||[]).map(o=>index.get(o.id)).filter(Number.isInteger)
  ]);
}

// Match both ID and name. A numbered ID in a different village is not
// necessarily the same person. Missing snapshots use the old file import.
export function restoreTies(M,rows) {
  if(!Array.isArray(rows))return;
  const people=rows.map(row=>{
    if(!Array.isArray(row))return;
    const n=M.npc(row[0]);
    if(n?.name===row[1]&&n?.rel instanceof Map)return n;
  });
  for(const [i,n] of people.entries()) {
    if(!n)continue;
    const [, ,links,friends]=rows[i];
    if(!Array.isArray(links)||!Array.isArray(friends))continue;
    n.rel.clear();
    for(const row of links) {
      if(!Array.isArray(row))continue;
      const [to,aff,fam,kind]=row,other=people[to];
      if(!other||other===n||!Number.isFinite(aff))continue;
      n.rel.set(other.id,{aff,fam:fam??0,kind});
    }
    n.friends=friends.map(j=>people[j]).filter(o=>o&&o!==n);
  }
}
