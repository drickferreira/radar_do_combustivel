import { recentSemesters } from './shpc.js';
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

describe('recentSemesters', () => {
  it('returns H2 then H1 when in second half', () => {
    const from = new Date(Date.UTC(2026, 7, 3)); // Aug
    assert.deepEqual(recentSemesters(3, from), ['2026-02', '2026-01', '2025-02']);
  });

  it('returns H1 then previous H2 when in first half', () => {
    const from = new Date(Date.UTC(2026, 2, 1)); // Mar
    assert.deepEqual(recentSemesters(2, from), ['2026-01', '2025-02']);
  });
});
