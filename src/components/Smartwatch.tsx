import React, { useState, useEffect } from 'react';
import {
  ShieldAlert,
  Battery,
  Heart,
  ArrowRight,
  Navigation,
  CheckCircle,
  MapPin,
  PhoneCall,
  Play,
  X,
  MessageSquare,
  Copy
} from 'lucide-react';
import { Contact, EmergencyIncident, SafeWalkSession } from '../types';
import { playEmergencyAlarm, stopEmergencyAlarm, playClickSound } from '../utils/audio';
import { WatchMode, getNextWatchMode, getRemainingSeconds, formatCountdown } from '../utils/safewalk';
import { useEarlyLocation } from '../hooks/useEarlyLocation';
import {
  MESSAGING_APP_INSTRUCTION,
  GROUP_MMS_NOTE,
  buildSosMessage,
  buildMultiRecipientSmsHref,
  buildSingleSmsHref,
  hasValidCoords
} from '../utils/sms';

interface SmartwatchProps {
  contacts: Contact[];
  activeIncident: EmergencyIncident | null;
  setActiveIncident: (incident: EmergencyIncident | null) => void;
  activeSafeWalk: SafeWalkSession | null;
  setActiveSafeWalk: (session: SafeWalkSession | null) => void;
  onOpenLiveMap: (token: string) => void;
  onRefreshData: () => void;
  onNavigateTab?: (tab: 'home' | 'safewalk' | 'smartwatch' | 'settings') => void;
}

export const Smartwatch: React.FC<SmartwatchProps> = ({
  contacts,
  activeIncident,
  setActiveIncident,
  activeSafeWalk,
  setActiveSafeWalk,
  onOpenLiveMap,
  onRefreshData,
  onNavigateTab
}) => {
  const [currentTime, setCurrentTime] = useState(new Date());
  const [watchMode, setWatchMode] = useState<WatchMode>('sos');
  const [loading, setLoading] = useState(false);
  const [sosTriggered, setSosTriggered] = useState(false);
  const [msgCopied, setMsgCopied] = useState(false);
  const { location, gpsStatus, gpsError, refreshLocation, getFreshLocation } = useEarlyLocation();

  // Watch Safe Walk creation state
  const [swDestination, setSwDestination] = useState('Home');
  const [swDuration, setSwDuration] = useState<number>(15);
  const [timeLeftSeconds, setTimeLeftSeconds] = useState(0);
  const [isOverdue, setIsOverdue] = useState(false);

  useEffect(() => {
    const timer = setInterval(() => setCurrentTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  // Sync Safe Walk countdown timer inside watch
  useEffect(() => {
    if (!activeSafeWalk || activeSafeWalk.status !== 'active') {
      setTimeLeftSeconds(0);
      setIsOverdue(activeSafeWalk?.status === 'overdue');
      return;
    }

    setIsOverdue(false);
    setTimeLeftSeconds(getRemainingSeconds(activeSafeWalk.expectedArrivalTime));

    const interval = window.setInterval(() => {
      const remaining = getRemainingSeconds(activeSafeWalk.expectedArrivalTime);
      setTimeLeftSeconds(remaining);
      if (remaining <= 0) {
        clearInterval(interval);
        setIsOverdue(true);
        playEmergencyAlarm();
        fetch('/api/safe-walk/check-overdue', { method: 'POST' })
          .then(() => onRefreshData())
          .catch(() => {});
      }
    }, 1000);

    return () => clearInterval(interval);
  }, [activeSafeWalk]);

  // Instant Watch SOS Trigger: grabs fresh real live GPS (never fake coords) before opening SMS app
  const triggerWatchSos = async () => {
    playClickSound();
    playEmergencyAlarm();
    setSosTriggered(true);
    setWatchMode('sos');
    setLoading(true);

    const freshLocation = await getFreshLocation(5000);
    const incidentTime = new Date().toISOString();

    try {
      const res = await fetch('/api/sos', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          latitude: freshLocation?.lat ?? null,
          longitude: freshLocation?.lng ?? null,
          accuracy: freshLocation?.accuracy ?? null,
          source: 'Smartwatch Interface SOS'
        })
      });
      const data = await res.json();
      if (data.success) {
        setActiveIncident(data.incident);
        setWatchMode('sos');
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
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
    if (!incidentId) return;
    try {
      await fetch(`/api/sos/${incidentId}/resolve`, { method: 'POST' });
      onRefreshData();
    } catch (e) {
      console.error(e);
    }
  };

  // Start Safe Walk from Watch (real live GPS only, never fake coords)
  const startWatchSafeWalk = async () => {
    const dest = swDestination.trim() || 'Home';
    playClickSound();
    setLoading(true);
    const freshLocation = await getFreshLocation(4000);
    try {
      const res = await fetch('/api/safe-walk', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          destination: dest,
          durationMinutes: swDuration,
          latitude: freshLocation?.lat ?? null,
          longitude: freshLocation?.lng ?? null
        })
      });
      if (res.ok) {
        const session: SafeWalkSession = await res.json();
        setActiveSafeWalk(session);
        setTimeLeftSeconds(swDuration * 60);
        setIsOverdue(false);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const completeWatchSafeWalk = async () => {
    if (!activeSafeWalk) return;
    playClickSound();
    try {
      await fetch(`/api/safe-walk/${activeSafeWalk.id}/complete`, { method: 'POST' });
      stopEmergencyAlarm();
      setActiveSafeWalk(null);
      setIsOverdue(false);
      onRefreshData();
    } catch (e) {
      console.error(e);
    }
  };

  const cancelWatchSafeWalk = async () => {
    if (!activeSafeWalk) return;
    playClickSound();
    try {
      await fetch(`/api/safe-walk/${activeSafeWalk.id}/cancel`, { method: 'POST' });
      stopEmergencyAlarm();
      setActiveSafeWalk(null);
      setIsOverdue(false);
      onRefreshData();
    } catch (e) {
      console.error(e);
    }
  };

  // Hardware Crown Button: cycle watch screen mode
  const handleCrownPress = () => {
    playClickSound();
    setWatchMode((prev) => getNextWatchMode(prev));
  };

  // Hardware Left Side Button: quick toggle to Safe Walk (or back to SOS)
  const handleSideButtonPress = () => {
    playClickSound();
    setWatchMode((prev) => (prev === 'safewalk' ? 'sos' : 'safewalk'));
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

  const verifiedCount = contacts.length;
  const hasRedAlert = isEmergencyActive || isOverdue;

  return (
    <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-4 sm:py-8 space-y-5 sm:space-y-7 pb-24 md:pb-12">
      {/* Header */}
      <div className="bg-white rounded-2xl p-4 sm:p-6 shadow-xs border border-[#DCE7F2] flex flex-col md:flex-row justify-between items-start md:items-center gap-3">
        <div>
          <div className="flex items-center space-x-2">
            <span
              className={`text-xs sm:text-sm font-semibold px-3 py-1 rounded-full ${
                hasRedAlert ? 'bg-[#E53945] text-white' : 'text-[#1769AA] bg-[#EAF4FF]'
              }`}
            >
              {hasRedAlert ? 'WEARABLE ALERT ACTIVE' : 'Wearable Companion'}
            </span>
            {activeSafeWalk && (
              <span className="text-xs font-bold bg-emerald-100 text-emerald-700 px-2.5 py-1 rounded-full">
                Safe Walk: {formatCountdown(timeLeftSeconds)}
              </span>
            )}
          </div>
          <h1 className="text-xl sm:text-2xl font-bold text-[#123B63] mt-1.5">Smartwatch SOS & Safe Walk</h1>
          <p className="text-xs sm:text-sm text-[#718096]">
            Tap SOS on the watch to prepare your emergency SMS link addressed to all saved contacts.
          </p>
        </div>
      </div>

      {contacts.length === 0 && (
        <div className="bg-amber-50 border-2 border-amber-300 p-4 rounded-2xl flex items-center justify-between text-amber-900 shadow-sm max-w-md mx-auto">
          <p className="text-xs font-bold">No trusted contacts added! Please add contacts in Settings.</p>
          {onNavigateTab && (
            <button
              type="button"
              onClick={() => onNavigateTab('settings')}
              className="bg-amber-600 text-white px-3 py-1.5 rounded-xl text-xs font-bold"
            >
              Settings
            </button>
          )}
        </div>
      )}

      {/* Prominent SEND SOS SMS Card directly visible when SOS is triggered */}
      {isEmergencyActive && (
        contacts.length === 0 ? (
          <div className="max-w-lg mx-auto bg-amber-500/90 text-white p-4 rounded-2xl text-center space-y-2">
            <p className="text-xs font-bold">No trusted contacts added! Please add at least one contact in Settings.</p>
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
          <div className="max-w-lg mx-auto bg-gradient-to-br from-red-600 via-[#E53945] to-red-800 text-white rounded-3xl p-5 sm:p-6 shadow-[0_14px_34px_rgba(229,57,69,0.35)] border border-red-200/80 text-center space-y-3">
            <p className="text-xs font-black uppercase tracking-wider text-yellow-200">
              {MESSAGING_APP_INSTRUCTION}
            </p>
            <div className="bg-black/30 rounded-xl p-3 text-left border border-white/20 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[11px] font-black uppercase text-yellow-200">SOS Message to Send</p>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard.writeText(smsPreviewMessage);
                    setMsgCopied(true);
                    setTimeout(() => setMsgCopied(false), 2000);
                  }}
                  className="inline-flex items-center space-x-1 bg-white text-[#123B63] px-2 py-0.5 rounded-lg text-[10px] font-bold"
                >
                  <Copy className="w-3 h-3" />
                  <span>{msgCopied ? 'Copied!' : 'Copy'}</span>
                </button>
              </div>
              <p className="text-xs text-white break-words">{smsPreviewMessage}</p>
            </div>
            <p className="text-xs font-bold text-yellow-100 bg-black/20 px-3 py-1.5 rounded-xl border border-white/20">
              Sending to {contacts.length} {contacts.length === 1 ? 'contact' : 'contacts'}: {contacts.map(c => `${c.name} (${c.phone})`).join(', ')}
            </p>
            <a
              href={smsHref}
              onClick={() => playClickSound()}
              className="w-full bg-white hover:bg-emerald-50 text-[#123B63] font-black py-4 px-5 rounded-2xl text-lg sm:text-xl transition-all flex items-center justify-center space-x-2.5 shadow-[0_5px_0_#cbd5e1,0_10px_24px_rgba(0,0,0,0.28)] active:translate-y-0.5 border-2 border-emerald-300"
            >
              <MessageSquare className="w-6 h-6 text-emerald-600 shrink-0" />
              <span>SEND SOS SMS (ALL)</span>
            </a>
            <div className="flex flex-wrap justify-center gap-1.5">
              {contacts.map((contact) => (
                <a
                  key={contact.id}
                  href={buildSingleSmsHref(
                    contact.phone,
                    effectiveLocation,
                    activeIncident?.timestamp ?? null
                  )}
                  onClick={() => playClickSound()}
                  className="inline-flex items-center space-x-1 bg-white/15 hover:bg-white/25 text-white border border-white/35 px-2.5 py-1 rounded-xl text-[11px] font-bold"
                >
                  <MessageSquare className="w-3 h-3" />
                  <span>Send to {contact.name}</span>
                </a>
              ))}
            </div>
            <p className="text-xs text-red-100">
              {locationReady
                ? `GPS attached: ${effectiveLocation.lat.toFixed(5)}, ${effectiveLocation.lng.toFixed(5)}`
                : gpsStatus === 'acquiring'
                ? 'Acquiring GPS location…'
                : gpsError || 'Location unavailable'}
            </p>
            {!locationReady && (
              <button
                type="button"
                onClick={refreshLocation}
                className="bg-white/20 hover:bg-white/30 text-white border border-white/40 px-3 py-1 rounded-lg text-[11px] font-bold"
              >
                Retry GPS
              </button>
            )}
            <p className="text-[11px] font-bold text-yellow-100">
              {GROUP_MMS_NOTE}
            </p>
          </div>
        )
      )}

      {/* Smartwatch Simulator Frame */}
      <div className="flex flex-col items-center py-2 sm:py-4 space-y-5">
        <div className="relative px-3">
          <div
            className={`relative w-[308px] h-[308px] sm:w-[388px] sm:h-[388px] rounded-full bg-gradient-to-br from-[#2c3e50] via-[#1a252f] to-[#0f171e] p-4 sm:p-6 shadow-[0_24px_55px_rgba(18,59,99,0.35)] border-[7px] border-[#34495e] flex flex-col items-center justify-center text-white transition-all duration-300 ${
              hasRedAlert ? 'ring-4 ring-[#E53945] shakti-red-lighting' : ''
            }`}
          >
            {/* Working Metallic Crown Button (Right) */}
            <button
              type="button"
              onClick={handleCrownPress}
              aria-label="Switch Watch Mode"
              title="Crown Button: Switch between SOS, Safe Walk, and Status"
              className="absolute -right-3.5 top-1/2 -translate-y-1/2 w-3.5 h-12 bg-gradient-to-r from-[#95a5a6] to-[#64748b] hover:from-[#cbd5e1] hover:to-[#94a3b8] active:translate-x-[-2px] rounded-r-md border border-[#cbd5e1]/60 shadow-md cursor-pointer transition-all"
            />

            {/* Working Left Side Action Button */}
            <button
              type="button"
              onClick={handleSideButtonPress}
              aria-label="Quick Safe Walk Mode"
              title="Side Button: Quick switch to Safe Walk"
              className="absolute -left-3.5 top-1/3 w-3 h-9 bg-gradient-to-l from-[#95a5a6] to-[#64748b] hover:from-[#cbd5e1] hover:to-[#94a3b8] active:translate-x-[2px] rounded-l-md border border-[#cbd5e1]/60 shadow-md cursor-pointer transition-all"
            />

            {/* Watch Screen Display */}
            <div
              className={`w-full h-full rounded-full bg-black border-4 flex flex-col items-center justify-between p-4 sm:p-6 text-center relative overflow-hidden shadow-inner transition-all duration-300 ${
                hasRedAlert
                  ? 'border-[#E53945] shadow-[inset_0_0_40px_rgba(229,57,69,0.55)]'
                  : 'border-[#222]'
              }`}
            >
              {/* Top Watch Bar + Watch Screen Mode Tabs */}
              <div className="w-full space-y-1.5 pt-1.5">
                <div className="flex justify-between w-full px-10 sm:px-14 text-[10px] sm:text-[11px] text-[#a0aec0] font-semibold">
                  <span className="flex items-center space-x-1">
                    <Heart className="w-3 h-3 text-[#E53945] fill-current animate-pulse" />
                    <span>72 bpm</span>
                  </span>
                  <span className="flex items-center space-x-1">
                    <Battery className="w-3.5 h-3.5 text-emerald-400" />
                    <span>94%</span>
                  </span>
                </div>

                {/* Interactive Watch Mode Selector */}
                <div className="inline-flex bg-[#161e29] p-0.5 rounded-full border border-white/10">
                  <button
                    type="button"
                    onClick={() => {
                      playClickSound();
                      setWatchMode('sos');
                    }}
                    className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold transition-colors ${
                      watchMode === 'sos' ? 'bg-[#E53945] text-white' : 'text-[#a0aec0] hover:text-white'
                    }`}
                  >
                    SOS
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      playClickSound();
                      setWatchMode('safewalk');
                    }}
                    className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold transition-colors ${
                      watchMode === 'safewalk'
                        ? 'bg-[#1769AA] text-white'
                        : 'text-[#a0aec0] hover:text-white'
                    }`}
                  >
                    Safe Walk
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      playClickSound();
                      setWatchMode('status');
                    }}
                    className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold transition-colors ${
                      watchMode === 'status'
                        ? 'bg-emerald-600 text-white'
                        : 'text-[#a0aec0] hover:text-white'
                    }`}
                  >
                    Status
                  </button>
                </div>
              </div>

              {/* WATCH MODE 1: SOS */}
              {watchMode === 'sos' && (
                isEmergencyActive ? (
                  <div className="space-y-1.5 my-auto px-2">
                    <div className="w-9 h-9 sm:w-10 sm:h-10 bg-[#E53945]/30 rounded-full flex items-center justify-center mx-auto text-[#E53945] border border-red-500">
                      <ShieldAlert className="w-4 h-4 sm:w-5 sm:h-5 animate-pulse" />
                    </div>
                    <p className="text-[10px] sm:text-[11px] font-black text-yellow-300 leading-tight">
                      {MESSAGING_APP_INSTRUCTION}
                    </p>
                    <div className="flex flex-col items-center gap-1.5">
                      <a
                        href={smsHref}
                        onClick={() => playClickSound()}
                        className="inline-flex items-center space-x-1 bg-white hover:bg-emerald-50 text-[#123B63] text-[11px] font-black px-3.5 py-1.5 rounded-xl shadow-md"
                      >
                        <MessageSquare className="w-3.5 h-3.5 text-emerald-600" />
                        <span>SEND SOS SMS</span>
                      </a>
                      <div className="flex items-center gap-1.5">
                        {activeIncident && (
                          <button
                            type="button"
                            onClick={() => {
                              playClickSound();
                              onOpenLiveMap(activeIncident.trackingToken);
                            }}
                            className="inline-flex items-center space-x-1 bg-[#1769AA] hover:bg-[#123B63] text-white text-[10px] font-bold px-2.5 py-1 rounded-xl shadow-md"
                          >
                            <span>Map</span>
                            <ArrowRight className="w-3 h-3" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={resolveIncident}
                          className="bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-bold px-2.5 py-1 rounded-xl shadow-md"
                        >
                          I AM SAFE
                        </button>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2 my-auto">
                    <div>
                      <h3 className="text-2xl sm:text-4xl font-black tracking-tight text-white">
                        {currentTime.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </h3>
                      <p className="text-[10px] text-[#a0aec0]">
                        {currentTime.toLocaleDateString([], {
                          weekday: 'short',
                          month: 'short',
                          day: 'numeric'
                        })}
                      </p>
                    </div>

                    {/* Watch 3D Red SOS Button */}
                    <div className="flex justify-center py-1 relative">
                      <div className="absolute inset-0 rounded-full bg-[#E53945]/25 animate-ping pointer-events-none" />
                      <button
                        type="button"
                        onClick={triggerWatchSos}
                        disabled={loading}
                        aria-label="Trigger Watch SOS"
                        className="relative w-24 h-24 sm:w-28 sm:h-28 rounded-full bg-gradient-to-b from-[#ff5f5f] via-[#E53945] to-[#a80f1a] text-white font-black flex flex-col items-center justify-center border-2 border-[#ff8a80] active:translate-y-1 transition-all cursor-pointer select-none hover:brightness-105"
                        style={{
                          boxShadow:
                            '0 5px 0 #7f1018, 0 12px 26px rgba(229,57,69,0.65), inset 0 4px 8px rgba(255,255,255,0.45)'
                        }}
                      >
                        <span className="text-xl sm:text-2xl font-black drop-shadow">SOS</span>
                        <span className="text-[8px] sm:text-[9px] font-extrabold opacity-95 uppercase tracking-wider mt-0.5">
                          {loading ? 'READYING' : 'TOUCH INSTANT'}
                        </span>
                      </button>
                    </div>
                  </div>
                )
              )}

              {/* WATCH MODE 2: SAFE WALK */}
              {watchMode === 'safewalk' && (
                activeSafeWalk ? (
                  <div className="space-y-1.5 sm:space-y-2 my-auto w-full px-3">
                    <div className="flex items-center justify-center space-x-1 text-[10px] font-bold uppercase tracking-wider">
                      <Navigation
                        className={`w-3.5 h-3.5 ${isOverdue ? 'text-[#ff6b6b] animate-pulse' : 'text-emerald-400'}`}
                      />
                      <span className={isOverdue ? 'text-[#ff6b6b]' : 'text-emerald-400'}>
                        {isOverdue ? 'OVERDUE ALERT' : 'SAFE WALK ACTIVE'}
                      </span>
                    </div>

                    <p className="text-xs font-bold text-white truncate">
                      To: {activeSafeWalk.destination}
                    </p>

                    <div
                      className={`text-2xl sm:text-3xl font-black tracking-tight ${
                        isOverdue || timeLeftSeconds < 60 ? 'text-[#ff6b6b] animate-pulse' : 'text-white'
                      }`}
                    >
                      {isOverdue ? '00:00' : formatCountdown(timeLeftSeconds)}
                    </div>

                    <div className="flex justify-center gap-1.5 pt-0.5">
                      <button
                        type="button"
                        onClick={completeWatchSafeWalk}
                        className="inline-flex items-center space-x-1 bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] sm:text-[11px] font-bold px-3 py-1.5 rounded-xl shadow-md"
                      >
                        <CheckCircle className="w-3 h-3" />
                        <span>I'M SAFE</span>
                      </button>
                      {isOverdue ? (
                        <a
                          href="tel:112"
                          className="inline-flex items-center space-x-1 bg-[#E53945] text-white text-[10px] sm:text-[11px] font-bold px-2.5 py-1.5 rounded-xl shadow-md"
                        >
                          <PhoneCall className="w-3 h-3" />
                          <span>112</span>
                        </a>
                      ) : (
                        <button
                          type="button"
                          onClick={cancelWatchSafeWalk}
                          aria-label="Cancel Watch Safe Walk"
                          className="inline-flex items-center space-x-1 bg-white/15 hover:bg-white/25 text-white text-[10px] sm:text-[11px] font-bold px-2.5 py-1.5 rounded-xl"
                        >
                          <X className="w-3 h-3" />
                          <span>Cancel</span>
                        </button>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2 my-auto w-full px-4">
                    <p className="text-[11px] font-bold text-[#63b3ed] uppercase tracking-wider">
                      Watch Safe Walk
                    </p>

                    {/* Quick destination pills */}
                    <div className="flex justify-center gap-1">
                      {['Home', 'Hostel', 'Office'].map((dest) => (
                        <button
                          type="button"
                          key={dest}
                          onClick={() => {
                            playClickSound();
                            setSwDestination(dest);
                          }}
                          className={`px-2 py-1 rounded-lg text-[10px] font-bold transition-colors ${
                            swDestination === dest
                              ? 'bg-[#1769AA] text-white'
                              : 'bg-white/10 text-[#cbd5e1] hover:bg-white/20'
                          }`}
                        >
                          {dest}
                        </button>
                      ))}
                    </div>

                    {/* Quick duration pills */}
                    <div className="flex justify-center gap-1">
                      {[1, 15, 30].map((mins) => (
                        <button
                          type="button"
                          key={mins}
                          onClick={() => {
                            playClickSound();
                            setSwDuration(mins);
                          }}
                          className={`px-2 py-1 rounded-lg text-[10px] font-bold transition-colors ${
                            swDuration === mins
                              ? 'bg-emerald-600 text-white'
                              : 'bg-white/10 text-[#cbd5e1] hover:bg-white/20'
                          }`}
                        >
                          {mins}m
                        </button>
                      ))}
                    </div>

                    <button
                      type="button"
                      onClick={startWatchSafeWalk}
                      disabled={loading}
                      className="inline-flex items-center justify-center space-x-1 bg-gradient-to-b from-[#1e88e5] to-[#1769AA] hover:brightness-110 text-white text-[11px] font-black px-3.5 py-2 rounded-xl shadow-[0_3px_0_#0d47a1] active:translate-y-0.5 transition-all"
                    >
                      <Play className="w-3 h-3 fill-current" />
                      <span>START SAFE WALK</span>
                    </button>
                  </div>
                )
              )}

              {/* WATCH MODE 3: STATUS */}
              {watchMode === 'status' && (
                <div className="space-y-2 my-auto w-full px-4">
                  <p className="text-[11px] font-bold text-emerald-400 uppercase tracking-wider">
                    Shield Status
                  </p>
                  <div className="bg-white/10 rounded-xl p-2 space-y-1 text-[10px] text-[#e2e8f0]">
                    <p className="flex items-center justify-center space-x-1 font-semibold">
                      <MapPin className="w-3 h-3 text-[#63b3ed]" />
                      <span>
                        {locationReady
                          ? `GPS Live: ${effectiveLocation.lat.toFixed(3)}, ${effectiveLocation.lng.toFixed(3)}`
                          : gpsStatus === 'acquiring'
                          ? 'GPS Acquiring…'
                          : 'GPS Unavailable'}
                      </span>
                    </p>
                    <p className="text-[#a0aec0]">{verifiedCount} Contacts Saved</p>
                  </div>
                  <div className="flex justify-center gap-2 pt-0.5">
                    <button
                      type="button"
                      onClick={() => {
                        playClickSound();
                        setWatchMode('safewalk');
                      }}
                      className="bg-[#1769AA] text-white text-[10px] font-bold px-3 py-1.5 rounded-xl"
                    >
                      Safe Walk
                    </button>
                    <a
                      href="tel:112"
                      className="bg-[#E53945] text-white text-[10px] font-bold px-3 py-1.5 rounded-xl"
                    >
                      Call 112
                    </a>
                  </div>
                </div>
              )}

              {/* Bottom Watch Bar */}
              <div className="pb-1 text-[10px] text-emerald-400 font-semibold flex items-center justify-center space-x-1">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
                <span>SHAKTI Connected</span>
              </div>
            </div>
          </div>
        </div>

        {/* Interactive Hardware Button Controls Legend */}
        <div className="bg-white rounded-2xl p-4 shadow-xs border border-[#DCE7F2] max-w-md w-full grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={handleCrownPress}
            className="p-2.5 rounded-xl bg-[#F5F9FF] hover:bg-[#EAF4FF] border border-[#DCE7F2] text-left transition-colors"
          >
            <p className="text-xs font-bold text-[#123B63]">Crown Button (Right)</p>
            <p className="text-[11px] text-[#718096]">Switch watch screen</p>
          </button>
          <button
            type="button"
            onClick={handleSideButtonPress}
            className="p-2.5 rounded-xl bg-[#F5F9FF] hover:bg-[#EAF4FF] border border-[#DCE7F2] text-left transition-colors"
          >
            <p className="text-xs font-bold text-[#123B63]">Side Button (Left)</p>
            <p className="text-[11px] text-[#718096]">Toggle Safe Walk</p>
          </button>
        </div>

        {/* Live Tracking Link Bar below Watch when SOS active */}
        {activeIncident && (
          <div className="bg-white rounded-2xl p-4 shadow-md border border-[#E53945]/40 max-w-md w-full flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-bold text-[#E53945]">Live Location Tracking Ready</p>
              <p className="text-xs text-[#718096] truncate">
                {`${window.location.origin}/track/${activeIncident.trackingToken}`}
              </p>
            </div>
            <button
              type="button"
              aria-label="Open live map and directions"
              onClick={() => {
                playClickSound();
                onOpenLiveMap(activeIncident.trackingToken);
              }}
              className="inline-flex items-center space-x-1.5 bg-[#1769AA] hover:bg-[#123B63] text-white px-3.5 py-2 rounded-xl text-xs font-bold shrink-0 shadow-sm"
            >
              <span>Live Map</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
