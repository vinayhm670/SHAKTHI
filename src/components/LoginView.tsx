import React, { useState } from 'react';
import { ShieldAlert, User, Phone, Mail, Lock, ArrowRight, MapPin } from 'lucide-react';
import { UserProfile } from '../types';
import { playClickSound } from '../utils/audio';
import { normalizeIndianPhone } from '../utils/sms';
import { getDeviceLabel, setSessionToken } from '../utils/api';

interface LoginViewProps {
  onLoginSuccess: (profile: UserProfile) => void;
}

interface QuickCoords {
  latitude: number;
  longitude: number;
  accuracy?: number;
}

function captureDeviceLocationOnce(timeoutMs = 5000): Promise<QuickCoords | null> {
  if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
    return Promise.resolve(null);
  }
  if (
    typeof window !== 'undefined' &&
    !window.isSecureContext &&
    window.location.hostname !== 'localhost' &&
    window.location.hostname !== '127.0.0.1'
  ) {
    return Promise.resolve(null);
  }

  return new Promise((resolve) => {
    let settled = false;
    const finish = (coords: QuickCoords | null) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(coords);
    };

    const timer = window.setTimeout(() => finish(null), timeoutMs);

    navigator.geolocation.getCurrentPosition(
      (pos) =>
        finish({
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
          accuracy: pos.coords.accuracy
        }),
      (err) => {
        if (err.code !== 1) {
          navigator.geolocation.getCurrentPosition(
            (pos) =>
              finish({
                latitude: pos.coords.latitude,
                longitude: pos.coords.longitude,
                accuracy: pos.coords.accuracy
              }),
            () => finish(null),
            { enableHighAccuracy: false, maximumAge: 60000, timeout: 3000 }
          );
          return;
        }
        finish(null);
      },
      { enableHighAccuracy: true, maximumAge: 15000, timeout: Math.max(1500, timeoutMs - 1000) }
    );
  });
}

export const LoginView: React.FC<LoginViewProps> = ({ onLoginSuccess }) => {
  const [mode, setMode] = useState<'register' | 'login'>('register');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [statusNote, setStatusNote] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setStatusNote('');

    const normalizedPhone = normalizeIndianPhone(phone);
    if (!normalizedPhone) {
      setError('Please enter a valid 10-digit Indian mobile number.');
      return;
    }

    if (mode === 'register') {
      if (!name.trim()) {
        setError('Please enter your full name.');
        return;
      }
      if (!email.trim() || !email.includes('@')) {
        setError('Please enter a valid email address.');
        return;
      }
      if (pin.trim().length < 4) {
        setError('Please create a PIN or password of at least 4 characters.');
        return;
      }
    } else if (!pin.trim()) {
      setError('Please enter your PIN or password.');
      return;
    }

    playClickSound();
    setLoading(true);
    setStatusNote('Requesting this device’s live GPS location…');

    // Trigger location prompt directly from the user's button tap
    const coords = await captureDeviceLocationOnce(5000);
    setStatusNote(
      coords
        ? `Live GPS captured (${coords.latitude.toFixed(4)}, ${coords.longitude.toFixed(4)}). Signing in…`
        : 'Signing in… (you can allow Location on the dashboard)'
    );

    try {
      const endpoint = mode === 'register' ? '/api/auth/register' : '/api/auth/login';
      const payload =
        mode === 'register'
          ? {
              name: name.trim(),
              phone: normalizedPhone,
              email: email.trim(),
              pin: pin.trim(),
              deviceLabel: getDeviceLabel(),
              ...(coords || {})
            }
          : {
              phone: normalizedPhone,
              pin: pin.trim(),
              deviceLabel: getDeviceLabel(),
              ...(coords || {})
            };

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const data = await res.json();

      if (!res.ok) {
        setError(data?.error || 'Could not complete login. Please try again.');
        setStatusNote('');
        return;
      }

      if (data.token && data.profile) {
        setSessionToken(data.token);
        onLoginSuccess(data.profile);
      } else {
        setError('Unexpected response from server. Please try again.');
      }
    } catch (err) {
      console.error(err);
      setError('Network error while connecting to SHAKTI server.');
      setStatusNote('');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#123B63] via-[#1769AA] to-[#0a2239] flex items-center justify-center p-4">
      <div className="bg-white rounded-3xl p-6 sm:p-9 max-w-md w-full shadow-2xl border border-blue-100 space-y-5">
        <div className="text-center space-y-2">
          <div className="w-16 h-16 bg-[#EAF4FF] text-[#1769AA] rounded-2xl flex items-center justify-center mx-auto shadow-inner">
            <ShieldAlert className="w-8 h-8 animate-pulse" />
          </div>
          <h1 className="text-2xl sm:text-3xl font-black text-[#123B63]">Welcome to SHAKTI</h1>
          <p className="text-xs sm:text-sm text-[#718096]">
            Sign in on this device to keep your own private contacts, SOS alerts, and live GPS location.
          </p>
          <p className="inline-flex items-center space-x-1.5 text-[11px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-1 rounded-full">
            <MapPin className="w-3.5 h-3.5 shrink-0" />
            <span>Fetches this device’s real live location on login</span>
          </p>
        </div>

        {/* Mode Switcher */}
        <div className="grid grid-cols-2 bg-[#F5F9FF] p-1 rounded-2xl border border-[#DCE7F2]">
          <button
            type="button"
            onClick={() => {
              playClickSound();
              setMode('register');
              setError('');
            }}
            className={`py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all ${
              mode === 'register'
                ? 'bg-[#1769AA] text-white shadow-sm'
                : 'text-[#123B63] hover:bg-[#EAF4FF]'
            }`}
          >
            Create Account
          </button>
          <button
            type="button"
            onClick={() => {
              playClickSound();
              setMode('login');
              setError('');
            }}
            className={`py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all ${
              mode === 'login'
                ? 'bg-[#1769AA] text-white shadow-sm'
                : 'text-[#123B63] hover:bg-[#EAF4FF]'
            }`}
          >
            Sign In
          </button>
        </div>

        {error && (
          <p className="text-xs font-bold text-[#E53945] bg-red-50 p-3 rounded-xl border border-red-200">
            {error}
          </p>
        )}

        {statusNote && (
          <p className="text-xs font-semibold text-[#1769AA] bg-[#EAF4FF] p-3 rounded-xl border border-[#1769AA]/20">
            {statusNote}
          </p>
        )}

        <form onSubmit={handleSubmit} className="space-y-3.5">
          {mode === 'register' && (
            <div>
              <label className="text-xs font-semibold text-[#718096]">Full Name</label>
              <div className="relative mt-1">
                <User className="absolute left-3.5 top-3.5 w-4 h-4 text-[#718096]" />
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Priya Sharma"
                  className="w-full pl-10 pr-4 py-3 rounded-xl border border-[#DCE7F2] text-sm bg-[#F5F9FF] focus:bg-white transition-colors"
                />
              </div>
            </div>
          )}

          <div>
            <label className="text-xs font-semibold text-[#718096]">Mobile Number (10 digits)</label>
            <div className="relative mt-1">
              <Phone className="absolute left-3.5 top-3.5 w-4 h-4 text-[#718096]" />
              <input
                type="tel"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="9876543210"
                className="w-full pl-10 pr-4 py-3 rounded-xl border border-[#DCE7F2] text-sm bg-[#F5F9FF] focus:bg-white transition-colors"
              />
            </div>
          </div>

          {mode === 'register' && (
            <div>
              <label className="text-xs font-semibold text-[#718096]">Email Address</label>
              <div className="relative mt-1">
                <Mail className="absolute left-3.5 top-3.5 w-4 h-4 text-[#718096]" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="priya@example.com"
                  className="w-full pl-10 pr-4 py-3 rounded-xl border border-[#DCE7F2] text-sm bg-[#F5F9FF] focus:bg-white transition-colors"
                />
              </div>
            </div>
          )}

          <div>
            <label className="text-xs font-semibold text-[#718096]">
              {mode === 'register' ? 'Create 4-Digit PIN / Password' : 'Your PIN / Password'}
            </label>
            <div className="relative mt-1">
              <Lock className="absolute left-3.5 top-3.5 w-4 h-4 text-[#718096]" />
              <input
                type="password"
                required
                minLength={mode === 'register' ? 4 : 1}
                value={pin}
                onChange={(e) => setPin(e.target.value)}
                placeholder={mode === 'register' ? 'e.g. 1234 (min 4 characters)' : 'Enter your PIN'}
                className="w-full pl-10 pr-4 py-3 rounded-xl border border-[#DCE7F2] text-sm bg-[#F5F9FF] focus:bg-white transition-colors"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full bg-[#1769AA] hover:bg-[#123B63] disabled:opacity-60 text-white font-black py-4 px-6 rounded-2xl text-sm sm:text-base shadow-[0_6px_20px_rgba(23,105,170,0.35)] transition-all flex items-center justify-center space-x-2"
          >
            <span>
              {loading
                ? 'Fetching Location & Signing In…'
                : mode === 'register'
                ? 'Create Account & Share Live Location'
                : 'Sign In & Share Live Location'}
            </span>
            <ArrowRight className="w-5 h-5 shrink-0" />
          </button>
        </form>
      </div>
    </div>
  );
};
