import { test, assert } from 'folio/testing';
import * as M from '../model.js';

function setup() {
  const w = M.emptyWorld();
  const room = M.makeRoom(w, { title: '  Night  bus ', sections: ['Verse', 'Chorus'] }, 1000);
  return { w, room };
}

test('a room keeps a tidy title and its starting sections', () => {
  const { room } = setup();
  assert.equal(room.title, 'Night bus');
  assert.deepEqual(room.sections.map((s) => s.name), ['Verse', 'Chorus']);
});

test('new items are loose and ordered', () => {
  const { w, room } = setup();
  const a = M.makeItem(w, room.id, { kind: 'words', text: 'a' });
  const b = M.makeItem(w, room.id, { kind: 'memo' });
  assert.equal(a.section, null);
  assert.deepEqual(M.inSection(w, room.id, null).map((i) => i.id), [a.id, b.id]);
});

test('grow keeps lineage and lands after its parent in the same section', () => {
  const { w, room } = setup();
  const verse = room.sections[0].id;
  const a = M.makeItem(w, room.id, { kind: 'memo', section: verse });
  const c = M.makeItem(w, room.id, { kind: 'words', section: verse });
  const b = M.grow(w, a.id, { kind: 'lyrics', text: 'line' });
  assert.deepEqual(M.parentsOf(w, b.id), [a.id]);
  assert.deepEqual(M.inSection(w, room.id, verse).map((i) => i.id), [a.id, b.id, c.id]);
});

test('history has no loops', () => {
  const { w, room } = setup();
  const a = M.makeItem(w, room.id, {});
  const b = M.grow(w, a.id, {});
  assert.equal(M.link(w, room.id, b.id, a.id), null);
});

test('removing an item passes its lineage through', () => {
  const { w, room } = setup();
  const a = M.makeItem(w, room.id, {});
  const b = M.grow(w, a.id, {});
  const c = M.grow(w, b.id, {});
  M.removeItem(w, b.id);
  assert.deepEqual(M.parentsOf(w, c.id), [a.id]);
});

test('placing moves an item between sections and renumbers both', () => {
  const { w, room } = setup();
  const [v, ch] = room.sections.map((s) => s.id);
  const a = M.makeItem(w, room.id, { section: v });
  const b = M.makeItem(w, room.id, { section: v });
  const c = M.makeItem(w, room.id, { section: ch });
  M.place(w, b.id, ch, 0);
  assert.deepEqual(M.inSection(w, room.id, ch).map((i) => i.id), [b.id, c.id]);
  assert.deepEqual(M.inSection(w, room.id, v).map((i) => i.order), [0]);
  M.place(w, a.id, null);
  assert.equal(M.itemOf(w, a.id).section, null);
});

test('removing a section never removes material', () => {
  const { w, room } = setup();
  const v = room.sections[0].id;
  const a = M.makeItem(w, room.id, { section: v });
  M.removeSection(w, room.id, v);
  assert.equal(M.itemOf(w, a.id).section, null);
  assert.equal(w.items.length, 1);
});

test('progress counts what is placed in the song', () => {
  const { w, room } = setup();
  M.makeItem(w, room.id, { kind: 'memo', section: room.sections[0].id });
  M.makeItem(w, room.id, { kind: 'words' });
  const p = M.progress(w, room.id);
  assert.equal(p.total, 2);
  assert.equal(p.placed, 1);
  assert.equal(p.counts.memo, 1);
  assert.equal(p.share, 0.5);
});

test('each item has a fate: song, feeding, loose or bin', () => {
  const { w, room } = setup();
  const seed = M.makeItem(w, room.id, { kind: 'memo' });
  const mid = M.grow(w, seed.id, { kind: 'words' });
  const line = M.grow(w, mid.id, { kind: 'lyrics' });
  const lost = M.makeItem(w, room.id, { kind: 'words' });
  const odd = M.makeItem(w, room.id, { kind: 'picture' });
  M.place(w, line.id, room.sections[1].id);
  M.bin(w, odd.id);
  const f = M.fates(w, room.id);
  assert.equal(f.get(line.id).fate, 'song');
  assert.equal(f.get(seed.id).fate, 'feeding');
  assert.equal(f.get(seed.id).host, line.id);
  assert.equal(f.get(mid.id).host, line.id);
  assert.equal(f.get(lost.id).fate, 'loose');
  assert.equal(f.get(odd.id).fate, 'bin');
  assert.deepEqual(M.progress(w, room.id).fates, { song: 1, feeding: 2, loose: 1, bin: 1 });
});

test('binning takes an item out of its section; placing takes it out of the bin', () => {
  const { w, room } = setup();
  const a = M.makeItem(w, room.id, { section: room.sections[0].id });
  M.bin(w, a.id);
  assert.equal(a.section, null);
  assert.ok(a.binned);
  M.place(w, a.id, room.sections[0].id);
  assert.ok(!a.binned);
  M.bin(w, a.id);
  M.bin(w, a.id, false);
  assert.ok(!a.binned);
  assert.equal(w.items.length, 1);
});

test('mend drops rows that point at nothing', () => {
  const w = M.mend({ rooms: [{ id: 'r1', title: 'x' }], items: [{ id: 'i1', room: 'r1' }, { id: 'i2', room: 'gone' }], links: [{ from: 'i1', to: 'i2' }] });
  assert.equal(w.items.length, 1);
  assert.equal(w.links.length, 0);
  assert.deepEqual(w.rooms[0].sections, []);
});

test('headline and seconds read well', () => {
  assert.equal(M.headline({ kind: 'memo', text: '' }), 'Voice memo');
  assert.equal(M.headline({ kind: 'lyrics', text: '\nFirst line\nsecond' }), 'First line');
  assert.equal(M.seconds(75.4), '1:15');
});
