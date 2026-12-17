import React, { useEffect, useMemo } from 'react';
import { MapContainer, TileLayer, Marker, Popup, Circle, Polyline, useMap } from 'react-leaflet';
import L from 'leaflet';

import iconUrl from 'leaflet/dist/images/marker-icon.png';
import iconRetinaUrl from 'leaflet/dist/images/marker-icon-2x.png';
import shadowUrl from 'leaflet/dist/images/marker-shadow.png';

const DefaultIcon = L.icon({
  iconUrl,
  iconRetinaUrl,
  shadowUrl,
  iconSize: [25, 41],
  iconAnchor: [12, 41],
  popupAnchor: [1, -34],
  shadowSize: [41, 41]
});

L.Marker.prototype.options.icon = DefaultIcon;

interface SafetyMapProps {
  latitude: number;
  longitude: number;
  accuracy?: number;
  destinationName?: string;
  destinationCoords?: { lat: number; lng: number };
  viewerCoords?: { lat: number; lng: number } | null;
  routePoints?: [number, number][];
  isEmergency?: boolean;
  personName?: string;
}

const MapViewportController: React.FC<{
  lat: number;
  lng: number;
  viewerCoords?: { lat: number; lng: number } | null;
}> = ({ lat, lng, viewerCoords }) => {
  const map = useMap();

  useEffect(() => {
    if (viewerCoords) {
      const bounds = L.latLngBounds(
        [viewerCoords.lat, viewerCoords.lng],
        [lat, lng]
      );
      map.fitBounds(bounds, { padding: [48, 48], maxZoom: 16, animate: true });
    } else {
      map.setView([lat, lng], map.getZoom(), { animate: true });
    }
  }, [lat, lng, viewerCoords?.lat, viewerCoords?.lng, map]);

  return null;
};

export const SafetyMap: React.FC<SafetyMapProps> = ({
  latitude,
  longitude,
  accuracy = 20,
  destinationName,
  destinationCoords,
  viewerCoords,
  routePoints,
  isEmergency = false,
  personName
}) => {
  const sosBeaconIcon = useMemo(
    () =>
      L.divIcon({
        className: 'shakti-sos-beacon',
        html: `<div style="position:relative;width:28px;height:28px;display:flex;align-items:center;justify-content:center;">
          <span style="position:absolute;width:28px;height:28px;border-radius:9999px;background:rgba(229,57,69,0.35);"></span>
          <span style="width:16px;height:16px;border-radius:9999px;background:#E53945;border:3px solid #ffffff;box-shadow:0 2px 8px rgba(0,0,0,0.4);"></span>
        </div>`,
        iconSize: [28, 28],
        iconAnchor: [14, 14]
      }),
    []
  );

  const viewerIcon = useMemo(
    () =>
      L.divIcon({
        className: 'shakti-viewer-marker',
        html: `<div style="position:relative;width:24px;height:24px;display:flex;align-items:center;justify-content:center;">
          <span style="position:absolute;width:24px;height:24px;border-radius:9999px;background:rgba(23,105,170,0.28);"></span>
          <span style="width:14px;height:14px;border-radius:9999px;background:#1769AA;border:3px solid #ffffff;box-shadow:0 2px 6px rgba(0,0,0,0.35);"></span>
        </div>`,
        iconSize: [24, 24],
        iconAnchor: [12, 12]
      }),
    []
  );

  const polylinePositions: [number, number][] | null = useMemo(() => {
    if (routePoints && routePoints.length >= 2) {
      return routePoints;
    }
    if (viewerCoords) {
      return [
        [viewerCoords.lat, viewerCoords.lng],
        [latitude, longitude]
      ];
    }
    return null;
  }, [routePoints, viewerCoords, latitude, longitude]);

  return (
    <div className="w-full h-full rounded-xl overflow-hidden shadow-inner border border-[#DCE7F2] relative z-0">
      <MapContainer
        center={[latitude, longitude]}
        zoom={15}
        scrollWheelZoom={true}
        style={{ width: '100%', height: '100%' }}
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <MapViewportController lat={latitude} lng={longitude} viewerCoords={viewerCoords} />

        {/* Direction Route Line */}
        {polylinePositions && (
          <Polyline
            positions={polylinePositions}
            pathOptions={{
              color: '#1769AA',
              weight: 5,
              opacity: 0.9,
              dashArray: routePoints && routePoints.length > 2 ? undefined : '8, 8'
            }}
          />
        )}

        {/* Viewer / Responder Origin Marker */}
        {viewerCoords && (
          <Marker position={[viewerCoords.lat, viewerCoords.lng]} icon={viewerIcon}>
            <Popup>
              <div className="text-xs font-semibold text-[#123B63]">
                <p className="font-bold">Your Current Location</p>
                <p>Lat: {viewerCoords.lat.toFixed(4)}, Lng: {viewerCoords.lng.toFixed(4)}</p>
              </div>
            </Popup>
          </Marker>
        )}

        {/* Live Target / SOS Location Marker */}
        <Marker
          position={[latitude, longitude]}
          icon={isEmergency ? sosBeaconIcon : DefaultIcon}
        >
          <Popup>
            <div className="text-xs font-semibold text-[#123B63]">
              <p className="font-bold">
                {isEmergency ? `${personName || 'SOS'} Live Location` : 'Current GPS Location'}
              </p>
              <p>Lat: {latitude.toFixed(4)}, Lng: {longitude.toFixed(4)}</p>
              {accuracy && <p>Accuracy: ~{Math.round(accuracy)}m</p>}
            </div>
          </Popup>
        </Marker>

        {/* Accuracy Circle */}
        <Circle
          center={[latitude, longitude]}
          radius={accuracy}
          pathOptions={{
            color: isEmergency ? '#E53945' : '#1769AA',
            fillColor: isEmergency ? '#E53945' : '#1769AA',
            fillOpacity: 0.15,
            weight: 1
          }}
        />

        {/* Destination Marker if Safe Walk active */}
        {destinationCoords && (
          <Marker position={[destinationCoords.lat, destinationCoords.lng]}>
            <Popup>
              <div className="text-xs font-semibold text-[#123B63]">
                <p className="font-bold">Destination: {destinationName || 'Safe Walk Target'}</p>
              </div>
            </Popup>
          </Marker>
        )}
      </MapContainer>
    </div>
  );
};
