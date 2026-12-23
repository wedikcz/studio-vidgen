'use client';

import React, { useState } from 'react';
import { Sparkles, Play, Workflow, BookOpen, ArrowUpRight } from 'lucide-react';
import {
  AGENT_WORKFLOW_BLUEPRINTS,
  STUDIO_PROMPT_TEMPLATES,
  type AgentWorkflowBlueprint,
  type StudioPromptTemplate,
} from '@/lib/studioTemplates';
import { useLanguage } from '@/lib/storageHooks';

interface StudioTemplatesPanelProps {
  onApplyTemplate: (tpl: StudioPromptTemplate) => void;
  onApplyWorkflow: (wf: AgentWorkflowBlueprint) => void;
}

export default function StudioTemplatesPanel({
  onApplyTemplate,
  onApplyWorkflow,
}: StudioTemplatesPanelProps) {
  const [selectedLang] = useLanguage();
  const isCs = selectedLang.code === 'cs';
  const [view, setView] = useState<'templates' | 'workflows'>('templates');

  return (
    <div className="mb-5 p-4 rounded-xl bg-[#111118] border border-[#232334] space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-bold text-white">
          <BookOpen className="w-4 h-4 text-[#e23be2]" />
          <span>
            {isCs
              ? 'Knihovna šablon & agentních workflow'
              : 'Prompt Templates & Agent Workflows'}
          </span>
        </div>

        <div className="flex items-center gap-1 p-0.5 rounded-lg bg-[#0a0a0f] border border-[#232334]">
          <button
            type="button"
            onClick={() => setView('templates')}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-semibold cursor-pointer whitespace-nowrap ${
              view === 'templates' ? 'bg-[#202032] text-white' : 'text-[#9494a8] hover:text-white'
            }`}
          >
            <Sparkles className="w-3 h-3 text-[#e23be2]" />
            <span>{isCs ? 'Šablony promptů' : 'Templates'}</span>
          </button>
          <button
            type="button"
            onClick={() => setView('workflows')}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-semibold cursor-pointer whitespace-nowrap ${
              view === 'workflows' ? 'bg-[#202032] text-white' : 'text-[#9494a8] hover:text-white'
            }`}
          >
            <Workflow className="w-3 h-3 text-[#7b5cff]" />
            <span>{isCs ? 'Agentní workflow' : 'Workflows'}</span>
          </button>
        </div>
      </div>

      {view === 'templates' ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {STUDIO_PROMPT_TEMPLATES.map((tpl) => (
            <button
              key={tpl.id}
              type="button"
              onClick={() => onApplyTemplate(tpl)}
              className="group text-left p-3 rounded-lg bg-[#161622] hover:bg-[#1c1c2c] border border-[#262638] hover:border-[#e23be2]/60 transition-colors flex flex-col justify-between gap-2 cursor-pointer"
            >
              <div className="space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-white group-hover:text-[#e23be2] transition-colors truncate">
                    {isCs ? tpl.titleCs : tpl.titleEn}
                  </span>
                  <ArrowUpRight className="w-3.5 h-3.5 text-[#7b7b94] group-hover:text-white shrink-0" />
                </div>
                <p className="text-[11px] text-[#9494a8] line-clamp-2 leading-relaxed">
                  {tpl.prompt}
                </p>
              </div>
              <div className="text-[10px] font-mono text-[#7b7b94] tabular-nums">
                {tpl.mode.toUpperCase()} · {tpl.aspectRatio} · {tpl.recommendedModelId}
              </div>
            </button>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
          {AGENT_WORKFLOW_BLUEPRINTS.map((wf) => (
            <div
              key={wf.id}
              className="p-3 rounded-lg bg-[#161622] border border-[#262638] flex flex-col justify-between gap-2.5"
            >
              <div className="space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-white">
                    {isCs ? wf.titleCs : wf.titleEn}
                  </span>
                  <span className="text-[10px] font-mono text-[#7b7b94] whitespace-nowrap">
                    {wf.mode.toUpperCase()} · {wf.aspectRatio}
                  </span>
                </div>
                <p className="text-[11px] text-[#9494a8] leading-relaxed">
                  {isCs ? wf.summaryCs : wf.summaryEn}
                </p>
                <ol className="text-[10px] text-[#c6c6d8] list-decimal list-inside space-y-0.5 pt-0.5">
                  {(isCs ? wf.stepsCs : wf.stepsEn).map((step, i) => (
                    <li key={i}>{step}</li>
                  ))}
                </ol>
              </div>
              <button
                type="button"
                onClick={() => onApplyWorkflow(wf)}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-md bg-[#7b5cff]/20 hover:bg-[#7b5cff]/35 border border-[#7b5cff]/40 text-[11px] font-semibold text-white cursor-pointer"
              >
                <Play className="w-3 h-3 text-[#e23be2]" />
                <span>{isCs ? 'Načíst a spustit workflow' : 'Load Workflow'}</span>
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
