import { test, assert } from 'folio/testing';
import { units, flatten, moveUnit, moveInAlbum, moveInCollection, allAlbums } from '../albums.js';

const s = (id, album = null, updated = 0) => ({ id, album, updated });
const A = { id: 'a1', title: 'Night', cover: 'm1' };

test('an album stands where its first song is, holding all its songs', () => {
  const u = units([s('x'), s('p', A), s('y'), s('q', A)]);
  assert.deepEqual(u.map((x) => x.kind), ['song', 'album', 'song']);
  assert.deepEqual(u[1].songs.map((r) => r.id), ['p', 'q']);
  assert.deepEqual(flatten(u), ['x', 'p', 'q', 'y']);
});

test('the song changed last speaks for the album', () => {
  const u = units([s('p', { id: 'a1', title: 'Old' }, 1), s('q', { id: 'a1', title: 'New', cover: 'm2' }, 5)]);
  assert.equal(u[0].title, 'New');
  assert.equal(u[0].cover, 'm2');
});

test('a whole album moves past a song, and a song moves within its album', () => {
  const u = units([s('x'), s('p', A), s('q', A)]);
  assert.deepEqual(moveUnit(u, (x) => x.kind === 'album', -1), ['p', 'q', 'x']);
  assert.equal(moveUnit(u, (x) => x.kind === 'album', 1), null);
  assert.deepEqual(moveInAlbum(u, 'q', -1), ['x', 'q', 'p']);
  assert.equal(moveInAlbum(u, 'p', -1), null);
});

test('a collection stands where its first album is, holding its albums', () => {
  const C = { id: 'c1', title: 'Years' };
  const a = { id: 'a1', title: 'One', collection: C };
  const b = { id: 'a2', title: 'Two', collection: C };
  const u = units([s('x'), s('p', a), s('y'), s('q', b), s('r', a)]);
  assert.deepEqual(u.map((x) => x.kind), ['song', 'collection', 'song']);
  assert.deepEqual(u[1].albums.map((x) => x.id), ['a1', 'a2']);
  assert.deepEqual(flatten(u), ['x', 'p', 'r', 'q', 'y']);
  assert.equal(allAlbums(u).length, 2);
  assert.deepEqual(moveInCollection(u, 'a2', -1), ['x', 'q', 'p', 'r', 'y']);
  assert.deepEqual(moveInAlbum(u, 'r', -1), ['x', 'r', 'p', 'q', 'y']);
});
