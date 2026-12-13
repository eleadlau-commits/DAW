import { test, assert } from 'folio/testing';
import { stepsFor, dropTargets, canDrop, picked } from '../hold.js';

test('a lifted pane moves a place for each step the finger travels', () => {
  assert.equal(stepsFor(0, 100, 0), 0);
  assert.equal(stepsFor(79, 100, 0), 0);
  assert.equal(stepsFor(81, 100, 0), 1);
  assert.equal(stepsFor(170, 100, 1), 1);
  assert.equal(stepsFor(-90, 100, 0), -1);
  assert.equal(stepsFor(10, 100, 1), -1); // the finger came back
});

test('a song can go into any other album, out of its own, or to the bin', () => {
  const a = { id: 'a', title: 'A' }; const b = { id: 'b', title: 'B' };
  const loose = dropTargets({ type: 'song', room: {} }, { albums: [a, b] });
  assert.deepEqual(loose.map((t) => t.kind), ['album', 'album', 'new-album', 'delete']);
  const inA = dropTargets({ type: 'song', room: {}, album: a }, { albums: [a, b] });
  assert.deepEqual(inA.map((t) => t.label), ['B', 'New album', 'Out of album', 'Delete']);
});

test('an album can go into a collection; a collection only moves along the row', () => {
  const c = { id: 'c', title: 'C' };
  assert.deepEqual(dropTargets({ type: 'album', album: {} }, { collections: [c] }).map((t) => t.kind), ['collection', 'new-collection']);
  assert.deepEqual(dropTargets({ type: 'album', album: {}, collection: c }, { collections: [c] }).map((t) => t.kind), ['new-collection', 'out-collection']);
  assert.deepEqual(dropTargets({ type: 'collection' }), []);
  assert.deepEqual(dropTargets({ type: 'unsorted' }), []);
});

test('only a few albums are offered at once', () => {
  const albums = Array.from({ length: 9 }, (_, i) => ({ id: `a${i}`, title: `A${i}` }));
  assert.equal(dropTargets({ type: 'song', room: {} }, { albums }).filter((t) => t.kind === 'album').length, 4);
});

test('in the Library, songs drop on albums and albums on collections', () => {
  assert.ok(canDrop({ kind: 'song' }, { kind: 'album', id: 'a' }));
  assert.ok(!canDrop({ kind: 'song', album: 'a' }, { kind: 'album', id: 'a' }));
  assert.ok(canDrop({ kind: 'song' }, { kind: 'song', album: 'a' }));
  assert.ok(!canDrop({ kind: 'song' }, { kind: 'song' }));
  assert.ok(canDrop({ kind: 'song', album: 'a' }, { kind: 'root' }));
  assert.ok(!canDrop({ kind: 'song' }, { kind: 'root' }));
  assert.ok(canDrop({ kind: 'album' }, { kind: 'collection', id: 'c' }));
  assert.ok(!canDrop({ kind: 'album' }, { kind: 'album', id: 'b' }));
  assert.ok(canDrop({ kind: 'album', collection: 'c' }, { kind: 'root' }));
});

test('a selection stands for its songs, once each, in Home order', () => {
  assert.deepEqual(picked(['x', 'p', 'q', 'y'], ['y', 'p'], new Map([['a', ['p', 'q']]])), ['p', 'q', 'y']);
});
