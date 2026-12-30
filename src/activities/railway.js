import { villageText } from '../core/village-name.js';
import { railStops } from '../core/rail-line.js';
import { ITEMS } from '../player/needs.js';
import { held, range } from '../npc/handover.js';
import { stationPost } from './station-post.js';
import { visible } from '../player/desk-talk.js';

// Book the trip at the platform itself. Counters and machines here show
// the very same running tram, including delays and its actual direction.
const central = railStops.find(p => p.id === 'tram_central');
const yard = ['parcels', 'mess', 'signals', 'stores'];
const route = { parcels:'Parcel Office', mess:'Railway Rest Room', signals:'Signal Box', stores:'Left Luggage' };
const storable = ctx => held(ctx).filter(it => !it.commitment && !it.wear && it.stack !== false &&
  !['tea','coffee','pint'].includes(it.id));
const current = (ctx, room) => {
  const p = ctx.player?.position;
  return p && ctx.world.isIndoors(p.x,p.z,p.y) === room && !ctx.life?.dispatch?.fx?.closed?.('station');
};
const staff = (ctx,id) => ctx.npcs.list.find(n => n.jobKey === 'station' && n.at === id && n.inside && n.settled &&
  n.goalBlock?.kind === 'work' && !n.hidden && !n.despawned && !n.life?.dead && !n.life?.hospital &&
  !n.life?.collapsed && !n.talkingToPlayer && !n.override && !n.carried && !n.onBus);

export function installRailway(A) {
  const { ctx, state:S, say } = A, rooms = ctx.world.interiors;
  if (!rooms?.parcels || !rooms.station) return;
  const body = id => current(ctx,id) && A.free();
  const choose = (title,text,options) => ctx.ui.showChoice({ title, text, options, cancelable:true });
  const register = (id,key,pos,label,run,radius=2) => A.reg({
    id:'rail_' + key, pos, radius, when:() => body(id) && visible(ctx.world,ctx.player.position,pos,radius,pos.id),
    acts:() => [{key:'E',label,run:() => {
      if (body(id) && range(ctx.player.position,pos) <= radius) return run(id);
    }}]
  });
  const mark = id => {
    const dest = id === central.id ? {x:central.x,z:central.z,name:villageText(central.name) + ' tram stop'} :
      { ...rooms[id].door, name:route[id] };
    ctx.ui.setWaypoint({ ...dest,id });
    say(dest.name + ' marked on your map. ' + (id === central.id ?
      'Follow the north exit and cross the road to the tram.' : 'Find it across the yard behind the station.'),6);
  };
  const timing = () => ctx.life.train.timetable(central);
  const post = stationPost(A, () => body('parcels'));
  S.luggage = [];
  async function information(id) {
    const n = !ctx.time.paused && staff(ctx,'station');
    const next = await choose(villageText('Merrowby Central'), (n ? n.name + ' · Platform guard\n' : '') +
      timing() + '\nLeave through the north exit. Walk between the station buildings and cross the road for the platform.', [
      {label:'Mark the tram platform',value:central.id},
      {label:'Where can I travel?',value:'line',hint:'See the stops and running times.'},
      ...yard.map(k => ({label:route[k],value:k, hint:({ parcels:'Send a small gift by post.',
        mess:'Rest between journeys.', signals:'View the line from the public gallery.',
        stores:'Leave or collect belongings.' })[k]}))
    ]);
    if (!next || !body(id)) return;
    if (next === 'line') return line(id);
    mark(next);
  }
  async function line(id) {
    const t = ctx.life.train;
    const choice = await choose('Woodland tram · live service', t.status() + '\n\n' +
      railStops.map(s => (s === central ? '• ' : '') + (t.delayed ? villageText(s.name) : t.timetable(s))).join('\n') +
      (id === 'signals' ? '\n\nPublic gallery. Only railway staff may enter the control room.' : ''),
      [{label:'Mark the tram platform',value:central.id}, {label:'Close',value:null}]);
    if (choice && body(id)) mark(choice);
  }
  async function luggage(id) {
    const inv = ctx.player.inventory, n = !ctx.time.paused && staff(ctx,id);
    const items = S.luggage;
    const text = (n ? n.name + ' · ' : 'Self-service lockers · ') + items.length + '/4 places used. ' +
      'Free to leave and collect ordinary goods. Keep valuables and open drinks with you.';
    const options = items.map((item,i) => ({label:'Collect ' + ITEMS[item].name, value:i}));
    if (items.length < 4) options.push({label:'Leave an item',value:'leave'});
    options.push({label:'Close',value:null});
    const choice = await choose('Left luggage',text,options);
    if (choice == null || !body(id) || items !== S.luggage) return;
    if (choice === 'leave') {
      const stock = storable(ctx);
      if (!stock.length) return say('You have nothing suitable to leave here.');
      const key = await choose('Leave an item','Choose one item from your bag.',
        stock.map(it => ({label:it.name,value:it.id,hint:it.qty + ' in your bag'})));
      if (items.length >= 4 || items !== S.luggage || !body(id) || !storable(ctx).some(it => it.id === key)) return;
      if (inv.remove(key,1)) {
        items.push(key);
        say(ITEMS[key].name + ' left at Central. Collect it here whenever you like.',5);
      }
    } else if (Number.isInteger(choice) && items[choice] && inv.add(items[choice],1)) {
      const [item] = items.splice(choice,1);
      say(ITEMS[item].name + ' returned to your bag.');
    }
  }
  async function breakTime(id) {
    const snacks = () => held(ctx).filter(it => it.food > 0 && !it.commitment);
    const options = snacks().map(it => ({label:it.name,value:it.id}));
    const next = await choose('Railway rest room', timing() + '\nSit down for a break or have something from your bag.',
      [{label:'Mark the tram platform', value:central.id}, ...options, {label:'Close', value:null}]);
    if (!next || !body(id)) return;
    if (next === central.id) return mark(next);
    if (snacks().some(it => it.id === next)) ctx.player.inventory.use(next);
  }
  const centre = rooms.station.center;
  register('station','hall',{x:centre.x,z:centre.z + 3},'Tram times and station services',information,3);
  for (const room of ['station', ...yard]) {
    for (const f of rooms[room].furniture || []) {
      const key = room + '_' + f.id;
      if (room === 'station' && ['counter','ticket','departures'].includes(f.kind))
        register(room,key,f,'Tram times and station services',information,2.5);
      if (room === 'parcels' && ['counter','scales','copier'].includes(f.kind))
        register(room,key,f,'Parcel post',post.open,2.7);
      if (room === 'stores' && ['counter','scales','lockers','lockerBank'].includes(f.kind)) {
        if (f.kind === 'lockerBank') {
          for (const i of [-1, 0, 1]) register(room,key + '_' + i,
            {id:f.id, x:f.x + i * f.w / 3, z:f.z},'Leave or collect belongings',luggage,1.8);
        } else register(room,key,f,'Leave or collect belongings',luggage,2.7);
      }
      if (room === 'mess' && ['cabinet','fridge'].includes(f.kind))
        register(room,key,f,'Take a break',breakTime,2.3);
      if (room === 'signals' && f.kind === 'noticeboard')
        register(room,key,f,'Public gallery · live tram service',line,3);
    }
  }
  return {post};
}
