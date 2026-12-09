'use client';

import React, { useState } from 'react';
import {
  X,
  Mail,
  Lock,
  User,
  Sparkles,
  AlertCircle,
  CheckCircle2,
  ShieldCheck,
  ArrowRight,
  KeyRound,
} from 'lucide-react';
import { useAuth } from '@/lib/auth';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  defaultTab?: 'login' | 'signup';
}

export default function AuthModal({ isOpen, onClose, defaultTab = 'login' }: AuthModalProps) {
  const [tab, setTab] = useState<'login' | 'signup' | 'forgot'>(defaultTab);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [resetStep, setResetStep] = useState<'request' | 'confirm'>('request');
  const [resetCodeInput, setResetCodeInput] = useState('');
  const [newPasswordInput, setNewPasswordInput] = useState('');
  const [issuedDemoCode, setIssuedDemoCode] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  const { login, signup, requestPasswordReset, confirmPasswordReset } = useAuth();

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');
    setIsLoading(true);

    try {
      if (tab === 'login') {
        const res = await login(email, password);
        if (res.success) {
          setSuccessMsg('Successfully logged in! Welcome back.');
          setTimeout(() => {
            onClose();
            setIsLoading(false);
          }, 550);
          return;
        }
        setErrorMsg(res.error || 'Login failed.');
      } else if (tab === 'signup') {
        const res = await signup(name, email, password);
        if (res.success) {
          setSuccessMsg('Account created successfully! Welcome to PornWorks AI.');
          setTimeout(() => {
            onClose();
            setIsLoading(false);
          }, 550);
          return;
        }
        setErrorMsg(res.error || 'Signup failed.');
      } else if (tab === 'forgot') {
        if (resetStep === 'request') {
          const res = await requestPasswordReset(email);
          if (res.success) {
            setSuccessMsg(res.message);
            setIssuedDemoCode(res.verificationCode || null);
            setResetStep('confirm');
          } else {
            setErrorMsg(res.message);
          }
        } else {
          const res = await confirmPasswordReset(email, resetCodeInput, newPasswordInput);
          if (res.success) {
            setSuccessMsg(res.message);
            setIssuedDemoCode(null);
            setResetStep('request');
            setResetCodeInput('');
            setPassword(newPasswordInput);
            setNewPasswordInput('');
            setTab('login');
          } else {
            setErrorMsg(res.message);
          }
        }
      }
    } finally {
      setIsLoading(false);
    }
  };

  const fillDemoAdmin = () => {
    setEmail('admin@pornworks.ai');
    setPassword('admin123');
    setTab('login');
    setErrorMsg('');
    setSuccessMsg('');
  };

  const fillDemoUser = () => {
    setEmail('creator@pornworks.ai');
    setPassword('password123');
    setTab('login');
    setErrorMsg('');
    setSuccessMsg('');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="relative w-full max-w-md bg-[#13131c] border border-[#262636] rounded-2xl shadow-2xl overflow-hidden">
        {/* Top Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#262636] bg-[#171724]">
          <div className="flex items-center gap-2.5">
            <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-[#e23be2] to-[#7b5cff] flex items-center justify-center text-white">
              <Sparkles className="w-3.5 h-3.5" />
            </div>
            <span className="text-base font-black text-white">
              {tab === 'login'
                ? 'Sign In to Account'
                : tab === 'signup'
                ? 'Create Creator Account'
                : 'Password Recovery'}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-[#9a9ab0] hover:text-white p-1.5 rounded-lg hover:bg-[#202030] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Form Body */}
        <div className="p-6">
          {/* Tab Switches */}
          {tab !== 'forgot' && (
            <div className="grid grid-cols-2 gap-1 bg-[#171724] p-1 rounded-xl mb-6 border border-[#262636]">
              <button
                type="button"
                onClick={() => {
                  setTab('login');
                  setErrorMsg('');
                  setSuccessMsg('');
                }}
                className={`py-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  tab === 'login'
                    ? 'bg-[#202030] text-white shadow-sm border border-[#262636]'
                    : 'text-[#9a9ab0] hover:text-white'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  setTab('signup');
                  setErrorMsg('');
                  setSuccessMsg('');
                }}
                className={`py-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  tab === 'signup'
                    ? 'bg-[#202030] text-white shadow-sm border border-[#262636]'
                    : 'text-[#9a9ab0] hover:text-white'
                }`}
              >
                Sign Up
              </button>
            </div>
          )}

          {/* Quick Demo Fill Buttons */}
          {tab === 'login' && (
            <div className="mb-4 p-3 rounded-xl bg-[#171724]/70 border border-[#262636] flex flex-col gap-2">
              <div className="text-[11px] font-bold text-[#9a9ab0] uppercase tracking-wider">
                Quick Demo Login:
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={fillDemoAdmin}
                  className="flex-1 py-1.5 px-2.5 rounded-lg bg-[#202030] hover:bg-[#262638] text-xs font-semibold text-[#e23be2] border border-[#e23be2]/30 transition-all cursor-pointer flex items-center justify-center gap-1"
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>Admin Demo</span>
                </button>
                <button
                  type="button"
                  onClick={fillDemoUser}
                  className="flex-1 py-1.5 px-2.5 rounded-lg bg-[#202030] hover:bg-[#262638] text-xs font-semibold text-[#7b5cff] border border-[#7b5cff]/30 transition-all cursor-pointer flex items-center justify-center gap-1"
                >
                  <User className="w-3.5 h-3.5" />
                  <span>Creator Demo</span>
                </button>
              </div>
            </div>
          )}

          {errorMsg && (
            <div className="mb-4 p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-400 text-xs flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {successMsg && (
            <div className="mb-4 p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-xs space-y-1.5">
              <div className="flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{successMsg}</span>
              </div>
              {issuedDemoCode && (
                <div className="pl-6 font-mono text-white">
                  Recovery Code: <span className="font-bold text-[#e23be2]">{issuedDemoCode}</span>
                </div>
              )}
            </div>
          )}

          <form onSubmit={handleSubmit} className="flex flex-col gap-4">
            {tab === 'signup' && (
              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-semibold text-[#9a9ab0]">
                  Full Name or Creator Alias
                </label>
                <div className="relative">
                  <User className="absolute left-3.5 top-3 w-4 h-4 text-[#9a9ab0]" />
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Alexis Studio"
                    suppressHydrationWarning
                    className="w-full bg-[#171724] border border-[#262636] rounded-xl pl-10 pr-4 py-2.5 text-sm text-white placeholder-[#5a5a70] focus:outline-none focus:border-[#e23be2]"
                  />
                </div>
              </div>
            )}

            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-semibold text-[#9a9ab0]">Email Address</label>
              <div className="relative">
                <Mail className="absolute left-3.5 top-3 w-4 h-4 text-[#9a9ab0]" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  disabled={tab === 'forgot' && resetStep === 'confirm'}
                  placeholder="name@example.com"
                  suppressHydrationWarning
                  className="w-full bg-[#171724] border border-[#262636] rounded-xl pl-10 pr-4 py-2.5 text-sm text-white placeholder-[#5a5a70] focus:outline-none focus:border-[#e23be2] disabled:opacity-60"
                />
              </div>
            </div>

            {tab === 'forgot' && resetStep === 'confirm' && (
              <>
                <div className="flex flex-col gap-1.5">
                  <label className="text-xs font-semibold text-[#9a9ab0]">
                    6-Digit Recovery Code
                  </label>
                  <div className="relative">
                    <KeyRound className="absolute left-3.5 top-3 w-4 h-4 text-[#9a9ab0]" />
                    <input
                      type="text"
                      required
                      value={resetCodeInput}
                      onChange={(e) =>
                        setResetCodeInput(e.target.value.replace(/[^\d]/g, '').slice(0, 6))
                      }
                      placeholder="123456"
                      suppressHydrationWarning
                      className="w-full bg-[#171724] border border-[#262636] rounded-xl pl-10 pr-4 py-2.5 text-sm font-mono tabular-nums text-white placeholder-[#5a5a70] focus:outline-none focus:border-[#e23be2]"
                    />
                  </div>
                </div>

                <div className="flex flex-col gap-1.5">
                  <label className="text-xs font-semibold text-[#9a9ab0]">
                    New Password (min 6 characters)
                  </label>
                  <div className="relative">
                    <Lock className="absolute left-3.5 top-3 w-4 h-4 text-[#9a9ab0]" />
                    <input
                      type="password"
                      required
                      minLength={6}
                      value={newPasswordInput}
                      onChange={(e) => setNewPasswordInput(e.target.value)}
                      placeholder="••••••••••••"
                      suppressHydrationWarning
                      className="w-full bg-[#171724] border border-[#262636] rounded-xl pl-10 pr-4 py-2.5 text-sm text-white placeholder-[#5a5a70] focus:outline-none focus:border-[#e23be2]"
                    />
                  </div>
                </div>
              </>
            )}

            {tab !== 'forgot' && (
              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-[#9a9ab0]">Password</label>
                  {tab === 'login' && (
                    <button
                      type="button"
                      onClick={() => {
                        setTab('forgot');
                        setResetStep('request');
                        setIssuedDemoCode(null);
                        setErrorMsg('');
                        setSuccessMsg('');
                      }}
                      className="text-xs text-[#7b5cff] hover:underline cursor-pointer"
                    >
                      Forgot password?
                    </button>
                  )}
                </div>
                <div className="relative">
                  <Lock className="absolute left-3.5 top-3 w-4 h-4 text-[#9a9ab0]" />
                  <input
                    type="password"
                    required
                    minLength={tab === 'signup' ? 6 : undefined}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••••••"
                    suppressHydrationWarning
                    className="w-full bg-[#171724] border border-[#262636] rounded-xl pl-10 pr-4 py-2.5 text-sm text-white placeholder-[#5a5a70] focus:outline-none focus:border-[#e23be2]"
                  />
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={isLoading}
              className="mt-2 w-full py-3 rounded-xl font-bold text-white bg-gradient-to-r from-[#e23be2] to-[#7b5cff] hover:brightness-110 active:scale-[0.98] transition-all shadow-[0_0_20px_rgba(226,59,226,0.3)] flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            >
              <span>
                {isLoading
                  ? 'Processing...'
                  : tab === 'login'
                  ? 'Sign In'
                  : tab === 'signup'
                  ? 'Create Account'
                  : resetStep === 'request'
                  ? 'Send Recovery Code'
                  : 'Confirm New Password'}
              </span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          {/* Switch back from forgot */}
          {tab === 'forgot' && (
            <div className="mt-4 text-center">
              <button
                type="button"
                onClick={() => {
                  setTab('login');
                  setResetStep('request');
                  setIssuedDemoCode(null);
                  setErrorMsg('');
                  setSuccessMsg('');
                }}
                className="text-xs text-[#9a9ab0] hover:text-white cursor-pointer"
              >
                ← Back to Sign In
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
