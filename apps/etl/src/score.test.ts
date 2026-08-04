import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

describe('score mapping', () => {
  it('maps penalty to 0-5', () => {
    const compute = (i2: number, i25: number) => {
      const penalty = i2 * 2 + i25 * 1;
      return Math.max(0, Math.min(5, Math.round((5 - penalty * 0.5) * 10) / 10));
    };
    assert.equal(compute(0, 0), 5);
    assert.equal(compute(1, 0), 4);
    assert.equal(compute(0, 2), 4);
    assert.equal(compute(5, 0), 0);
  });
});
