import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bus } from '../src/core/events.js';
import { makeU } from '../src/town/util.js';
import { Election } from '../src/town/election.js';
import { TownPlayer } from '../src/town/player.js';
import { ALL_CHANGES, scoreVote, interest } from '../src/town/election-vote.js';
import { personalPledge } from '../src/town/campaigns.js';
import { Policy } from '../src/town/policy.js';

function village() {
  const people = Array.from({ length: 14 }, (_, i) => ({
    id: 'n' + i, name: 'Voter ' + i, age: 46, life: {}
  }));
  const messages = [];
  const U = makeU({
    bus: new bus.constructor(), time: { day: 10, hour: 12, worldSeconds: 820800 },
    npcs: { list: people, get: id => people.find(n => n.id === id) }
  });
  const T = {
    U, R: () => .68, projects: { hist: [] },
    chat: { ids: people.map(n => n.id), later: (_, text) => messages.push(text) },
    attend: { present: () => [] }
  };
  T.policy = new Policy(T);
  const E = T.election = new Election(T);
  function poll(ids, choices, player) {
    E.start();
    for (const id of ids) assert.ok(E.declareCandidate(id, { platform: ['bus:more'] }));
    const c = E.cur;
    c.phase = 'polling';
    c.preferences = {};
    choices.forEach((id, i) => {
      const voter = people[i + 5].id;
      c.preferences[voter] = id;
      assert.ok(E.vote(voter));
      assert.equal(E.vote(voter), false);
    });
    if (player) {
      assert.ok(E.playerVote(player));
      assert.equal(E.playerVote(player), false);
    }
    E._pollClose(c);
  }
  return { T, E, people, messages, poll };
}

const field = ['n0', 'n1', 'n2', 'n3', 'player'];
const members = E => E.board().members.map(m => m.id);

test('the Town Hall ballot explains the count and skips ineligible candidates', async () => {
  const { E, T, people } = village();
  E.start();
  for (const id of field) E.declareCandidate(id);
  E.cur.phase = 'polling';
  people[1].life.dead = true;
  T.U.ctx.ui = { showChoice: async ({ text, options }) => {
    assert.match(text, /next two with votes/);
    assert.deepEqual(options.map(x => x.value), ['n0', 'n2', 'n3', 'player']);
    return 'player';
  } };
  const player = new TownPlayer(T);
  assert.ok(await player.voteUi());
  assert.equal(E.cur.votes.player, 1);
  assert.deepEqual(player.hallActions(T.U.ctx), []);
});

test('public pay matters to voters but a mayor cannot offer it unilaterally', () => {
  const { E, T, people } = village();
  const stakes = { 'publicPay:raise': .85, 'pay:floor': .6 };
  T.U.priorities = { profile: () => ({ stakes, ranked: Object.entries(stakes), why: pid => pid }) };
  T.council = { priorities: T.U.priorities };
  assert.equal(interest(T.U, people[0], 'publicPay:raise'), .85);
  assert.equal(personalPledge(T, people[0]).lead, 'pay:floor');
  assert.ok(!ALL_CHANGES.some(pid => pid.startsWith('publicPay:')));
  E.start();
  assert.ok(E.declareCandidate('player', { platform: ['publicPay:cut', 'bus:more'] }));
  assert.deepEqual(E.cur.candidates[0].platform, ['bus:more']);
});

test('a caretaker has no council mandate and a withdrawn or unwilling resident stays out', () => {
  const { E, people } = village();
  E.init();
  assert.ok(E.mayor());
  assert.deepEqual(E.board(), { term: '', since: 0, members: [] });
  E.start();
  E.cur.declined = ['n0'];
  assert.ok(E.declareCandidate('n1'));
  assert.ok(E.withdraw('n1'));
  people[2].life.dead = true;
  people[3].role = 'story';
  people[4].age = 15;
  E._nomClose(E.cur);
  assert.equal(E.cur.candidates.length, 4);
  assert.ok(E.cur.candidates.every(k => !field.includes(k.npcId) && k.npcId !== 'n4'));
});

test('the player can stand and vote once, with seats awarded by the same count', () => {
  const { E, messages, poll } = village();
  poll(field, ['n1', 'player', 'n1', 'n2', 'n1'], 'player');
  const b = E.board();
  assert.deepEqual([b.term, b.since], ['e1', E.cur.pollDay]);
  assert.deepEqual(b.members.map(m => [m.id, m.role, m.votes]),
    [['n1', 'mayor', 3], ['player', 'councillor', 2], ['n2', 'councillor', 1]]);
  assert.ok(messages.some(s => /newcomer \(2\)/.test(s)));
  b.members[0].platform.push('tax:cut');
  assert.deepEqual(E.board().members[0].platform, ['bus:more']);
  E._end(E.cur);
  const prior = E.board();
  poll(field, []);
  assert.deepEqual(E.board(), prior);
  E._end(E.cur);
  poll(field, [], 'player');
  assert.deepEqual(members(E), ['player']);
  assert.equal(E.mayor().npcId, 'player');
  assert.equal(E.board().term, 'e3');
});

test('a saved draw survives a new campaign, death and succession without extra votes', () => {
  const { E, T, poll, people } = village();
  poll(field, field.slice(0, 4));
  E._end(E.cur);
  E.start();
  const b = E.board();
  const restored = new Election(T);
  restored.R = () => 0;
  restored.load(structuredClone(E.serialize()));
  assert.deepEqual(restored.board(), b);
  const [mayor, second, third] = members(restored);
  const reserve = field.slice(0, 4).find(id => !members(restored).includes(id));
  T.U.npc(second).life.dead = true;
  assert.deepEqual(members(restored), [mayor, third, reserve]);
  T.U.npc(mayor).despawned = true;
  assert.equal(restored.mayor().npcId, third);
  assert.equal(restored.mayor().acting, true);
  assert.deepEqual(members(restored), [third, reserve]);
  assert.equal(restored.board().term, b.term);
  restored.applyPlatform({ winner: third }, 1);
  assert.equal(T.policy.get('bus'), 'normal');
  for (const n of people) n.life.dead = true;
  assert.deepEqual(members(restored), []);
  assert.equal(restored.mayor(), null);
});

test('legacy saves recover the recorded winner and backed runners-up only', () => {
  const { E, T, poll } = village();
  poll(field, ['n0', 'n1']);
  E._end(E.cur);
  E.start();
  const d = structuredClone(E.serialize());
  delete d.seats;
  const loaded = new Election(T);
  loaded.load(d);
  assert.deepEqual(loaded.board(), E.board());
  d.hist = [];
  loaded.load(d);
  assert.deepEqual(members(loaded), []);
});

test('death during polling blocks new votes and the previous ballots do not transfer', () => {
  const { E, people } = village();
  E.start();
  E.declareCandidate('n0');
  E.declareCandidate('n1');
  E.cur.phase = 'polling';
  E.cur.preferences = { n2: 'n0', n3: 'n0' };
  E.vote('n2');
  people[0].life.dead = true;
  assert.equal(E.playerVote('n0'), false);
  assert.equal(E.vote('n0'), false);
  assert.ok(E.vote('n3'));
  E._pollClose(E.cur);
  assert.deepEqual(members(E), ['n1']);
  assert.equal(E.board().members[0].votes, 1);
});

test('judgement of prior council decisions affects votes for councillors and mayors', () => {
  const { E, T, poll } = village();
  poll(field, ['n1', 'n1', 'n2']);
  E._end(E.cur);
  E.start();
  for (const id of ['n1', 'n2']) E.declareCandidate(id, { platform: ['bus:more'] });
  const vote = () => scoreVote(T.U, E, 'n4', E.cur.candidates, () => .5);
  const called = [];
  T.council = { recordScore: (id, who) => { called.push([id, who]); return who === 'n2' ? .25 : -.25; } };
  assert.equal(vote(), 1);
  assert.deepEqual(called, [['n4', 'n1'], ['n4', 'n2']]);
});
