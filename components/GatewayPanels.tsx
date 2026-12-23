'use client';

import React, { useState, useEffect, useRef } from 'react';
import {
  KeyRound,
  ShieldCheck,
  RefreshCw,
  LogOut,
  Plus,
  Trash2,
  Copy,
  Check,
  Wrench,
  Activity,
  Radio,
  Webhook,
  Play,
  Loader2,
  ExternalLink,
  Server,
} from 'lucide-react';
import { FREE_HOSTING_GUIDE, type BiFrostEvent } from '@/lib/hostingGuide';
import { syncSessionFromBackend } from '@/lib/auth';

interface SessionInfo {
  userId: string;
  email: string;
  name: string;
  role: string;
  scopes: string[];
  method: string;
  exp?: number;
}

interface ScopedTokenView {
  id: string;
  name: string;
  prefix: string;
  scopes: string[];
  createdAt: string;
  expiresAt: string;
  revoked: boolean;
}

interface WebhookView {
  id: string;
  targetUrl: string;
  secretPrefix: string;
  events: string[];
  lastStatus?: string;
}

const SCOPE_OPTIONS = [
  'mcp:read',
  'mcp:execute',
  'osint:read',
  'ai:generate',
  'stream:read',
  'webhook:write',
];

export function JwtAuthPanel() {
  const [session, setSession] = useState<SessionInfo | null>(null);
  const [authMode, setAuthMode] = useState<'register' | 'login'>('register');
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [tokens, setTokens] = useState<ScopedTokenView[]>([]);
  const [newTokenName, setNewTokenName] = useState('MCP Agent Key');
  const [newTokenScopes, setNewTokenScopes] = useState<string[]>([
    'mcp:read',
    'osint:read',
    'stream:read',
  ]);
  const [revealedToken, setRevealedToken] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const loadSessionAndTokens = async () => {
    try {
      const sRes = await fetch('/api/v10/auth/session', { credentials: 'include' });
      if (sRes.ok) {
        const sData = await sRes.json();
        setSession(sData.session || null);
        const tRes = await fetch('/api/v10/auth/tokens', { credentials: 'include' });
        if (tRes.ok) {
          const tData = await tRes.json();
          setTokens(Array.isArray(tData.tokens) ? tData.tokens : []);
        }
      } else {
        setSession(null);
        setTokens([]);
      }
    } catch {
      setSession(null);
    }
  };

  useEffect(() => {
    let cancelled = false;
    fetch('/api/v10/auth/session', { credentials: 'include' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled) return;
        if (data?.session) {
          setSession(data.session);
          return fetch('/api/v10/auth/tokens', { credentials: 'include' })
            .then((r) => (r.ok ? r.json() : null))
            .then((td) => {
              if (!cancelled && td?.tokens) setTokens(td.tokens);
            });
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const endpoint =
        authMode === 'register' ? '/api/v10/auth/register' : '/api/v10/auth/login';
      const res = await fetch(endpoint, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'XMLHttpRequest' },
        body: JSON.stringify({ email, password, name }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Authentication failed');
      setStatusMsg(
        authMode === 'register'
          ? 'Registered & issued HttpOnly JWT access (15m) + refresh (7d) cookies.'
          : 'Signed in & refreshed HttpOnly JWT cookies.'
      );
      setPassword('');
      await loadSessionAndTokens();
      await syncSessionFromBackend();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Auth error');
    } finally {
      setBusy(false);
    }
  };

  const handleRefreshJwt = async () => {
    setBusy(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/v10/auth/refresh', {
        method: 'POST',
        credentials: 'include',
        headers: { 'X-Requested-With': 'XMLHttpRequest' },
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Refresh failed');
      setStatusMsg('Refresh token rotated and new 15-min JWT access cookie issued.');
      await loadSessionAndTokens();
      await syncSessionFromBackend();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Refresh failed');
    } finally {
      setBusy(false);
    }
  };

  const handleLogout = async () => {
    setBusy(true);
    try {
      await fetch('/api/v10/auth/logout', {
        method: 'POST',
        credentials: 'include',
        headers: { 'X-Requested-With': 'XMLHttpRequest' },
      });
      setSession(null);
      setTokens([]);
      setRevealedToken(null);
      setStatusMsg('Session revoked and HttpOnly cookies cleared.');
      await syncSessionFromBackend();
    } finally {
      setBusy(false);
    }
  };

  const handleCreateScopedToken = async () => {
    setBusy(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/v10/auth/tokens', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'XMLHttpRequest' },
        body: JSON.stringify({ name: newTokenName, scopes: newTokenScopes, ttlHours: 24 }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to create token');
      setRevealedToken(data.token);
      setStatusMsg('Scoped Bearer token created (shown once — copy now).');
      await loadSessionAndTokens();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Token creation failed');
    } finally {
      setBusy(false);
    }
  };

  const handleRevokeToken = async (id: string) => {
    await fetch(`/api/v10/auth/tokens?id=${encodeURIComponent(id)}`, {
      method: 'DELETE',
      credentials: 'include',
      headers: { 'X-Requested-With': 'XMLHttpRequest' },
    });
    await loadSessionAndTokens();
  };

  const copyText = (id: string, value: string) => {
    void navigator.clipboard.writeText(value);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1500);
  };

  const toggleScope = (scope: string) => {
    setNewTokenScopes((prev) =>
      prev.includes(scope) ? prev.filter((s) => s !== scope) : [...prev, scope]
    );
  };

  return (
    <div className="space-y-5">
      {statusMsg && (
        <div className="px-3.5 py-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-300">
          {statusMsg}
        </div>
      )}
      {errorMsg && (
        <div className="px-3.5 py-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-300">
          {errorMsg}
        </div>
      )}

      {!session ? (
        <form
          onSubmit={handleAuthSubmit}
          className="rounded-xl bg-[#14141f] border border-[#232334] p-4 space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-bold text-white">
              <ShieldCheck className="w-4 h-4 text-[#e23be2]" />
              <span>V10 Backend JWT Authentication</span>
            </div>
            <div className="flex items-center gap-1 p-0.5 rounded-lg bg-[#0b0b10] border border-[#1f1f2d]">
              {(['register', 'login'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setAuthMode(m)}
                  className={`px-2.5 py-1 rounded text-[11px] font-bold cursor-pointer ${
                    authMode === m ? 'bg-[#1c1c28] text-white' : 'text-[#9494a8]'
                  }`}
                >
                  {m === 'register' ? 'Register' : 'Sign In'}
                </button>
              ))}
            </div>
          </div>

          <p className="text-[11px] text-[#9494a8]">
            First account becomes workspace admin. Passwords are hashed server-side with scrypt; tokens are issued exclusively as HttpOnly Secure SameSite=None cookies.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {authMode === 'register' && (
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Display name"
                className="px-3 py-2 rounded-lg bg-[#0b0b10] border border-[#232332] text-xs text-white focus:outline-none focus:border-[#e23be2]"
              />
            )}
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@domain.com"
              className="px-3 py-2 rounded-lg bg-[#0b0b10] border border-[#232332] text-xs text-white focus:outline-none focus:border-[#e23be2]"
            />
            <input
              type="password"
              required
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Password (min 8 chars)"
              className="px-3 py-2 rounded-lg bg-[#0b0b10] border border-[#232332] text-xs text-white focus:outline-none focus:border-[#e23be2]"
            />
          </div>

          <button
            type="submit"
            disabled={busy}
            className="px-4 py-2 rounded-lg bg-gradient-to-r from-[#e23be2] to-[#7b5cff] text-xs font-bold text-white cursor-pointer disabled:opacity-50"
          >
            {busy ? 'Processing…' : authMode === 'register' ? 'Create V10 JWT Session' : 'Sign In with JWT'}
          </button>
        </form>
      ) : (
        <div className="space-y-4">
          <div className="rounded-xl bg-[#14141f] border border-emerald-500/30 p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-1 min-w-0">
              <div className="flex items-center gap-2 text-xs font-bold text-white">
                <ShieldCheck className="w-4 h-4 text-emerald-400" />
                <span>{session.email}</span>
                <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 text-[10px] uppercase">
                  {session.role}
                </span>
                <span className="px-1.5 py-0.5 rounded bg-[#232338] text-[#c6c6d8] text-[10px] font-mono">
                  {session.method}
                </span>
              </div>
              <div className="text-[11px] font-mono text-[#9494a8] truncate">
                Scopes: {session.scopes.join(', ')}
              </div>
              {session.exp && (
                <div className="text-[10px] text-[#9494a8]">
                  Access JWT expires: {new Date(session.exp * 1000).toLocaleTimeString()}
                </div>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleRefreshJwt}
                disabled={busy}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1c1c28] border border-[#2a2a3f] text-xs font-semibold text-white hover:border-[#7b5cff] cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${busy ? 'animate-spin' : ''}`} />
                <span>Rotate Refresh</span>
              </button>
              <button
                type="button"
                onClick={handleLogout}
                disabled={busy}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-500/15 border border-rose-500/30 text-xs font-semibold text-rose-300 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Revoke</span>
              </button>
            </div>
          </div>

          {/* Scoped Bearer Tokens */}
          <div className="rounded-xl bg-[#14141f] border border-[#232334] p-4 space-y-3">
            <div className="flex items-center gap-2 text-xs font-bold text-white">
              <KeyRound className="w-4 h-4 text-[#7b5cff]" />
              <span>Internal Scoped Bearer Tokens (24h TTL)</span>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {SCOPE_OPTIONS.map((scope) => {
                const active = newTokenScopes.includes(scope);
                return (
                  <button
                    key={scope}
                    type="button"
                    onClick={() => toggleScope(scope)}
                    className={`px-2 py-1 rounded-md text-[10px] font-mono border cursor-pointer ${
                      active
                        ? 'bg-[#7b5cff]/20 border-[#7b5cff]/50 text-white'
                        : 'bg-[#0b0b10] border-[#232332] text-[#9494a8]'
                    }`}
                  >
                    {scope}
                  </button>
                );
              })}
            </div>

            <div className="flex gap-2">
              <input
                type="text"
                value={newTokenName}
                onChange={(e) => setNewTokenName(e.target.value)}
                placeholder="Token label"
                className="flex-1 px-3 py-1.5 rounded-lg bg-[#0b0b10] border border-[#232332] text-xs text-white focus:outline-none focus:border-[#7b5cff]"
              />
              <button
                type="button"
                onClick={handleCreateScopedToken}
                disabled={busy}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#7b5cff] text-white text-xs font-bold cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Mint Token</span>
              </button>
            </div>

            {revealedToken && (
              <div className="p-2.5 rounded-lg bg-[#0b0b10] border border-amber-500/40 flex items-center justify-between gap-2">
                <code className="text-[11px] font-mono text-amber-300 truncate">{revealedToken}</code>
                <button
                  type="button"
                  onClick={() => copyText('new-tok', revealedToken)}
                  className="px-2 py-1 rounded bg-[#1c1c28] text-[10px] font-bold text-white flex items-center gap-1 shrink-0 cursor-pointer"
                >
                  {copiedId === 'new-tok' ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                  <span>{copiedId === 'new-tok' ? 'Copied' : 'Copy'}</span>
                </button>
              </div>
            )}

            <div className="space-y-1.5">
              {tokens.map((tok) => (
                <div
                  key={tok.id}
                  className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[#0e0e16] border border-[#1f1f2d] text-xs"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-white truncate">{tok.name}</span>
                      <span className="font-mono text-[10px] text-[#9494a8]">{tok.prefix}</span>
                      {tok.revoked && (
                        <span className="text-[10px] text-rose-400 font-bold">REVOKED</span>
                      )}
                    </div>
                    <div className="text-[10px] font-mono text-[#9494a8] truncate">
                      {tok.scopes.join(', ')}
                    </div>
                  </div>
                  {!tok.revoked && (
                    <button
                      type="button"
                      onClick={() => handleRevokeToken(tok.id)}
                      className="p-1.5 rounded hover:bg-rose-500/15 text-[#9494a8] hover:text-rose-400 cursor-pointer"
                      aria-label="Revoke token"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function McpBiFrostPanel() {
  const [selectedTool, setSelectedTool] = useState('osint_huggingface_search');
  const [toolArg, setToolArg] = useState('wan');
  const [toolOutput, setToolOutput] = useState<string>('');
  const [toolBusy, setToolBusy] = useState(false);

  const [bifrostEvents, setBifrostEvents] = useState<BiFrostEvent[]>([]);
  const [sseConnected, setSseConnected] = useState(false);
  const sseRef = useRef<EventSource | null>(null);

  const [webhookUrl, setWebhookUrl] = useState('');
  const [webhooks, setWebhooks] = useState<WebhookView[]>([]);
  const [webhookMsg, setWebhookMsg] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch('/api/v10/bifrost')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!cancelled && Array.isArray(data?.events)) {
          setBifrostEvents(data.events);
        }
      })
      .catch(() => {});

    fetch('/api/v10/webhooks', { credentials: 'include' })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!cancelled && Array.isArray(data?.webhooks)) {
          setWebhooks(data.webhooks);
        }
      })
      .catch(() => {});

    return () => {
      cancelled = true;
      sseRef.current?.close();
    };
  }, []);

  const toggleSseDuplex = () => {
    if (sseConnected) {
      sseRef.current?.close();
      sseRef.current = null;
      setSseConnected(false);
      return;
    }

    const es = new EventSource('/api/v10/stream', { withCredentials: true });
    sseRef.current = es;
    es.addEventListener('connected', () => setSseConnected(true));
    es.addEventListener('bifrost', (ev) => {
      try {
        const parsed = JSON.parse((ev as MessageEvent).data) as BiFrostEvent;
        setBifrostEvents((prev) => [parsed, ...prev].slice(0, 20));
      } catch {
        // ignore
      }
    });
    es.onerror = () => {
      es.close();
      sseRef.current = null;
      setSseConnected(false);
      setWebhookMsg('Sign in on the JWT & Auth tab first to connect the authenticated SSE stream.');
    };
  };

  const handleRunMcpTool = async () => {
    setToolBusy(true);
    setToolOutput('');
    try {
      const args: Record<string, unknown> =
        selectedTool === 'osint_url_metadata'
          ? { url: toolArg }
          : selectedTool === 'ai_generate_prompt' || selectedTool === 'video_generate_keyframes'
          ? { prompt: toolArg }
          : selectedTool === 'video_prompt_director'
          ? { concept: toolArg }
          : selectedTool === 'video_storyboard_planner'
          ? { topic: toolArg, scenesCount: 3 }
          : selectedTool === 'video_hf_space_health'
          ? { spaceId: toolArg || 'Wan-AI/Wan2.1' }
          : selectedTool === 'bifrost_status' ||
            selectedTool === 'pipeline_registry_snapshot' ||
            selectedTool === 'video_engine_registry'
          ? {}
          : { query: toolArg, category: 'video' };

      const res = await fetch('/api/v10/mcp', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'XMLHttpRequest' },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: Date.now(),
          method: 'tools/call',
          params: { name: selectedTool, arguments: args },
        }),
      });
      const json = await res.json();
      setToolOutput(JSON.stringify(json, null, 2));
    } catch (err) {
      setToolOutput(err instanceof Error ? err.message : 'MCP execution failed');
    } finally {
      setToolBusy(false);
    }
  };

  const handleAddWebhook = async () => {
    setWebhookMsg(null);
    const res = await fetch('/api/v10/webhooks', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'XMLHttpRequest' },
      body: JSON.stringify({ action: 'create', targetUrl: webhookUrl }),
    });
    const data = await res.json();
    if (!res.ok) {
      setWebhookMsg(data.error || 'Webhook registration failed (sign in required).');
      return;
    }
    setWebhookUrl('');
    setWebhookMsg(`Created webhook. HMAC Secret (shown once): ${data.signingSecret}`);
    const listRes = await fetch('/api/v10/webhooks', { credentials: 'include' });
    if (listRes.ok) {
      const ld = await listRes.json();
      setWebhooks(ld.webhooks || []);
    }
  };

  return (
    <div className="space-y-5">
      {/* MCP JSON-RPC 2.0 Runner */}
      <div className="rounded-xl bg-[#14141f] border border-[#232334] p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-bold text-white">
            <Wrench className="w-4 h-4 text-[#e23be2]" />
            <span>MCP JSON-RPC 2.0 Gateway (/api/v10/mcp) + OSINT Tools</span>
          </div>
          <button
            type="button"
            onClick={toggleSseDuplex}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-bold cursor-pointer ${
              sseConnected
                ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                : 'bg-[#0b0b10] border-[#262636] text-[#c6c6d8]'
            }`}
          >
            <Radio className={`w-3 h-3 ${sseConnected ? 'animate-pulse' : ''}`} />
            <span>{sseConnected ? 'SSE Duplex Live' : 'Connect SSE Duplex'}</span>
          </button>
        </div>

        <div className="flex flex-col sm:flex-row gap-2">
          <select
            value={selectedTool}
            onChange={(e) => setSelectedTool(e.target.value)}
            className="px-3 py-2 rounded-lg bg-[#0b0b10] border border-[#232332] text-xs text-white"
          >
            <option value="osint_huggingface_search">osint_huggingface_search</option>
            <option value="osint_wikimedia_summary">osint_wikimedia_summary</option>
            <option value="osint_github_search">osint_github_search</option>
            <option value="osint_arxiv_search">osint_arxiv_search</option>
            <option value="osint_hn_search">osint_hn_search</option>
            <option value="osint_reddit_public">osint_reddit_public</option>
            <option value="osint_url_metadata">osint_url_metadata</option>
            <option value="video_engine_registry">video_engine_registry</option>
            <option value="video_hf_space_health">video_hf_space_health</option>
            <option value="video_prompt_director">video_prompt_director</option>
            <option value="video_storyboard_planner">video_storyboard_planner</option>
            <option value="video_generate_keyframes">video_generate_keyframes</option>
            <option value="pipeline_registry_snapshot">pipeline_registry_snapshot</option>
            <option value="bifrost_status">bifrost_status</option>
            <option value="ai_generate_prompt">ai_generate_prompt</option>
          </select>

          <input
            type="text"
            value={toolArg}
            onChange={(e) => setToolArg(e.target.value)}
            placeholder="Query, prompt, or public https:// URL"
            className="flex-1 px-3 py-2 rounded-lg bg-[#0b0b10] border border-[#232332] text-xs text-white focus:outline-none focus:border-[#e23be2]"
          />

          <button
            type="button"
            onClick={handleRunMcpTool}
            disabled={toolBusy}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-gradient-to-r from-[#e23be2] to-[#7b5cff] text-xs font-bold text-white cursor-pointer disabled:opacity-50"
          >
            {toolBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
            <span>Invoke</span>
          </button>
        </div>

        {toolOutput && (
          <pre className="p-3 rounded-lg bg-[#0b0b10] border border-[#232332] text-[10px] font-mono text-[#c6c6d8] max-h-48 overflow-auto whitespace-pre-wrap">
            {toolOutput}
          </pre>
        )}
      </div>

      {/* BiFrost Router Telemetry */}
      <div className="rounded-xl bg-[#14141f] border border-[#232334] p-4 space-y-2.5">
        <div className="flex items-center gap-2 text-xs font-bold text-white">
          <Activity className="w-4 h-4 text-[#7b5cff]" />
          <span>BiFrost Adapter Telemetry (Zero-Key → Self-Hosted → Local)</span>
        </div>
        <div className="space-y-1.5 max-h-44 overflow-y-auto">
          {bifrostEvents.map((ev) => (
            <div
              key={ev.id}
              className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg bg-[#0d0d14] border border-[#1f1f2d] text-[11px]"
            >
              <div className="min-w-0 truncate">
                <span
                  className={`inline-block w-1.5 h-1.5 rounded-full mr-2 ${
                    ev.status === 'ok'
                      ? 'bg-emerald-400'
                      : ev.status === 'fallback'
                      ? 'bg-amber-400'
                      : 'bg-rose-400'
                  }`}
                />
                <span className="font-bold text-white">{ev.provider}</span>
                <span className="text-[#9494a8] ml-2">{ev.detail}</span>
              </div>
              <span className="font-mono text-[#9494a8] shrink-0">{ev.latencyMs}ms</span>
            </div>
          ))}
        </div>
      </div>

      {/* Signed HMAC Webhooks */}
      <div className="rounded-xl bg-[#14141f] border border-[#232334] p-4 space-y-2.5">
        <div className="flex items-center gap-2 text-xs font-bold text-white">
          <Webhook className="w-4 h-4 text-[#e23be2]" />
          <span>Signed HMAC-SHA256 Webhooks (/api/v10/webhooks)</span>
        </div>
        <div className="flex gap-2">
          <input
            type="url"
            value={webhookUrl}
            onChange={(e) => setWebhookUrl(e.target.value)}
            placeholder="https://your-public-endpoint.example/webhook"
            className="flex-1 px-3 py-1.5 rounded-lg bg-[#0b0b10] border border-[#232332] text-xs text-white focus:outline-none focus:border-[#7b5cff]"
          />
          <button
            type="button"
            onClick={handleAddWebhook}
            className="px-3 py-1.5 rounded-lg bg-[#7b5cff] text-xs font-bold text-white cursor-pointer"
          >
            Register
          </button>
        </div>
        {webhookMsg && (
          <div className="p-2 rounded bg-[#0b0b10] border border-[#2a2a3f] text-[10px] font-mono text-amber-300 break-all">
            {webhookMsg}
          </div>
        )}
        {webhooks.map((w) => (
          <div
            key={w.id}
            className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg bg-[#0d0d14] border border-[#1f1f2d] text-[11px]"
          >
            <span className="font-mono text-white truncate">{w.targetUrl}</span>
            <span className="text-[#9494a8] shrink-0">{w.lastStatus || 'ready'}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function FreeHostingGuidePanel() {
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const copyCmd = (id: string, cmd: string) => {
    void navigator.clipboard.writeText(cmd);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1500);
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2 text-xs text-[#9494a8]">
        <Server className="w-4 h-4 text-[#e23be2]" />
        <span>
          Deploy completely free without commercial AI API keys using local self-hosting or free cloud tiers.
        </span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {FREE_HOSTING_GUIDE.map((opt) => (
          <div
            key={opt.id}
            className="rounded-xl bg-[#14141f] border border-[#232334] p-3.5 space-y-2 flex flex-col justify-between"
          >
            <div className="space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-white">{opt.name}</span>
                <span className="px-1.5 py-0.5 rounded bg-[#232338] text-[9px] font-bold text-[#c6c6d8] shrink-0">
                  {opt.category}
                </span>
              </div>
              <p className="text-[11px] text-[#c6c6d8]">{opt.bestFor}</p>
              <p className="text-[10px] text-[#9494a8]">{opt.limits}</p>
            </div>

            <div className="space-y-1.5 pt-2 border-t border-[#1f1f2d]">
              <div className="flex items-center justify-between gap-2 px-2 py-1.5 rounded bg-[#0b0b10] border border-[#232332]">
                <code className="text-[10px] font-mono text-emerald-300 truncate">
                  {opt.quickCommand}
                </code>
                <button
                  type="button"
                  onClick={() => copyCmd(opt.id, opt.quickCommand)}
                  className="text-[#9494a8] hover:text-white shrink-0 cursor-pointer"
                  aria-label="Copy command"
                >
                  {copiedId === opt.id ? (
                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                </button>
              </div>
              <a
                href={opt.docsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-[10px] text-[#7b5cff] hover:text-[#e23be2]"
              >
                <span>Setup Guide</span>
                <ExternalLink className="w-2.5 h-2.5" />
              </a>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function BackendSettingsPanel() {
  const [ollamaUrl, setOllamaUrl] = useState('');
  const [comfyUrl, setComfyUrl] = useState('');
  const [priority, setPriority] = useState<string[]>([
    'zero-key-cloud',
    'self-hosted-ollama',
    'local-fallback',
  ]);
  const [authenticated, setAuthenticated] = useState(false);
  const [busy, setBusy] = useState(false);
  const [testingTarget, setTestingTarget] = useState<'ollama' | 'comfyui' | null>(null);
  const [probeFeedback, setProbeFeedback] = useState<
    Record<'ollama' | 'comfyui', { ok: boolean; detail: string; latencyMs?: number } | null>
  >({ ollama: null, comfyui: null });
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch('/api/v10/bifrost/config', { credentials: 'include', cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (cancelled || !data) return;
        setAuthenticated(Boolean(data.authenticated));
        if (data.config) {
          if (typeof data.config.ollamaBaseUrl === 'string') setOllamaUrl(data.config.ollamaBaseUrl);
          if (typeof data.config.comfyUiBaseUrl === 'string') setComfyUrl(data.config.comfyUiBaseUrl);
          if (Array.isArray(data.config.priority) && data.config.priority.length > 0) {
            setPriority(data.config.priority);
          }
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setStatusMsg(null);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/v10/bifrost/config', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        body: JSON.stringify({
          ollamaBaseUrl: ollamaUrl.trim(),
          comfyUiBaseUrl: comfyUrl.trim(),
          priority,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to save backend settings.');
      }
      setStatusMsg('Uloženo do BiFrost routeru (runtime adaptér aktualizován).');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save settings.');
    } finally {
      setBusy(false);
    }
  };

  const handleTestBackend = async (target: 'ollama' | 'comfyui') => {
    const url = target === 'ollama' ? ollamaUrl.trim() : comfyUrl.trim();
    setTestingTarget(target);
    setProbeFeedback((prev) => ({ ...prev, [target]: null }));
    try {
      const res = await fetch('/api/v10/bifrost/test', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        body: JSON.stringify({ target, url }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        detail?: string;
        error?: string;
        latencyMs?: number;
      };
      setProbeFeedback((prev) => ({
        ...prev,
        [target]: {
          ok: Boolean(res.ok && data.ok),
          detail: data.detail || data.error || `HTTP ${res.status}`,
          latencyMs: data.latencyMs,
        },
      }));
    } catch (err) {
      setProbeFeedback((prev) => ({
        ...prev,
        [target]: {
          ok: false,
          detail: err instanceof Error ? err.message : 'Spojení selhalo.',
        },
      }));
    } finally {
      setTestingTarget(null);
    }
  };

  const swapTopPriority = (first: string) => {
    const rest = ['zero-key-cloud', 'self-hosted-ollama', 'local-fallback'].filter((x) => x !== first);
    setPriority([first, ...rest]);
  };

  return (
    <form onSubmit={handleSave} className="space-y-4">
      <div className="space-y-1">
        <div className="flex items-center gap-2 text-sm font-bold text-white">
          <Server className="w-4 h-4 text-[#e23be2]" />
          <span>Vlastní backendy (Ollama &amp; ComfyUI)</span>
        </div>
        <p className="text-xs text-[#9494a8] leading-relaxed">
          Zadejte veřejné HTTPS adresy (např. bezplatný Cloudflare Tunnel na váš lokální Ollama nebo ComfyUI server). ComfyUI se automaticky použije pro generování obrázků i klíčových snímků videa; prázdné pole nechává aktivní Zero-Key cloud.
        </p>
      </div>

      {!authenticated && (
        <div className="px-3.5 py-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-200">
          Pro uložení a živý test spojení se prosím přihlaste (tlačítko Přihlásit se nebo záložka JWT).
        </div>
      )}

      {statusMsg && (
        <div className="px-3.5 py-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-300">
          {statusMsg}
        </div>
      )}
      {errorMsg && (
        <div className="px-3.5 py-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-300">
          {errorMsg}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="ollamaBaseUrlInput" className="text-xs font-semibold text-[#c6c6d8]">
              Ollama Base URL (text / scénář)
            </label>
            <button
              type="button"
              onClick={() => void handleTestBackend('ollama')}
              disabled={!authenticated || testingTarget === 'ollama' || !ollamaUrl.trim()}
              className="text-[11px] font-semibold text-[#7b5cff] hover:text-white disabled:opacity-40 cursor-pointer whitespace-nowrap"
            >
              {testingTarget === 'ollama' ? 'Testuji…' : 'Test spojení'}
            </button>
          </div>
          <input
            id="ollamaBaseUrlInput"
            type="url"
            value={ollamaUrl}
            onChange={(e) => setOllamaUrl(e.target.value)}
            placeholder="https://ollama.your-tunnel.trycloudflare.com"
            className="w-full px-3 py-2 rounded-lg bg-[#0b0b10] border border-[#232332] text-xs text-white focus:outline-none focus:border-[#7b5cff]"
          />
          {probeFeedback.ollama && (
            <div
              className={`text-[11px] font-mono tabular-nums ${
                probeFeedback.ollama.ok ? 'text-emerald-400' : 'text-amber-300'
              }`}
            >
              {probeFeedback.ollama.detail}
              {typeof probeFeedback.ollama.latencyMs === 'number'
                ? ` · ${probeFeedback.ollama.latencyMs}ms`
                : ''}
            </div>
          )}
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="comfyBaseUrlInput" className="text-xs font-semibold text-[#c6c6d8]">
              ComfyUI Base URL (obraz / video snímky)
            </label>
            <button
              type="button"
              onClick={() => void handleTestBackend('comfyui')}
              disabled={!authenticated || testingTarget === 'comfyui' || !comfyUrl.trim()}
              className="text-[11px] font-semibold text-[#7b5cff] hover:text-white disabled:opacity-40 cursor-pointer whitespace-nowrap"
            >
              {testingTarget === 'comfyui' ? 'Testuji…' : 'Test spojení'}
            </button>
          </div>
          <input
            id="comfyBaseUrlInput"
            type="url"
            value={comfyUrl}
            onChange={(e) => setComfyUrl(e.target.value)}
            placeholder="https://comfy.your-tunnel.trycloudflare.com"
            className="w-full px-3 py-2 rounded-lg bg-[#0b0b10] border border-[#232332] text-xs text-white focus:outline-none focus:border-[#7b5cff]"
          />
          {probeFeedback.comfyui && (
            <div
              className={`text-[11px] font-mono tabular-nums ${
                probeFeedback.comfyui.ok ? 'text-emerald-400' : 'text-amber-300'
              }`}
            >
              {probeFeedback.comfyui.detail}
              {typeof probeFeedback.comfyui.latencyMs === 'number'
                ? ` · ${probeFeedback.comfyui.latencyMs}ms`
                : ''}
            </div>
          )}
        </div>
      </div>

      <div className="space-y-2">
        <div className="text-xs font-semibold text-[#c6c6d8]">Priorita směrování</div>
        <div className="flex flex-wrap gap-2">
          {[
            { id: 'zero-key-cloud', label: 'Zero-Key Cloud první' },
            { id: 'self-hosted-ollama', label: 'Vlastní Ollama první' },
          ].map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => swapTopPriority(opt.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
                priority[0] === opt.id
                  ? 'bg-[#7b5cff]/20 border-[#7b5cff]/60 text-white'
                  : 'bg-[#0b0b10] border-[#232332] text-[#9494a8] hover:text-white'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
        <div className="text-[11px] font-mono text-[#9494a8]">
          Aktivní řetězec: {priority.join(' → ')}
        </div>
      </div>

      <button
        type="submit"
        disabled={busy || !authenticated}
        className="px-4 py-2 rounded-lg bg-gradient-to-r from-[#e23be2] to-[#7b5cff] text-xs font-bold text-white cursor-pointer disabled:opacity-50"
      >
        {busy ? 'Ukládám…' : 'Uložit nastavení backendů'}
      </button>
    </form>
  );
}
