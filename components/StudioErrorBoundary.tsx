'use client';

import React from 'react';
import { AlertTriangle, RefreshCw, Trash2 } from 'lucide-react';

interface StudioErrorBoundaryProps {
  children: React.ReactNode;
}

interface StudioErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export default class StudioErrorBoundary extends React.Component<
  StudioErrorBoundaryProps,
  StudioErrorBoundaryState
> {
  constructor(props: StudioErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): StudioErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error?.message || 'Unexpected Studio render error.',
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('StudioErrorBoundary caught error:', error, info);
  }

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="min-h-screen bg-[#09090d] text-[#f2f2f7] flex items-center justify-center p-6">
        <div className="max-w-lg w-full rounded-2xl bg-[#11111a] border border-[#2c2c42] p-6 space-y-4 shadow-2xl">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-300">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white">NLE Viewport Recovery</h2>
              <p className="text-xs text-[#9a9ab4]">
                The workspace caught a GPU/UI fault safely without losing your IndexedDB project.
              </p>
            </div>
          </div>

          <div className="rounded-lg bg-[#0b0b12] border border-[#222234] p-3 text-xs font-mono text-amber-200 break-words">
            {this.state.errorMessage}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => this.setState({ hasError: false, errorMessage: '' })}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#e23be2] hover:bg-[#cf30cf] text-xs font-semibold text-white cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Recover Workspace</span>
            </button>
            <button
              type="button"
              onClick={() => {
                try {
                  localStorage.removeItem('ow_model_prefs_v1');
                } catch {}
                window.location.reload();
              }}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#1a1a28] hover:bg-[#252538] border border-[#2c2c42] text-xs font-semibold text-white cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Reset UI Prefs & Reload</span>
            </button>
          </div>
        </div>
      </div>
    );
  }
}
