'use client';

import React, { useEffect } from 'react';
import { ShieldAlert, CheckCircle2, ExternalLink, Lock } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { useAgeGateConsent } from '@/lib/storageHooks';

interface AgeGateModalProps {
  onConsentChange?: (consented: boolean) => void;
}

export default function AgeGateModal({ onConsentChange }: AgeGateModalProps) {
  const [isConsented, setConsent] = useAgeGateConsent();

  useEffect(() => {
    if (typeof document === 'undefined') return;
    if (!isConsented) {
      const prevOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
      return () => {
        document.body.style.overflow = prevOverflow;
      };
    }
  }, [isConsented]);

  const handleConfirmAge = () => {
    setConsent(true);
    onConsentChange?.(true);
  };

  const handleUnderage = () => {
    window.location.href = 'https://en.wikipedia.org/wiki/Age_verification';
  };

  if (isConsented) return null;

  return (
    <AnimatePresence>
      {!isConsented && (
        <div
          id="ageGate"
          role="dialog"
          aria-modal="true"
          aria-labelledby="ageGateTitle"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#07070b]/92 backdrop-blur-lg"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 12 }}
            transition={{ duration: 0.2, ease: 'easeOut' }}
            className="relative w-full max-w-md p-8 text-center rounded-2xl bg-[#111118] border border-[#232332] shadow-2xl"
          >
            <div className="flex items-center justify-center gap-2.5 mb-5">
              <span className="w-7 h-7 rounded-lg bg-gradient-to-br from-[#e23be2] to-[#7b5cff] flex items-center justify-center text-white text-xs font-bold font-mono tabular-nums">
                18+
              </span>
              <span className="text-xl font-extrabold tracking-tight text-white">
                PornWorks <span className="text-[#e23be2]">AI</span>
              </span>
            </div>

            <div className="w-12 h-12 mx-auto mb-4 rounded-xl bg-[#171722] border border-[#232332] flex items-center justify-center">
              <ShieldAlert className="w-6 h-6 text-[#e23be2]" />
            </div>

            <h2 id="ageGateTitle" className="text-2xl font-bold text-white mb-2 tracking-tight">
              Adult Content Verification
            </h2>

            <p className="text-sm text-[#9494a8] leading-relaxed mb-6">
              This platform contains adult-oriented content, AI-generated imagery, and video media. By entering, you confirm that you are at least 18 years of age or the legal age of majority in your jurisdiction.
            </p>

            <div className="p-3.5 mb-6 rounded-xl bg-[#171722] border border-[#232332] text-xs text-[#9494a8] flex items-start gap-2.5 text-left">
              <Lock className="w-4 h-4 text-[#7b5cff] shrink-0 mt-0.5" />
              <span>
                By continuing, you confirm prior consent will be saved locally and agree to our{' '}
                <a href="#tos" className="text-white hover:text-[#e23be2] underline decoration-[#2d2d40]">
                  Terms of Service
                </a>{' '}
                and{' '}
                <a href="#privacy" className="text-white hover:text-[#e23be2] underline decoration-[#2d2d40]">
                  Privacy Policy
                </a>
                .
              </span>
            </div>

            <div className="flex flex-col gap-3">
              <button
                id="enterBtn"
                type="button"
                onClick={handleConfirmAge}
                className="w-full py-3.5 px-6 rounded-xl font-bold text-white text-sm bg-gradient-to-r from-[#e23be2] to-[#7b5cff] hover:brightness-110 active:scale-[0.99] transition-all flex items-center justify-center gap-2 cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>I am 18 years old or older</span>
              </button>

              <button
                id="underageBtn"
                type="button"
                onClick={handleUnderage}
                className="w-full py-2.5 text-xs text-[#9494a8] hover:text-white transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <span>I am under 18 — Exit website</span>
                <ExternalLink className="w-3.5 h-3.5 opacity-60" />
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
