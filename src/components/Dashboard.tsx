import React, { useState, useEffect, useRef } from 'react';
import {
  ShieldAlert,
  MapPin,
  CheckCircle,
  AlertTriangle,
  PhoneCall,
  ArrowRight,
  Navigation,
  MessageSquare,
  Plus,
  Copy
} from 'lucide-react';
import { Contact, EmergencyIncident, UserProfile } from '../types';
import { playEmergencyAlarm, stopEmergencyAlarm, playClickSound } from '../utils/audio';
import { SafetyMap } from './SafetyMap';
import { useEarlyLocation } from '../hooks/useEarlyLocation';
import { apiFetch } from '../utils/api';
import {
  MESSAGING_APP_INSTRUCTION,
  GROUP_MMS_NOTE,
  buildSosMessage,
  buildMultiRecipientSmsHref,
  buildSingleSmsHref,
  hasValidCoords
} from '../utils/sms';

interface DashboardProps {
  userProfile: UserProfile;
  contacts: Contact[];
  activeIncident: EmergencyIncident | null;
  setActiveIncident: (incident: EmergencyIncident | null) => void;
  onRefreshData: () => void;
  onOpenLiveMap: (token: string) => void;
  onNavigateTab?: (tab: 'home' | 'safewalk' | 'smartwatch' | 'settings') => void;
}

export const Dashboard: React.FC<DashboardProps> = ({
  userProfile,
  contacts,
  activeIncident,
  setActiveIncident,
  onRefreshData,
  onOpenLiveMap,
  onNavigateTab
}) => {
  const { location, gpsStatus, gpsError, refreshLocation, getFreshLocation } = useEarlyLocation();
  const [trackingLink, setTrackingLink] = useState<string>('');
  const [copied, setCopied] = useState(false);
  const [msgCopied, setMsgCopied] = useState(false);
  const [sosTriggered, setSosTriggered] = useState(false);
  const [loadingSos, setLoadingSos] = useState(false);
  const lastLocationPushRef = useRef<number>(0);
  const lastDeviceLocSyncRef = useRef<number>(0);

  // Sync this device's real live GPS to the signed-in user's account
  useEffect(() => {
    if (!location || gpsStatus !== 'live') return;
    const now = Date.now();
    if (now - lastDeviceLocSyncRef.current < 15000) return;
    lastDeviceLocSyncRef.current = now;

    apiFetch('/api/location', {
      method: 'POST',
      body: JSON.stringify({
        latitude: location.lat,
        longitude: location.lng,
        accuracy: location.accuracy
      })
    }).catch(() => {});
  }, [location, gpsStatus]);

  // Push live GPS updates to backend while SOS incident is active
  useEffect(() => {
    if (!activeIncident || !location || gpsStatus !== 'live') return;
    const now = Date.now();
    if (now - lastLocationPushRef.current < 4000) return;
    lastLocationPushRef.current = now;

    apiFetch(`/api/sos/${activeIncident.id}/location`, {
      method: 'POST',
      body: JSON.stringify({
        latitude: location.lat,
        longitude: location.lng,
        accuracy: location.accuracy
      })
    }).catch(() => {});
  }, [activeIncident?.id, location, gpsStatus]);

  // Instant SOS Trigger on touch/click: grabs fresh real live GPS (never fake coords) before opening SMS app
  const triggerRealSos = async () => {
    playClickSound();
    playEmergencyAlarm();
    setSosTriggered(true);
    setLoadingSos(true);

    const freshLocation = await getFreshLocation(5000);
    const incidentTime = new Date().toISOString();

    try {
      const res = await apiFetch('/api/sos', {
        method: 'POST',
        body: JSON.stringify({
          latitude: freshLocation?.lat ?? null,
          longitude: freshLocation?.lng ?? null,
          accuracy: freshLocation?.accuracy ?? null,
          source: 'Dashboard 3D SOS Button'
        })
      });
      const data = await res.json();
      if (data.success) {
        setActiveIncident(data.incident);
        setTrackingLink(data.trackingLink);
      }
    } catch (err) {
      console.error('Failed to record SOS incident:', err);
    } finally {
      setLoadingSos(false);
    }

    const href = buildMultiRecipientSmsHref(contacts, freshLocation, incidentTime);
    if (href) {
      window.location.href = href;
    }
  };

  const resolveIncident = async () => {
    playClickSound();
    stopEmergencyAlarm();
    const incidentId = activeIncident?.id;
    setSosTriggered(false);
    setActiveIncident(null);
    setTrackingLink('');
    if (!incidentId) return;
    try {
      await apiFetch(`/api/sos/${incidentId}/resolve`, { method: 'POST' });
      onRefreshData();
    } catch (err) {
      console.error('Error resolving incident:', err);
    }
  };

  const isEmergencyActive = Boolean(activeIncident) || sosTriggered;
  const effectiveLocation =
    location ??
    (activeIncident &&
    activeIncident.latitude !== null &&
    activeIncident.longitude !== null
      ? {
          lat: activeIncident.latitude,
          lng: activeIncident.longitude,
          accuracy: activeIncident.accuracy
        }
      : null);

  const smsHref = buildMultiRecipientSmsHref(contacts, effectiveLocation);
  const smsPreviewMessage = buildSosMessage(
    effectiveLocation,
    activeIncident?.timestamp ?? null
  );
  const locationReady = hasValidCoords(effectiveLocation);

  const verifiedContactsCount = contacts.length;
  const resolvedTrackingUrl = activeIncident
    ? trackingLink || `${window.location.origin}/track/${activeIncident.trackingToken}`
    : '';

  const mapLat = effectiveLocation?.lat ?? 20.5937;
  const mapLng = effectiveLocation?.lng ?? 78.9629;

  return (
    <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-4 sm:py-6 space-y-5 sm:space-y-6 pb-24 md:pb-12 transition-all duration-300">
      {/* DIRECTLY SEE 3D SOS ON TOP */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6 items-start">
        <div
          className={`lg:col-span-12 rounded-3xl p-5 sm:p-10 border flex flex-col items-center justify-center text-center relative overflow-hidden transition-all duration-500 ${
            isEmergencyActive
              ? 'bg-gradient-to-br from-red-600 via-[#E53945] to-red-900 text-white border-red-200/80 shakti-red-lighting'
              : 'bg-white border-[#DCE7F2] shadow-[0_14px_34px_rgba(18,59,99,0.08)]'
          }`}
        >
          {/* Ambient Simple Red Lighting Glow Layer */}
          <div
            className={`absolute inset-0 pointer-events-none transition-opacity duration-500 ${
              isEmergencyActive ? 'opacity-100' : 'opacity-40'
            }`}
            style={{
              background: isEmergencyActive
                ? 'radial-gradient(circle at 50% 35%, rgba(255, 110, 110, 0.38), rgba(185, 28, 28, 0.15) 55%, transparent 80%)'
                : 'radial-gradient(circle at 50% 45%, rgba(229, 57, 69, 0.12), transparent 65%)'
            }}
          />

          {isEmergencyActive ? (
            /* Active Emergency State Panel with ONE large SEND SOS SMS button addressed to ALL contacts */
            <div className="z-10 w-full space-y-4 sm:space-y-5 text-white py-1 sm:py-2">
              <div className="w-16 h-16 sm:w-20 sm:h-20 bg-white/20 rounded-2xl flex items-center justify-center mx-auto text-white shadow-[0_10px_24px_rgba(0,0,0,0.25),inset_0_2px_4px_rgba(255,255,255,0.5)] border border-white/50">
                <ShieldAlert className="w-9 h-9 sm:w-11 sm:h-11 animate-pulse" />
              </div>

              <div>
                <span className="bg-white text-[#E53945] text-[11px] sm:text-xs font-black px-3.5 py-1 rounded-full uppercase tracking-wider shadow-md">
                  EMERGENCY ALERT ACTIVE
                </span>
                <h2 className="text-2xl sm:text-4xl font-black mt-2.5 text-white tracking-tight drop-shadow-md">
                  {MESSAGING_APP_INSTRUCTION}
                </h2>
                <p className="text-xs sm:text-sm text-red-100 mt-1.5 max-w-lg mx-auto">
                  {locationReady
                    ? `GPS attached: ${effectiveLocation.lat.toFixed(5)}, ${effectiveLocation.lng.toFixed(5)}`
                    : gpsStatus === 'acquiring'
                    ? 'Acquiring GPS location… You can tap below now or wait a second.'
                    : gpsError || 'Location unavailable — your SMS message notes this.'}
                </p>
              </div>

              {/* Exact SMS Message Preview Box */}
              <div className="max-w-xl mx-auto bg-black/30 backdrop-blur-md p-3.5 sm:p-4 rounded-2xl border border-white/35 text-left space-y-2 shadow-[0_8px_20px_rgba(0,0,0,0.2)]">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[11px] sm:text-xs font-black uppercase tracking-wider text-yellow-300">
                    SOS Message to Send
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(smsPreviewMessage);
                      setMsgCopied(true);
                      setTimeout(() => setMsgCopied(false), 2000);
                    }}
                    className="inline-flex items-center space-x-1 bg-white/95 text-[#123B63] px-2.5 py-1 rounded-lg text-[11px] font-bold hover:bg-white transition-colors"
                  >
                    <Copy className="w-3 h-3" />
                    <span>{msgCopied ? 'Copied!' : 'Copy Message'}</span>
                  </button>
                </div>
                <p className="text-xs sm:text-sm text-white font-medium break-words bg-black/25 rounded-xl p-2.5 border border-white/15">
                  {smsPreviewMessage}
                </p>
              </div>

              {contacts.length === 0 ? (
                <div className="bg-amber-500/90 text-white p-4 rounded-2xl max-w-md mx-auto space-y-2">
                  <p className="text-xs font-bold">No trusted contacts added! Please add at least one contact.</p>
                  {onNavigateTab && (
                    <button
                      type="button"
                      onClick={() => onNavigateTab('settings')}
                      className="bg-white text-amber-900 px-4 py-2 rounded-xl text-xs font-bold"
                    >
                      Add Contact in Settings
                    </button>
                  )}
                </div>
               ) : (
                <div className="max-w-xl mx-auto space-y-2.5">
                  <p className="text-xs font-bold text-yellow-200 bg-black/20 px-3 py-1.5 rounded-xl border border-white/20">
                    Sending to {contacts.length} {contacts.length === 1 ? 'contact' : 'contacts'}: {contacts.map(c => `${c.name} (${c.phone})`).join(', ')}
                  </p>
                  <a
                    href={smsHref}
                    onClick={() => playClickSound()}
                    className="w-full bg-white hover:bg-emerald-50 text-[#123B63] font-black py-4 sm:py-5 px-6 rounded-2xl text-lg sm:text-2xl transition-all flex items-center justify-center space-x-3 shadow-[0_6px_0_#cbd5e1,0_14px_30px_rgba(0,0,0,0.3)] active:translate-y-1 border-2 border-emerald-300"
                  >
                    <MessageSquare className="w-6 h-6 sm:w-7 sm:h-7 text-emerald-600 shrink-0" />
                    <span>SEND SOS SMS (ALL)</span>
                  </a>
                  <div className="flex flex-wrap justify-center gap-2 pt-0.5">
                    {contacts.map((contact) => (
                      <a
                        key={contact.id}
                        href={buildSingleSmsHref(
                          contact.phone,
                          effectiveLocation,
                          activeIncident?.timestamp ?? null
                        )}
                        onClick={() => playClickSound()}
                        className="inline-flex items-center space-x-1.5 bg-white/15 hover:bg-white/25 text-white border border-white/40 px-3 py-1.5 rounded-xl text-xs font-bold transition-colors"
                      >
                        <MessageSquare className="w-3.5 h-3.5" />
                        <span>Send to {contact.name}</span>
                      </a>
                    ))}
                  </div>
                  <p className="text-xs font-bold text-yellow-200">
                    {GROUP_MMS_NOTE}
                  </p>
                </div>
              )}

              {/* Shared Live Map Link + Clickable Direction Arrow */}
              {activeIncident && (
                <div className="bg-black/30 backdrop-blur-md p-3.5 sm:p-4 rounded-2xl border border-white/35 max-w-xl mx-auto flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5 shadow-[0_8px_20px_rgba(0,0,0,0.25)]">
                  <div className="text-left overflow-hidden flex-1 min-w-0">
                    <p className="text-xs font-bold text-yellow-300 flex items-center space-x-1.5">
                      <Navigation className="w-3.5 h-3.5 shrink-0" />
                      <span>Live Map & Directions Link</span>
                    </p>
                    <p className="text-xs text-white/95 truncate mt-0.5">{resolvedTrackingUrl}</p>
                  </div>

                  <div className="flex items-center justify-end space-x-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard.writeText(resolvedTrackingUrl);
                        setCopied(true);
                        setTimeout(() => setCopied(false), 2000);
                      }}
                      className="bg-white/95 text-[#123B63] px-3 py-2 rounded-xl text-xs font-bold hover:bg-white transition-colors shadow-sm"
                    >
                      {copied ? 'Copied!' : 'Copy'}
                    </button>

                    <button
                      type="button"
                      aria-label="Open live map and directions"
                      title="Open live map with direction and live location"
                      onClick={() => {
                        playClickSound();
                        onOpenLiveMap(activeIncident.trackingToken);
                      }}
                      className="inline-flex items-center space-x-1.5 bg-gradient-to-b from-[#1e88e5] to-[#123B63] hover:from-[#1769AA] hover:to-[#0d2b49] text-white px-3.5 py-2 rounded-xl text-xs font-black shadow-[0_4px_0_#0a2239,0_6px_14px_rgba(0,0,0,0.3)] active:translate-y-0.5 transition-all border border-white/30"
                    >
                      <span>Live Map</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              )}

              {/* Resolve / I Am Safe & Call 112 */}
              <div className="pt-1 flex flex-col sm:flex-row justify-center gap-2.5 sm:gap-3">
                <button
                  type="button"
                  onClick={resolveIncident}
                  className="bg-gradient-to-b from-emerald-500 to-emerald-700 hover:from-emerald-600 hover:to-emerald-800 text-white font-black px-5 py-3 rounded-xl shadow-[0_5px_0_#065f46,0_10px_20px_rgba(0,0,0,0.25)] active:translate-y-0.5 transition-all flex items-center justify-center space-x-2 text-sm border border-emerald-300/60"
                >
                  <CheckCircle className="w-5 h-5" />
                  <span>I AM SAFE / RESOLVE</span>
                </button>
                <a
                  href="tel:112"
                  className="bg-white hover:bg-red-50 text-[#E53945] font-black px-5 py-3 rounded-xl shadow-[0_5px_0_#cbd5e1,0_10px_20px_rgba(0,0,0,0.2)] active:translate-y-0.5 transition-all flex items-center justify-center space-x-2 text-sm border border-white"
                >
                  <PhoneCall className="w-5 h-5 animate-pulse" />
                  <span>CALL 112 NOW</span>
                </a>
              </div>
            </div>
          ) : (
            /* Normal Dashboard State: Fits Comfortably Above-the-Fold on Mobile */
            <div className="z-10 w-full space-y-3 sm:space-y-4 py-1 sm:py-2">
              <div className="space-y-1">
                <span className="text-[11px] sm:text-xs font-black text-[#E53945] bg-red-100 px-3 py-1 rounded-full uppercase tracking-wider">
                  SHAKTI Instant Emergency System
                </span>
                <h1 className="text-xl sm:text-3xl font-extrabold text-[#123B63] mt-1.5">
                  Emergency SOS Panic Button
                </h1>
                <p className="text-xs sm:text-sm text-[#718096] max-w-md mx-auto">
                  Tap the red SOS button to prepare your emergency SMS addressed to all saved contacts.
                </p>
              </div>

              {/* Tactile 3D Bezel + Raised Red Dome Button */}
              <div className="py-3 sm:py-5 flex justify-center relative">
                <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                  <div className="w-52 h-52 sm:w-64 sm:h-64 rounded-full bg-[#E53945]/12 animate-ping absolute" />
                </div>

                {/* Outer 3D Pedestal Ring */}
                <div className="relative p-3 sm:p-3.5 rounded-full bg-gradient-to-b from-[#f8fafc] to-[#cbd5e1] shadow-[0_16px_32px_rgba(18,59,99,0.18),inset_0_3px_6px_rgba(255,255,255,0.95)] border border-[#DCE7F2]">
                  <button
                    type="button"
                    onClick={triggerRealSos}
                    disabled={loadingSos}
                    aria-label="Trigger Emergency SOS"
                    className="relative w-44 h-44 sm:w-60 sm:h-60 rounded-full bg-gradient-to-b from-[#ff5f5f] via-[#E53945] to-[#a80f1a] text-white font-black flex flex-col items-center justify-center border-4 border-[#ff9a9e]/80 transition-all duration-150 cursor-pointer select-none hover:brightness-105 active:translate-y-2"
                    style={{
                      boxShadow:
                        '0 11px 0 #7f1018, 0 22px 40px rgba(229,57,69,0.5), inset 0 8px 16px rgba(255,255,255,0.5), inset 0 -10px 18px rgba(0,0,0,0.38)'
                    }}
                  >
                    <div className="absolute top-3 left-1/2 -translate-x-1/2 w-28 sm:w-36 h-9 sm:h-11 bg-gradient-to-b from-white/55 to-transparent rounded-full blur-[1px] pointer-events-none" />

                    <span className="text-5xl sm:text-7xl tracking-wider font-black drop-shadow-[0_3px_4px_rgba(0,0,0,0.35)]">
                      SOS
                    </span>
                    <span className="text-[11px] sm:text-sm font-black tracking-widest mt-1 opacity-95 uppercase drop-shadow">
                      {loadingSos ? 'ACTIVATING...' : 'TOUCH INSTANT'}
                    </span>
                  </button>
                </div>
              </div>

              <div className="bg-red-50 border border-red-200 p-2.5 sm:p-3 rounded-xl max-w-md mx-auto flex items-center justify-center space-x-2 text-xs font-bold text-[#E53945]">
                <MessageSquare className="w-4 h-4 shrink-0" />
                <span>Prepares SMS addressed to {contacts.length} saved contact(s).</span>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Secondary Status & Info Section */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6 items-start">
        <div className="lg:col-span-12 bg-white rounded-2xl p-4 sm:p-5 shadow-xs border border-[#DCE7F2] flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 sm:gap-4">
          <div>
            <h3 className="text-base sm:text-lg font-bold text-[#123B63]">Hello, {userProfile.name}</h3>
            <p className="text-xs text-[#718096]">
              Your safety network is ready. {contacts.length} trusted contact(s) saved.
            </p>
          </div>

          <div className="flex items-center space-x-3 bg-[#F5F9FF] px-3.5 py-2 rounded-xl border border-[#DCE7F2] w-full sm:w-auto">
            <div className="relative flex items-center justify-center shrink-0">
              <span
                className={`w-2.5 h-2.5 rounded-full ${
                  gpsStatus === 'live'
                    ? 'bg-emerald-500'
                    : gpsStatus === 'acquiring'
                    ? 'bg-amber-500 animate-pulse'
                    : 'bg-red-500'
                }`}
              />
              <span
                className={`absolute w-4 h-4 rounded-full opacity-75 animate-ping ${
                  gpsStatus === 'live' ? 'bg-emerald-400' : 'bg-amber-400'
                }`}
              />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-xs font-bold text-[#123B63]">
                {gpsStatus === 'live'
                  ? 'GPS Signal Active'
                  : gpsStatus === 'acquiring'
                  ? 'Acquiring GPS...'
                  : 'GPS Unavailable'}
              </p>
              <p className="text-[10px] text-[#718096]">
                {locationReady
                  ? `${effectiveLocation.lat.toFixed(4)}° N, ${effectiveLocation.lng.toFixed(4)}° E`
                  : gpsStatus === 'acquiring'
                  ? 'Finding location…'
                  : gpsError || 'Enable location for coordinates'}
              </p>
            </div>
            {gpsStatus !== 'live' && (
              <button
                type="button"
                onClick={refreshLocation}
                className="text-[11px] font-bold bg-[#1769AA] hover:bg-[#123B63] text-white px-2.5 py-1 rounded-lg shrink-0"
              >
                Retry GPS
              </button>
            )}
          </div>
        </div>

        {/* Map & Trusted Contacts Row */}
        <div className="lg:col-span-6 bg-white rounded-3xl p-4 sm:p-6 shadow-md border border-[#DCE7F2] space-y-3 sm:space-y-4">
          <div className="flex justify-between items-center">
            <div className="flex items-center space-x-2">
              <MapPin className="w-5 h-5 text-[#1769AA]" />
              <h3 className="font-bold text-[#123B63]">Live Location Radar</h3>
            </div>
            {activeIncident ? (
              <button
                type="button"
                onClick={() => {
                  playClickSound();
                  onOpenLiveMap(activeIncident.trackingToken);
                }}
                className="inline-flex items-center space-x-1 text-xs bg-[#1769AA] text-white font-bold px-3 py-1.5 rounded-full hover:bg-[#123B63] transition-colors"
              >
                <span>Directions</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            ) : (
              <span className="text-xs bg-[#EAF4FF] text-[#1769AA] font-semibold px-2.5 py-1 rounded-full">
                OpenStreetMap
              </span>
            )}
          </div>

          <div className="w-full h-52 sm:h-56 rounded-xl overflow-hidden relative">
            {locationReady ? (
              <SafetyMap
                latitude={mapLat}
                longitude={mapLng}
                accuracy={effectiveLocation?.accuracy ?? 12}
                isEmergency={isEmergencyActive}
                personName={userProfile.name}
              />
            ) : (
              <div className="w-full h-full bg-[#F5F9FF] border border-dashed border-[#DCE7F2] flex flex-col items-center justify-center text-center p-4 space-y-2">
                <MapPin className="w-7 h-7 text-[#1769AA] opacity-70" />
                <p className="text-xs font-bold text-[#123B63]">
                  {gpsStatus === 'acquiring' ? 'Acquiring real live GPS location…' : 'Live GPS Unavailable'}
                </p>
                <p className="text-[11px] text-[#718096] max-w-xs">
                  {gpsError || 'No fake coordinates are shown. Enable Location to display your real position.'}
                </p>
                <button
                  type="button"
                  onClick={refreshLocation}
                  className="bg-[#1769AA] hover:bg-[#123B63] text-white px-3 py-1.5 rounded-lg text-xs font-bold"
                >
                  Retry GPS
                </button>
              </div>
            )}
          </div>
        </div>

        <div className="lg:col-span-6 bg-white rounded-3xl p-4 sm:p-6 shadow-md border border-[#DCE7F2] space-y-3 sm:space-y-4">
          <div className="flex justify-between items-center">
            <h3 className="font-bold text-[#123B63]">Added Trusted Contacts</h3>
            <span className="text-xs font-bold text-[#1769AA]">
              {contacts.length} Saved
            </span>
          </div>

          <div className="space-y-2.5">
            {contacts.length === 0 ? (
              <div className="p-4 text-center bg-[#F5F9FF] rounded-xl border border-dashed border-[#DCE7F2]">
                <p className="text-xs font-bold text-[#123B63]">No trusted contacts added.</p>
                {onNavigateTab && (
                  <button
                    type="button"
                    onClick={() => onNavigateTab('settings')}
                    className="mt-2 inline-flex items-center space-x-1 bg-[#1769AA] text-white px-3 py-1.5 rounded-xl text-xs font-bold"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Contact in Settings</span>
                  </button>
                )}
              </div>
            ) : (
              contacts.slice(0, 3).map((contact) => (
                <div
                  key={contact.id}
                  className="flex items-center justify-between gap-2 p-3 bg-[#F5F9FF] rounded-xl border border-[#DCE7F2]"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-[#123B63] truncate">{contact.name}</p>
                    <p className="text-xs text-[#718096] truncate">
                      {contact.relationship} • {contact.phone}
                    </p>
                  </div>
                  <span className="flex items-center text-[11px] sm:text-xs font-semibold text-emerald-600 bg-emerald-50 px-2.5 py-1 rounded-full border border-emerald-200 shrink-0">
                    <CheckCircle className="w-3.5 h-3.5 mr-1" /> Saved
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
