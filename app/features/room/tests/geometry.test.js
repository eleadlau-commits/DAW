import { test, assert } from 'folio/testing';
import * as G from '../geometry.js';

const near = (a, b, e = 1e-6) => Math.abs(a - b) < e;
const ruler = { x: 100, y: 200, angle: 0, seconds: 120, pps: 20 };

test('points along and back along a turned line agree', () => {
  for (const angle of [0, 37, 90, -135, 179.5]) {
    const p = G.onLine({ x: 10, y: 20 }, angle, 55, -12);
    const q = G.project({ x: 10, y: 20 }, angle, p);
    assert.ok(near(q.along, 55) && near(q.across, -12), `angle ${angle}`);
  }
});

test('the ruler maps song time to the canvas and back', () => {
  const r = { ...ruler, angle: 30 };
  const p = G.rulerPoint(r, 12.5);
  assert.ok(near(G.rulerTime(r, p).t, 12.5));
});

test('a strip on the ruler sits in its lane at its time, turned with the ruler', () => {
  const r = { ...ruler, angle: 90 };
  const f = G.stripFrame(r, { at: 10, lane: 1, seconds: 8 });
  assert.ok(f.onRuler);
  assert.equal(f.angle, 90);
  assert.ok(near(f.origin.y, 200 + 10 * 20));
  assert.ok(near(f.origin.x, 100 - (G.LANE_TOP + G.LANE)));
  assert.equal(f.width, 160);
});

test('a hung box travels and turns with the ruler, keeping its offset', () => {
  const item = { anchor: { to: 'ruler', t: 10, dx: 5, dy: -90 } };
  const a = G.boxPlace(ruler, item, () => null);
  assert.ok(near(a.x, 100 + 200 + 5) && near(a.y, 110));
  const turned = { ...ruler, angle: 90 };
  const b = G.boxPlace(turned, item, () => null);
  assert.ok(near(b.x, 100 + 90) && near(b.y, 200 + 200 + 5));
  assert.equal(b.angle, 90);
});

test('a box hung on a recording follows the recording when it moves along the ruler', () => {
  const rec = { id: 'r1', at: 10, lane: 0, seconds: 30 };
  const item = { anchor: { to: 'r1', t: 4, dx: 0, dy: -40 } };
  const before = G.boxPlace(ruler, item, () => rec);
  rec.at = 20;
  const after = G.boxPlace(ruler, item, () => rec);
  assert.ok(near(after.x - before.x, 200));
  assert.ok(near(after.y, before.y));
});

test('dragging a hung box stores an offset that puts it back where it was let go', () => {
  const r = { ...ruler, angle: -63 };
  const item = { anchor: { to: 'ruler', t: 7, dx: 0, dy: 0 } };
  const at = G.anchorPlace(r, item, () => null);
  const off = G.offsetFor(at, { x: 333, y: 44 });
  const back = G.boxPlace(r, { anchor: { ...item.anchor, ...off } }, () => null);
  assert.ok(Math.abs(back.x - 333) < 1 && Math.abs(back.y - 44) < 1);
});

test('an anchor pin prefers a recording under it, then the ruler, then nothing', () => {
  const recs = [{ id: 'r1', at: 0, lane: 0, seconds: 30 }];
  const onStrip = G.stripPoint(G.stripFrame(ruler, recs[0]), 6);
  assert.deepEqual(G.anchorTarget(ruler, recs, onStrip), { to: 'r1', t: 6 });
  assert.deepEqual(G.anchorTarget(ruler, recs, G.rulerPoint(ruler, 50, -10)), { to: 'ruler', t: 50 });
  assert.equal(G.anchorTarget(ruler, recs, { x: 9999, y: 9999 }), null);
});

test('a strip dropped near a lane lands on the ruler; elsewhere it is free', () => {
  const p = G.rulerPoint(ruler, 15, G.laneOffset(2) + 5);
  assert.deepEqual(G.stripDrop(ruler, p, 0), { at: 15, lane: 2 });
  const far = G.stripDrop(ruler, { x: 100, y: 900 }, 0);
  assert.equal(far.at, null);
});

test('angles snap to 15° unless free, and fold into one turn', () => {
  assert.equal(G.snapAngle(37), 30);
  assert.equal(G.snapAngle(37.26, 15, true), 37.3);
  assert.equal(G.snapAngle(359), 0);
  assert.equal(G.snapAngle(-172), -165);
  assert.equal(G.snapAngle(-176), -180);
  assert.ok(G.tickStep(20) >= 2);
});

test('a thread leaves a box from the edge facing what it hangs on', () => {
  const pos = { x: 0, y: 100, angle: 0 };
  const under = G.pinEnd(pos, 200, 300, { x: 50, y: 40 });
  assert.ok(under.top && near(under.x, 100) && near(under.y, 100));
  const over = G.pinEnd(pos, 200, 300, { x: 50, y: 520 });
  assert.ok(!over.top && near(over.y, 400));
  const turned = G.pinEnd({ ...pos, angle: 180 }, 200, 300, { x: 0, y: 160 });
  assert.ok(turned.top && near(turned.x, -100) && near(turned.y, 100));
});
