import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { computeScore, SCORE_FORMULA_VERSION } from './score.js';

describe('computeScore anp-vc-open-v1', () => {
  it('matches published ANP formula on 0-5 scale', () => {
    assert.deepEqual(computeScore(0, 0, 0, 0), { score: 5, penalty: 0 });
    assert.deepEqual(computeScore(1, 0, 0, 0), { score: 3, penalty: 2 });
    assert.deepEqual(computeScore(0, 1, 0, 0), { score: 4, penalty: 1 });
    assert.deepEqual(computeScore(0, 0, 1, 0), { score: 4, penalty: 1 });
    assert.deepEqual(computeScore(0, 0, 0, 1), { score: 4.5, penalty: 0.5 });
    assert.deepEqual(computeScore(1, 1, 1, 1), { score: 0.5, penalty: 4.5 });
    assert.deepEqual(computeScore(3, 0, 0, 0), { score: 0, penalty: 6 });
  });

  it('exposes formula version', () => {
    assert.equal(SCORE_FORMULA_VERSION, 'anp-vc-open-v1');
  });
});
