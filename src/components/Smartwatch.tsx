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
  X
} from 'lucide-react';
import { Contact, EmergencyIncident, SafeWalkSession } from '../types';
import { playEmergencyAlarm, stopEmergencyAlarm, playClickSound } from '../utils/audio';
import { WatchMode, getNextWatchMode, getRemainingSeconds, formatCountdown } from '../utils/safewalk';

interface SmartwatchProps {
  contacts: Contact[];
  activeIncident: EmergencyIncident | null;
  setActiveIncident: (incident: EmergencyIncident | null) => void;
  activeSafeWalk: SafeWalkSession | null;
  setActiveSafeWalk: (session: SafeWalkSession | null) => void;
  onOpenLiveMap: (token: string) => void;
  onRefreshData: () => void;
}

export const Smartwatch: React.FC<SmartwatchProps> = ({
  contacts,
  activeIncident,
  setActiveIncident,
  activeSafeWalk,
  setActiveSafeWalk,
  onOpenLiveMap,
  onRefreshData
}) => {
  const [currentTime, setCurrentTime] = useState(new Date());
  const [watchMode, setWatchMode] = useState<WatchMode>('sos');
  const [loading, setLoading] = useState(false);
  const [coords, setCoords] = useState<{ lat: number; lng: number }>({ lat: 12.9716, lng: 77.5946 });
  const [gpsReady, setGpsReady] = useState(false);

  // Watch Safe Walk creation state
  const [swDestination, setSwDestination] = useState('Home');
  const [swDuration, setSwDuration] = useState<number>(15);
  const [timeLeftSeconds, setTimeLeftSeconds] = useState(0);
  const [isOverdue, setIsOverdue] = useState(false);

  useEffect(() => {
    const timer = setInterval(() => setCurrentTime(new Date()), 1000);
    if ('geolocation' in navigator) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          setCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude });
          setGpsReady(true);
        },
        () => setGpsReady(false)
      );
    }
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

  // Instant Watch SOS Trigger
  const triggerWatchSos = async () => {
    playClickSound();
    playEmergencyAlarm();
    setLoading(true);

    try {
      const res = await fetch('/api/sos', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          latitude: coords.lat,
          longitude: coords.lng,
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
  };

  const resolveIncident = async () => {
    if (!activeIncident) return;
    playClickSound();
    try {
      await fetch(`/api/sos/${activeIncident.id}/resolve`, { method: 'POST' });
      stopEmergencyAlarm();
      setActiveIncident(null);
      onRefreshData();
    } catch (e) {
      console.error(e);
    }
  };

  // Start Safe Walk from Watch
  const startWatchSafeWalk = async () => {
    const dest = swDestination.trim() || 'Home';
    playClickSound();
    setLoading(true);
    try {
      const res = await fetch('/api/safe-walk', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          destination: dest,
          durationMinutes: swDuration,
          latitude: coords.lat,
          longitude: coords.lng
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

  const verifiedCount = contacts.filter((c) => c.verified).length;
  const hasRedAlert = Boolean(activeIncident) || isOverdue;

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
            Use the working watch crown & side buttons—or tap the watch tabs—to trigger SOS or run Safe Walk directly on the watch.
          </p>
        </div>
      </div>

      {/* Smartwatch Simulator Frame (Sized cleanly for mobile 390px and desktop) */}
      <div className="flex flex-col items-center py-2 sm:py-4 space-y-5">
        <div className="relative px-3">
          <div
            className={`relative w-[308px] h-[308px] sm:w-[388px] sm:h-[388px] rounded-full bg-gradient-to-br from-[#2c3e50] via-[#1a252f] to-[#0f171e] p-4 sm:p-6 shadow-[0_24px_55px_rgba(18,59,99,0.35)] border-[7px] border-[#34495e] flex flex-col items-center justify-center text-white transition-all duration-300 ${
              hasRedAlert ? 'ring-4 ring-[#E53945] shakti-red-lighting' : ''
            }`}
          >
            {/* Working Metallic Crown Button (Right) — Cycles Watch Screens */}
            <button
              type="button"
              onClick={handleCrownPress}
              aria-label="Switch Watch Mode"
              title="Crown Button: Switch between SOS, Safe Walk, and Status"
              className="absolute -right-3.5 top-1/2 -translate-y-1/2 w-3.5 h-12 bg-gradient-to-r from-[#95a5a6] to-[#64748b] hover:from-[#cbd5e1] hover:to-[#94a3b8] active:translate-x-[-2px] rounded-r-md border border-[#cbd5e1]/60 shadow-md cursor-pointer transition-all"
            />

            {/* Working Left Side Action Button — Quick Safe Walk Toggle */}
            <button
              type="button"
              onClick={handleSideButtonPress}
              aria-label="Quick Safe Walk Mode"
              title="Side Button: Quick switch to Safe Walk"
              className="absolute -left-3.5 top-1/3 w-3 h-9 bg-gradient-to-l from-[#95a5a6] to-[#64748b] hover:from-[#cbd5e1] hover:to-[#94a3b8] active:translate-x-[2px] rounded-l-md border border-[#cbd5e1]/60 shadow-md cursor-pointer transition-all"
            />

            {/* Watch Screen Display (Circular OLED style) */}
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
                activeIncident ? (
                  <div className="space-y-1.5 sm:space-y-2 my-auto">
                    <div className="w-10 h-10 sm:w-11 sm:h-11 bg-[#E53945]/30 rounded-full flex items-center justify-center mx-auto text-[#E53945] border border-red-500">
                      <ShieldAlert className="w-5 h-5 animate-pulse" />
                    </div>
                    <p className="text-[11px] sm:text-xs font-black text-[#ff6b6b] uppercase tracking-wider">
                      SOS BROADCASTING
                    </p>
                    <div className="flex flex-col items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          playClickSound();
                          onOpenLiveMap(activeIncident.trackingToken);
                        }}
                        className="inline-flex items-center space-x-1 bg-[#1769AA] hover:bg-[#123B63] text-white text-[11px] font-bold px-3 py-1.5 rounded-xl shadow-md"
                      >
                        <span>Live Map</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={resolveIncident}
                        className="bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold px-4 py-1.5 rounded-xl shadow-md"
                      >
                        I AM SAFE
                      </button>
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
                          {loading ? 'SENDING' : 'TOUCH INSTANT'}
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
                        {gpsReady ? 'GPS Live' : 'GPS Ready'}: {coords.lat.toFixed(3)}, {coords.lng.toFixed(3)}
                      </span>
                    </p>
                    <p className="text-[#a0aec0]">{verifiedCount} Verified Contacts Ready</p>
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

        {/* Interactive Hardware Button Controls Legend (Also clickable on mobile) */}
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
