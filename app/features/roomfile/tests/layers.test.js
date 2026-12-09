import { test, assert } from 'folio/testing';
import { zip, unzip, isZip, crc32 } from '../zip.js';
import { plan, entries, read, roomFromTrack, extFor } from '../layers.js';

const A = { id: 'a1', title: 'Night', cover: 'mc' };
const s1 = { room: { id: 'r1', title: 'One', album: A, finished: { media: 'mf', mime: 'audio/mpeg', seconds: 3, name: 'one.mp3' } }, items: [{ id: 'i1', room: 'r1', kind: 'memo', media: 'mt', takes: [{ id: 't1', media: 'mt' }] }], links: [], comments: [] };
const s2 = { room: { id: 'r2', title: 'Two', album: A, finished: null }, items: [], links: [], comments: [] };
const mediaOf = (s) => s.items.flatMap((i) => [i.media, ...(i.takes || []).map((t) => t.media)]).filter(Boolean);
const files = new Map([['mf', { mime: 'audio/mpeg', bytes: new Uint8Array([1, 2, 3]) }], ['mc', { mime: 'image/png', bytes: new Uint8Array([9]) }], ['mt', { mime: 'audio/webm', bytes: new Uint8Array([7, 7]) }]]);

test('crc32 matches the standard check value', () => {
  assert.equal(crc32(new TextEncoder().encode('123456789')), 0xcbf43926);
});

test('a full workspace keeps both layers and every file, as itself', async () => {
  const p = plan({ kind: 'album', title: 'Night', snapshots: [s1, s2], mode: 'full', mediaOf });
  const bytes = zip(entries(p, files));
  assert.ok(isZip(bytes));
  const map = await unzip(bytes);
  assert.ok(map.has('files/mf.mp3') && map.has('files/mc.png') && map.has('files/mt.webm'));
  const back = read(map);
  assert.equal(back.kind, 'album');
  assert.deepEqual(back.layers, ['writing', 'listening']);
  assert.equal(back.songs.length, 2);
  assert.equal(back.songs[0].snapshot.items.length, 1);
  assert.equal(back.songs[0].track.finished.name, 'one.mp3');
  assert.deepEqual([...back.files.get('mf').bytes], [1, 2, 3]);
});

test('a listening copy holds only the drafts and covers', async () => {
  const p = plan({ kind: 'album', snapshots: [s1, s2], mode: 'listening', mediaOf });
  assert.deepEqual(p.media.sort(), ['mc', 'mf']);
  const back = read(await unzip(zip(entries(p, files))));
  assert.deepEqual(back.layers, ['listening']);
  assert.equal(back.songs[1].snapshot, null);
  const room = roomFromTrack(back.songs[0].track).room;
  assert.equal(room.title, 'One');
  assert.equal(room.album.title, 'Night');
  assert.equal(room.finished.media, 'mf');
});

test('file names say what each file is', () => {
  assert.equal(extFor('audio/mpeg'), 'mp3');
  assert.equal(extFor('audio/webm;codecs=opus'), 'webm');
  assert.equal(extFor('x/unknown'), 'bin');
});
