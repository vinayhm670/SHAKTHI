import { useState, useEffect, useCallback, useRef } from 'react';
import { GeoPoint } from '../utils/sms';

export type GpsStatus = 'acquiring' | 'live' | 'unavailable';

interface EarlyLocationState {
  location: GeoPoint | null;
  gpsStatus: GpsStatus;
  gpsError: string | null;
  refreshLocation: () => void;
  getFreshLocation: (timeoutMs?: number) => Promise<GeoPoint | null>;
}

function isInsecureMobileOrigin(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    !window.isSecureContext &&
    window.location.hostname !== 'localhost' &&
    window.location.hostname !== '127.0.0.1'
  );
}

const INSECURE_ORIGIN_MSG =
  'Phone browsers block live GPS on http:// links. Use https:// (or enable chrome://flags/#unsafely-treat-insecure-origin-as-secure for this URL on Android Chrome).';

function getFriendlyGpsError(error: GeolocationPositionError): string {
  if (isInsecureMobileOrigin()) {
    return INSECURE_ORIGIN_MSG;
  }
  switch (error.code) {
    case 1:
      return 'Location permission denied. Allow Location access in your browser site settings.';
    case 2:
      return 'GPS position unavailable. Turn on Location/GPS on your device and retry.';
    case 3:
      return 'GPS request timed out. Move near a window/open sky and tap Retry GPS.';
    default:
      return error.message || 'Unable to acquire GPS location.';
  }
}

/**
 * Starts acquiring real live GPS location immediately on mount (cached quick fix + high-accuracy watch)
 * so Dashboard SOS, Smartwatch SOS, and Safe Walk SOS all share the exact same real coordinates.
 * Never fabricates fallback coordinates.
 */
export function useEarlyLocation(): EarlyLocationState {
  const [location, setLocation] = useState<GeoPoint | null>(null);
  const [gpsStatus, setGpsStatus] = useState<GpsStatus>('acquiring');
  const [gpsError, setGpsError] = useState<string | null>(null);
  const mountedRef = useRef(true);
  const latestLocationRef = useRef<GeoPoint | null>(null);
  const latestFixTimeRef = useRef<number>(0);

  const handleSuccess = useCallback((position: GeolocationPosition) => {
    const point: GeoPoint = {
      lat: position.coords.latitude,
      lng: position.coords.longitude,
      accuracy: position.coords.accuracy,
      timestamp: position.timestamp || Date.now()
    };
    latestLocationRef.current = point;
    latestFixTimeRef.current = Date.now();
    if (!mountedRef.current) return;
    setLocation(point);
    setGpsStatus('live');
    setGpsError(null);
  }, []);

  const handleError = useCallback((error: GeolocationPositionError) => {
    if (!mountedRef.current) return;
    console.warn('Geolocation unavailable or denied:', error.message);
    setGpsError(getFriendlyGpsError(error));
    setGpsStatus((prev) => (prev === 'live' ? 'live' : 'unavailable'));
  }, []);

  const refreshLocation = useCallback(() => {
    if (isInsecureMobileOrigin()) {
      setGpsStatus('unavailable');
      setGpsError(INSECURE_ORIGIN_MSG);
      return;
    }
    if (!('geolocation' in navigator)) {
      setGpsStatus('unavailable');
      setGpsError('This browser does not support GPS geolocation.');
      return;
    }
    setGpsStatus((prev) => (prev === 'live' ? 'live' : 'acquiring'));
    setGpsError(null);
    navigator.geolocation.getCurrentPosition(handleSuccess, handleError, {
      enableHighAccuracy: true,
      maximumAge: 5000,
      timeout: 10000
    });
  }, [handleSuccess, handleError]);

  /**
   * Attempts to return the freshest real live GPS fix before opening the SOS SMS link.
   * Waits up to timeoutMs if no recent (<15s) live fix is already available.
   * Never returns fake/hardcoded coordinates.
   */
  const getFreshLocation = useCallback(
    (timeoutMs = 5000): Promise<GeoPoint | null> => {
      const existing = latestLocationRef.current;
      const ageMs = Date.now() - latestFixTimeRef.current;
      if (existing && ageMs < 15000) {
        return Promise.resolve(existing);
      }
      if (isInsecureMobileOrigin()) {
        if (mountedRef.current) {
          setGpsStatus('unavailable');
          setGpsError(INSECURE_ORIGIN_MSG);
        }
        return Promise.resolve(existing);
      }
      if (!('geolocation' in navigator)) {
        if (mountedRef.current) {
          setGpsStatus('unavailable');
          setGpsError('This browser does not support GPS geolocation.');
        }
        return Promise.resolve(existing);
      }

      return new Promise((resolve) => {
        let settled = false;
        const finish = (point: GeoPoint | null) => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          resolve(point);
        };

        const timer = window.setTimeout(() => {
          finish(latestLocationRef.current);
        }, timeoutMs);

        navigator.geolocation.getCurrentPosition(
          (pos) => {
            handleSuccess(pos);
            finish({
              lat: pos.coords.latitude,
              lng: pos.coords.longitude,
              accuracy: pos.coords.accuracy,
              timestamp: pos.timestamp || Date.now()
            });
          },
          (err) => {
            // If high-accuracy GPS timed out or failed (common indoors), try fast real network/Wi-Fi location
            if (err.code !== 1) {
              navigator.geolocation.getCurrentPosition(
                (fallbackPos) => {
                  handleSuccess(fallbackPos);
                  finish({
                    lat: fallbackPos.coords.latitude,
                    lng: fallbackPos.coords.longitude,
                    accuracy: fallbackPos.coords.accuracy,
                    timestamp: fallbackPos.timestamp || Date.now()
                  });
                },
                (fallbackErr) => {
                  handleError(fallbackErr);
                  finish(latestLocationRef.current);
                },
                {
                  enableHighAccuracy: false,
                  maximumAge: 60000,
                  timeout: 4000
                }
              );
              return;
            }
            handleError(err);
            finish(latestLocationRef.current);
          },
          {
            enableHighAccuracy: true,
            maximumAge: 15000,
            timeout: Math.max(2000, timeoutMs - 1500)
          }
        );
      });
    },
    [handleSuccess, handleError]
  );

  useEffect(() => {
    mountedRef.current = true;
    if (isInsecureMobileOrigin()) {
      setGpsStatus('unavailable');
      setGpsError(INSECURE_ORIGIN_MSG);
      return;
    }
    if (!('geolocation' in navigator)) {
      setGpsStatus('unavailable');
      setGpsError('This browser does not support GPS geolocation.');
      return;
    }

    // Immediate quick lookup (accepts recent cached fix so SOS link is ready fast)
    navigator.geolocation.getCurrentPosition(handleSuccess, handleError, {
      enableHighAccuracy: false,
      maximumAge: 60000,
      timeout: 8000
    });

    // High-accuracy continuous tracking to refine coordinates
    const watchId = navigator.geolocation.watchPosition(handleSuccess, handleError, {
      enableHighAccuracy: true,
      maximumAge: 5000,
      timeout: 15000
    });

    return () => {
      mountedRef.current = false;
      navigator.geolocation.clearWatch(watchId);
    };
  }, [handleSuccess, handleError]);

  return { location, gpsStatus, gpsError, refreshLocation, getFreshLocation };
}
