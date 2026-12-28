import { useState, useEffect, useCallback, useRef } from 'react';
import { GeoPoint } from '../utils/sms';

export type GpsStatus = 'acquiring' | 'live' | 'unavailable';

interface EarlyLocationState {
  location: GeoPoint | null;
  gpsStatus: GpsStatus;
  refreshLocation: () => void;
}

/**
 * Starts acquiring GPS location immediately on mount (cached quick fix + high-accuracy watch)
 * so the emergency sms: link is ready as fast as possible when SOS is tapped.
 * Never fabricates fallback coordinates.
 */
export function useEarlyLocation(): EarlyLocationState {
  const [location, setLocation] = useState<GeoPoint | null>(null);
  const [gpsStatus, setGpsStatus] = useState<GpsStatus>('acquiring');
  const mountedRef = useRef(true);

  const handleSuccess = useCallback((position: GeolocationPosition) => {
    if (!mountedRef.current) return;
    setLocation({
      lat: position.coords.latitude,
      lng: position.coords.longitude,
      accuracy: position.coords.accuracy
    });
    setGpsStatus('live');
  }, []);

  const handleError = useCallback((error: GeolocationPositionError) => {
    if (!mountedRef.current) return;
    console.warn('Geolocation unavailable or denied:', error.message);
    setLocation((prev) => prev);
    setGpsStatus((prev) => (prev === 'live' ? 'live' : 'unavailable'));
  }, []);

  const refreshLocation = useCallback(() => {
    if (!('geolocation' in navigator)) {
      setGpsStatus('unavailable');
      return;
    }
    navigator.geolocation.getCurrentPosition(handleSuccess, handleError, {
      enableHighAccuracy: true,
      maximumAge: 10000,
      timeout: 10000
    });
  }, [handleSuccess, handleError]);

  useEffect(() => {
    mountedRef.current = true;
    if (!('geolocation' in navigator)) {
      setGpsStatus('unavailable');
      return;
    }

    // Immediate quick lookup (accepts recent cached fix so SOS link is ready immediately)
    navigator.geolocation.getCurrentPosition(handleSuccess, handleError, {
      enableHighAccuracy: false,
      maximumAge: 60000,
      timeout: 8000
    });

    // High-accuracy continuous tracking to refine coordinates
    const watchId = navigator.geolocation.watchPosition(handleSuccess, handleError, {
      enableHighAccuracy: true,
      maximumAge: 10000,
      timeout: 15000
    });

    return () => {
      mountedRef.current = false;
      navigator.geolocation.clearWatch(watchId);
    };
  }, [handleSuccess, handleError]);

  return { location, gpsStatus, refreshLocation };
}
