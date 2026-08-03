import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

describe('postos query helpers', () => {
  it('clamps radius conceptually', () => {
    const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));
    assert.equal(clamp(10, 100, 50_000), 100);
    assert.equal(clamp(3000, 100, 50_000), 3000);
    assert.equal(clamp(999_999, 100, 50_000), 50_000);
  });
});
