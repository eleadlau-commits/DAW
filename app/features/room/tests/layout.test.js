import { test, assert } from 'folio/testing';
import { webLayout, songLayout, mix, dropTarget, ease, cardSize } from '../layout.js';

const items = [
  { id: 'a', kind: 'memo', x: 10, y: 20 },
  { id: 'b', kind: 'lyrics', x: 400, y: 300 },
  { id: 'c', kind: 'words' },
];
const sections = [{ id: 'v', name: 'Verse' }, { id: 'ch', name: 'Chorus' }];
const bySection = new Map([['v', [items[0]]], ['ch', [items[1]]]]);
const loose = [items[2]];

test('web keeps dropped places and finds one for new items', () => {
  const web = webLayout(items, { W: 800 });
  assert.equal(web.pos.get('a').x, 10);
  assert.ok(web.pos.get('c').x >= 16);
  assert.ok(web.width >= 800);
});

test('song stacks sections in order with the loose band last', () => {
  const song = songLayout(sections, bySection, loose, { W: 800 });
  assert.deepEqual(song.bands.map((b) => b.name), ['Verse', 'Chorus', 'Not in the song yet']);
  assert.ok(song.pos.get('a').y < song.pos.get('b').y);
  assert.ok(song.pos.get('b').y < song.pos.get('c').y);
  assert.equal(song.pos.get('a').tilt, 0);
});

test('mix is the web at 0 and the song at 1', () => {
  const web = webLayout(items, { W: 800 });
  const song = songLayout(sections, bySection, loose, { W: 800 });
  assert.equal(mix(web, song, 0).pos.get('b').x, web.pos.get('b').x);
  assert.equal(mix(web, song, 1).pos.get('b').y, song.pos.get('b').y);
  assert.equal(ease(0), 0);
  assert.equal(ease(1), 1);
});

test('cards wrap into rows on a narrow screen', () => {
  const many = Array.from({ length: 5 }, (_, i) => ({ id: `x${i}`, kind: 'words' }));
  const song = songLayout([{ id: 'v', name: 'Verse' }], new Map([['v', many]]), [], { W: 360, narrow: true });
  assert.ok(song.pos.get('x2').y > song.pos.get('x0').y);
  assert.equal(cardSize('words', true).w, 152);
});

test('a card let go lands in the band under it, in order', () => {
  const song = songLayout(sections, bySection, loose, { W: 800 });
  const ch = song.bands[1];
  const a = song.pos.get('b');
  assert.deepEqual(dropTarget(song, bySection, loose, a.x - 5, a.y + a.h / 2, 'a'), { section: 'ch', index: 0, bin: false });
  assert.deepEqual(dropTarget(song, bySection, loose, a.x + a.w + 40, a.y + a.h / 2, 'a'), { section: 'ch', index: 1, bin: false });
  const lb = song.bands[2];
  assert.equal(dropTarget(song, bySection, loose, 30, lb.y + 10, 'a').section, null);
  assert.equal(dropTarget(song, bySection, loose, 30, song.height + 500, 'a'), null);
  assert.ok(ch.h > 0);
});

test('feeding material tucks in behind what it fed; the bin is its own band', () => {
  const seed = { id: 's', kind: 'memo' };
  const gone = { id: 'g', kind: 'words' };
  const song = songLayout(sections, bySection, [], { W: 800, feeding: [['s', 'b']], binned: [gone] });
  const host = song.pos.get('b');
  const p = song.pos.get('s');
  assert.ok(p.behind);
  assert.ok(p.y < host.y && p.x > host.x);
  assert.equal(song.bands[song.bands.length - 1].kind, 'bin');
  const bin = song.bands[song.bands.length - 1];
  assert.ok(dropTarget(song, bySection, [], 40, bin.y + 10, 'a').bin);
  assert.ok(seed && gone);
});
