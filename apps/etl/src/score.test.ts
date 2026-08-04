import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { computeScore, SCORE_FORMULA_VERSION } from './score.js';

describe('computeScore', () => {
  it('maps infractions to 0-5 with weights', () => {
    assert.deepEqual(computeScore(0, 0), { score: 5, penalty: 0 });
    assert.deepEqual(computeScore(1, 0), { score: 4, penalty: 2 });
    assert.deepEqual(computeScore(0, 2), { score: 4, penalty: 2 });
    assert.deepEqual(computeScore(1, 1), { score: 3.5, penalty: 3 });
    assert.deepEqual(computeScore(5, 0), { score: 0, penalty: 10 });
    assert.deepEqual(computeScore(10, 10), { score: 0, penalty: 30 });
  });

  it('exposes formula version', () => {
    assert.match(SCORE_FORMULA_VERSION, /anp-like/);
  });
});
