import { test, assert } from 'folio/testing';
import { readConfig, merge, diff, chunks, isEmail } from '../plan.js';

test('reads the config Firebase shows, as JS or JSON', () => {
  const js = `const firebaseConfig = {\n  apiKey: "AIza-x",\n  authDomain: "b.firebaseapp.com",\n  projectId: "briktion-1",\n  appId: "1:2:web:3"\n};`;
  assert.equal(readConfig(js).projectId, 'briktion-1');
  assert.equal(readConfig('{"apiKey":"k","projectId":"p","appId":"a"}').authDomain, 'p.firebaseapp.com');
  assert.equal(readConfig('nothing here'), null);
});

const room = { id: 'r', title: 'S', sections: [], updated: 5 };
const it = (id, updated, text = '') => ({ id, room: 'r', kind: 'words', text, updated });

test('newest wins, theirs added, deletions there reach here, new here stays', () => {
  const local = { room, items: [it('a', 10, 'mine'), it('b', 1), it('c', 3), it('new', 4)], links: [] };
  const remote = { room: { ...room, title: 'T', updated: 9 }, items: new Map([['a', it('a', 8, 'theirs')], ['b', it('b', 7, 'newer')], ['d', it('d', 2)]]), links: new Map() };
  const known = new Set(['a', 'b', 'c', 'd']);
  const out = merge(local, remote, known);
  const ids = out.items.map((x) => x.id).sort();
  assert.deepEqual(ids, ['a', 'b', 'd', 'new']);
  assert.equal(out.items.find((x) => x.id === 'a').text, 'mine');
  assert.equal(out.items.find((x) => x.id === 'b').text, 'newer');
  assert.equal(out.room.title, 'T');
  assert.equal(out.room.id, 'r');
});

test('a room from the other person arrives whole', () => {
  const remote = { room: { ...room, id: 'r' }, items: new Map([['a', it('a', 1)]]), links: new Map() };
  const out = merge(null, remote, new Set());
  assert.equal(out.items.length, 1);
});

test('diff writes only what changed and deletes what is gone', () => {
  const state = { room, items: [it('a', 1), it('b', 2)], links: [] };
  const server = { room: null, items: new Map([['a', it('a', 1)], ['z', it('z', 1)]]), links: new Map() };
  const d = diff(server, state, { members: ['x@y.z'] });
  assert.deepEqual(d.writes.map((w) => w[0]), ['', 'items/b']);
  assert.deepEqual(d.deletes, ['items/z']);
  assert.deepEqual(d.writes[0][1].members, ['x@y.z']);
});

test('files are cut into parts small enough for Firestore', () => {
  assert.equal(chunks(new Uint8Array(10), 4).length, 3);
  assert.equal(chunks(new Uint8Array(0)).length, 1);
  assert.ok(isEmail(' Me@Example.com '));
  assert.ok(!isEmail('me@'));
});
