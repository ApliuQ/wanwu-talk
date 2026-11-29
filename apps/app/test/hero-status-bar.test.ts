import assert from 'node:assert/strict';
import test from 'node:test';
import { heroCoversStatusBar } from '../src/hero-status-bar';

test('状态栏在头图底边滚过顶部时离开媒体，滚回后恢复', () => {
  const offsets = [-20, 179, 180, 240, 90];
  assert.deepEqual(offsets.map((offset) => heroCoversStatusBar(offset, 180)), [true, true, false, false, true]);
});
