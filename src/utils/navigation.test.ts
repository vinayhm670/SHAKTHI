import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateDistanceMeters,
  formatDistance,
  calculateBearingDegrees,
  bearingToCardinal,
  estimateTravelMinutes,
  buildGoogleMapsDirectionsUrl,
  extractTrackingToken
} from './navigation';

test('calculateDistanceMeters computes accurate distance between coordinates', () => {
  const bangalore = { lat: 12.9716, lng: 77.5946 };
  const nearby = { lat: 12.9806, lng: 77.5946 }; // ~1 km north
  const dist = calculateDistanceMeters(bangalore, nearby);
  assert.ok(dist >= 950 && dist <= 1050, `Expected ~1000m, got ${dist}`);
  assert.equal(calculateDistanceMeters(bangalore, bangalore), 0);
});

test('formatDistance formats meters and kilometers cleanly', () => {
  assert.equal(formatDistance(0), '0 m');
  assert.equal(formatDistance(450), '450 m');
  assert.equal(formatDistance(1500), '1.5 km');
});

test('calculateBearingDegrees and bearingToCardinal return accurate direction', () => {
  const origin = { lat: 12.9716, lng: 77.5946 };
  const north = { lat: 12.9916, lng: 77.5946 };
  const east = { lat: 12.9716, lng: 77.6146 };

  const northDeg = calculateBearingDegrees(origin, north);
  const eastDeg = calculateBearingDegrees(origin, east);

  assert.equal(bearingToCardinal(northDeg), 'N');
  assert.equal(bearingToCardinal(eastDeg), 'E');
  assert.equal(bearingToCardinal(359), 'N');
});

test('estimateTravelMinutes enforces minimum 1 minute and scales by mode', () => {
  assert.equal(estimateTravelMinutes(50, 'driving'), 1);
  assert.equal(estimateTravelMinutes(2500, 'driving'), 5);
  assert.equal(estimateTravelMinutes(800, 'walking'), 10);
});

test('buildGoogleMapsDirectionsUrl builds valid Google Maps direction link', () => {
  const url = buildGoogleMapsDirectionsUrl(
    { lat: 12.9716, lng: 77.5946 },
    { lat: 12.9616, lng: 77.5846 },
    'walking'
  );
  assert.ok(url.includes('https://www.google.com/maps/dir/'));
  assert.ok(url.includes('destination=12.9716%2C77.5946'));
  assert.ok(url.includes('origin=12.9616%2C77.5846'));
  assert.ok(url.includes('travelmode=walking'));
});

test('extractTrackingToken parses token from full URLs and paths', () => {
  assert.equal(extractTrackingToken('https://example.com/track/abc123xyz'), 'abc123xyz');
  assert.equal(extractTrackingToken('/track/tok_99?foo=1'), 'tok_99');
  assert.equal(extractTrackingToken('/settings'), null);
});
