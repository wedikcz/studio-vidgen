'use client';

import React, { useState, useRef, useEffect } from 'react';
import {
  Send,
  RotateCcw,
  Check,
  Clapperboard,
  AlertCircle,
  Loader2,
  ArrowRight,
  SlidersHorizontal,
  Wand2,
} from 'lucide-react';
import {
  DirectorApiProvider,
  DirectorChatMessage,
  DirectorExecutionStep,
  DirectorScriptProject,
} from '@/lib/directorTypes';
import { useDirectorChatStorage } from '@/lib/directorStorage';
import { checkContentModeration, getStoredModerationQueue, saveStoredModerationQueue } from '@/lib/moderation';
import { useAuth } from '@/lib/auth';

interface DirectorExecutiveChatProps {
  project: DirectorScriptProject;
  onProjectUpdate: (nextProject: DirectorScriptProject) => void;
  onResetProject: () => void;
}

const STARTER_BRIEFS = [
  'Direct a 3-scene neon cyberpunk fashion reel at midnight using LTX-2.5 with whip pans and wet street reflections',
  'Create a slow-motion golden hour penthouse editorial (16:9) with MiniMax-H3 and smooth anamorphic push-ins',
  'Build a 4-scene vertical 9:16 glamour story reel using Wan 2.2 with luxury silk lighting and ambient synth pacing',
];

function createChatId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

function currentIsoTimestamp(): string {
  return new Date().toISOString();
}

function formatMessageTimeUTC(iso: string): string {
  const match = iso.match(/T(\d{2}:\d{2})/);
  return match ? `${match[1]} UTC` : '10:00 UTC';
}

export default function DirectorExecutiveChat({
  project,
  onProjectUpdate,
  onResetProject,
}: DirectorExecutiveChatProps) {
  const { messages, saveMessages: setMessages, resetMessages } = useDirectorChatStorage();
  const [input, setInput] = useState('');
  const [provider, setProvider] = useState<DirectorApiProvider>('opensource');
  const [isSending, setIsSending] = useState(false);
  const [isEnhancingInput, setIsEnhancingInput] = useState(false);
  const [enhancedTagline, setEnhancedTagline] = useState<string | null>(null);
  const [activeStepIdx, setActiveStepIdx] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [lastFailedPrompt, setLastFailedPrompt] = useState<string | null>(null);

  const scrollEndRef = useRef<HTMLDivElement>(null);
  const { currentUser } = useAuth();

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isSending]);

  useEffect(() => {
    if (!isSending) return;
    const timer = setInterval(() => {
      setActiveStepIdx((prev) => (prev < 3 ? prev + 1 : prev));
    }, 900);
    return () => clearInterval(timer);
  }, [isSending]);

  const sendPrompt = async (promptText: string) => {
    const trimmed = promptText.trim();
    if (!trimmed || isSending) return;

    // Run automated moderation check
    const modCheck = checkContentModeration(trimmed);
    if (modCheck.isFlagged) {
      const queue = getStoredModerationQueue();
      saveStoredModerationQueue([
        {
          id: createChatId('mod'),
          prompt: trimmed,
          userId: currentUser?.id || 'guest-user',
          userEmail: currentUser?.email || 'guest@pornworks.ai',
          riskScore: modCheck.riskScore,
          reason: modCheck.reason,
          status: modCheck.status,
          createdAt: 'Just now',
        },
        ...queue,
      ]);
      setErrorMsg(modCheck.reason);
      return;
    }

    setErrorMsg(null);
    setLastFailedPrompt(null);

    const userMsg: DirectorChatMessage = {
      id: createChatId('msg-user'),
      role: 'user',
      content: trimmed,
      timestamp: currentIsoTimestamp(),
    };

    const nextMessages = [...messages, userMsg];
    setMessages(nextMessages);
    setInput('');
    setActiveStepIdx(0);
    setIsSending(true);

    try {
      const res = await fetch('/api/director/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          provider,
          currentProject: project,
          messages: nextMessages
            .filter((m) => m.id !== 'msg-welcome')
            .map((m) => ({ role: m.role, content: m.content })),
        }),
      });

      const data = await res.json();
      if (!res.ok || data.error) {
        throw new Error(data.error || `Director API error (${res.status})`);
      }

      const generatedProject: DirectorScriptProject = {
        ...data.project,
        colorGrade: project.colorGrade,
      };
      const steps: DirectorExecutionStep[] = [
        { label: 'Analyzed creative brief & tone', status: 'done' },
        {
          label: `Structured ${generatedProject.scenes.length} storyboard scenes`,
          status: 'done',
        },
        {
          label: `Assigned ${generatedProject.selectedModelId.toUpperCase()} & camera cues`,
          status: 'done',
        },
        { label: 'Synced live script & timeline workspace', status: 'done' },
      ];

      const assistantMsg: DirectorChatMessage = {
        id: createChatId('msg-ast'),
        role: 'assistant',
        content: data.reply,
        timestamp: currentIsoTimestamp(),
        executionSteps: steps,
        projectSnapshot: generatedProject,
        providerUsed: data.providerUsed,
      };

      setEnhancedTagline(null);
      setMessages((prev) => [...prev, assistantMsg]);
      onProjectUpdate(generatedProject);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to generate storyboard script.';
      setErrorMsg(msg);
      setLastFailedPrompt(trimmed);
    } finally {
      setIsSending(false);
      setActiveStepIdx(0);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    sendPrompt(input);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendPrompt(input);
    }
  };

  const handleEnhanceComposerInput = async () => {
    if (!input.trim() || isEnhancingInput || isSending) return;
    setIsEnhancingInput(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/gemini/enhance', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: input,
          mode: 'video',
          checkpoint: project.selectedModelId,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Prompt enhancement failed');
      }
      if (data.enhancedPrompt) {
        setInput(data.enhancedPrompt);
      }
      const meta = [data.cameraShot, data.lightingStyle].filter(Boolean).join(' · ');
      setEnhancedTagline(meta || null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to enhance director brief.');
    } finally {
      setIsEnhancingInput(false);
    }
  };

  const handleReset = () => {
    resetMessages();
    setErrorMsg(null);
    setLastFailedPrompt(null);
    setEnhancedTagline(null);
    onResetProject();
  };

  const executionLabels = [
    'Parsing directorial brief',
    'Drafting script beats & timing',
    'Configuring camera, lighting & model',
    'Updating live storyboard workspace',
  ];

  return (
    <aside className="flex flex-col h-full bg-[#0e0e15] border-b lg:border-b-0 lg:border-r border-[#1f1f2d]">
      {/* Left Pane Header */}
      <div className="px-4 py-3 border-b border-[#1f1f2d] bg-[#111118] flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-[#1a1a26] border border-[#2a2a3c] flex items-center justify-center text-[#e23be2] shrink-0">
            <Clapperboard className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h2 className="text-sm font-bold text-white truncate">Executive AI Director</h2>
            <p className="text-[11px] text-[#9494a8] truncate">
              Conversational script &amp; storyboard planner
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <div className="flex items-center p-0.5 rounded-lg bg-[#0b0b10] border border-[#1f1f2d]">
            <button
              type="button"
              onClick={() => setProvider('opensource')}
              className={`px-2 py-1 rounded-md text-[11px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                provider === 'opensource'
                  ? 'bg-[#1c1c28] text-white'
                  : 'text-[#9494a8] hover:text-white'
              }`}
              title="Use free open-source LLM API (Pollinations)"
            >
              Open-Source
            </button>
            <button
              type="button"
              onClick={() => setProvider('gemini')}
              className={`px-2 py-1 rounded-md text-[11px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                provider === 'gemini'
                  ? 'bg-[#1c1c28] text-white'
                  : 'text-[#9494a8] hover:text-white'
              }`}
              title="Use Gemini 4 Hydrogen free-tier API"
            >
              Gemini
            </button>
          </div>

          <button
            type="button"
            onClick={handleReset}
            className="p-1.5 rounded-lg bg-[#171722] hover:bg-[#1f1f2d] border border-[#232332] text-[#9494a8] hover:text-white transition-colors cursor-pointer"
            title="Reset conversation & storyboard"
            aria-label="Reset conversation"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Messages Stream */}
      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-5">
        {messages.map((msg) => (
          <div key={msg.id} className="space-y-2">
            {msg.role === 'user' ? (
              <div className="flex justify-end">
                <div className="max-w-[88%] rounded-xl bg-[#1a1a27] border border-[#28283a] px-3.5 py-2.5 text-sm text-[#f4f4f8] leading-relaxed">
                  {msg.content}
                </div>
              </div>
            ) : (
              <div className="space-y-2.5">
                {/* Manus-style Execution Steps */}
                {msg.executionSteps && msg.executionSteps.length > 0 && (
                  <div className="rounded-xl bg-[#111118] border border-[#1f1f2d] px-3.5 py-2.5 space-y-1.5">
                    {msg.executionSteps.map((step, i) => (
                      <div key={i} className="flex items-center gap-2 text-xs text-[#9494a8]">
                        <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                        <span>{step.label}</span>
                      </div>
                    ))}
                  </div>
                )}

                {/* Conversational Reply */}
                <div className="text-sm text-[#e4e4ef] leading-relaxed px-0.5">
                  {msg.content}
                </div>

                {/* Synced Project Snapshot Action */}
                {msg.projectSnapshot && (
                  <div className="rounded-xl bg-[#13131c] border border-[#232332] p-3 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-white truncate">
                        {msg.projectSnapshot.title}
                      </div>
                      <div className="text-[11px] text-[#9494a8] font-mono tabular-nums mt-0.5">
                        {msg.projectSnapshot.scenes.length} scenes ·{' '}
                        {msg.projectSnapshot.scenes.reduce((acc, s) => acc + s.durationSec, 0)}s ·{' '}
                        {msg.projectSnapshot.selectedModelId.toUpperCase()} ·{' '}
                        {msg.projectSnapshot.aspectRatio}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onProjectUpdate(msg.projectSnapshot!)}
                      className="px-2.5 py-1.5 rounded-lg bg-[#1c1c2a] hover:bg-[#252538] border border-[#2e2e44] text-xs font-semibold text-white whitespace-nowrap shrink-0 flex items-center gap-1 transition-colors cursor-pointer"
                    >
                      <span>Load Script</span>
                      <ArrowRight className="w-3 h-3" />
                    </button>
                  </div>
                )}

                {msg.providerUsed && (
                  <div className="text-[11px] text-[#6d6d85] px-0.5 flex items-center gap-1.5">
                    <span>{msg.providerUsed}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">
                      {formatMessageTimeUTC(msg.timestamp)}
                    </span>
                  </div>
                )}
              </div>
            )}
          </div>
        ))}

        {/* Live Agent Execution Progress */}
        {isSending && (
          <div className="rounded-xl bg-[#111118] border border-[#232332] p-3.5 space-y-2">
            {executionLabels.map((label, idx) => {
              const isDone = idx < activeStepIdx;
              const isCurrent = idx === activeStepIdx;
              return (
                <div
                  key={label}
                  className={`flex items-center gap-2 text-xs ${
                    isDone
                      ? 'text-[#9494a8]'
                      : isCurrent
                      ? 'text-white font-medium'
                      : 'text-[#5a5a70]'
                  }`}
                >
                  {isDone ? (
                    <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  ) : isCurrent ? (
                    <Loader2 className="w-3.5 h-3.5 text-[#e23be2] animate-spin shrink-0" />
                  ) : (
                    <span className="w-3.5 h-3.5 inline-block text-center font-mono">·</span>
                  )}
                  <span>{label}</span>
                </div>
              );
            })}
          </div>
        )}

        {/* Starter Briefs */}
        {messages.length === 1 && !isSending && (
          <div className="pt-2 space-y-2">
            <div className="text-xs font-semibold text-[#9494a8] flex items-center gap-1.5">
              <SlidersHorizontal className="w-3.5 h-3.5 text-[#7b5cff]" />
              <span>Try a directorial brief</span>
            </div>
            <div className="space-y-2">
              {STARTER_BRIEFS.map((brief, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => sendPrompt(brief)}
                  className="w-full text-left p-3 rounded-xl bg-[#111118] hover:bg-[#171724] border border-[#1f1f2d] hover:border-[#32324a] text-xs text-[#c6c6d8] hover:text-white leading-relaxed transition-colors cursor-pointer"
                >
                  {brief}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* API Error Alert */}
        {errorMsg && (
          <div className="rounded-xl bg-rose-500/10 border border-rose-500/30 p-3 text-xs text-rose-300 space-y-2">
            <div className="flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-400" />
              <span>{errorMsg}</span>
            </div>
            {lastFailedPrompt && (
              <button
                type="button"
                onClick={() => sendPrompt(lastFailedPrompt)}
                className="px-3 py-1.5 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 text-rose-200 font-semibold transition-colors cursor-pointer"
              >
                Retry Request
              </button>
            )}
          </div>
        )}

        <div ref={scrollEndRef} />
      </div>

      {/* Bottom Composer */}
      <form
        onSubmit={handleSubmit}
        className="p-3.5 border-t border-[#1f1f2d] bg-[#111118] shrink-0"
      >
        <div className="rounded-xl bg-[#0b0b10] border border-[#232332] focus-within:border-[#e23be2]/60 transition-colors p-2.5">
          <textarea
            rows={2}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            autoComplete="off"
            autoCorrect="off"
            spellCheck="false"
            suppressHydrationWarning
            placeholder="Enter keywords or describe your video concept (e.g. 'neon rain alley') and enhance or send…"
            className="w-full bg-transparent text-sm text-white placeholder-[#6d6d85] focus:outline-none resize-none leading-relaxed"
          />
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#1a1a26] mt-1.5">
            <span className="text-[11px] text-[#6d6d85] truncate max-w-[48%]">
              {enhancedTagline ? (
                <span className="font-mono text-[#c6c6d8]">{enhancedTagline}</span>
              ) : (
                'Enter to send · Shift+Enter newline'
              )}
            </span>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={handleEnhanceComposerInput}
                disabled={isEnhancingInput || isSending || !input.trim()}
                className="px-2.5 py-1.5 rounded-lg bg-[#171726] hover:bg-[#222236] border border-[#7b5cff]/40 text-xs font-bold text-white flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-45 whitespace-nowrap shrink-0"
                title="Expand short keywords into cinematic lighting & camera angles"
              >
                <Wand2
                  className={`w-3.5 h-3.5 text-[#e23be2] ${
                    isEnhancingInput ? 'animate-spin' : ''
                  }`}
                />
                <span>{isEnhancingInput ? 'Enhancing…' : 'Prompt Enhancer'}</span>
              </button>

              <button
                type="submit"
                disabled={isSending || !input.trim()}
                className="px-3.5 py-1.5 rounded-lg bg-gradient-to-r from-[#e23be2] to-[#7b5cff] hover:brightness-110 text-xs font-bold text-white flex items-center gap-1.5 transition-all cursor-pointer disabled:opacity-45 whitespace-nowrap shrink-0"
              >
                {isSending ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Directing…</span>
                  </>
                ) : (
                  <>
                    <Send className="w-3.5 h-3.5" />
                    <span>Generate Script</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      </form>
    </aside>
  );
}
