import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeIndianPhoneServer,
  hashPin,
  verifyPin,
  createSessionToken
} from './authUtils';

test('normalizeIndianPhoneServer normalizes valid Indian numbers', () => {
  assert.equal(normalizeIndianPhoneServer('9876543210'), '+919876543210');
  assert.equal(normalizeIndianPhoneServer('+91 98765-43210'), '+919876543210');
  assert.equal(normalizeIndianPhoneServer('0919876543210'), '+919876543210');
  assert.equal(normalizeIndianPhoneServer('12345'), null);
});

test('hashPin and verifyPin validate matching PINs securely', () => {
  const { hash, salt } = hashPin('4321');
  assert.equal(verifyPin('4321', hash, salt), true);
  assert.equal(verifyPin('9999', hash, salt), false);
  assert.equal(verifyPin('', hash, salt), false);
});

test('createSessionToken returns unique random hex tokens', () => {
  const t1 = createSessionToken();
  const t2 = createSessionToken();
  assert.equal(t1.length, 64);
  assert.notEqual(t1, t2);
});
