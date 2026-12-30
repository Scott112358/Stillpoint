// A temporary view, independent of the player's saved category filters.
export function pathControl(active, toggle) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'sp-btn sp-paths';
  function label() {
    b.textContent = active ? 'Show places' : 'Paths';
    b.title = active ? 'Restore place pins and labels' : 'See roads and paths without pins or labels';
  }
  b.addEventListener('click', () => {
    active = !active;
    label();
    toggle(active);
  });
  label();
  return b;
}

// Draw only verified public links. Freehand markers, people, indoor starts
// and inaccessible destinations still show a marker but no suggested route.
export function walkingDirections(ctx,to) {
  const {layout:L,world:W,player:P}=ctx, start=P?.position;
  if(!to?.id||!start||!W?.blocked||P.driving||P.riding||W.playerIndoors||
    !Number.isFinite(to.x)||!Number.isFinite(to.z))return [];
  const path=L.findPath(start.x,start.z,to.x,to.z);
  if(path.length<3||Math.hypot(path[0].x-start.x,path[0].z-start.z)>6)return [];
  const end=path.at(-2);
  if(Math.hypot(end.x-to.x,end.z-to.z)>.12)return [];
  const place=L.NAV.nodes.find(n=>n.tag?.endsWith(':'+to.id)&&Math.hypot(n.x-end.x,n.z-end.z)<.12);
  if(!place)return [];
  path.pop();
  path.unshift({x:start.x,z:start.z});
  for(let i=1;i<path.length;i++){
    const a=path[i-1],b=path[i],n=Math.ceil(Math.hypot(b.x-a.x,b.z-a.z)/.3);
    for(let j=0;j<=n;j++){
      const t=n?j/n:0,x=a.x+t*(b.x-a.x),z=a.z+t*(b.z-a.z);
      if(W.blocked(x,z,.34)||(!b.edge?.crossing&&L.isOnRoad(x,z)))return [];
    }
  }
  return path;
}

export function walkingLine(ctx) {
  let previous,points;
  const refresh=to=>{
    const p=ctx.player?.position;
    const key=[p?.x,p?.z,to.id,to.x,to.z].join('/');
    if(key!==previous){previous=key;points=walkingDirections(ctx,to);}
  };
  function draw(g,to,X,Z) {
    refresh(to);
    if(!points.length)return;
    g.save();
    g.beginPath();
    for(const q of points)g.lineTo(X(q.x),Z(q.z));
    g.lineJoin='round';g.lineCap='round';
    g.lineWidth=4.2;g.strokeStyle='#293830';g.stroke();
    g.setLineDash([5,4]);g.lineWidth=2.4;g.strokeStyle='#fff0b3';g.stroke();
    g.restore();
  }
  draw.fit=(view,to,W,H)=>{
    refresh(to);
    if(!points.length||W<140||H<100)return;
    const xs=points.map(q=>q.x),zs=points.map(q=>q.z);
    const x0=Math.min(...xs),z0=Math.min(...zs),x1=Math.max(...xs),z1=Math.max(...zs);
    // Leave room for the arrow, the destination diamond, compass and footer.
    view.s=Math.min(4,(W-126)/Math.max(1,x1-x0),(H-78)/Math.max(1,z1-z0));
    view.cx=(x0+x1)/2;
    view.cz=(z0+z1)/2+11/view.s;
  };
  return draw;
}
