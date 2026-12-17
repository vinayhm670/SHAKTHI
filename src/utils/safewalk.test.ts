import test from 'node:test';
import assert from 'node:assert/strict';
import { getNextWatchMode, getRemainingSeconds, formatCountdown } from './safewalk';

test('getNextWatchMode cycles through sos, safewalk, and status', () => {
  assert.equal(getNextWatchMode('sos'), 'safewalk');
  assert.equal(getNextWatchMode('safewalk'), 'status');
  assert.equal(getNextWatchMode('status'), 'sos');
});

test('getRemainingSeconds calculates non-negative countdown seconds', () => {
  const base = Date.parse('2026-12-17T10:00:00.000Z');
  assert.equal(getRemainingSeconds('2026-12-17T10:01:00.000Z', base), 60);
  assert.equal(getRemainingSeconds('2026-12-17T09:59:00.000Z', base), 0);
  assert.equal(getRemainingSeconds('invalid-date', base), 0);
});

test('formatCountdown formats MM:SS cleanly', () => {
  assert.equal(formatCountdown(60), '01:00');
  assert.equal(formatCountdown(5), '00:05');
  assert.equal(formatCountdown(0), '00:00');
  assert.equal(formatCountdown(-10), '00:00');
});
