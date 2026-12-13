import { test, assert } from 'folio/testing';
import { lineLength, LINE_TOP, logShare, nearest, within, spring, ease, restFor, slatAngle, parting, gapFor, slideOut, shareOf, posOf, arc, pullPath, depthOf, filterOf, FOG_MOST } from '../blinds.js';

test('length on a log scale', () => {
  // The play-line: starts 20% down, never runs off the pane, longer for longer songs.
  assert.equal(LINE_TOP, 0.2);
  assert.ok(lineLength(0) > 0 && lineLength(5) === lineLength(10));
  assert.ok(lineLength(60) < lineLength(180) && lineLength(180) < lineLength(360));
  assert.ok(LINE_TOP + lineLength(36000) <= 0.95);
  assert.equal(logShare(0), 0);
  assert.equal(logShare(600), 1);
  assert.equal(logShare(6000), 1);
  assert.ok(logShare(30) > 0.5);
  assert.ok(logShare(30) < logShare(180));
});

test('the nearest pane and the give at the ends', () => {
  assert.equal(nearest(1.4, 5), 1);
  assert.equal(nearest(9, 5), 4);
  assert.equal(nearest(-2, 5), 0);
  assert.equal(within(2, 5), 2);
  assert.ok(within(-3, 5, 0.6) >= -0.6);
  assert.ok(within(7, 5, 0.6) <= 4.6);
});

test('a spring settles on its target without running away', () => {
  let s = { x: 0, v: 0 };
  for (let i = 0; i < 240; i++) s = spring(s.x, s.v, 3, 1 / 60);
  assert.ok(Math.abs(s.x - 3) < 0.01, `x ${s.x}`);
  let peak = 0; s = { x: 0, v: 0 };
  for (let i = 0; i < 240; i++) { s = spring(s.x, s.v, 1, 1 / 60); peak = Math.max(peak, s.x); }
  assert.ok(peak < 1.02, 'barely overshoots');
  assert.ok(Math.abs(ease(0, 1, 10, 1) - 1) < 0.001);
});

test('a hovered pane slides out a little, and the scroll bar maps both ways', () => {
  assert.equal(slideOut(0, 400), 0);
  assert.ok(slideOut(1, 400) < 0 && slideOut(1, 400) > -400 * 0.3);
  // The arc: the middle is nearest, the sides bend away, evenly both ways, and it never turns back.
  assert.deepEqual(arc(0, 1000), { x: 0, z: -0 });
  assert.ok(arc(300, 1000).z < 0 && Math.abs(arc(300, 1000).z - arc(-300, 1000).z) < 1e-9);
  assert.ok(arc(3000, 1000).x > arc(1500, 1000).x && arc(1500, 1000).x > arc(1000, 1000).x);
  // The pull: slides out first, then turns and settles with nothing left along its face.
  assert.ok(pullPath(0.3).along < 0 && pullPath(0.3).turn < 0.2);
  assert.equal(pullPath(0).along, -0);
  assert.equal(pullPath(1).turn, 1);
  assert.ok(Math.abs(pullPath(1).along) < 1e-9 && pullPath(1).move === 1);
  assert.equal(shareOf(0, 5), 0);
  assert.equal(shareOf(4, 5), 1);
  assert.equal(shareOf(9, 5), 1);
  assert.equal(shareOf(2, 1), 0);
  assert.equal(posOf(shareOf(3, 7), 7), 3);
  assert.equal(posOf(-1, 7), 0);
});

test('a thrown row rests on a pane ahead of where it was let go', () => {
  assert.equal(restFor(2.2, 0, 10), 2);
  assert.equal(restFor(2.2, 8, 10), 4);
  assert.equal(restFor(8.5, 30, 10), 9);
});

test('slat angles: at rest, swinging, pulled out', () => {
  assert.equal(slatAngle(), 58);
  assert.ok(slatAngle({ swing: 1 }) < 58);
  assert.equal(slatAngle({ pulled: 1 }), 20);
  assert.equal(parting(3, 3, 1, 100), 0);
  assert.ok(parting(4, 3, 1, 100) > 0 && parting(2, 3, 1, 100) < 0);
  assert.ok(gapFor(1, 400) < gapFor(0, 400));
});

test('depth of field: the front stays sharp, the back softens, cheaply', () => {
  // The front pane, its near neighbours' edge and a pulled pane are never blurred.
  assert.equal(filterOf(depthOf(0)), '');
  assert.equal(filterOf(depthOf(0.3)), '');
  assert.equal(filterOf(depthOf(4, 1)), '');
  // Further back is softer, in both directions, and capped.
  assert.ok(depthOf(1).blur > 0 && depthOf(1).blur < depthOf(2).blur && depthOf(2).blur <= depthOf(3).blur);
  assert.equal(depthOf(-2).blur, depthOf(2).blur);
  assert.equal(depthOf(50).blur, 2.25);
  assert.ok(depthOf(50).sat >= 0.6 && depthOf(50).sat < 1);
  // Quarter-pixel steps: few distinct values, so the style changes rarely as the row glides.
  const seen = new Set();
  for (let d = 0; d <= 6; d += 0.01) seen.add(filterOf(depthOf(d)));
  assert.ok(seen.size <= 12);
  assert.ok([...seen].every((f) => f === '' || /^blur\(\d+(\.\d+)?px\) saturate\(\d(\.\d+)?\)$/.test(f)));
});

test('fog: the back turns milky, nearly solid, the front and a pulled pane stay clear', () => {
  assert.equal(depthOf(0).fog, 0);
  assert.equal(depthOf(5, 1).fog, 0);
  assert.ok(depthOf(1).fog > 0 && depthOf(1).fog < depthOf(2).fog);
  assert.ok(depthOf(2).fog <= depthOf(3).fog && depthOf(3).fog <= FOG_MOST);
  assert.equal(depthOf(50).fog, FOG_MOST);
  assert.equal(depthOf(-2).fog, depthOf(2).fog);
});
