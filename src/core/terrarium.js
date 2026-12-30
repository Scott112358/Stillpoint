// Each intervention has a local cause, a short-lived physical effect and
// witnesses. The jar's history is for the observer, never a shared NPC prompt.
const H = 3600;
export const interventions = {
  spray: ['Spray water', 'Rain for two hours', 'Rain swept across the village in a single, sudden shower.'],
  sun: ['Into the sun', 'Warm the jar for three hours', 'The whole sky brightened and the air warmed up.'],
  tap: ['Tap glass', 'A brief tremor', 'A hollow knock shook the windows.'],
  leaf: ['Drop a leaf', 'Block a path for two hours', 'A leaf the size of a boat fell across a path.'],
  move: ['Move jar', 'A gust and a shifting sky', 'The horizon lurched and a gale blew up out of nowhere.'],
  mist: ['Mist the glass', 'Fog for an hour', 'A bank of mist rolled down from the rim of the sky.'],
};
const weather = { spray: ['rain', 2], mist: ['fog', 1], sun: ['clear', 3], move: ['storm', 0.35] };
const distance = (a,b) => Math.hypot(a.x - b.x, a.z - b.z);
export class Terrarium {
  constructor(ctx) {
    this.ctx = ctx;
    this.load();
  }
  get now() { return this.ctx.time.worldSeconds; }
  get temperature() {
    const t = this.ctx.time, w = this.ctx.world?.weatherState;
    return Math.round(11 + 7 * t.daylight + (this.sky?.kind === 'sun' ? 6 : 0) - (w?.rain || 0) * 3);
  }
  get moisture() {
    return Math.min(1, Math.max(0, (this.dampUntil - this.now) / (6 * H)) + (this.ctx.world?.weatherState?.fog || 0) * 0.55);
  }
  serialize() {
    return { sky: this.sky, dampUntil: this.dampUntil, dawn: this.dawn, leaf: this.leaf,
      history: this.history, witnesses: this.witnesses, last: this.last };
  }
  load(s = {}) {
    this.release();
    this.sky = s.sky || null; this.dawn = s.dawn || 0; this.dampUntil = s.dampUntil || 0;
    this.last = s.last || {}; this.history = s.history || []; this.witnesses = s.witnesses || {};
    this.shake = 0; this.sway = false; this.nextLook = 0;
    this.setLeaf(s.leaf || null);
    if (this.sky && this.ctx.world) {
      this.ctx.world.setWeather(weather[this.sky.kind][0], 0.3);
      if (this.sky.until <= this.now) this.release();
    }
  }
  release() {
    const w = this.ctx.world;
    if (!this.sky || !w) return;
    if (w.weather === weather[this.sky.kind][0]) {
      w.setWeather(this.sky.previous, 6); w.autoWeather = this.sky.auto;
    }
    this.sky = null;
  }
  setLeaf(p) {
    this.sprite?.remove(); this.sprite = null;
    if (!p && !this.leaf) return;
    this.leaf = p;
    this.box = p && { minX:p.x-1.45, maxX:p.x+1.45, minZ:p.z-1.45, maxZ:p.z+1.45, h:0.9 };
    for (const n of this.ctx.npcs?.list || []) {
      if (n.nav) { n.nav.refine = true; n.nav.laneI = -1; n.nav.cutI = -1; }
    }
  }
  blocked(x,z,r=0) {
    const p=this.leaf; return !!p && Math.hypot(x-p.x,z-p.z) < 1.45+r;
  }
  pushOut(p,r) {
    if (!this.blocked(p.x,p.z,r)) return;
    const a = Math.atan2(p.z-this.leaf.z,p.x-this.leaf.x);
    p.x=this.leaf.x+Math.cos(a)*(1.45+r); p.z=this.leaf.z+Math.sin(a)*(1.45+r);
  }
  findPath() {
    const {layout:L, world, player, npcs} = this.ctx;
    const routes = [...L.FOOTPATHS].sort((a,b) => {
      const dist = r => distance(player.position, L.point(r,(r.start+r.end)/2));
      return dist(a)-dist(b);
    });
    for (const r of routes) for (const f of [0.5,0.35,0.7]) {
      const p=L.point(r,r.start+(r.end-r.start)*f);
      if (world.blocked(p.x,p.z,1.9) || L.isOnRoad(p.x,p.z) || distance(player.position,p)<3) continue;
      if (npcs.list.some(n => n.position && distance(n.position,p)<2.3)) continue;
      return {...p, until:this.now+2*H};
    }
  }
  act(kind, natural=false) {
    const {world:w,time,player,diary} = this.ctx;
    if (!Object.hasOwn(interventions,kind)) return;
    if (this.now - (this.last[kind] ?? -Infinity) < 600) return 'Give it ten village minutes between turns.';
    if (kind === 'leaf') {
      if (this.leaf) return 'The first leaf is still on the path.';
      const p=this.findPath(); if (!p) return 'There is no clear path nearby.';
      this.setLeaf(p);
    }
    this.last[kind]=this.now;
    if (weather[kind]) {
      const [preset,hours]=weather[kind];
      this.sky={kind,until:this.now+hours*H,previous:this.sky?.previous ?? w.weather,auto:this.sky?.auto ?? w.autoWeather};
      w.setWeather(preset, natural ? 30 : 1.6);
    }
    if (kind==='spray' || kind==='mist') this.dampUntil=this.now+(natural?3:20)*H;
    if (kind==='sun') this.dampUntil=this.now;
    if (kind==='move' || kind==='tap') { this.shake=kind==='tap'?0.72:1.6; this.sway=kind==='move'; }
    const centre = kind==='leaf' ? this.leaf : player.position;
    const record={kind,t:this.now,day:time.day,x:centre.x,z:centre.z,text:interventions[kind][2],npcs:[]};
    this.history.unshift(record); this.history.length=Math.min(36,this.history.length);
    this.notice(record);
    if (['leaf','tap','move'].includes(kind)) diary?.add?.({kind:'community', key:'jar:'+kind+time.day,
      head:'Odd weather',text:record.text,npcs:record.npcs.slice(0,3),at:{x:centre.x,z:centre.z},w:2});
    this.ctx.bus?.emit('glass:change',record);
    return record;
  }
  notice(e) {
    const {npcs,minds,time,lives,world}=this.ctx;
    const range=e.kind==='leaf'?19:e.kind==='tap'?75:e.kind==='move'?500:135;
    const people=npcs.list.filter(n=>n.position && !n.despawned && !n.hidden && n.role!=='story' &&
      !n.override && !n.carried && !n.onBus && !e.npcs.includes(n.id) && distance(n.position,e)<range &&
      !/sleep/i.test(lives?.status?.(n.id)?.activity || '') &&
      (['tap','move'].includes(e.kind) || !world.isIndoors?.(n.position.x,n.position.z,n.position.y)));
    people.sort((a,b)=>distance(a.position,e)-distance(b.position,e));
    for(const n of people.slice(0,8-e.npcs.length)) {
      const id=n.id, strange=['tap','move','leaf'].includes(e.kind);
      const report=this.witnesses[id] ||= {count:0};
      if (strange) report.count++;
      const curious=n.traits?.some(t=>['curious','dreamy','nosy','bookish','restless'].includes(t));
      const doubt=n.traits?.some(t=>['blunt','careful','stubborn','grumpy'].includes(t));
      let text=e.text;
      if (strange) {
        const question=report.count>=2 || curious;
        const theory=doubt ? 'There must be a perfectly ordinary explanation.' :
          question ? 'What if there’s something on the other side of the sky?' : 'Did anyone else notice that?';
        report.theory=theory;
        text+=' '+theory;
        if (question && !doubt && report.looked!==time.day && n.age>=18 && time.hour>7 && time.hour<19 &&
            !n.chatWith && !lives?.status?.(id)?.onShift && !this.ctx.phones?.plans?.openFor?.(id)?.length &&
            n.plan?.some(b=>b.s<=time.hour && b.e>time.hour+0.55 && ['leisure','free','wander'].includes(b.kind))) {
          const place=e.kind==='leaf'?'park':'library';
          if (lives?.divert?.(id,{kind:'leisure',place,from:time.hour+0.03,until:time.hour+0.54,reason:'glass:investigate'}) === true) {
            report.looked=time.day; text+=' I’ll look into it at the '+place+'.';
          }
        }
        if (!n.chatWith && !n.speaking && e.npcs.length<2) npcs.say?.(id,theory,4);
      }
      e.npcs.push(id); report.text=text; report.t=this.now;
      minds?.add?.(id,{text,kind:strange?'uncanny':'life',priority:strange?'high':'low',valence:strange?-0.15:0.08,source:'self'});
    }
  }
  update() {
    const {time:t,world:w}=this.ctx;
    if (!t.simDt) return;
    this.shake=Math.max(0,this.shake-t.simDt);
    if(this.sky && this.now>=this.sky.until) this.release();
    if(this.leaf && this.now>=this.leaf.until) this.setLeaf(null);
    if (this.now<this.nextLook) return;
    this.nextLook=this.now+45;
    if (this.leaf) {
      const e=this.history.find(q=>q.kind==='leaf');
      if (e && e.npcs.length<8) this.notice(e);
    }
    if (t.hour>=5.5 && t.hour<7 && t.day!==this.dawn) {
      this.dawn=t.day;
      if (!this.sky && w.autoWeather && w.weather==='clear' && (this.moisture>0.25 || w.weatherState.wet>0.4 || t.day%4===0)) this.act('mist',true);
    }
  }
}
