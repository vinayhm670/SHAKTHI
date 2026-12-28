export interface GeoPoint {
  lat: number;
  lng: number;
  accuracy?: number;
}

export const DEFAULT_SOS_PHONE = '+917022873295';
export const MESSAGING_APP_INSTRUCTION = 'Press Send in your messaging app';

export function hasValidCoords(location: GeoPoint | null | undefined): location is GeoPoint {
  return (
    location !== null &&
    location !== undefined &&
    Number.isFinite(location.lat) &&
    Number.isFinite(location.lng) &&
    location.lat >= -90 &&
    location.lat <= 90 &&
    location.lng >= -180 &&
    location.lng <= 180
  );
}

/**
 * Builds the emergency SMS text body using real GPS coordinates when available,
 * or explicitly notes that location is unavailable.
 */
export function buildSosMessage(location: GeoPoint | null | undefined): string {
  if (hasValidCoords(location)) {
    return `SOS! I need help. My location: https://maps.google.com/?q=${location.lat},${location.lng}`;
  }
  return 'SOS! I need help. My location is unavailable.';
}

/**
 * Builds the native messaging app sms: URI in the exact format:
 * sms:+917022873295?body=ENCODED_MESSAGE
 */
export function buildSosSmsHref(
  location: GeoPoint | null | undefined,
  phone: string = DEFAULT_SOS_PHONE
): string {
  const message = buildSosMessage(location);
  return `sms:${phone}?body=${encodeURIComponent(message)}`;
}
