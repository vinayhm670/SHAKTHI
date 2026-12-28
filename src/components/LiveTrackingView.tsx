import React, { useState, useEffect, useCallback } from 'react';
import {
  ShieldAlert,
  MapPin,
  PhoneCall,
  Navigation,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Compass,
  Car,
  Footprints,
  RefreshCw,
  ExternalLink,
  Clock
} from 'lucide-react';
import { SafetyMap } from './SafetyMap';
import {
  Coordinates,
  calculateDistanceMeters,
  formatDistance,
  calculateBearingDegrees,
  bearingToCardinal,
  estimateTravelMinutes,
  buildGoogleMapsDirectionsUrl
} from '../utils/navigation';

interface LiveTrackingViewProps {
  token: string;
  onBack?: () => void;
}

interface TrackingResponse {
  userName: string;
  incident: {
    id: string;
    userName: string;
    timestamp: string;
    latitude: number;
    longitude: number;
    accuracy?: number;
    address?: string;
    status: string;
  } | null;
  safeWalk: {
    id: string;
    destination: string;
    latitude: number;
    longitude: number;
    expectedArrivalTime: string;
  } | null;
  timestamp: string;
}

export const LiveTrackingView: React.FC<LiveTrackingViewProps> = ({ token, onBack }) => {
  const [data, setData] = useState<TrackingResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  const [viewerCoords, setViewerCoords] = useState<Coordinates | null>(null);
  const [viewerGpsState, setViewerGpsState] = useState<'acquiring' | 'ready' | 'unavailable'>('acquiring');
  const [travelMode, setTravelMode] = useState<'driving' | 'walking'>('driving');
  const [routePoints, setRoutePoints] = useState<[number, number][] | undefined>(undefined);
  const [routeDistanceMeters, setRouteDistanceMeters] = useState<number | null>(null);
  const [routeDurationMinutes, setRouteDurationMinutes] = useState<number | null>(null);

  const fetchTrackingData = useCallback(() => {
    fetch(`/api/track/${token}`)
      .then((res) => {
        if (!res.ok) throw new Error('Not found');
        return res.json();
      })
      .then((d: TrackingResponse) => {
        setData(d);
        setError(false);
        setLoading(false);
      })
      .catch(() => {
        setError(true);
        setLoading(false);
      });
  }, [token]);

  // Poll backend every 5s for live SOS location updates
  useEffect(() => {
    fetchTrackingData();
    const interval = window.setInterval(fetchTrackingData, 5000);
    return () => clearInterval(interval);
  }, [fetchTrackingData]);

  // Acquire responder/viewer GPS coordinates for live directions
  const requestViewerLocation = useCallback(() => {
    if (!('geolocation' in navigator)) {
      setViewerGpsState('unavailable');
      return;
    }
    setViewerGpsState('acquiring');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setViewerCoords({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude
        });
        setViewerGpsState('ready');
      },
      () => {
        setViewerGpsState('unavailable');
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 15000 }
    );
  }, []);

  useEffect(() => {
    if (!('geolocation' in navigator)) {
      setViewerGpsState('unavailable');
      return;
    }
    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        setViewerCoords({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude
        });
        setViewerGpsState('ready');
      },
      () => {
        setViewerGpsState('unavailable');
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 10000 }
    );
    return () => navigator.geolocation.clearWatch(watchId);
  }, []);

  const rawLat = data?.incident?.latitude ?? data?.safeWalk?.latitude ?? null;
  const rawLng = data?.incident?.longitude ?? data?.safeWalk?.longitude ?? null;
  const hasRealTargetCoords =
    typeof rawLat === 'number' &&
    Number.isFinite(rawLat) &&
    typeof rawLng === 'number' &&
    Number.isFinite(rawLng);
  const targetLat = hasRealTargetCoords ? rawLat : 20.5937;
  const targetLng = hasRealTargetCoords ? rawLng : 78.9629;
  const targetAccuracy = data?.incident?.accuracy ?? 15;
  const lastUpdated = data?.incident?.timestamp ?? data?.timestamp ?? new Date().toISOString();

  // Fetch road route via OSRM when both viewer and real target coordinates are available
  useEffect(() => {
    if (!viewerCoords || !data || !hasRealTargetCoords) return;

    const controller = new AbortController();
    const profile = travelMode === 'walking' ? 'foot' : 'driving';
    const url = `https://router.project-osrm.org/route/v1/${profile}/${viewerCoords.lng},${viewerCoords.lat};${targetLng},${targetLat}?overview=full&geometries=geojson`;

    fetch(url, { signal: controller.signal })
      .then((res) => res.json())
      .then((json) => {
        if (json.routes && json.routes.length > 0) {
          const route = json.routes[0];
          const coords: [number, number][] = route.geometry.coordinates.map(
            ([lng, lat]: [number, number]) => [lat, lng]
          );
          setRoutePoints(coords);
          setRouteDistanceMeters(Math.round(route.distance));
          setRouteDurationMinutes(Math.max(1, Math.round(route.duration / 60)));
        }
      })
      .catch(() => {
        // Fallback to direct geodesic vector line in SafetyMap
        setRoutePoints(undefined);
        setRouteDistanceMeters(null);
        setRouteDurationMinutes(null);
      });

    return () => controller.abort();
  }, [viewerCoords?.lat, viewerCoords?.lng, targetLat, targetLng, travelMode, Boolean(data)]);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F5F9FF] flex items-center justify-center">
        <div className="text-center space-y-3">
          <div className="w-12 h-12 border-4 border-[#1769AA] border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-sm font-semibold text-[#123B63]">Loading Live Map & Directions...</p>
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="min-h-screen bg-[#F5F9FF] flex items-center justify-center p-4">
        <div className="bg-white rounded-3xl p-8 max-w-md w-full shadow-lg border border-[#DCE7F2] text-center space-y-4">
          <div className="w-16 h-16 bg-amber-100 text-amber-600 rounded-full flex items-center justify-center mx-auto">
            <MapPin className="w-8 h-8" />
          </div>
          <h2 className="text-xl font-bold text-[#123B63]">Link Expired or Inactive</h2>
          <p className="text-sm text-[#718096]">
            This live tracking session has either been resolved or is no longer active.
          </p>
          {onBack && (
            <button
              onClick={onBack}
              className="inline-flex items-center space-x-2 bg-[#1769AA] hover:bg-[#123B63] text-white px-5 py-2.5 rounded-xl text-sm font-bold transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back to Dashboard</span>
            </button>
          )}
        </div>
      </div>
    );
  }

  const targetCoords: Coordinates = { lat: targetLat, lng: targetLng };
  const directDistance = viewerCoords
    ? calculateDistanceMeters(viewerCoords, targetCoords)
    : null;
  const effectiveDistance = routeDistanceMeters ?? directDistance;
  const effectiveEta =
    routeDurationMinutes ??
    (effectiveDistance !== null ? estimateTravelMinutes(effectiveDistance, travelMode) : null);
  const bearingDeg = viewerCoords ? calculateBearingDegrees(viewerCoords, targetCoords) : null;
  const bearingCardinal = bearingDeg !== null ? bearingToCardinal(bearingDeg) : null;
  const googleMapsDirUrl = buildGoogleMapsDirectionsUrl(targetCoords, viewerCoords, travelMode);

  return (
    <div className="min-h-screen bg-[#F5F9FF] py-6 px-4 sm:px-6 lg:px-8">
      <div className="max-w-5xl mx-auto space-y-5">
        {/* Top Bar with Back Arrow */}
        {onBack && (
          <div>
            <button
              onClick={onBack}
              className="inline-flex items-center space-x-2 text-sm font-bold text-[#1769AA] hover:text-[#123B63] bg-white px-4 py-2 rounded-xl border border-[#DCE7F2] shadow-xs transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back to SOS Dashboard</span>
            </button>
          </div>
        )}

        {/* Emergency Header Card */}
        <div className="bg-white rounded-3xl p-6 shadow-[0_12px_32px_rgba(18,59,99,0.08)] border border-[#DCE7F2] flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
          <div className="flex items-center space-x-3.5">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-b from-[#ff5252] to-[#b71c1c] text-white flex items-center justify-center shadow-[0_6px_0_#7f1d1d,0_10px_20px_rgba(229,57,69,0.35)]">
              <ShieldAlert className="w-6 h-6 animate-pulse" />
            </div>
            <div>
              <div className="flex items-center space-x-2">
                <span className="text-xs bg-red-100 text-[#E53945] font-bold px-3 py-1 rounded-full uppercase">
                  Live Map & Directions
                </span>
                <span className="inline-flex items-center text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded-full border border-emerald-200">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 mr-1.5 animate-ping" />
                  Live Updating
                </span>
              </div>
              <h1 className="text-xl sm:text-2xl font-bold text-[#123B63] mt-1">
                {data.userName} Needs Assistance
              </h1>
            </div>
          </div>

          <a
            href="tel:112"
            className="bg-[#E53945] hover:bg-[#d32f2f] text-white px-5 py-3 rounded-xl font-bold flex items-center space-x-2 shadow-[0_4px_0_#991b1b,0_8px_16px_rgba(229,57,69,0.3)] active:translate-y-0.5 transition-all"
          >
            <PhoneCall className="w-5 h-5" />
            <span>CALL 112 NOW</span>
          </a>
        </div>

        {/* Direction HUD & Mode Switcher */}
        <div className="bg-white rounded-3xl p-5 shadow-md border border-[#DCE7F2] space-y-4">
          <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
            <div className="flex items-center space-x-3">
              <div className="w-11 h-11 rounded-2xl bg-[#EAF4FF] text-[#1769AA] flex items-center justify-center border border-[#1769AA]/20">
                {bearingDeg !== null ? (
                  <ArrowUp
                    className="w-6 h-6 transition-transform duration-500"
                    style={{ transform: `rotate(${bearingDeg}deg)` }}
                  />
                ) : (
                  <Compass className="w-6 h-6" />
                )}
              </div>
              <div>
                <p className="text-xs font-bold text-[#718096] uppercase tracking-wider">
                  Direction to {data.userName}
                </p>
                {viewerCoords && effectiveDistance !== null ? (
                  <p className="text-base sm:text-lg font-extrabold text-[#123B63]">
                    {formatDistance(effectiveDistance)} away • Head {bearingCardinal} ({bearingDeg}°)
                    {effectiveEta !== null && (
                      <span className="ml-2 text-sm font-semibold text-[#1769AA]">
                        (~{effectiveEta} min {travelMode})
                      </span>
                    )}
                  </p>
                ) : (
                  <p className="text-sm font-semibold text-[#123B63]">
                    {viewerGpsState === 'acquiring'
                      ? 'Acquiring your location to plot live route...'
                      : 'Enable location access for in-map route, or launch Google Maps directions'}
                  </p>
                )}
              </div>
            </div>

            {/* Travel Mode & Turn-by-Turn Action */}
            <div className="flex flex-wrap lg:flex-nowrap items-center gap-2 w-full md:w-auto shrink-0">
              <div className="inline-flex bg-[#F5F9FF] p-1 rounded-xl border border-[#DCE7F2]">
                <button
                  type="button"
                  onClick={() => setTravelMode('driving')}
                  className={`inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                    travelMode === 'driving'
                      ? 'bg-[#1769AA] text-white shadow-xs'
                      : 'text-[#123B63] hover:bg-[#EAF4FF]'
                  }`}
                >
                  <Car className="w-3.5 h-3.5" />
                  <span>Drive</span>
                </button>
                <button
                  type="button"
                  onClick={() => setTravelMode('walking')}
                  className={`inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                    travelMode === 'walking'
                      ? 'bg-[#1769AA] text-white shadow-xs'
                      : 'text-[#123B63] hover:bg-[#EAF4FF]'
                  }`}
                >
                  <Footprints className="w-3.5 h-3.5" />
                  <span>Walk</span>
                </button>
              </div>

              {viewerGpsState === 'unavailable' && (
                <button
                  type="button"
                  onClick={requestViewerLocation}
                  className="inline-flex items-center space-x-1.5 px-3 py-2 rounded-xl text-xs font-bold bg-[#EAF4FF] text-[#1769AA] hover:bg-[#dcebff] transition-colors"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Use My Location</span>
                </button>
              )}

              <a
                href={googleMapsDirUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center space-x-2 bg-gradient-to-b from-[#1e88e5] to-[#1769AA] hover:from-[#1769AA] hover:to-[#123B63] text-white px-4 py-2 rounded-xl text-xs font-bold shadow-[0_3px_0_#0d47a1] active:translate-y-0.5 transition-all"
              >
                <Navigation className="w-3.5 h-3.5" />
                <span>Start Directions</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </a>
            </div>
          </div>

          {/* Interactive Leaflet Live Map */}
          <div className="w-full h-96 rounded-2xl overflow-hidden border border-[#DCE7F2]">
            <SafetyMap
              latitude={targetLat}
              longitude={targetLng}
              accuracy={targetAccuracy}
              viewerCoords={viewerCoords}
              routePoints={routePoints}
              isEmergency={true}
              personName={data.userName}
            />
          </div>

          {/* Coordinates & Legend Footer */}
          <div className="bg-[#F5F9FF] p-4 rounded-xl border border-[#DCE7F2] flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 text-xs text-[#718096]">
            <div className="flex flex-wrap items-center gap-4">
              <span className="inline-flex items-center font-semibold text-[#123B63]">
                <span className="w-2.5 h-2.5 rounded-full bg-[#E53945] mr-1.5" />
                SOS Location: {targetLat.toFixed(5)}, {targetLng.toFixed(5)}
              </span>
              {viewerCoords && (
                <span className="inline-flex items-center font-semibold text-[#1769AA]">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#1769AA] mr-1.5" />
                  Your Location: {viewerCoords.lat.toFixed(5)}, {viewerCoords.lng.toFixed(5)}
                </span>
              )}
              <span className="inline-flex items-center">
                <Clock className="w-3.5 h-3.5 mr-1" />
                Updated {new Date(lastUpdated).toLocaleTimeString()}
              </span>
            </div>

            <a
              href={`https://maps.google.com/?q=${targetLat},${targetLng}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center space-x-1 text-[#1769AA] font-bold hover:underline shrink-0"
            >
              <span>Pin in Google Maps</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
        </div>
      </div>
    </div>
  );
};
