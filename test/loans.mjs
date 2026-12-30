import test from 'node:test';
import assert from 'node:assert/strict';
import { init } from '../src/library/index.js';

async function fixture() {
  const time = { simDt: 2, clockString: () => '10:00' };
  function day(d, h = 10) {
    Object.assign(time, { day: d, hour: h, weekday: (d - 1) % 7 === 6 ? 'Sun' : 'Mon', worldSeconds: (d - 1) * 86400 + h * 3600 });
  }
  day(1);
  const pc = { x: 7, z: 7 };
  const library = { bounds: { minX: 0, minZ: 0, maxX: 10, maxZ: 10 }, anchors: { computers: [pc] } };
  const n = { id: 'sam', name: 'Sam', home: 'house', life: {}, age: 22, traits: ['bookish'], position: { x: 5, z: 5 },
    plan: [{ s: 0, e: 24, kind: 'home' }], at: 'library', inside: true, settled: true };
  const reports = [], returned = [], payments = [], trips = [], events = [];
  const ctx = {
    player: { position: { x: 2, z: 2 } }, debug: {}, time, rng: { fork: () => () => 0.1 },
    npcs: { list: [n], get: id => id === 'sam' ? n : null },
    world: { interiors: { library } }, bus: { on() {}, emit: (...ev) => events.push(ev) },
    justice: { reportLibraryTheft: l => { reports.push(l); return 'case'; }, resolveLibraryTheft: c => returned.push(c) },
    econ: { pay: (...args) => { payments.push(args); return args[2]; } },
    lives: { divert: (id, req) => { trips.push(req); return true; } }
  };
  const lib = await init(ctx), L = ctx.debug.library.L;
  test.after(() => lib.dropPending());
  for (const id of ['one','two']) await L.store.save({ id, title: id, author: 'Lee', category: 'fiction', pages: ['one','two'], seed: true });
  const desk = lib.loans;
  const checkout = (id = 'player') => { assert.ok(desk.issue(id).ok); assert.ok(desk.borrow(id, 'one').ok); };
  return { ctx, lib, L, desk, n, pc, day, reports, returned, payments, trips, events, checkout };
}

test('one physical copy, expiry, renewal, home access, save rewind, archive protection', async () => {
  const { lib, L, desk, ctx, day, checkout } = await fixture();
  assert.ok(!desk.borrow('player','one').ok);
  assert.ok(lib.read('player','two'));
  checkout();
  assert.ok(!desk.borrow('player','two').ok);
  desk.issue('sam');
  assert.ok(!desk.borrow('sam','one').ok);
  assert.equal(lib.read('sam','one'), null);
  assert.deepEqual(L.curate.weakest().map(c => c.b.id), ['two']);
  ctx.player.position.x = 20;
  assert.equal(lib.read('player','one',1).text, 'two');
  assert.equal(lib.read('player','two'), null);
  assert.ok(!desk.giveBack().ok);
  const snapshot = lib.serialize();
  day(29);
  assert.ok(!desk.status().valid && !desk.issue().ok);
  ctx.player.position.x = 2;
  assert.ok(desk.giveBack().ok);
  assert.ok(desk.issue().ok);
  assert.equal(desk.status().fine, 5);
  lib.load(snapshot); day(1);
  assert.equal(desk.status().loan.page, 1);
  assert.equal(desk.status().fine, 0);
  assert.equal(desk.status().loan.due, 8);
  lib.load({ state: {} });
  assert.equal(desk.status().card, null);
  assert.equal(lib.books().find(b => b.id === 'one').due, null);
});

test('late fees remain payable after return and do not take money twice', async () => {
  const { desk, day, payments, checkout, ctx } = await fixture();
  checkout(); day(8);
  assert.equal(desk.status().fine, 0);
  day(10);
  assert.equal(desk.status().fine, 1);
  const pay = ctx.econ.pay;
  ctx.econ.pay = () => 0;
  assert.ok(desk.giveBack().ok);
  assert.ok(!desk.pay().ok && !desk.borrow('player','two').ok);
  ctx.econ.pay = pay;
  assert.ok(desk.pay().ok && !desk.pay().ok);
  assert.deepEqual(payments, [['player','council',1,'library fine']]);
  assert.ok(desk.borrow('player','two').ok);
});

test('skipped time requires a warning and real opportunities before one police report', async () => {
  const { ctx, desk, L, day, reports, returned, checkout } = await fixture();
  checkout();
  ctx.player.position.x = 20;
  day(50); L.loans.tick();
  assert.equal(desk.status().loan.warned, 50);
  ctx.justice.isHeld = () => true; day(51); L.loans.tick();
  ctx.justice.isHeld = () => false;
  day(52); L.loans.tick(); L.loans.tick();
  day(53); L.loans.tick();
  assert.equal(reports.length, 0);
  day(54); L.loans.tick();
  day(55); L.loans.tick();
  assert.equal(reports.length, 1);
  assert.equal(reports[0].borrower, 'player');
  assert.equal(desk.status().loan.caseId, 'case');
  assert.equal(desk.recover(reports[0].id), true);
  assert.equal(desk.recover(reports[0].id), false);
  assert.deepEqual(returned, ['case']);
  assert.equal(desk.status().loan, null);
});

test('NPC selects a book, reads at home, protects work and returns in person', async () => {
  const { lib, desk, n, day, trips, payments, events } = await fixture();
  n.animMode = 'sit'; lib.update(); day(1, 10.5); lib.update();
  assert.ok(desk.status('sam').valid);
  const book = desk.status('sam').loan.book;
  assert.equal(lib.get(book).reads, 0);
  n.at = n.home; n.animMode = 'idle'; day(2); lib.update();
  assert.equal(lib.get(book).reads, 1);
  assert.ok(events.some(([type,e]) => type === 'library:read' && e.reader === 'sam'));
  n.plan[0].kind = 'work'; day(6); lib.update();
  assert.equal(trips.length, 0);
  n.plan[0].kind = 'home'; day(8); lib.update();
  assert.equal(trips[0].place, 'library');
  assert.ok(desk.status('sam').loan);
  n.at = 'library'; day(9); lib.update();
  assert.equal(desk.status('sam').loan, null);
  assert.deepEqual(payments, [['sam','council',0.5,'library fine']]);
  assert.ok(lib.read('player',book));
});

test('a seated author discovers the Press, publishes, and another reader can borrow', async () => {
  const { ctx, n, pc, lib, desk, day } = await fixture();
  n.hidden = true; n.spot = { ...pc, place: 'library', tag: 'computer', kind: 'seat' };
  ctx.brain = { online: true, decide: async () => ({ answers: { write: { noul: 1 } } }),
    ask: async () => ({ text: 'TITLE: Seaside\nBLURB: A small adventure\n===\n' + 'There was a boy on the pier. '.repeat(22) + 'THE END' }) };
  lib.update(); day(1,10.1); lib.update(); day(1,10.25); lib.update();
  await new Promise(resolve => setImmediate(resolve));
  assert.ok(desk.status(n.id).valid && lib.isAware(n.id));
  const book = lib.byAuthor(n.id)[0];
  assert.equal(book.title, 'Seaside');
  desk.issue();
  assert.ok(desk.borrow('player',book.id).ok);
  ctx.player.position.x = 22;
  assert.match(lib.read('player',book.id).text, /pier/);
});

test('public computers require a free seat, a current card and physical presence', async () => {
  const { lib, desk, ctx, n, pc, day } = await fixture();
  const write = () => lib.publishAtComputer({ title: 'A walk', category: 'fiction', text: 'By the sea. '.repeat(150) });
  ctx.player.position = { ...pc }; assert.ok(!(await write()).ok);
  desk.issue(); n.animMode = 'sit'; n.position = { ...pc }; assert.ok(!(await write()).ok);
  n.animMode = 'idle'; ctx.player.position.x = 1; assert.ok(!(await write()).ok);
  ctx.player.position.x = pc.x; day(29); assert.ok(!(await write()).ok);
  desk.issue();
  lib.saveManuscript({ title: 'A walk', category: 'fiction', text: 'By the sea. '.repeat(150) });
  const draftSave = lib.serialize();
  lib.load({state:{}});
  assert.deepEqual(lib.manuscript(), {});
  lib.load(draftSave);
  assert.equal(lib.manuscript().title, 'A walk');
  assert.ok((await write()).ok);
  assert.deepEqual(lib.manuscript(), {});
  assert.ok(lib.byAuthor('player')[0].pages > 1);
  assert.ok(!(await write()).ok);
});

test('missed NPC trips are retried, a closed building does not count, and a late return clears the live case', async () => {
  const { desk, ctx, L, n, day, reports, returned, trips, checkout, payments } = await fixture();
  checkout('sam'); n.at = n.home;
  ctx.town = { society: { reserved: () => true } };
  day(6); L.loans.tick(); assert.equal(trips.length, 0);
  ctx.town.society.reserved = () => false;
  for (const d of [8,9]) { day(d); L.loans.tick(); }
  assert.equal(trips.length, 2);
  ctx.lives.service = () => ({ open: false });
  day(10); L.loans.tick();
  assert.equal(desk.status(n.id).loan.opportunities, 0);
  ctx.lives.service = () => ({ open: true });
  for (const d of [11,12,13,14]) { day(d); L.loans.tick(); }
  assert.equal(reports.length, 0);
  day(15); L.loans.tick();
  assert.equal(reports.length, 1);
  assert.equal(reports[0].borrower, n.id);
  n.at = 'library'; L.loans.tick();
  assert.equal(desk.status(n.id).loan, null);
  assert.deepEqual(returned, ['case']);
  assert.deepEqual(payments, [['sam','council',3.5,'library fine']]);
});

test('a loan made during an archive decision cannot be removed by its result', async () => {
  const { ctx, desk, L, lib } = await fixture();
  let decide;
  ctx.brain = { decide: () => new Promise(resolve => { decide = resolve; }) };
  L.curate.request({ id: 'three', title: 'A new day' });
  const resolving = L.curate.resolve();
  desk.issue(); assert.ok(desk.borrow('player', 'one').ok);
  decide({ answers: { archive: { choice: 'one' } } }); await resolving;
  assert.ok(lib.get('one'));
  assert.equal(lib.archived().length, 0);
  assert.equal(L.state.pending[0].id, 'three');
});
test('only borrowing counts for the most borrowed shelf', async () => {
  const { lib, checkout, desk } = await fixture();
  lib.read('player','two');
  checkout();
  assert.equal(lib.books().find(b=>b.id==='one').borrowed,1);
  assert.equal(lib.books().find(b=>b.id==='two').borrowed,0);
  desk.giveBack();desk.borrow('player','one');
  assert.equal(lib.books().find(b=>b.id==='one').borrowed,2);
});
