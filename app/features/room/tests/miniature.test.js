import { test, assert } from 'folio/testing';
import { shapes, bounds, boxHeight } from '../miniature.js';

const room = { kind: 'song', ruler: { x: 100, y: 200, angle: 0, seconds: 40, pps: 10 }, markers: [{ id: 'a', t: 10 }] };

test('the miniature holds the time scale, its sections and the live items, not binned ones', () => {
  const items = [
    { id: 'm', kind: 'memo', at: 0, lane: 0, seconds: 6 },
    { id: 'l', kind: 'lyrics', text: 'one\ntwo', anchor: { to: 'ruler', t: 5, dx: 0, dy: -100 } },
    { id: 'b', kind: 'words', text: 'gone', x: 0, y: 0, binned: true },
  ];
  const s = shapes(room, items);
  assert.deepEqual(s.map((x) => x.kind), ['ruler', 'mark', 'strip', 'lyrics']);
  const strip = s.find((x) => x.kind === 'strip');
  assert.equal(strip.pts[0].x, 100); // starts at song time 0 on the ruler
  const lyr = s.find((x) => x.kind === 'lyrics');
  assert.equal(lyr.pts[0].x, 150); // hung 5 s along
});

test('bounds cover every shape; text boxes grow with their lines', () => {
  const b = bounds(shapes(room, []));
  assert.equal(b.x, 100); assert.equal(b.w, 400);
  assert.ok(boxHeight({ kind: 'lyrics', text: 'a\nb\nc\nd' }) > boxHeight({ kind: 'lyrics', text: 'a' }));
});
