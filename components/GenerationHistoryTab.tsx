'use client';

import React, { useState } from 'react';
import {
  History,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Copy,
  Check,
  ExternalLink,
  Trash2,
  Clock,
  Link2,
  Sparkles,
  Image as ImageIcon,
  Video as VideoIcon,
  Film,
  Lock,
} from 'lucide-react';
import { GenerationHistoryEntry, GenerationAttemptStatus } from '@/lib/history';
import { UserAccount } from '@/lib/auth';

interface GenerationHistoryTabProps {
  history: GenerationHistoryEntry[];
  currentUser: UserAccount | null;
  onRemoveEntry: (id: string) => void;
  onClearHistory: () => void;
  onOpenOutputItem?: (entry: GenerationHistoryEntry) => void;
  onRequireAuth?: () => void;
}

export default function GenerationHistoryTab({
  history,
  currentUser,
  onRemoveEntry,
  onClearHistory,
  onOpenOutputItem,
  onRequireAuth,
}: GenerationHistoryTabProps) {
  const [statusFilter, setStatusFilter] = useState<'all' | GenerationAttemptStatus>('all');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const filteredHistory = history.filter((entry) => {
    if (statusFilter === 'all') return true;
    return entry.status === statusFilter;
  });

  const handleCopyUrl = (id: string, url: string) => {
    navigator.clipboard.writeText(url);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const formatTimestamp = (iso: string) => {
    try {
      const date = new Date(iso);
      return date.toLocaleString(undefined, {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      });
    } catch {
      return iso;
    }
  };

  if (!currentUser) {
    return (
      <div className="my-6 py-14 px-6 rounded-2xl bg-[#171724]/50 border border-[#262636] text-center flex flex-col items-center gap-3">
        <div className="w-12 h-12 rounded-2xl bg-[#13131c] border border-[#262636] flex items-center justify-center text-amber-400">
          <Lock className="w-6 h-6" />
        </div>
        <h3 className="text-base font-bold text-white">Sign in to view your persistent Generation History</h3>
        <p className="text-xs text-[#9a9ab0] max-w-md">
          Your generation attempts, timestamps, and final output URLs are securely tracked per account.
        </p>
        {onRequireAuth && (
          <button
            type="button"
            onClick={onRequireAuth}
            className="mt-2 px-5 py-2.5 rounded-xl text-xs font-bold text-white bg-gradient-to-r from-[#e23be2] to-[#7b5cff] hover:brightness-110 transition-all cursor-pointer"
          >
            Sign In / Create Account
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="py-5 space-y-4">
      {/* History Filter & Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-2xl bg-[#13131c] border border-[#262636]">
        <div className="flex flex-wrap items-center gap-1.5">
          {(['all', 'completed', 'flagged', 'failed'] as const).map((status) => {
            const count = history.filter((e) => status === 'all' || e.status === status).length;
            const isActive = statusFilter === status;
            return (
              <button
                key={status}
                type="button"
                onClick={() => setStatusFilter(status)}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold capitalize transition-all cursor-pointer ${
                  isActive
                    ? 'bg-[#202030] text-white border border-[#3a3a52] shadow-sm'
                    : 'text-[#9a9ab0] hover:text-white hover:bg-[#171724]'
                }`}
              >
                {status} ({count})
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-3">
          <span className="text-xs text-[#9a9ab0]">
            Account: <span className="text-white font-semibold">{currentUser.email}</span>
          </span>
          {history.length > 0 && (
            <button
              type="button"
              onClick={onClearHistory}
              className="px-3 py-1.5 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 text-rose-300 text-xs font-bold transition-colors cursor-pointer flex items-center gap-1.5"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Clear Log</span>
            </button>
          )}
        </div>
      </div>

      {/* Empty State */}
      {filteredHistory.length === 0 ? (
        <div className="py-16 text-center rounded-2xl bg-[#171724]/40 border border-[#262636]">
          <History className="w-10 h-10 text-[#9a9ab0] mx-auto mb-3 opacity-40" />
          <h3 className="text-base font-bold text-white mb-1">No generation attempts recorded</h3>
          <p className="text-xs text-[#9a9ab0] max-w-sm mx-auto">
            Every generation attempt from the AI Studio will be permanently logged here with timestamps and output URLs.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredHistory.map((entry) => {
            const isCopied = copiedId === entry.id;

            return (
              <div
                key={entry.id}
                className="rounded-2xl bg-[#171724] border border-[#262636] hover:border-[#3a3a52] p-4 transition-all space-y-3"
              >
                {/* Top Metadata Row */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    {/* Status Badge */}
                    <span
                      className={`px-2.5 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider flex items-center gap-1 ${
                        entry.status === 'completed'
                          ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/30'
                          : entry.status === 'flagged'
                          ? 'bg-amber-500/10 text-amber-400 border border-amber-500/30'
                          : 'bg-rose-500/10 text-rose-400 border border-rose-500/30'
                      }`}
                    >
                      {entry.status === 'completed' ? (
                        <CheckCircle2 className="w-3 h-3" />
                      ) : entry.status === 'flagged' ? (
                        <AlertTriangle className="w-3 h-3" />
                      ) : (
                        <XCircle className="w-3 h-3" />
                      )}
                      <span>{entry.status}</span>
                    </span>

                    {/* Media Type Badge */}
                    <span className="px-2.5 py-1 rounded-lg bg-[#13131c] border border-[#262636] text-[10px] font-bold uppercase text-[#e23be2] flex items-center gap-1">
                      {entry.mediaType === 'video' ? (
                        <VideoIcon className="w-3 h-3" />
                      ) : entry.mediaType === 'flick' ? (
                        <Film className="w-3 h-3" />
                      ) : (
                        <ImageIcon className="w-3 h-3" />
                      )}
                      <span>{entry.mediaType}</span>
                    </span>

                    <span className="text-xs font-semibold text-white">{entry.checkpoint}</span>
                    <span className="text-[11px] text-[#9a9ab0]">
                      • {entry.resolution || '4K'} ({entry.aspectRatio})
                      {entry.duration ? ` • ${entry.duration}` : ''}
                      {entry.seed ? ` • Seed ${entry.seed}` : ''}
                    </span>
                  </div>

                  {/* Timestamp & Delete */}
                  <div className="flex items-center gap-2">
                    <span
                      title={entry.timestamp}
                      suppressHydrationWarning
                      className="text-xs text-[#9a9ab0] flex items-center gap-1 font-mono"
                    >
                      <Clock className="w-3.5 h-3.5 text-[#7b5cff]" />
                      <span>{formatTimestamp(entry.timestamp)}</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => onRemoveEntry(entry.id)}
                      className="p-1.5 rounded-lg bg-[#13131c] hover:bg-rose-500/20 text-[#9a9ab0] hover:text-rose-400 border border-[#262636] transition-colors cursor-pointer"
                      title="Remove history entry"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Prompt Text */}
                <div className="p-3 rounded-xl bg-[#13131c] border border-[#262636] text-xs text-[#f2f2f7] leading-relaxed">
                  <span className="text-[10px] uppercase tracking-wider font-bold text-[#9a9ab0] block mb-1">
                    Prompt
                  </span>
                  {entry.prompt}
                </div>

                {/* Error Message if any */}
                {entry.errorMessage && (
                  <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/25 text-xs text-rose-300">
                    {entry.errorMessage}
                  </div>
                )}

                {/* Final Output URL Row */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-2 border-t border-[#262636]/70">
                  <div className="flex items-center gap-2 min-w-0 flex-1 bg-[#13131c] px-3 py-2 rounded-xl border border-[#262636]">
                    <Link2 className="w-3.5 h-3.5 text-[#7b5cff] shrink-0" />
                    <span className="text-[11px] font-mono text-[#9a9ab0] truncate" title={entry.outputUrl}>
                      {entry.outputUrl || 'No output URL (failed attempt)'}
                    </span>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {entry.outputUrl && (
                      <button
                        type="button"
                        onClick={() => handleCopyUrl(entry.id, entry.outputUrl)}
                        className="px-3 py-2 rounded-xl bg-[#13131c] hover:bg-[#202030] border border-[#262636] text-xs font-semibold text-white flex items-center gap-1.5 transition-colors cursor-pointer"
                      >
                        {isCopied ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-emerald-400" />
                            <span>Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" />
                            <span>Copy URL</span>
                          </>
                        )}
                      </button>
                    )}

                    {entry.status !== 'failed' && onOpenOutputItem && (
                      <button
                        type="button"
                        onClick={() => onOpenOutputItem(entry)}
                        className="px-3 py-2 rounded-xl bg-gradient-to-r from-[#e23be2]/20 to-[#7b5cff]/20 hover:from-[#e23be2]/35 hover:to-[#7b5cff]/35 border border-[#e23be2]/40 text-xs font-bold text-white flex items-center gap-1.5 transition-all cursor-pointer"
                      >
                        <ExternalLink className="w-3.5 h-3.5 text-[#e23be2]" />
                        <span>Inspect &amp; Save</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
