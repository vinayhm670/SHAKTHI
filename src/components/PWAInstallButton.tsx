import React, { useState } from 'react';
import { Download, Smartphone, Share, PlusSquare, CheckCircle, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { playClickSound } from '../utils/audio';

interface PWAInstallButtonProps {
  variant?: 'header' | 'card';
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ variant = 'header' }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  const handleInstallClick = async () => {
    playClickSound();
    if (isInstallable) {
      const accepted = await install();
      if (!accepted) {
        setShowGuide(true);
      }
      return;
    }
    setShowGuide(true);
  };

  const guideModal = showGuide && (
    <div className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4">
      <div className="bg-white rounded-3xl p-6 max-w-sm w-full shadow-2xl border border-[#DCE7F2] space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center space-x-3">
            <img
              src="/pwa-192x192.png"
              alt="SHAKTI App Icon"
              className="w-12 h-12 rounded-2xl shadow-md border border-[#DCE7F2]"
            />
            <div>
              <h3 className="font-bold text-base text-[#123B63]">Add SHAKTI to Home Screen</h3>
              <p className="text-xs text-[#718096]">1-tap emergency app shortcut</p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Close install guide"
            onClick={() => setShowGuide(false)}
            className="p-1.5 rounded-lg text-[#718096] hover:bg-[#F5F9FF]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {isIOS ? (
          <div className="bg-[#F5F9FF] p-4 rounded-2xl border border-[#DCE7F2] space-y-2.5 text-xs text-[#123B63]">
            <p className="font-bold">On iPhone / iPad (Safari):</p>
            <p className="flex items-center gap-2">
              <Share className="w-4 h-4 text-[#1769AA] shrink-0" />
              <span>1. Tap the <strong>Share</strong> button in Safari.</span>
            </p>
            <p className="flex items-center gap-2">
              <PlusSquare className="w-4 h-4 text-[#1769AA] shrink-0" />
              <span>2. Scroll down and tap <strong>Add to Home Screen</strong>.</span>
            </p>
          </div>
        ) : (
          <div className="bg-[#F5F9FF] p-4 rounded-2xl border border-[#DCE7F2] space-y-2 text-xs text-[#123B63]">
            <p className="font-bold">On Android (Chrome) or Desktop:</p>
            <p>1. Open the browser menu (<strong>⋮</strong> in Chrome or address bar install icon).</p>
            <p>2. Tap <strong>Add to Home screen</strong> or <strong>Install SHAKTI</strong>.</p>
          </div>
        )}

        <button
          type="button"
          onClick={() => setShowGuide(false)}
          className="w-full bg-[#1769AA] hover:bg-[#123B63] text-white font-bold py-2.5 rounded-xl text-xs transition-colors"
        >
          Got it
        </button>
      </div>
    </div>
  );

  if (variant === 'card') {
    return (
      <>
        <div className="bg-white rounded-3xl p-6 sm:p-8 shadow-md border border-[#DCE7F2] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex items-center space-x-4">
            <img
              src="/pwa-192x192.png"
              alt="SHAKTI Home Screen App Icon"
              className="w-16 h-16 rounded-2xl shadow-md border border-[#DCE7F2] shrink-0"
            />
            <div>
              <span className="text-[11px] font-bold text-[#1769AA] bg-[#EAF4FF] px-2.5 py-0.5 rounded-full uppercase">
                Home Screen Shortcut
              </span>
              <h2 className="text-lg font-bold text-[#123B63] mt-1">Install SHAKTI App Icon</h2>
              <p className="text-xs text-[#718096]">
                Launch SOS directly from your phone home screen like a native app.
              </p>
            </div>
          </div>

          {isInstalled ? (
            <span className="inline-flex items-center space-x-1.5 text-xs font-bold text-emerald-700 bg-emerald-50 px-3.5 py-2 rounded-xl border border-emerald-200 shrink-0">
              <CheckCircle className="w-4 h-4" />
              <span>Installed</span>
            </span>
          ) : (
            <button
              type="button"
              onClick={handleInstallClick}
              className="inline-flex items-center space-x-2 bg-[#1769AA] hover:bg-[#123B63] text-white font-bold px-4 py-2.5 rounded-xl text-xs sm:text-sm shadow-sm transition-colors shrink-0"
            >
              <Download className="w-4 h-4" />
              <span>{isInstallable ? 'Install App' : 'Add to Home Screen'}</span>
            </button>
          )}
        </div>
        {guideModal}
      </>
    );
  }

  // Header variant: suppress when already running in standalone mode
  if (isInstalled) {
    return null;
  }

  // Show compact header install button when native prompt or iOS is available, or compact mobile/desktop shortcut button
  return (
    <>
      <button
        type="button"
        onClick={handleInstallClick}
        aria-label="Install SHAKTI App to Home Screen"
        title="Add SHAKTI shortcut to Home Screen"
        className="inline-flex items-center space-x-1.5 bg-[#EAF4FF] hover:bg-[#dcebff] text-[#1769AA] border border-[#1769AA]/25 px-2.5 sm:px-3 py-2 rounded-lg text-xs font-bold transition-colors shrink-0"
      >
        <Smartphone className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
        <span className="hidden sm:inline">{isInstallable ? 'Install App' : 'Add App'}</span>
      </button>
      {guideModal}
    </>
  );
};
