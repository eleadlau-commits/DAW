import { test, assert } from 'folio/testing';
import { pack, unpack, renew, toBase64, fromBase64, fileName } from '../bundle.js';

const snap = {
  room: { id: 'r1', title: 'Song', sections: [{ id: 's1', name: 'Verse' }] },
  items: [{ id: 'i1', room: 'r1', section: 's1', media: 'm1' }, { id: 'i2', room: 'r1', section: null }],
  links: [{ id: 'l1', room: 'r1', from: 'i1', to: 'i2', kind: 'grew' }],
};

test('a room survives a round trip', () => {
  const back = unpack(pack(snap, { m1: { mime: 'audio/wav', data: 'AAA=' } }));
  assert.equal(back.room.title, 'Song');
  assert.equal(back.items.length, 2);
  assert.equal(back.files.m1.mime, 'audio/wav');
});

test('other files are refused with a clear message', () => {
  assert.throws(() => unpack('{"hello":1}'));
  assert.throws(() => unpack('not json'));
});

test('a copy gets fresh ids that still point at each other', () => {
  let n = 0;
  const copy = renew({ ...snap, files: { m1: { mime: 'x', data: '' } } }, (p) => `${p}-new${n++}`);
  assert.ok(copy.room.id !== 'r1');
  assert.equal(copy.items[0].section, copy.room.sections[0].id);
  assert.equal(copy.links[0].from, copy.items[0].id);
  assert.ok(copy.files[copy.items[0].media]);
});

test('base64 round trip and file names', () => {
  const bytes = new Uint8Array([0, 1, 2, 250, 255]);
  assert.deepEqual(Array.from(fromBase64(toBase64(bytes))), [0, 1, 2, 250, 255]);
  assert.equal(fileName('Night bus / home!'), 'Night-bus-home.briktion');
});
