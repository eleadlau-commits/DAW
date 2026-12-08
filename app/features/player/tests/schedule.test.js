import { test, assert } from 'folio/testing';
import { schedule, peaks } from '../schedule.js';

test('clips ahead start later, clips under the playhead start part-way, past clips are skipped', () => {
  const s = schedule([{ id: 'a', at: 0, duration: 10 }, { id: 'b', at: 12, duration: 5 }, { id: 'c', at: 2, duration: 1 }], 4);
  assert.deepEqual(s.starts, [{ id: 'a', delay: 0, offset: 4, duration: 6 }, { id: 'b', delay: 8, offset: 0, duration: 5 }]);
  assert.equal(s.end, 17);
});

test('peaks are normalised to the loudest point', () => {
  const p = peaks([new Float32Array([0, 0.5, 0, -0.25, 0, 0, 0, 0.1])], 2);
  assert.equal(p[0], 1);
  assert.ok(p[1] < 1);
});
