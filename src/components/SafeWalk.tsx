import React, { useState, useEffect, useRef } from 'react';
import {
  Navigation,
  MapPin,
  CheckCircle,
  AlertTriangle,
  ShieldCheck,
  Play,
  MessageSquare,
  PhoneCall,
  Copy
} from 'lucide-react';
import { SafeWalkSession, Contact } from '../types';
import { SafetyMap } from './SafetyMap';
import { playClickSound, playEmergencyAlarm, stopEmergencyAlarm } from '../utils/audio';
import { formatCountdown, getRemainingSeconds } from '../utils/safewalk';
import { useEarlyLocation } from '../hooks/useEarlyLocation';
import {
  buildSosMessage,
  buildMultiRecipientSmsHref,
  buildSingleSmsHref,
  hasValidCoords,
  SAFE_WALK_NOTE,
  MESSAGING_APP_INSTRUCTION
} from '../utils/sms';
import confetti from 'canvas-confetti';

interface SafeWalkProps {
  contacts: Contact[];
  activeSession: SafeWalkSession | null;
  setActiveSession: (session: SafeWalkSession | null) => void;
  onRefreshData?: () => void;
  onNavigateTab?: (tab: 'home' | 'safewalk' | 'smartwatch' | 'settings') => void;
}

export const SafeWalk: React.FC<SafeWalkProps> = ({
  contacts,
  activeSession,
  setActiveSession,
  onRefreshData,
  onNavigateTab
}) => {
  const { location, gpsStatus, gpsError, refreshLocation, getFreshLocation } = useEarlyLocation();
  const [destination, setDestination] = useState('');
  const [durationMinutes, setDurationMinutes] = useState(30);
  const [timeLeftSeconds, setTimeLeftSeconds] = useState(0);
  const [isOverdueModalOpen, setIsOverdueModalOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [msgCopied, setMsgCopied] = useState(false);
  const lastLocationPushRef = useRef<number>(0);

  // Sync remaining seconds whenever activeSession changes
  useEffect(() => {
    if (activeSession && activeSession.status === 'active') {
      setTimeLeftSeconds(getRemainingSeconds(activeSession.expectedArrivalTime));
    } else {
      setTimeLeftSeconds(0);
    }
  }, [activeSession]);

  // Push live GPS updates to backend while Safe Walk session is active (real GPS only)
  useEffect(() => {
    if (!activeSession || !location || gpsStatus !== 'live') return;
    const now = Date.now();
    if (now - lastLocationPushRef.current < 5000) return;
    lastLocationPushRef.current = now;

    fetch(`/api/safe-walk/${activeSession.id}/location`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        latitude: location.lat,
        longitude: location.lng
      })
    }).catch(() => {});
  }, [activeSession?.id, location, gpsStatus]);

  // Countdown timer effect
  useEffect(() => {
    let interval: number;
    if (activeSession && activeSession.status === 'active') {
      interval = window.setInterval(() => {
        const remaining = getRemainingSeconds(activeSession.expectedArrivalTime);
        setTimeLeftSeconds(remaining);
        if (remaining <= 0) {
          clearInterval(interval);
          handleOverdueTrigger();
        }
      }, 1000);
    }
    return () => clearInterval(interval);
  }, [activeSession]);

  const handleOverdueTrigger = async () => {
    try {
      await getFreshLocation(4000);
      await fetch('/api/safe-walk/check-overdue', { method: 'POST' });
      setIsOverdueModalOpen(true);
      playEmergencyAlarm();
      onRefreshData?.();
    } catch (e) {
      console.error(e);
    }
  };

  const startSafeWalk = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!destination.trim()) return;
    playClickSound();
    setLoading(true);

    const freshLocation = await getFreshLocation(5000);

    try {
      const res = await fetch('/api/safe-walk', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          destination,
          durationMinutes,
          latitude: freshLocation?.lat ?? null,
          longitude: freshLocation?.lng ?? null
        })
      });
      const session = await res.json();
      setActiveSession(session);
      setTimeLeftSeconds(durationMinutes * 60);
      confetti({ particleCount: 45, spread: 55, origin: { y: 0.6 } });
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const completeSafeWalk = async () => {
    if (!activeSession) return;
    playClickSound();
    try {
      await fetch(`/api/safe-walk/${activeSession.id}/complete`, { method: 'POST' });
      setActiveSession(null);
      stopEmergencyAlarm();
      setIsOverdueModalOpen(false);
      confetti({ particleCount: 90, spread: 70, origin: { y: 0.6 } });
      onRefreshData?.();
    } catch (err) {
      console.error(err);
    }
  };

  const cancelSafeWalk = async () => {
    if (!activeSession) return;
    playClickSound();
    try {
      await fetch(`/api/safe-walk/${activeSession.id}/cancel`, { method: 'POST' });
      setActiveSession(null);
      stopEmergencyAlarm();
      setIsOverdueModalOpen(false);
      onRefreshData?.();
    } catch (err) {
      console.error(err);
    }
  };

  // Real live GPS only — never falls back to hardcoded fake coordinates
  const effectiveLocation =
    location ??
    (activeSession &&
    typeof activeSession.latitude === 'number' &&
    typeof activeSession.longitude === 'number'
      ? { lat: activeSession.latitude, lng: activeSession.longitude }
      : null);

  const locationReady = hasValidCoords(effectiveLocation);
  const verifiedContactsCount = contacts.filter((c) => c.verified).length;
  const smsHref = buildMultiRecipientSmsHref(contacts, effectiveLocation);
  const smsPreviewMessage = buildSosMessage(effectiveLocation);

  const renderGpsMapPanel = (heightClass: string) => (
    <div className={`w-full ${heightClass} rounded-xl overflow-hidden`}>
      {locationReady ? (
        <SafetyMap
          latitude={effectiveLocation.lat}
          longitude={effectiveLocation.lng}
          accuracy={effectiveLocation.accuracy ?? 12}
        />
      ) : (
        <div className="w-full h-full bg-[#F5F9FF] border border-dashed border-[#DCE7F2] flex flex-col items-center justify-center text-center p-4 space-y-2">
          <MapPin className="w-7 h-7 text-[#1769AA] opacity-70" />
          <p className="text-xs font-bold text-[#123B63]">
            {gpsStatus === 'acquiring' ? 'Acquiring real live GPS location…' : 'Live GPS Unavailable'}
          </p>
          <p className="text-[11px] text-[#718096] max-w-xs">
            {gpsError || 'No fake coordinates are shown. Allow Location access to track your real position.'}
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
  );

  return (
    <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-5 sm:py-8 space-y-6 sm:space-y-8 pb-24 md:pb-12">
      {/* Header */}
      <div className="bg-white rounded-2xl p-4 sm:p-6 shadow-xs border border-[#DCE7F2] flex flex-col md:flex-row justify-between items-start md:items-center gap-3">
        <div>
          <span className="text-xs sm:text-sm font-semibold text-[#1769AA] bg-[#EAF4FF] px-3 py-1 rounded-full">
            Safe Walk Escort
          </span>
          <h1 className="text-xl sm:text-2xl font-bold text-[#123B63] mt-1.5">Journey Safety & Countdown</h1>
          <p className="text-xs sm:text-sm text-[#718096]">
            Set your expected destination and arrival time. If overdue, alert your contacts via SMS with your live location.
          </p>
        </div>

        <div className="flex items-center space-x-2.5 bg-[#F5F9FF] px-3.5 py-2 rounded-xl border border-[#DCE7F2] shrink-0">
          <span
            className={`w-2.5 h-2.5 rounded-full shrink-0 ${
              gpsStatus === 'live'
                ? 'bg-emerald-500'
                : gpsStatus === 'acquiring'
                ? 'bg-amber-500 animate-pulse'
                : 'bg-red-500'
            }`}
          />
          <div className="text-left">
            <p className="text-xs font-bold text-[#123B63]">
              {gpsStatus === 'live'
                ? 'Live GPS Active'
                : gpsStatus === 'acquiring'
                ? 'Acquiring GPS…'
                : 'GPS Unavailable'}
            </p>
            <p className="text-[10px] text-[#718096]">
              {locationReady
                ? `${effectiveLocation.lat.toFixed(4)}° N, ${effectiveLocation.lng.toFixed(4)}° E`
                : 'Waiting for real GPS'}
            </p>
          </div>
          {gpsStatus !== 'live' && (
            <button
              type="button"
              onClick={refreshLocation}
              className="text-[11px] font-bold bg-[#1769AA] text-white px-2.5 py-1 rounded-lg"
            >
              Retry
            </button>
          )}
        </div>
      </div>

      {contacts.length === 0 && (
        <div className="bg-amber-50 border-2 border-amber-300 p-4 rounded-2xl flex items-center justify-between text-amber-900 shadow-sm">
          <p className="text-xs font-bold">No trusted contacts added yet. Please add contacts in Settings.</p>
          {onNavigateTab && (
            <button
              type="button"
              onClick={() => onNavigateTab('settings')}
              className="bg-amber-600 text-white px-3 py-1.5 rounded-xl text-xs font-bold"
            >
              Go to Settings
            </button>
          )}
        </div>
      )}

      {activeSession ? (
        /* Active Journey View */
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-6 bg-white rounded-3xl p-6 sm:p-8 shadow-md border border-[#DCE7F2] space-y-5 text-center">
            <div className="w-14 h-14 sm:w-16 sm:h-16 bg-[#EAF4FF] text-[#1769AA] rounded-2xl flex items-center justify-center mx-auto">
              <Navigation className="w-7 h-7 sm:w-8 sm:h-8 animate-pulse" />
            </div>

            <div>
              <span className="bg-emerald-100 text-emerald-700 text-xs font-bold px-3 py-1 rounded-full uppercase tracking-wider">
                Journey In Progress
              </span>
              <h2 className="text-xl sm:text-2xl font-bold text-[#123B63] mt-2">
                Heading to: {activeSession.destination}
              </h2>
              <p className="text-xs sm:text-sm text-[#718096] mt-1">
                Expected arrival by{' '}
                {new Date(activeSession.expectedArrivalTime).toLocaleTimeString([], {
                  hour: '2-digit',
                  minute: '2-digit'
                })}
              </p>
            </div>

            {/* Countdown Clock */}
            <div className="bg-[#F5F9FF] p-5 sm:p-6 rounded-2xl border border-[#DCE7F2] max-w-sm mx-auto">
              <p className="text-xs uppercase tracking-wider font-bold text-[#718096]">Time Remaining</p>
              <p
                className={`text-4xl sm:text-5xl font-black mt-2 ${
                  timeLeftSeconds < 300 ? 'text-[#E53945] animate-pulse' : 'text-[#123B63]'
                }`}
              >
                {formatCountdown(timeLeftSeconds)}
              </p>
            </div>

            <div className="space-y-3 pt-1">
              <button
                type="button"
                onClick={completeSafeWalk}
                className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-3.5 sm:py-4 rounded-xl shadow-md transition-all flex items-center justify-center space-x-2 text-sm sm:text-base"
              >
                <CheckCircle className="w-5 h-5" />
                <span>I HAVE REACHED SAFELY</span>
              </button>

              <button
                type="button"
                onClick={cancelSafeWalk}
                className="w-full bg-white border border-[#DCE7F2] text-[#718096] hover:bg-[#F5F9FF] font-semibold py-3 rounded-xl transition-all text-sm"
              >
                Cancel Safe Walk Journey
              </button>
            </div>
          </div>

          <div className="lg:col-span-6 bg-white rounded-3xl p-4 sm:p-6 shadow-md border border-[#DCE7F2] space-y-4">
            <div className="flex justify-between items-center">
              <h3 className="font-bold text-[#123B63]">Journey Live Route</h3>
              <span className="text-xs text-[#718096]">{verifiedContactsCount} contacts monitoring</span>
            </div>
            {renderGpsMapPanel('h-64 sm:h-80')}
          </div>
        </div>
      ) : (
        /* Create New Safe Walk Journey Form */
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-6 bg-white rounded-3xl p-5 sm:p-8 shadow-md border border-[#DCE7F2] space-y-5">
            <h2 className="text-lg sm:text-xl font-bold text-[#123B63]">Start New Safe Walk</h2>

            <form onSubmit={startSafeWalk} className="space-y-4 sm:space-y-5">
              <div className="space-y-1.5">
                <label htmlFor="safewalk-dest" className="text-sm font-semibold text-[#123B63]">
                  Destination Name or Address
                </label>
                <div className="relative">
                  <MapPin className="absolute left-3.5 top-3.5 w-5 h-5 text-[#718096]" />
                  <input
                    id="safewalk-dest"
                    type="text"
                    required
                    value={destination}
                    onChange={(e) => setDestination(e.target.value)}
                    placeholder="e.g. Home, Office, MG Road Station"
                    className="w-full pl-11 pr-4 py-3 rounded-xl border border-[#DCE7F2] focus:outline-none focus:ring-2 focus:ring-[#1769AA] text-sm text-[#123B63]"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-sm font-semibold text-[#123B63]">Expected Journey Duration</label>
                <div className="grid grid-cols-4 gap-2">
                  {[1, 15, 30, 45, 60, 90, 120].map((mins) => (
                    <button
                      type="button"
                      key={mins}
                      onClick={() => {
                        playClickSound();
                        setDurationMinutes(mins);
                      }}
                      className={`py-2 rounded-xl text-xs sm:text-sm font-bold border transition-all ${
                        durationMinutes === mins
                          ? 'bg-[#1769AA] text-white border-[#1769AA] shadow-sm'
                          : 'bg-[#F5F9FF] text-[#123B63] border-[#DCE7F2] hover:bg-[#EAF4FF]'
                      }`}
                    >
                      {mins === 1
                        ? '1 min'
                        : mins >= 60
                        ? `${mins / 60} hr${mins > 60 ? 's' : ''}`
                        : `${mins} mins`}
                    </button>
                  ))}
                </div>
              </div>

              <div className="bg-[#F5F9FF] p-3.5 sm:p-4 rounded-xl border border-[#DCE7F2] space-y-1.5">
                <div className="flex items-center space-x-2 text-xs font-bold text-[#1769AA]">
                  <ShieldCheck className="w-4 h-4" />
                  <span>Automatic Escalation Guard</span>
                </div>
                <p className="text-xs text-[#718096]">
                  If timer expires, {MESSAGING_APP_INSTRUCTION}. Uses your real live GPS only.
                </p>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full bg-[#1769AA] hover:bg-[#123B63] text-white font-bold py-3.5 sm:py-4 rounded-xl shadow-md transition-all flex items-center justify-center space-x-2 text-sm sm:text-base"
              >
                <Play className="w-5 h-5 fill-current" />
                <span>{loading ? 'ACQUIRING GPS...' : 'START SAFE WALK'}</span>
              </button>
            </form>
          </div>

          <div className="lg:col-span-6 bg-white rounded-3xl p-4 sm:p-6 shadow-md border border-[#DCE7F2] space-y-4">
            <h3 className="font-bold text-[#123B63]">Current Location & Radar</h3>
            {renderGpsMapPanel('h-64 sm:h-80')}
          </div>
        </div>
      )}

      {/* Overdue Modal Dialog */}
      {isOverdueModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl p-6 sm:p-8 max-w-md w-full shadow-2xl border-4 border-[#E53945] text-center space-y-5 shakti-red-lighting">
            <div className="w-16 h-16 bg-[#E53945]/10 text-[#E53945] rounded-full flex items-center justify-center mx-auto">
              <AlertTriangle className="w-9 h-9 animate-pulse" />
            </div>
            <div>
              <span className="bg-[#E53945] text-white text-xs font-bold px-3 py-1 rounded-full uppercase tracking-wider">
                Safe Walk Overdue Alert!
              </span>
              <h2 className="text-xl sm:text-2xl font-bold text-[#123B63] mt-2">Journey Overdue</h2>
              <p className="text-xs sm:text-sm text-[#718096] mt-1.5">
                {locationReady
                  ? `Live GPS attached: ${effectiveLocation.lat.toFixed(5)}, ${effectiveLocation.lng.toFixed(5)}. ${SAFE_WALK_NOTE}`
                  : gpsError || SAFE_WALK_NOTE}
              </p>
            </div>

            <div className="bg-[#F5F9FF] border border-[#DCE7F2] rounded-xl p-3 text-left space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[11px] font-black uppercase text-[#123B63]">Message to Send</p>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard.writeText(smsPreviewMessage);
                    setMsgCopied(true);
                    setTimeout(() => setMsgCopied(false), 2000);
                  }}
                  className="inline-flex items-center space-x-1 bg-white border border-[#DCE7F2] text-[#1769AA] px-2 py-0.5 rounded-lg text-[10px] font-bold"
                >
                  <Copy className="w-3 h-3" />
                  <span>{msgCopied ? 'Copied!' : 'Copy'}</span>
                </button>
              </div>
              <p className="text-xs text-[#172B4D] break-words">{smsPreviewMessage}</p>
            </div>

            <div className="space-y-2.5">
              <a
                href={smsHref}
                onClick={() => playClickSound()}
                className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-black py-4 px-4 rounded-2xl text-base shadow-lg transition-all flex items-center justify-center space-x-2"
              >
                <MessageSquare className="w-5 h-5 text-white shrink-0" />
                <span>SEND SOS SMS (ALL)</span>
              </a>
              <div className="flex flex-wrap justify-center gap-1.5">
                {contacts.map((contact) => (
                  <a
                    key={contact.id}
                    href={buildSingleSmsHref(contact.phone, effectiveLocation)}
                    onClick={() => playClickSound()}
                    className="inline-flex items-center space-x-1 bg-[#EAF4FF] hover:bg-[#dcebff] text-[#1769AA] px-2.5 py-1.5 rounded-xl text-xs font-bold"
                  >
                    <MessageSquare className="w-3.5 h-3.5" />
                    <span>Send to {contact.name}</span>
                  </a>
                ))}
              </div>
            </div>

            <div className="flex space-x-3 pt-2">
              <button
                type="button"
                onClick={completeSafeWalk}
                className="flex-1 bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-3 rounded-xl shadow-md text-xs"
              >
                I AM SAFE
              </button>
              <a
                href="tel:112"
                className="flex-1 bg-[#E53945] hover:bg-[#d32f2f] text-white font-bold py-3 rounded-xl shadow-md text-xs flex items-center justify-center space-x-1"
              >
                <PhoneCall className="w-4 h-4 animate-pulse" />
                <span>CALL 112</span>
              </a>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
