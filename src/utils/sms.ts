export interface GeoPoint {
  lat: number;
  lng: number;
  accuracy?: number;
  timestamp?: number | string | Date;
}

export const MESSAGING_APP_INSTRUCTION = 'Press Send in your messaging app';
export const GROUP_MMS_NOTE = 'Set your messaging app to send individual SMS, not group MMS.';
export const SAFE_WALK_NOTE = 'SMS is not sent automatically. Keep the app open and press Send.';

export function isIosDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  return (
    /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (/Macintosh/.test(navigator.userAgent) && 'ontouchend' in document)
  );
}

/**
 * Validates and normalizes an Indian phone number.
 * Accepts 10 digits (e.g. 7022873295) or 12 digits starting with 91 (e.g. 917022873295 or +917022873295).
 * Returns normalized '+91XXXXXXXXXX' or null if invalid.
 */
export function normalizeIndianPhone(input: string): string | null {
  if (!input) return null;
  const digits = input.replace(/\D/g, '');
  if (digits.length === 10) {
    return `+91${digits}`;
  }
  if (digits.length === 12 && digits.startsWith('91')) {
    return `+${digits}`;
  }
  if (digits.length === 13 && digits.startsWith('091')) {
    return `+91${digits.slice(3)}`;
  }
  return null;
}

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
 * Builds the emergency MESSAGE text:
 * "SOS! I need help. My location: https://maps.google.com/?q=LAT,LNG (time: TIME)"
 * or "Location unavailable".
 */
export function buildSosMessage(
  location: GeoPoint | null | undefined,
  timestamp?: number | string | Date | null
): string {
  const timeDate = timestamp ? new Date(timestamp) : location?.timestamp ? new Date(location.timestamp) : new Date();
  const timeStr = Number.isNaN(timeDate.getTime())
    ? new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
    : timeDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });

  if (hasValidCoords(location)) {
    return `SOS! I need help. My location: https://maps.google.com/?q=${location.lat},${location.lng} (time: ${timeStr})`;
  }
  return `SOS! I need help. My location: Location unavailable (time: ${timeStr})`;
}

/**
 * Builds the native messaging app sms URI addressed to ALL saved contacts.
 * Android: sms:NUM1,NUM2?body=MESSAGE
 * iPhone: sms:/open?addresses=NUM1,NUM2&body=MESSAGE
 */
export function buildMultiRecipientSmsHref(
  contacts: { phone: string; verified?: boolean }[],
  location: GeoPoint | null | undefined,
  timestamp?: number | string | Date | null
): string {
  const activeContacts = contacts.filter((c) => c.phone && (c.verified !== false));
  const phones = activeContacts.map((c) => c.phone.trim()).filter(Boolean);
  if (phones.length === 0) return '';

  const phoneStr = phones.join(',');
  const message = buildSosMessage(location, timestamp);
  const encodedBody = encodeURIComponent(message);

  if (isIosDevice()) {
    return `sms:/open?addresses=${encodeURIComponent(phoneStr)}&body=${encodedBody}`;
  } else {
    return `sms:${phoneStr}?body=${encodedBody}`;
  }
}

/**
 * Builds the welcome message text shown when adding a trusted contact.
 */
export function buildWelcomeMessage(name: string): string {
  return `Hi ${name}, I added you as my trusted contact in SHAKTI. You may receive an SOS SMS with my location.`;
}

/**
 * Builds SMS URI for a single contact (Welcome message on save / Send SMS again).
 */
export function buildWelcomeSmsHref(phone: string, name: string): string {
  const welcomeMsg = buildWelcomeMessage(name);
  const encodedBody = encodeURIComponent(welcomeMsg);
  if (isIosDevice()) {
    return `sms:/open?addresses=${encodeURIComponent(phone)}&body=${encodedBody}`;
  } else {
    return `sms:${phone}?body=${encodedBody}`;
  }
}

/**
 * Builds SMS URI for a single contact with emergency SOS message and live location.
 */
export function buildSingleSmsHref(
  phone: string,
  location: GeoPoint | null | undefined,
  timestamp?: number | string | Date | null
): string {
  const message = buildSosMessage(location, timestamp);
  const encodedBody = encodeURIComponent(message);
  if (isIosDevice()) {
    return `sms:/open?addresses=${encodeURIComponent(phone)}&body=${encodedBody}`;
  } else {
    return `sms:${phone}?body=${encodedBody}`;
  }
}
