import React, { useState, useEffect, useCallback } from 'react';
import { Navbar } from './components/Navbar';
import { Dashboard } from './components/Dashboard';
import { SafeWalk } from './components/SafeWalk';
import { Smartwatch } from './components/Smartwatch';
import { Settings } from './components/Settings';
import { LiveTrackingView } from './components/LiveTrackingView';
import { LoginView } from './components/LoginView';
import { Contact, UserProfile, EmergencyIncident, SafeWalkSession } from './types';
import { apiFetch, getSessionToken, clearSessionToken } from './utils/api';

const EMPTY_PROFILE: UserProfile = {
  name: '',
  phone: '',
  email: '',
  emergencyMessage: 'I am in an emergency and need immediate assistance. Please track my live location.',
  soundAlerts: true
};

export default function App() {
  const [activeTab, setActiveTab] = useState<'home' | 'safewalk' | 'smartwatch' | 'settings'>('home');
  const [hasToken, setHasToken] = useState<boolean>(() => Boolean(getSessionToken()));
  const [userProfile, setUserProfile] = useState<UserProfile>(EMPTY_PROFILE);
  const [isLoaded, setIsLoaded] = useState(false);
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [activeIncident, setActiveIncident] = useState<EmergencyIncident | null>(null);
  const [activeSafeWalk, setActiveSafeWalk] = useState<SafeWalkSession | null>(null);
  const [trackingToken, setTrackingToken] = useState<string | null>(() => {
    const path = window.location.pathname;
    if (path.startsWith('/track/')) {
      return path.split('/track/')[1] || null;
    }
    return null;
  });

  const resetSessionState = useCallback(() => {
    clearSessionToken();
    setHasToken(false);
    setUserProfile(EMPTY_PROFILE);
    setContacts([]);
    setActiveIncident(null);
    setActiveSafeWalk(null);
    setActiveTab('home');
    setIsLoaded(true);
  }, []);

  // Sync browser back/forward navigation with tracking view
  useEffect(() => {
    const handlePopState = () => {
      const path = window.location.pathname;
      if (path.startsWith('/track/')) {
        setTrackingToken(path.split('/track/')[1] || null);
      } else {
        setTrackingToken(null);
      }
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  // Immediately show Login screen if backend rejects expired/invalid session token
  useEffect(() => {
    const onUnauthorized = () => resetSessionState();
    window.addEventListener('shakthi:unauthorized', onUnauthorized);
    return () => window.removeEventListener('shakthi:unauthorized', onUnauthorized);
  }, [resetSessionState]);

  // Fetch authenticated user's profile, contacts, active SOS incident, and active Safe Walk
  const fetchData = useCallback(() => {
    if (!getSessionToken()) {
      setHasToken(false);
      setIsLoaded(true);
      return;
    }

    apiFetch('/api/profile')
      .then((res) => {
        if (!res.ok) return null;
        return res.json();
      })
      .then((data) => {
        if (data && data.name) {
          setUserProfile(data);
          setHasToken(true);
        }
        setIsLoaded(true);
      })
      .catch((e) => {
        console.error(e);
        setIsLoaded(true);
      });

    apiFetch('/api/contacts')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (Array.isArray(data)) setContacts(data);
      })
      .catch((e) => console.error(e));

    apiFetch('/api/sos/active')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        setActiveIncident(data || null);
      })
      .catch((e) => console.error(e));

    apiFetch('/api/safe-walk/active')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        setActiveSafeWalk(data || null);
      })
      .catch((e) => console.error(e));
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const handleLogout = async () => {
    try {
      await apiFetch('/api/auth/logout', { method: 'POST' });
    } catch {
      // Clear local session even if offline
    }
    resetSessionState();
  };

  const openLiveMap = (token: string) => {
    window.history.pushState({}, '', `/track/${token}`);
    setTrackingToken(token);
  };

  const closeLiveMap = () => {
    window.history.pushState({}, '', '/');
    setTrackingToken(null);
  };

  // Public tracking links work without login so contacts can open the map straight from SMS
  if (trackingToken) {
    return <LiveTrackingView token={trackingToken} onBack={closeLiveMap} />;
  }

  // Wait briefly while verifying saved session token
  if (!isLoaded) {
    return (
      <div className="min-h-screen bg-[#F5F9FF] flex items-center justify-center">
        <div className="text-center space-y-3">
          <div className="w-10 h-10 border-4 border-[#1769AA] border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-xs font-bold text-[#123B63]">Loading SHAKTI…</p>
        </div>
      </div>
    );
  }

  // Any new mobile/device/browser without its own session token is prompted to sign in / create account
  if (!hasToken || !userProfile.name) {
    return (
      <LoginView
        onLoginSuccess={(profile) => {
          setUserProfile(profile);
          setHasToken(true);
          setActiveTab('home');
          fetchData();
        }}
      />
    );
  }

  const activeIncidentCount = activeIncident ? 1 : 0;

  return (
    <div
      className={`min-h-screen text-[#172B4D] font-sans selection:bg-[#1769AA] selection:text-white transition-all duration-500 ${
        activeIncident
          ? 'bg-red-50/90 ring-4 ring-inset ring-[#E53945] shakti-red-lighting'
          : 'bg-[#F5F9FF]'
      }`}
    >
      <Navbar
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        activeIncidentCount={activeIncidentCount}
        hasActiveSafeWalk={Boolean(activeSafeWalk)}
        userName={userProfile.name}
        onLogout={handleLogout}
      />

      <main>
        {activeTab === 'home' && (
          <Dashboard
            userProfile={userProfile}
            contacts={contacts}
            activeIncident={activeIncident}
            setActiveIncident={setActiveIncident}
            onRefreshData={fetchData}
            onOpenLiveMap={openLiveMap}
            onNavigateTab={setActiveTab}
          />
        )}
        {activeTab === 'safewalk' && (
          <SafeWalk
            contacts={contacts}
            activeSession={activeSafeWalk}
            setActiveSession={setActiveSafeWalk}
            onRefreshData={fetchData}
            onNavigateTab={setActiveTab}
          />
        )}
        {activeTab === 'smartwatch' && (
          <Smartwatch
            contacts={contacts}
            activeIncident={activeIncident}
            setActiveIncident={setActiveIncident}
            activeSafeWalk={activeSafeWalk}
            setActiveSafeWalk={setActiveSafeWalk}
            onOpenLiveMap={openLiveMap}
            onRefreshData={fetchData}
            onNavigateTab={setActiveTab}
          />
        )}
        {activeTab === 'settings' && (
          <Settings
            userProfile={userProfile}
            setUserProfile={setUserProfile}
            contacts={contacts}
            onRefreshContacts={fetchData}
            onNavigateTab={setActiveTab}
            onLogout={handleLogout}
          />
        )}
      </main>
    </div>
  );
}
