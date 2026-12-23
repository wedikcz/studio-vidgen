'use client';

import React, { useState } from 'react';
import {
  X,
  ShieldAlert,
  CheckCircle2,
  XCircle,
  Trash2,
  AlertTriangle,
  Sparkles,
  Loader2,
} from 'lucide-react';
import { useModerationQueue } from '@/lib/moderation';

interface ModerationAdminModalProps {
  isOpen: boolean;
  onClose: () => void;
}

interface AiAuditFeedback {
  riskScore: number;
  verdict: 'approved' | 'pending_review' | 'rejected';
  rationale: string;
  provider: string;
}

export default function ModerationAdminModal({ isOpen, onClose }: ModerationAdminModalProps) {
  const [queue, setQueue] = useModerationQueue();
  const [filter, setFilter] = useState<'all' | 'pending_review' | 'approved' | 'rejected'>('all');
  const [auditingId, setAuditingId] = useState<string | null>(null);
  const [aiAudits, setAiAudits] = useState<Record<string, AiAuditFeedback>>({});
  const [auditError, setAuditError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleUpdateStatus = (id: string, newStatus: 'approved' | 'rejected') => {
    const updated = queue.map((item) => (item.id === id ? { ...item, status: newStatus } : item));
    setQueue(updated);
  };

  const handleDelete = (id: string) => {
    const updated = queue.filter((item) => item.id !== id);
    setQueue(updated);
  };

  const handleRunAiAudit = async (id: string, prompt: string, negativePrompt?: string) => {
    if (auditingId) return;
    setAuditingId(id);
    setAuditError(null);
    try {
      const res = await fetch('/api/gemini/superpowers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'compliance-audit',
          prompt,
          negativePrompt: negativePrompt || '',
        }),
      });
      const data = await res.json();
      if (!res.ok || data.error) {
        throw new Error(data.error || 'AI Compliance Audit failed');
      }
      setAiAudits((prev) => ({
        ...prev,
        [id]: {
          riskScore: data.riskScore,
          verdict: data.verdict,
          rationale: data.rationale,
          provider: data.provider || 'AI Safety',
        },
      }));
    } catch (err) {
      setAuditError(err instanceof Error ? err.message : 'Unable to run AI audit.');
    } finally {
      setAuditingId(null);
    }
  };

  const filteredQueue = queue.filter((item) => {
    if (filter === 'all') return true;
    return item.status === filter;
  });

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md animate-in fade-in duration-200">
      <div className="relative w-full max-w-4xl max-h-[90vh] bg-[#13131c] border border-[#262636] rounded-2xl shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#262636] bg-[#171724]">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-amber-500 to-rose-600 flex items-center justify-center text-white shadow-[0_0_15px_rgba(245,158,11,0.3)]">
              <ShieldAlert className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-black text-white flex items-center gap-2">
                Content Moderation &amp; Compliance Queue
              </h2>
              <p className="text-xs text-[#9a9ab0]">
                Automated safety checks, AI rubric audit &amp; manual review dashboard for legal compliance.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-[#9a9ab0] hover:text-white p-2 rounded-xl hover:bg-[#202030] transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Filter Toolbar */}
        <div className="px-6 py-3 border-b border-[#262636] bg-[#171724]/40 flex items-center justify-between gap-4">
          <div className="flex items-center gap-1.5 bg-[#13131c] p-1 rounded-xl border border-[#262636]">
            {(['all', 'pending_review', 'approved', 'rejected'] as const).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setFilter(f)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold capitalize transition-all cursor-pointer ${
                  filter === f
                    ? 'bg-[#202030] text-white shadow-sm border border-[#262636]'
                    : 'text-[#9a9ab0] hover:text-white'
                }`}
              >
                {f.replace('_', ' ')} ({queue.filter((i) => f === 'all' || i.status === f).length})
              </button>
            ))}
          </div>
          <div className="text-xs text-[#9a9ab0] font-mono tabular-nums">
            Total flagged: <span className="text-white font-bold">{queue.length}</span>
          </div>
        </div>

        {auditError && (
          <div className="mx-6 mt-4 p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-300">
            {auditError}
          </div>
        )}

        {/* Queue Items List */}
        <div className="flex-1 overflow-y-auto p-6 space-y-4">
          {filteredQueue.length === 0 ? (
            <div className="text-center py-16 text-[#9a9ab0] flex flex-col items-center justify-center gap-3">
              <CheckCircle2 className="w-10 h-10 text-emerald-400" />
              <p className="text-sm font-semibold text-white">No items in this filter queue.</p>
              <p className="text-xs text-[#9a9ab0]">All generated prompts comply with safety and moderation standards.</p>
            </div>
          ) : (
            filteredQueue.map((item) => {
              const audit = aiAudits[item.id];
              return (
                <div
                  key={item.id}
                  className="bg-[#171724] border border-[#262636] rounded-2xl p-4 flex flex-col gap-3 hover:border-[#3a3a52] transition-all"
                >
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex items-center gap-2.5 flex-wrap">
                      <span
                        className={`px-2.5 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider ${
                          item.status === 'approved'
                            ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/30'
                            : item.status === 'rejected'
                            ? 'bg-rose-500/10 text-rose-400 border border-rose-500/30'
                            : 'bg-amber-500/10 text-amber-400 border border-amber-500/30'
                        }`}
                      >
                        {item.status.replace('_', ' ')}
                      </span>
                      <span className="text-xs font-mono text-[#9a9ab0]">ID: {item.id}</span>
                      <span className="text-xs font-semibold font-mono tabular-nums text-[#7b5cff]">
                        Risk Score: {item.riskScore}/100
                      </span>
                    </div>
                    <span className="text-xs text-[#9a9ab0] shrink-0">{item.createdAt}</span>
                  </div>

                  <div className="bg-[#13131c] p-3 rounded-xl border border-[#262636] font-mono text-xs text-white">
                    <span className="text-[#9a9ab0] font-sans font-semibold text-[11px] block mb-1">Prompt:</span>
                    &ldquo;{item.prompt}&rdquo;
                  </div>

                  <div className="text-xs text-[#9a9ab0] bg-amber-500/5 p-2.5 rounded-xl border border-amber-500/20 flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                    <span>{item.reason}</span>
                  </div>

                  {audit && (
                    <div className="text-xs bg-[#13131c] p-3 rounded-xl border border-[#7b5cff]/35 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-white flex items-center gap-1.5">
                          <Sparkles className="w-3.5 h-3.5 text-[#e23be2]" />
                          <span>AI Audit Recommendation: {audit.verdict.replace('_', ' ').toUpperCase()}</span>
                        </span>
                        <span className="font-mono tabular-nums text-[#9494a8]">
                          AI Risk: {audit.riskScore}/100 · {audit.provider}
                        </span>
                      </div>
                      <p className="text-[#c6c6d8] leading-relaxed">{audit.rationale}</p>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#262636]">
                    <div className="text-xs text-[#9a9ab0]">
                      Creator: <span className="text-white font-medium">{item.userEmail || 'creator@aethercut.studio'}</span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleRunAiAudit(item.id, item.prompt, item.negativePrompt)}
                        disabled={auditingId === item.id}
                        className="px-3 py-1.5 rounded-lg bg-[#1d1d2e] hover:bg-[#272740] text-white border border-[#7b5cff]/40 text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
                      >
                        {auditingId === item.id ? (
                          <>
                            <Loader2 className="w-3.5 h-3.5 animate-spin text-[#e23be2]" />
                            <span>Auditing…</span>
                          </>
                        ) : (
                          <>
                            <Sparkles className="w-3.5 h-3.5 text-[#e23be2]" />
                            <span>AI Deep Audit</span>
                          </>
                        )}
                      </button>

                      {item.status !== 'approved' && (
                        <button
                          type="button"
                          onClick={() => handleUpdateStatus(item.id, 'approved')}
                          className="px-3 py-1.5 rounded-lg bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-300 border border-emerald-500/40 text-xs font-bold transition-all cursor-pointer flex items-center gap-1"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Approve</span>
                        </button>
                      )}
                      {item.status !== 'rejected' && (
                        <button
                          type="button"
                          onClick={() => handleUpdateStatus(item.id, 'rejected')}
                          className="px-3 py-1.5 rounded-lg bg-rose-600/20 hover:bg-rose-600/30 text-rose-300 border border-rose-500/40 text-xs font-bold transition-all cursor-pointer flex items-center gap-1"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          <span>Reject</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleDelete(item.id)}
                        className="p-1.5 rounded-lg bg-[#202030] hover:bg-rose-500/20 text-[#9a9ab0] hover:text-rose-400 border border-[#262636] transition-all cursor-pointer"
                        title="Delete log"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
