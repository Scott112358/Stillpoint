import test from 'node:test';
import assert from 'node:assert/strict';
import { init } from '../src/library/index.js';
import { Editions } from '../src/econ/editions.js';
import { Ledger } from '../src/econ/ledger.js';

async function setup(kind) {
  const time = { day: 2, hour: 10, simDt: 2, worldSeconds: 122400, weekday: 'Tue', clockString: () => '10:00' };
  const pc = { x: 4, z: 5, place: 'library', tag: 'computer' };
  const owner = { id: 'sam', role: 'townsfolk', name: 'Sam', age: 25, life: {}, home: 'loft', position: { x: 20, z: 20 },
    plan: [{ s: 0, e: 24, kind: 'home' }] };
  const reader = { ...owner, id: 'mo', name: 'Mo', home: 'flat', at: 'flat', needs: { stress: .5 } };
  const residents = [owner,reader], trips = [], memories = [];
  let door, bag = 0;
  const player = { position: { x: 2, z: 2 }, stats: { money: 80 }, addMoney(n) { this.stats.money += n; },
    inventory: { add() { bag++; return true; } } };
  const ctx = { player, time, debug: {}, bus: { on() {}, emit() {} }, rng: { fork: () => () => .8 },
    world: { doorOf: () => ({ x: 0, z: 0 }), interiors: { library: {
      anchors: { computers: [pc], shelves: [], counter: pc, notice: pc }, bounds: { minX: 0, minZ: 0, maxX: 10, maxZ: 10 } } } },
    interact: { register(it) { if (it.id === 'paper-round') door = it; return () => {}; } },
    npcs: { list: residents, get: id => residents.find(a => a.id === id), remember: (id,text) => memories.push(text) },
    lives: { divert(id,o) { trips.push(o); return true; } },
    diary: { gazette: () => [{ head: 'Music on the pier', text: 'A band played at noon.', day: 1 }] }
  };
  const ledger = new Ledger(ctx), firm = { id: 'press', name: 'Salt', kind, owner: owner.id, price: 2, staff: [] };
  for (const id of ['press','sam','mo','newsagent']) ledger.open(id,'test',id,100);
  const E = { ctx, npc: ctx.npcs.get, homeName: () => 'The Loft', ledger, weather: 'bright', supply: { shops: new Map() },
    market: { afford: n => ({ cash: ledger.balance(n.id), tight: false, buffer: 12 }) } };
  const firms = [firm], V = { E, firms: () => firms, state: {}, news() {}, get day() { return time.day; },
    sale: (f,id,amount,reason) => !!ledger.pay(id,f.id,amount,reason),
    cost: (f,id,amount,reason) => !!ledger.pay(f.id,id,amount,reason) };
  const D = new Editions(V);
  ctx.econ = { ventures: D };
  const lib = await init(ctx);
  const produce = async () => {
    const before = D.products.length;
    Object.assign(owner,{ spot: null, at: 'loft', position: { x: 20, z: 20 }, inside: true });
    for (let i = 0; i < 4; i++) lib.update();
    Object.assign(owner,{ spot: pc, at: 'library', position: pc, inside: true, settled: true });
    lib.update();
    time.worldSeconds += 500; lib.update();
    time.worldSeconds += 699; lib.update();
    assert.equal(D.products.length,before);
    assert.equal(D.computer(owner),false);
    time.worldSeconds++; lib.update();
    await lib.settled();
    assert.equal(D.products.length,before + 1);
    return D.products.at(-1);
  };
  return { ctx, D, V, firms, trips, memories, owner, reader, ledger, time, lib, produce, collect: () => door.actions()[0], bag: () => bag };
}

test('no phantom release, no work conflict, one circulating copy independent of paid reading', async () => {
  const { D, trips, owner, produce, lib, ledger, ctx, V } = await setup('author');
  assert.equal(D.computer(owner),false);
  owner.plan[0].kind = 'work'; D.hour(10);
  assert.equal(trips.length,0);
  owner.plan[0].kind = 'home'; D.hour(10);
  assert.equal(trips[0].tag,'computer');
  const before = lib.count();
  assert.equal(lib.stats().local,0);
  const p = await produce();
  assert.equal(lib.count(),before+1);
  assert.equal(lib.stats().local,1);
  const copies = lib.books().filter(b=>!b.permanent);
  assert.equal(copies.length,1);
  const id = copies[0].id;
  assert.equal(lib.get(id).title,p.title);
  assert.equal(lib.get(id).authorId,owner.id);
  assert.ok(lib.get(lib.index).links.flat().includes(id));
  assert.ok(lib.loans.borrow(owner.id,id).ok);
  assert.equal(lib.read('player',id),null);
  assert.equal(D.view('player')[0].pages,undefined);
  assert.ok(D.buy('player',p.id).ok);
  assert.ok(!D.buy('player',p.id).ok);
  assert.equal(ledger.balance('player'),78);
  const save = structuredClone(V.state);
  V.state = {}; assert.equal(D.view('player').length,0);
  V.state = save;
  const copy = D.view('player')[0];
  copy.pages[0] = 'changed';
  assert.equal(D.view('player')[0].pages[0],p.pages[0]);
  assert.equal(ctx.debug.library.L.loans.out(id).borrower,owner.id);
});

test('one-off tools survive closure and subscription payments are idempotent, cancellable and price locked', async () => {
  const { D, produce, owner, time, firms, ledger } = await setup('developer');
  await produce();
  time.day += 4;
  assert.ok(!D.computer(owner));
  await produce();
  const once = D.products.find(p => !p.period), sub = D.products.find(p => p.period);
  assert.ok(D.buy('player',once.id).ok && D.buy('player',sub.id).ok);
  firms[0].price = 6;
  time.day += 7; D.daily(); D.daily();
  assert.equal(ledger.balance('player'),74);
  assert.ok(D.cancel('player',sub.id).ok);
  assert.ok(D.view('player').every(p => p.owned));
  time.day += 7; D.daily();
  assert.equal(ledger.balance('player'),74);
  assert.ok(!D.view('player').find(p => p.id === sub.id).owned);
  firms.length = 0; D.daily();
  assert.equal(D.view('player').length,1);
  assert.match(D.view('player')[0].app,/^(weather|shelves)$/);
});

test('original art is data, paid once and used by an idle customer', async () => {
  const { D, produce, reader, memories } = await setup('artist');
  const p = await produce();
  assert.equal(D.view(reader.id)[0].art,undefined);
  assert.ok(D.buy(reader.id,p.id).ok);
  assert.ok(D.view(reader.id)[0].art.palette.every(c => /^#[a-f0-9]{6}$/.test(c)));
  D.hour(19); D.hour(21);
  assert.equal(reader.needs.stress,.475);
  assert.ok(memories.some(s => s.includes(p.title)));
});

test('newspaper bills the shop for its actual order, sells doorstep copies and expires without funds', async () => {
  const { D, time, ledger, ctx, collect, bag, V, reader } = await setup('paper');
  D.daily(); D.daily();
  const [issue] = D.products;
  assert.equal(D.wholesale('newsagent',3,1.35),4.05);
  assert.equal(D.wholesale('newsagent',3,1.35),0);
  assert.equal(ledger.balance('newsagent'),95.95);
  D.sold(reader.id,'newsagent');
  assert.equal(D.view(reader.id)[0].renew,false);
  assert.ok(D.buy('player',issue.id).ok);
  assert.equal(issue.printed,4);
  assert.equal(issue.homes,1);
  assert.match(D.view('player')[0].pages[0],/A band played/);
  const get = collect();
  V.state = structuredClone(V.state); D.restore();
  get.run(); assert.equal(bag(),0);
  const current = collect();
  current.run(); current.run(); assert.equal(bag(),1);
  time.day++; D.daily();
  assert.equal(D.view(reader.id)[0].owned,false);
  assert.match(D.view('player')[0].title,/Day 3/);
  assert.equal(ledger.balance('player'),76);
  ctx.player.stats.money = 0;
  time.day++; D.daily();
  assert.equal(D.view('player')[0].owned,false);
  assert.equal(D.products[0].printed,0);
  assert.equal(collect(),undefined);
});

test('readers drop unused subscriptions, protect bill money and keep only the latest issue', async () => {
  const { D, reader, time, ledger } = await setup('paper');
  D.daily();
  const [p] = D.products;
  assert.ok(D.buy(reader.id,p.id).ok);
  time.day++; D.daily();
  assert.equal(ledger.balance(reader.id),98);
  assert.ok(D.buy(reader.id,p.id).ok);
  D.hour(19);
  time.day++; D.daily();
  assert.equal(ledger.balance(reader.id),94);
  D.hour(19);
  ledger.pay(reader.id,'outside',74,'bills');
  time.day++; D.daily();
  assert.equal(ledger.balance(reader.id),20);
  assert.equal(D.view(reader.id)[0].owned,false);
  assert.equal(D.products.length,1);
  assert.equal(p.day,time.day);
});
