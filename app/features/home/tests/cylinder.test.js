import { test, assert } from 'folio/testing';
import { arc, logShare, front, clarity, within } from '../cylinder.js';

test('a few panes stand on an arc, many make a ring', () => {
  assert.equal(arc(3).step, 30);
  assert.equal(arc(24).step, 15);
  assert.ok(arc(24).radius > arc(3).radius);
});

test('length on a log scale', () => {
  assert.equal(logShare(0), 0);
  assert.equal(logShare(600), 1);
  assert.equal(logShare(6000), 1);
  assert.ok(logShare(30) > 0.5);
  assert.ok(logShare(30) < logShare(180));
});

test('the front pane, clarity and limits', () => {
  assert.equal(front(1.4, 5), 1);
  assert.equal(front(9, 5), 4);
  assert.equal(front(-2, 5), 0);
  assert.equal(clarity(0), 1);
  assert.ok(clarity(2) < clarity(1));
  assert.equal(within(2, 5), 2);
  assert.ok(within(-3, 5, 0.6) >= -0.6);
  assert.ok(within(7, 5, 0.6) <= 4.6);
});
