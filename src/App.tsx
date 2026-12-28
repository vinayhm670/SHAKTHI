import React, { useState, useEffect } from 'react';
import { Navbar } from './components/Navbar';
import { Dashboard } from './components/Dashboard';
import { SafeWalk } from './components/SafeWalk';
import { Smartwatch } from './components/Smartwatch';
import { Settings } from './components/Settings';
import { LiveTrackingView } from './components/LiveTrackingView';
import { LoginView } from './components/LoginView';
import { Contact, UserProfile, EmergencyIncident, SafeWalkSession } from './types';

export default function App() {
  const [activeTab, setActiveTab] = useState<'home' | 'safewalk' | 'smartwatch' | 'settings'>('home');
  const [userProfile, setUserProfile] = useState<UserProfile>({
    name: '',
    phone: '',
    email: '',
    emergencyMessage: 'I am in an emergency and need immediate assistance. Please track my live location.',
    soundAlerts: true
  });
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

  // Fetch initial profile, contacts, active SOS incident, and active Safe Walk
  const fetchData = () => {
    fetch('/api/profile')
      .then((res) => res.json())
      .then((data) => {
        if (data) setUserProfile(data);
        setIsLoaded(true);
      })
      .catch((e) => {
        console.error(e);
        setIsLoaded(true);
      });

    fetch('/api/contacts')
      .then((res) => res.json())
      .then((data) => {
        if (Array.isArray(data)) setContacts(data);
      })
      .catch((e) => console.error(e));

    fetch('/api/sos/active')
      .then((res) => res.json())
      .then((data) => {
        setActiveIncident(data || null);
      })
      .catch((e) => console.error(e));

    fetch('/api/safe-walk/active')
      .then((res) => res.json())
      .then((data) => {
        setActiveSafeWalk(data || null);
      })
      .catch((e) => console.error(e));
  };

  useEffect(() => {
    fetchData();
  }, []);

  const openLiveMap = (token: string) => {
    window.history.pushState({}, '', `/track/${token}`);
    setTrackingToken(token);
  };

  const closeLiveMap = () => {
    window.history.pushState({}, '', '/');
    setTrackingToken(null);
  };

  if (trackingToken) {
    return <LiveTrackingView token={trackingToken} onBack={closeLiveMap} />;
  }

  // If profile name is not set, show Login / Onboarding View
  if (isLoaded && !userProfile.name) {
    return (
      <LoginView
        userProfile={userProfile}
        onLoginSuccess={(profile) => {
          setUserProfile(profile);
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
          />
        )}
      </main>
    </div>
  );
}
