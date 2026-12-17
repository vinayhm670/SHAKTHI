export interface Coordinates {
  lat: number;
  lng: number;
}

const EARTH_RADIUS_METERS = 6371000;

function toRadians(deg: number): number {
  return (deg * Math.PI) / 180;
}

function toDegrees(rad: number): number {
  return (rad * 180) / Math.PI;
}

/**
 * Computes great-circle distance between two GPS points in meters.
 */
export function calculateDistanceMeters(from: Coordinates, to: Coordinates): number {
  const dLat = toRadians(to.lat - from.lat);
  const dLng = toRadians(to.lng - from.lng);
  const lat1 = toRadians(from.lat);
  const lat2 = toRadians(to.lat);

  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

  return Math.round(EARTH_RADIUS_METERS * c);
}

/**
 * Formats distance in meters into a concise human-readable label.
 */
export function formatDistance(meters: number): string {
  if (!Number.isFinite(meters) || meters < 0) return '0 m';
  if (meters < 1000) return `${Math.round(meters)} m`;
  return `${(meters / 1000).toFixed(1)} km`;
}

/**
 * Computes initial compass bearing (0-359 degrees) from origin to destination.
 */
export function calculateBearingDegrees(from: Coordinates, to: Coordinates): number {
  const lat1 = toRadians(from.lat);
  const lat2 = toRadians(to.lat);
  const dLng = toRadians(to.lng - from.lng);

  const y = Math.sin(dLng) * Math.cos(lat2);
  const x =
    Math.cos(lat1) * Math.sin(lat2) -
    Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLng);

  const brng = (toDegrees(Math.atan2(y, x)) + 360) % 360;
  return Math.round(brng);
}

/**
 * Converts a compass bearing in degrees to a cardinal direction label.
 */
export function bearingToCardinal(degrees: number): string {
  const normalized = ((degrees % 360) + 360) % 360;
  const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  return dirs[Math.round(normalized / 45) % 8];
}

/**
 * Estimates travel minutes based on straight-line/route distance and mode.
 */
export function estimateTravelMinutes(meters: number, mode: 'walking' | 'driving' = 'driving'): number {
  if (!Number.isFinite(meters) || meters <= 0) return 1;
  const speedMetersPerMin = mode === 'walking' ? 80 : 500; // ~4.8 km/h walk, ~30 km/h city drive
  return Math.max(1, Math.round(meters / speedMetersPerMin));
}

/**
 * Builds a Google Maps directions URL from optional origin to destination.
 */
export function buildGoogleMapsDirectionsUrl(
  destination: Coordinates,
  origin?: Coordinates | null,
  mode: 'walking' | 'driving' = 'driving'
): string {
  const params = new URLSearchParams({
    api: '1',
    destination: `${destination.lat},${destination.lng}`,
    travelmode: mode
  });
  if (origin) {
    params.set('origin', `${origin.lat},${origin.lng}`);
  }
  return `https://www.google.com/maps/dir/?${params.toString()}`;
}

/**
 * Extracts a tracking token from either a full URL or a relative path.
 */
export function extractTrackingToken(linkOrPath: string): string | null {
  try {
    const idx = linkOrPath.indexOf('/track/');
    if (idx === -1) return null;
    const token = linkOrPath.slice(idx + '/track/'.length).split(/[?#]/)[0].trim();
    return token.length > 0 ? token : null;
  } catch {
    return null;
  }
}
