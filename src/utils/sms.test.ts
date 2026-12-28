import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeIndianPhone,
  buildSosMessage,
  buildMultiRecipientSmsHref,
  GROUP_MMS_NOTE,
  SAFE_WALK_NOTE
} from './sms';

test('normalizeIndianPhone accepts 10 digits and prefixes +91', () => {
  assert.equal(normalizeIndianPhone('7022873295'), '+917022873295');
  assert.equal(normalizeIndianPhone('9876543210'), '+919876543210');
  assert.equal(normalizeIndianPhone('+91 70228-73295'), '+917022873295');
  assert.equal(normalizeIndianPhone('917022873295'), '+917022873295');
  assert.equal(normalizeIndianPhone('123'), null);
});

test('buildSosMessage includes timestamp and coordinates', () => {
  const msg = buildSosMessage({ lat: 12.9716, lng: 77.5946 }, '2026-12-28T10:00:00Z');
  assert.ok(msg.startsWith('SOS! I need help. My location: https://maps.google.com/?q=12.9716,77.5946 (time:'));
});

test('buildSosMessage handles missing location', () => {
  const msg = buildSosMessage(null, '2026-12-28T10:00:00Z');
  assert.ok(msg.startsWith('SOS! I need help. My location: Location unavailable (time:'));
});

test('buildMultiRecipientSmsHref constructs multi-number URI', () => {
  const contacts = [
    { phone: '+919876543210', verified: true },
    { phone: '9876543211', verified: true }
  ];
  const href = buildMultiRecipientSmsHref(contacts, { lat: 12.9716, lng: 77.5946 }, '2026-12-28T10:00:00Z');
  assert.ok(href.includes('+919876543210'));
  assert.ok(href.includes('9876543211'));
  assert.ok(href.includes('body='));
});

test('constants match user rules', () => {
  assert.equal(GROUP_MMS_NOTE, 'Set your messaging app to send individual SMS, not group MMS.');
  assert.equal(SAFE_WALK_NOTE, 'SMS is not sent automatically. Keep the app open and press Send.');
});
