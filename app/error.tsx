'use client';

import React, { useEffect } from 'react';
import Link from 'next/link';
import { AlertTriangle, RefreshCw, Home } from 'lucide-react';

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error('Studio VidGen PRO route error:', error);
  }, [error]);

  return (
    <div className="min-h-screen bg-[#09090d] text-[#f2f2f7] flex items-center justify-center p-6">
      <div className="max-w-md w-full rounded-2xl bg-[#11111a] border border-[#2a2a3e] p-6 space-y-4 shadow-2xl">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-rose-500/15 border border-rose-500/30 flex items-center justify-center text-rose-400">
            <AlertTriangle className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-base font-bold text-white">Studio Recovery Mode</h1>
            <p className="text-xs text-[#9a9ab4]">
              An unexpected error occurred. Your timeline is safely saved in IndexedDB.
            </p>
          </div>
        </div>

        <div className="rounded-lg bg-[#0b0b12] border border-[#222234] p-3 text-xs font-mono text-rose-200 break-words">
          {error.message || 'Unexpected runtime exception'}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => reset()}
            className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[#e23be2] hover:bg-[#cf30cf] text-xs font-semibold text-white cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Retry Studio</span>
          </button>
          <Link
            href="/"
            className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[#1a1a28] hover:bg-[#252538] border border-[#2c2c42] text-xs font-semibold text-white"
          >
            <Home className="w-3.5 h-3.5" />
            <span>Reload Home</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
