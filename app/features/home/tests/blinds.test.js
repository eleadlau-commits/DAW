import { test, assert } from 'folio/testing';
import { logShare, nearest, within, spring, ease, restFor, slatAngle, parting, gapFor, slideOut, shareOf, posOf } from '../blinds.js';

test('length on a log scale', () => {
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
  assert.ok(slideOut(1, 400) > 0 && slideOut(1, 400) < 400 * 0.3);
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
  assert.equal(slatAngle({ pulled: 1 }), 32);
  assert.equal(parting(3, 3, 1, 100), 0);
  assert.ok(parting(4, 3, 1, 100) > 0 && parting(2, 3, 1, 100) < 0);
  assert.ok(gapFor(1, 400) < gapFor(0, 400));
});
