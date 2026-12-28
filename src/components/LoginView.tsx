import React, { useState } from 'react';
import { ShieldAlert, User, Phone, Mail, ArrowRight } from 'lucide-react';
import { UserProfile } from '../types';
import { playClickSound } from '../utils/audio';
import { normalizeIndianPhone } from '../utils/sms';

interface LoginViewProps {
  userProfile: UserProfile;
  onLoginSuccess: (profile: UserProfile) => void;
}

export const LoginView: React.FC<LoginViewProps> = ({ userProfile, onLoginSuccess }) => {
  const [name, setName] = useState(userProfile.name || '');
  const [phone, setPhone] = useState(userProfile.phone || '');
  const [email, setEmail] = useState(userProfile.email || '');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!name.trim()) {
      setError('Please enter your full name.');
      return;
    }
    const normalizedPhone = normalizeIndianPhone(phone);
    if (!normalizedPhone) {
      setError('Please enter a valid 10-digit Indian mobile number.');
      return;
    }
    if (!email.trim() || !email.includes('@')) {
      setError('Please enter a valid email address.');
      return;
    }

    playClickSound();
    setLoading(true);
    try {
      const updated: UserProfile = {
        ...userProfile,
        name: name.trim(),
        phone: normalizedPhone,
        email: email.trim()
      };
      const res = await fetch('/api/profile', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updated)
      });
      const data = await res.json();
      onLoginSuccess(data || updated);
    } catch (err) {
      console.error(err);
      setError('Failed to save profile. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#123B63] via-[#1769AA] to-[#0a2239] flex items-center justify-center p-4">
      <div className="bg-white rounded-3xl p-8 sm:p-10 max-w-md w-full shadow-2xl border border-blue-100 space-y-6">
        <div className="text-center space-y-2">
          <div className="w-16 h-16 bg-[#EAF4FF] text-[#1769AA] rounded-2xl flex items-center justify-center mx-auto shadow-inner">
            <ShieldAlert className="w-8 h-8 animate-pulse" />
          </div>
          <h1 className="text-2xl sm:text-3xl font-black text-[#123B63]">Welcome to SHAKTI</h1>
          <p className="text-xs sm:text-sm text-[#718096]">
            Women’s Safety & Emergency Response Platform. Please sign in with your details to continue.
          </p>
        </div>

        {error && (
          <p className="text-xs font-bold text-[#E53945] bg-red-50 p-3 rounded-xl border border-red-200">
            {error}
          </p>
        )}

        <form onSubmit={handleLogin} className="space-y-4">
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

          <button
            type="submit"
            disabled={loading}
            className="w-full bg-[#1769AA] hover:bg-[#123B63] text-white font-black py-4 px-6 rounded-2xl text-base shadow-[0_6px_20px_rgba(23,105,170,0.35)] transition-all flex items-center justify-center space-x-2"
          >
            <span>{loading ? 'Signing In...' : 'Sign In & Enter SHAKTI'}</span>
            <ArrowRight className="w-5 h-5" />
          </button>
        </form>
      </div>
    </div>
  );
};
