'use client';

import React from 'react';
import { Sparkles, ArrowRight, ShieldCheck, Zap, Layers, Video } from 'lucide-react';
import { motion } from 'motion/react';

interface HeroProps {
  onGenerateClick: () => void;
  onBrowseClick: () => void;
}

export default function Hero({ onGenerateClick, onBrowseClick }: HeroProps) {
  return (
    <section className="relative overflow-hidden pt-12 pb-14 md:pt-20 md:pb-20 text-center">
      {/* Background ambient lighting */}
      <div className="absolute top-1/2 left-1/4 -translate-y-1/2 -translate-x-1/2 w-96 h-96 bg-[#e23be2]/15 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute top-1/2 right-1/4 -translate-y-1/2 translate-x-1/2 w-96 h-96 bg-[#7b5cff]/15 rounded-full blur-3xl pointer-events-none" />

      <div className="relative max-w-4xl mx-auto px-4 sm:px-6">
        {/* Top model pill */}
        <motion.div
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4 }}
          className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#171724] border border-[#262636] text-xs font-semibold text-[#f2f2f7] mb-6 shadow-sm"
        >
          <Sparkles className="w-3.5 h-3.5 text-[#e23be2]" />
          <span className="text-[#9a9ab0]">Latest Model:</span>
          <span className="text-[#e23be2] font-bold">SDXL Ultra Photoreal v3.2 & Veo 3</span>
        </motion.div>

        {/* Main Headline */}
        <motion.h1
          initial={{ opacity: 0, y: 15 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.1 }}
          className="text-3xl sm:text-5xl md:text-6xl font-black text-white tracking-tight leading-[1.12] mb-5"
        >
          Free{' '}
          <span className="gradient-text">
            AI Porn Generator
          </span>
          <br />
          Photos, Videos &amp; GIFs
        </motion.h1>

        {/* Subtitle */}
        <motion.p
          initial={{ opacity: 0, y: 15 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.2 }}
          className="text-base sm:text-lg text-[#9a9ab0] max-w-2xl mx-auto leading-relaxed mb-8"
        >
          Our free artificial intelligence tool generates images and videos of adults over 18 from your text description within seconds. No signup required.
        </motion.p>

        {/* CTA Buttons */}
        <motion.div
          initial={{ opacity: 0, y: 15 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.3 }}
          className="flex flex-wrap items-center justify-center gap-3.5 mb-12"
        >
          <button
            type="button"
            onClick={onGenerateClick}
            className="px-7 py-3.5 rounded-xl font-bold text-white text-base bg-gradient-to-r from-[#e23be2] to-[#7b5cff] hover:brightness-110 active:scale-95 transition-all shadow-[0_4px_25px_rgba(226,59,226,0.4)] flex items-center gap-2 cursor-pointer group"
          >
            <Sparkles className="w-4 h-4 text-white group-hover:rotate-12 transition-transform" />
            <span>Generate for free</span>
            <ArrowRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
          </button>

          <button
            type="button"
            onClick={onBrowseClick}
            className="px-6 py-3.5 rounded-xl font-bold text-white text-base bg-[#171724] border border-[#262636] hover:bg-[#1e1e2f] hover:border-[#7b5cff]/50 active:scale-95 transition-all flex items-center gap-2 cursor-pointer"
          >
            <span>Browse gallery</span>
          </button>
        </motion.div>

        {/* Feature Capabilities */}
        <motion.div
          initial={{ opacity: 0, y: 15 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.4 }}
          className="grid grid-cols-2 md:grid-cols-4 gap-3 max-w-3xl mx-auto text-left"
        >
          <div className="flex items-center gap-2.5 p-3 rounded-xl bg-[#13131c]/80 border border-[#262636]">
            <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
            <div className="flex flex-col">
              <span className="text-xs font-bold text-white">18+ Only Content</span>
              <span className="text-[11px] text-[#9a9ab0]">Age-gated &amp; secure</span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 p-3 rounded-xl bg-[#13131c]/80 border border-[#262636]">
            <Zap className="w-4 h-4 text-[#e23be2] shrink-0" />
            <div className="flex flex-col">
              <span className="text-xs font-bold text-white">No Signup Needed</span>
              <span className="text-[11px] text-[#9a9ab0]">Instant generation</span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 p-3 rounded-xl bg-[#13131c]/80 border border-[#262636]">
            <Video className="w-4 h-4 text-[#7b5cff] shrink-0" />
            <div className="flex flex-col">
              <span className="text-xs font-bold text-white">Image + Video + Flick</span>
              <span className="text-[11px] text-[#9a9ab0]">Full media formats</span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 p-3 rounded-xl bg-[#13131c]/80 border border-[#262636]">
            <Layers className="w-4 h-4 text-sky-400 shrink-0" />
            <div className="flex flex-col">
              <span className="text-xs font-bold text-white">Checkpoints &amp; LoRA</span>
              <span className="text-[11px] text-[#9a9ab0]">SDXL &amp; Illustrious</span>
            </div>
          </div>
        </motion.div>
      </div>
    </section>
  );
}
