import { test, assert } from 'folio/testing';
import { liteUrl, originOf, courier, LITE_URL, READY, SONG } from '../handoff.js';

test('opens Lite with ?from=flowstate, on its own site unless another web address is saved', () => {
  assert.equal(liteUrl(''), `${LITE_URL}?from=flowstate`);
  assert.equal(liteUrl('http://localhost:8765/app/web/'), 'http://localhost:8765/app/web/?from=flowstate');
  assert.equal(liteUrl('javascript:alert(1)'), `${LITE_URL}?from=flowstate`);
  assert.equal(liteUrl('not a url'), `${LITE_URL}?from=flowstate`);
  assert.equal(originOf(liteUrl('')), 'https://eleadlau-commits.github.io');
});

function fakeLite() {
  const got = [];
  return { got, postMessage: (m, origin) => got.push({ m, origin }) };
}

test('sends the song once Lite is ready and the song is packed, in either order', () => {
  const o = 'https://eleadlau-commits.github.io';
  for (const songFirst of [true, false]) {
    const win = fakeLite();
    let done = 0;
    const c = courier(win, o, () => done++);
    const ready = () => c.message({ source: win, origin: o, data: { type: READY } });
    if (songFirst) { c.song({ text: 'T', name: 'a.briktion' }); ready(); } else { ready(); c.song({ text: 'T', name: 'a.briktion' }); }
    ready();
    assert.deepEqual(win.got, [{ m: { type: SONG, text: 'T', name: 'a.briktion' }, origin: o }]);
    assert.equal(done, 1);
  }
});

test('ignores ready from another window or site', () => {
  const o = 'https://eleadlau-commits.github.io';
  const win = fakeLite();
  const c = courier(win, o);
  c.song({ text: 'T', name: 'a' });
  c.message({ source: {}, origin: o, data: { type: READY } });
  c.message({ source: win, origin: 'https://evil.example', data: { type: READY } });
  c.message({ source: win, origin: o, data: { type: 'other' } });
  assert.equal(win.got.length, 0);
  assert.equal(c.sent, false);
});
