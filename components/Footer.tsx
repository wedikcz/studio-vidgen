'use client';

import React, { useState } from 'react';
import { ExternalLink, X, ShieldCheck, FileText, Users } from 'lucide-react';
import { useTranslations } from '@/lib/i18n';

import { useLanguage } from '@/lib/storageHooks';

type PolicyDocKey = 'tos' | 'privacy' | 'affiliate' | null;

const POLICY_DOCS: Record<Exclude<PolicyDocKey, null>, { title: string; body: string }> = {
  tos: {
    title: 'Terms of Service & Content Compliance',
    body: 'AetherCut Studio provides zero-API-key creative AI tools for images, videos, and storyboard production. All generated prompts undergo automated safety screening against prohibited content. Flagged items are routed to manual review and blocked from public feeds.',
  },
  privacy: {
    title: 'Privacy Policy & Local Workspace Storage',
    body: 'Projects, likes, generation history, and saved Gallery media are stored locally in your browser (IndexedDB & localStorage) unless explicitly exported. Authentication uses HttpOnly JWT cookies with zero passwords stored in browser storage.',
  },
  affiliate: {
    title: 'Creator & Studio Partner Program',
    body: 'Digital artists, video directors, and open-weight model creators can share custom prompts, LUT grades, and storyboard templates across the community gallery with full remix tracking.',
  },
};

export default function Footer() {
  const t = useTranslations();
  const [selectedLang] = useLanguage();
  const isCs = selectedLang.code === 'cs';
  const [activeDoc, setActiveDoc] = useState<PolicyDocKey>(null);

  return (
    <footer className="w-full bg-[#13131c] border-t border-[#262636] mt-20 pt-12 pb-16">
      <div className="max-w-7xl mx-auto px-4 sm:px-6">
        <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-8 pb-10 border-b border-[#262636]">
          {/* Logo & Info */}
          <div className="space-y-2 max-w-sm">
            <div className="flex items-center gap-2.5">
              <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-[#e23be2] to-[#7b5cff] flex items-center justify-center text-white text-xs font-bold">
                AC
              </div>
              <span className="text-lg font-black tracking-tight text-white">
                AetherCut <span className="gradient-text font-black">Studio</span>
              </span>
            </div>
            <p className="text-xs text-[#9a9ab0] leading-relaxed">
              {isCs
                ? 'Zero-API-key AI video a mediální studio s open-weight modely, Hugging Face Spaces, vlastním Ollama/ComfyUI a MP4/WebM exportem.'
                : 'Zero-API-key AI video and media studio powered by open-weight models, Hugging Face Spaces, self-hosted Ollama/ComfyUI, and MP4/WebM export.'}
            </p>
          </div>

          {/* Navigation Links */}
          <div className="flex flex-wrap items-center gap-x-6 gap-y-3 text-xs font-semibold text-[#9a9ab0]">
            <button
              type="button"
              onClick={() => setActiveDoc('affiliate')}
              className="hover:text-white transition-colors cursor-pointer"
            >
              {t.footer.affiliate}
            </button>
            <a
              href="https://huggingface.co"
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-white transition-colors flex items-center gap-1"
            >
              <span>Hugging Face</span>
              <ExternalLink className="w-3 h-3 opacity-60" />
            </a>
            <a
              href="https://discord.gg"
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-white transition-colors flex items-center gap-1"
            >
              <span>Discord</span>
              <ExternalLink className="w-3 h-3 opacity-60" />
            </a>
            <button
              type="button"
              id="tos"
              onClick={() => setActiveDoc('tos')}
              className="hover:text-white transition-colors cursor-pointer"
            >
              {t.footer.tos}
            </button>
            <button
              type="button"
              id="privacy"
              onClick={() => setActiveDoc('privacy')}
              className="hover:text-white transition-colors cursor-pointer"
            >
              {t.footer.privacy}
            </button>
          </div>

          {/* RTAL Label Badge */}
          <div className="flex items-center gap-3 shrink-0">
            <div className="w-14 h-14 rounded-xl border border-[#262636] bg-[#171724] flex flex-col items-center justify-center text-center p-1 shadow-sm">
              <span className="text-[10px] font-black text-[#e23be2] leading-none">RTAL</span>
              <span className="text-[8px] font-bold text-[#9a9ab0] uppercase tracking-tighter leading-tight mt-0.5">
                LABEL
              </span>
            </div>
            <div className="text-[11px] text-[#9a9ab0] max-w-[140px] leading-tight">
              Restricted To Adults Label certified system
            </div>
          </div>
        </div>

        {/* Copyright notice */}
        <div className="pt-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-center sm:text-left text-xs text-[#9a9ab0]">
          <p>
            © AetherCut Studio 2026 — Open-Weight AI Video Director &amp; Media Studio.
          </p>
          <div className="flex items-center gap-4 shrink-0 text-[11px]">
            <span>{isCs ? 'Bez placených API klíčů' : 'Zero Commercial API Keys'}</span>
            <span>{t.footer.localPersistence}</span>
          </div>
        </div>
      </div>

      {/* Policy / Info Modal */}
      {activeDoc && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm"
          onClick={() => setActiveDoc(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl bg-[#13131c] border border-[#262636] p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-sm font-bold text-white">
                {activeDoc === 'tos' ? (
                  <FileText className="w-4 h-4 text-[#e23be2]" />
                ) : activeDoc === 'privacy' ? (
                  <ShieldCheck className="w-4 h-4 text-[#7b5cff]" />
                ) : (
                  <Users className="w-4 h-4 text-[#e23be2]" />
                )}
                <span>{POLICY_DOCS[activeDoc].title}</span>
              </div>
              <button
                type="button"
                onClick={() => setActiveDoc(null)}
                className="p-1.5 rounded-lg bg-[#171724] text-[#9a9ab0] hover:text-white cursor-pointer"
                aria-label="Close modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-[#c6c6d8] leading-relaxed">
              {POLICY_DOCS[activeDoc].body}
            </p>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setActiveDoc(null)}
                className="px-4 py-2 rounded-xl bg-[#1e1e2f] hover:bg-[#2a2a42] border border-[#32324a] text-xs font-bold text-white cursor-pointer"
              >
                {t.footer.close}
              </button>
            </div>
          </div>
        </div>
      )}
    </footer>
  );
}
