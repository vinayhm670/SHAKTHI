import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_SOS_PHONE,
  MESSAGING_APP_INSTRUCTION,
  buildSosMessage,
  buildSosSmsHref,
  hasValidCoords
} from './sms';

test('hasValidCoords accepts finite coordinates in valid bounds', () => {
  assert.equal(hasValidCoords({ lat: 14.4517687, lng: 75.9161098 }), true);
  assert.equal(hasValidCoords({ lat: -33.8688, lng: 151.2093 }), true);
  assert.equal(hasValidCoords(null), false);
  assert.equal(hasValidCoords(undefined), false);
  assert.equal(hasValidCoords({ lat: Number.NaN, lng: 75.9 }), false);
  assert.equal(hasValidCoords({ lat: 95, lng: 75.9 }), false);
  assert.equal(hasValidCoords({ lat: 14, lng: 200 }), false);
});

test('buildSosMessage formats Google Maps link when GPS coordinates are available', () => {
  const msg = buildSosMessage({ lat: 14.4517687, lng: 75.9161098 });
  assert.equal(
    msg,
    'SOS! I need help. My location: https://maps.google.com/?q=14.4517687,75.9161098'
  );
});

test('buildSosMessage explicitly states location is unavailable when GPS is missing', () => {
  assert.equal(buildSosMessage(null), 'SOS! I need help. My location is unavailable.');
  assert.equal(buildSosMessage(undefined), 'SOS! I need help. My location is unavailable.');
  assert.equal(
    buildSosMessage({ lat: Number.NaN, lng: 0 }),
    'SOS! I need help. My location is unavailable.'
  );
});

test('buildSosSmsHref uses exact sms:+917022873295?body=ENCODED_MESSAGE format', () => {
  const loc = { lat: 12.9716, lng: 77.5946 };
  const expectedMsg = 'SOS! I need help. My location: https://maps.google.com/?q=12.9716,77.5946';
  assert.equal(
    buildSosSmsHref(loc),
    `sms:${DEFAULT_SOS_PHONE}?body=${encodeURIComponent(expectedMsg)}`
  );
  assert.ok(buildSosSmsHref(loc).startsWith('sms:+917022873295?body='));
});

test('buildSosSmsHref encodes unavailable location message properly', () => {
  const expectedMsg = 'SOS! I need help. My location is unavailable.';
  assert.equal(
    buildSosSmsHref(null),
    `sms:+917022873295?body=${encodeURIComponent(expectedMsg)}`
  );
});

test('MESSAGING_APP_INSTRUCTION matches required prompt text', () => {
  assert.equal(MESSAGING_APP_INSTRUCTION, 'Press Send in your messaging app');
});
