import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { APP_NAME } from '@radar/shared';

describe('api foundation', () => {
  it('shares app name constant', () => {
    assert.equal(APP_NAME, 'Radar do Combustível');
  });
});
