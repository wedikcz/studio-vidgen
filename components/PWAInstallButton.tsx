'use client';

import React, { useState } from 'react';
import { Download, Share2, PlusSquare, X, CheckCircle2 } from 'lucide-react';
import { usePWAInstall } from '@/lib/usePWAInstall';

export function PWAInstallButton({ className = '' }: { className?: string }) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSModal, setShowIOSModal] = useState(false);
  const [isInstalling, setIsInstalling] = useState(false);

  // Hide if already running in standalone PWA window
  if (isInstalled) {
    return null;
  }

  const handleInstallClick = async () => {
    if (isInstallable) {
      setIsInstalling(true);
      try {
        await install();
      } finally {
        setIsInstalling(false);
      }
    } else if (isIOS) {
      setShowIOSModal(true);
    } else {
      // Direct desktop install hint or browser install guidance
      setShowIOSModal(true);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => void handleInstallClick()}
        disabled={isInstalling}
        title="Install Studio VidGen PRO as a standalone desktop/mobile app"
        className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-[#1a1528] hover:bg-[#251e3a] border border-[#e23be2]/40 hover:border-[#e23be2] text-[#e23be2] hover:text-white transition-all cursor-pointer whitespace-nowrap shadow-sm ${className}`.trim()}
      >
        <Download className="w-3.5 h-3.5 text-[#e23be2]" />
        <span>Install App</span>
      </button>

      {/* Installation Instruction Modal (for iOS Safari or manual install guidance) */}
      {showIOSModal && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm"
          onClick={() => setShowIOSModal(false)}
        >
          <div
            className="w-full max-w-sm rounded-2xl bg-[#11111a] border border-[#2b2b40] p-6 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-gradient-to-tr from-[#e23be2] to-[#7b5cff] flex items-center justify-center">
                  <Download className="w-4 h-4 text-white" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-white">Install Studio VidGen PRO</h3>
                  <p className="text-[11px] text-[#8e8ea6]">Desktop & Mobile PWA</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowIOSModal(false)}
                className="p-1 rounded-lg text-[#8e8ea6] hover:text-white hover:bg-[#1f1f2e] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs text-[#b8b8d0]">
              {isIOS ? (
                <>
                  <div className="flex items-start gap-2.5 p-2.5 rounded-xl bg-[#181826] border border-[#26263a]">
                    <Share2 className="w-4 h-4 text-[#e23be2] shrink-0 mt-0.5" />
                    <div>
                      <strong className="text-white block font-medium">Step 1: Tap Share</strong>
                      In Safari, tap the Share icon at the bottom of the screen.
                    </div>
                  </div>
                  <div className="flex items-start gap-2.5 p-2.5 rounded-xl bg-[#181826] border border-[#26263a]">
                    <PlusSquare className="w-4 h-4 text-[#7b5cff] shrink-0 mt-0.5" />
                    <div>
                      <strong className="text-white block font-medium">Step 2: Add to Home Screen</strong>
                      Scroll down in the action sheet and select &quot;Add to Home Screen&quot;.
                    </div>
                  </div>
                </>
              ) : (
                <>
                  <p>
                    Install Studio VidGen PRO for full-screen offline editing, faster GPU rendering, and dedicated dock window access.
                  </p>
                  <div className="p-3 rounded-xl bg-[#181826] border border-[#26263a] space-y-2 text-[11px]">
                    <div className="flex items-center gap-2 text-white font-medium">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                      <span>In Chrome / Edge:</span>
                    </div>
                    <p className="text-[#8e8ea6] pl-5.5">
                      Click the install icon in your address bar or press <strong>Settings (⋮) → Save and share → Install Studio VidGen PRO</strong>.
                    </p>
                  </div>
                </>
              )}
            </div>

            <button
              type="button"
              onClick={() => setShowIOSModal(false)}
              className="w-full py-2.5 rounded-xl bg-[#1d1d2c] hover:bg-[#28283e] text-xs font-semibold text-white transition-colors cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
      )}
    </>
  );
}
