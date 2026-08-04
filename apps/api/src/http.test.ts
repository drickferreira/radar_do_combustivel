import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { clamp, isLatLngValid, parseIds, parseNumber } from './http.js';

describe('http helpers', () => {
  it('clamps values', () => {
    assert.equal(clamp(10, 100, 50_000), 100);
    assert.equal(clamp(3000, 100, 50_000), 3000);
    assert.equal(clamp(999_999, 100, 50_000), 50_000);
  });

  it('parses numbers or throws 400', () => {
    assert.equal(parseNumber('1.5', 'lat'), 1.5);
    assert.throws(() => parseNumber('x', 'lat'), (err: Error & { statusCode?: number }) => {
      assert.equal(err.statusCode, 400);
      return true;
    });
  });

  it('parses ids from string and array', () => {
    assert.deepEqual(parseIds('1,2,2,3'), [1, 2, 3]);
    assert.deepEqual(parseIds([10, 20]), [10, 20]);
    assert.equal(parseIds(''), null);
    assert.equal(parseIds('a,b'), null);
  });

  it('validates lat/lng ranges', () => {
    assert.equal(isLatLngValid(-15.79, -47.88), true);
    assert.equal(isLatLngValid(-91, 0), false);
    assert.equal(isLatLngValid(0, 181), false);
  });
});
