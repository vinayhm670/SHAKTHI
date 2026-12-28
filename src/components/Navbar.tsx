import React from 'react';
import { Shield, Home, Navigation, Watch, Settings as SettingsIcon, AlertCircle, LogOut } from 'lucide-react';
import { playClickSound } from '../utils/audio';
import { PWAInstallButton } from './PWAInstallButton';

interface NavbarProps {
  activeTab: 'home' | 'safewalk' | 'smartwatch' | 'settings' | 'tracking';
  setActiveTab: (tab: 'home' | 'safewalk' | 'smartwatch' | 'settings') => void;
  activeIncidentCount: number;
  hasActiveSafeWalk?: boolean;
  userName?: string;
  onLogout?: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  activeTab,
  setActiveTab,
  activeIncidentCount,
  hasActiveSafeWalk = false,
  userName,
  onLogout
}) => {
  const navItems = [
    { id: 'home', label: 'Home', icon: Home },
    { id: 'safewalk', label: 'Safe Walk', icon: Navigation },
    { id: 'smartwatch', label: 'Smartwatch', icon: Watch },
    { id: 'settings', label: 'Settings', icon: SettingsIcon },
  ];

  return (
    <>
      <header className="bg-white border-b border-[#DCE7F2] sticky top-0 z-40 shadow-xs">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8">
          <div className="flex justify-between h-14 sm:h-16 items-center">
            {/* Logo & Tagline */}
            <button
              type="button"
              className="flex items-center space-x-2.5 cursor-pointer text-left"
              onClick={() => {
                playClickSound();
                setActiveTab('home');
              }}
            >
              <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-gradient-to-br from-[#1769AA] to-[#123B63] flex items-center justify-center text-white shadow-md shadow-[#1769AA]/30 shrink-0">
                <Shield className="w-5 h-5 sm:w-6 sm:h-6" />
              </div>
              <div>
                <div className="flex items-center space-x-1.5 sm:space-x-2">
                  <span className="font-bold text-lg sm:text-xl text-[#123B63] tracking-tight">SHAKTI</span>
                  <span className="text-[10px] bg-[#EAF4FF] text-[#1769AA] font-semibold px-2 py-0.5 rounded-full border border-[#1769AA]/20">
                    SECURE v2.4
                  </span>
                </div>
                <p className="text-xs text-[#718096] hidden sm:block">Her Safety. Her Strength. Her Freedom.</p>
              </div>
            </button>

            {/* Desktop Navigation Links */}
            <nav className="hidden md:flex space-x-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                const isActive = activeTab === item.id;
                return (
                  <button
                    type="button"
                    key={item.id}
                    onClick={() => {
                      playClickSound();
                      setActiveTab(item.id as 'home' | 'safewalk' | 'smartwatch' | 'settings');
                    }}
                    className={`flex items-center space-x-2 px-4 py-2 rounded-lg text-sm font-medium transition-all ${
                      isActive
                        ? 'bg-[#1769AA] text-white shadow-sm shadow-[#1769AA]/30'
                        : 'text-[#172B4D] hover:bg-[#EAF4FF] hover:text-[#1769AA]'
                    }`}
                  >
                    <Icon className={`w-4 h-4 ${isActive ? 'text-white' : 'text-[#1769AA]'}`} />
                    <span>{item.label}</span>
                    {item.id === 'home' && activeIncidentCount > 0 && (
                      <span className="ml-1 w-2 h-2 rounded-full bg-[#E53945] animate-ping" />
                    )}
                    {item.id === 'safewalk' && hasActiveSafeWalk && (
                      <span className="ml-1 w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                    )}
                  </button>
                );
              })}
            </nav>

            {/* Install App, Logout & Emergency 112 quick actions */}
            <div className="flex items-center space-x-1.5 sm:space-x-2">
              <PWAInstallButton variant="header" />
              {onLogout && (
                <button
                  type="button"
                  onClick={() => {
                    playClickSound();
                    onLogout();
                  }}
                  title={userName ? `Sign out (${userName})` : 'Sign out'}
                  aria-label="Sign out"
                  className="flex items-center space-x-1 bg-[#F5F9FF] hover:bg-[#EAF4FF] text-[#123B63] border border-[#DCE7F2] px-2.5 sm:px-3 py-2 rounded-lg text-xs font-bold transition-colors shrink-0"
                >
                  <LogOut className="w-4 h-4 text-[#1769AA]" />
                  <span className="hidden sm:inline">Log Out</span>
                </button>
              )}
              <a
                href="tel:112"
                onClick={() => playClickSound()}
                className="flex items-center space-x-1.5 sm:space-x-2 bg-[#E53945] hover:bg-[#d32f2f] text-white px-3 sm:px-3.5 py-2 rounded-lg text-xs sm:text-sm font-bold shadow-md shadow-[#E53945]/30 transition-all hover:scale-105 active:scale-95 shrink-0"
              >
                <AlertCircle className="w-4 h-4 animate-pulse" />
                <span>CALL 112</span>
              </a>
            </div>
          </div>
        </div>
      </header>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Mobile Navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 bg-white border-t border-[#DCE7F2] z-50 px-2 pt-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))] flex justify-around shadow-[0_-4px_20px_rgba(18,59,99,0.08)]"
      >
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              type="button"
              key={item.id}
              onClick={() => {
                playClickSound();
                setActiveTab(item.id as 'home' | 'safewalk' | 'smartwatch' | 'settings');
              }}
              className={`relative flex flex-col items-center py-1 px-3 rounded-xl text-[11px] font-semibold transition-colors ${
                isActive ? 'text-[#1769AA] bg-[#EAF4FF]' : 'text-[#718096]'
              }`}
            >
              <Icon className="w-5 h-5 mb-0.5" />
              <span>{item.label}</span>
              {item.id === 'home' && activeIncidentCount > 0 && (
                <span className="absolute top-1 right-2 w-2 h-2 rounded-full bg-[#E53945] animate-ping" />
              )}
              {item.id === 'safewalk' && hasActiveSafeWalk && (
                <span className="absolute top-1 right-2 w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              )}
            </button>
          );
        })}
      </nav>
    </>
  );
};
