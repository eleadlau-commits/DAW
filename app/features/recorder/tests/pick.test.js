import { test, assert } from 'folio/testing';
import { pickType, clock } from '../pick.js';

test('prefers opus, falls back to mp4, then the browser default', () => {
  assert.equal(pickType((t) => t.startsWith('audio/webm')), 'audio/webm;codecs=opus');
  assert.equal(pickType((t) => t === 'audio/mp4'), 'audio/mp4');
  assert.equal(pickType(() => false), '');
  assert.equal(pickType(() => { throw new Error('no'); }), '');
});

test('the clock reads minutes and seconds', () => {
  assert.equal(clock(0), '0:00');
  assert.equal(clock(65_400), '1:05');
});
