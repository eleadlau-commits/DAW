import { test, assert } from 'folio/testing';
import { CHANGES } from '../changes.js';

const n = (v) => v.split('.').map(Number).reduce((a, x) => a * 1000 + x, 0);

// The newest entry should match "version" in app/app.json (CLAUDE.md, rule 7).
test('versions only go up, and each says something', () => {
  assert.ok(CHANGES.length > 0);
  for (let i = 1; i < CHANGES.length; i++) assert.ok(n(CHANGES[i - 1].v) > n(CHANGES[i].v), `${CHANGES[i - 1].v} after ${CHANGES[i].v}`);
  for (const c of CHANGES) assert.ok(c.notes.length > 0 && /^\d{4}-\d\d-\d\d$/.test(c.date));
});
