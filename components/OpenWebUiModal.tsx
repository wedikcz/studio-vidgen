'use client';

import React, { useState, useMemo } from 'react';
import { X, Copy, Check, Plug, Terminal } from 'lucide-react';

interface OpenWebUiModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export default function OpenWebUiModal({ isOpen, onClose }: OpenWebUiModalProps) {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const baseUrl = useMemo(() => {
    if (typeof window !== 'undefined' && window.location?.origin) {
      return `${window.location.origin}/api/v1`;
    }
    return 'http://localhost:3000/api/v1';
  }, []);

  const localBaseUrl = 'http://localhost:3000/api/v1';
  const apiKey = 'sk-omniframe-local';
  const modelId = 'studio-vidgen-seedance-2.5-pro';

  const pythonPipeScript = useMemo(
    () => `"""
title: Studio VidGen PRO Storyboard Pipe
author: Studio VidGen PRO
version: 1.0.0
description: Connects Open-WebUI directly to Studio VidGen PRO (/api/v1)
"""
import json
import urllib.request
from pydantic import BaseModel, Field


class Pipe:
    class Valves(BaseModel):
        STUDIO_API_BASE: str = Field(
            default="${baseUrl}",
            description="Base URL for Studio VidGen PRO OpenAI-compatible API",
        )
        API_KEY: str = Field(
            default="${apiKey}",
            description="Local API key placeholder",
        )
        MODEL_ID: str = Field(
            default="${modelId}",
            description="Selected video director model ID",
        )

    def __init__(self):
        self.valves = self.Valves()

    def pipe(self, body: dict):
        url = f"{self.valves.STUDIO_API_BASE.rstrip('/')}/chat/completions"
        payload = json.dumps({
            "model": self.valves.MODEL_ID,
            "messages": body.get("messages", []),
            "stream": False,
        }).encode("utf-8")
        req = urllib.request.Request(
            url,
            data=payload,
            headers={
                "Content-Type": "application/json",
                "Authorization": f"Bearer {self.valves.API_KEY}",
            },
            method="POST",
        )
        with urllib.request.urlopen(req, timeout=30) as resp:
            data = json.loads(resp.read().decode("utf-8"))
        return data["choices"][0]["message"]["content"]
`,
    [baseUrl]
  );

  if (!isOpen) return null;

  const copyText = (id: string, value: string) => {
    void navigator.clipboard?.writeText(value);
    setCopiedKey(id);
    setTimeout(() => setCopiedKey((prev) => (prev === id ? null : prev)), 1800);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
      <div className="w-full max-w-2xl bg-[#101018] border border-[#262638] rounded-xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#222232]">
          <div className="flex items-center gap-2.5">
            <Plug className="w-4 h-4 text-[#e23be2]" />
            <h2 className="text-base font-bold text-white">Connect Open-WebUI</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#9a9ab0] hover:text-white hover:bg-[#1a1a28] cursor-pointer"
            aria-label="Close Open-WebUI modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-4">
          <p className="text-xs text-[#a4a4bc] leading-relaxed">
            Add Studio VidGen PRO as an OpenAI-compatible connection in Open-WebUI
            (Settings → Connections → OpenAI API). Any chat prompt generates a structured
            multi-shot storyboard JSON and deep-link straight back into this studio.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="bg-[#151520] border border-[#252536] rounded-lg p-3">
              <div className="text-[11px] font-medium text-[#8d8da6] mb-1">Local Base URL</div>
              <div className="flex items-center justify-between gap-2">
                <code className="text-xs font-mono text-white truncate">{localBaseUrl}</code>
                <button
                  type="button"
                  onClick={() => copyText('localUrl', localBaseUrl)}
                  className="p-1 rounded hover:bg-[#232336] text-[#a4a4bc] hover:text-white shrink-0 cursor-pointer"
                >
                  {copiedKey === 'localUrl' ? <Check className="w-3.5 h-3.5 text-[#2ecc71]" /> : <Copy className="w-3.5 h-3.5" />}
                </button>
              </div>
            </div>

            <div className="bg-[#151520] border border-[#252536] rounded-lg p-3">
              <div className="text-[11px] font-medium text-[#8d8da6] mb-1">API Key</div>
              <div className="flex items-center justify-between gap-2">
                <code className="text-xs font-mono text-white truncate">{apiKey}</code>
                <button
                  type="button"
                  onClick={() => copyText('apiKey', apiKey)}
                  className="p-1 rounded hover:bg-[#232336] text-[#a4a4bc] hover:text-white shrink-0 cursor-pointer"
                >
                  {copiedKey === 'apiKey' ? <Check className="w-3.5 h-3.5 text-[#2ecc71]" /> : <Copy className="w-3.5 h-3.5" />}
                </button>
              </div>
            </div>
          </div>

          <div className="bg-[#151520] border border-[#252536] rounded-lg p-3">
            <div className="flex items-center justify-between mb-1">
              <span className="text-[11px] font-medium text-[#8d8da6]">Active Preview Base URL</span>
              <span className="text-[11px] text-[#7b5cff] font-mono">Model: {modelId}</span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <code className="text-xs font-mono text-white truncate">{baseUrl}</code>
              <button
                type="button"
                onClick={() => copyText('liveUrl', baseUrl)}
                className="p-1 rounded hover:bg-[#232336] text-[#a4a4bc] hover:text-white shrink-0 cursor-pointer"
              >
                {copiedKey === 'liveUrl' ? <Check className="w-3.5 h-3.5 text-[#2ecc71]" /> : <Copy className="w-3.5 h-3.5" />}
              </button>
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-xs font-semibold text-white">
                <Terminal className="w-3.5 h-3.5 text-[#7b5cff]" />
                <span>Python Open-WebUI Pipe Script</span>
              </span>
              <button
                type="button"
                onClick={() => copyText('python', pythonPipeScript)}
                className="flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#1f1f30] hover:bg-[#2a2a40] text-xs font-medium text-white cursor-pointer transition-colors"
              >
                {copiedKey === 'python' ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-[#2ecc71]" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copy Script</span>
                  </>
                )}
              </button>
            </div>
            <pre className="p-3 rounded-lg bg-[#09090e] border border-[#222232] text-[11px] font-mono text-[#d0d0e4] overflow-x-auto max-h-60 leading-relaxed">
              {pythonPipeScript}
            </pre>
          </div>
        </div>
      </div>
    </div>
  );
}
