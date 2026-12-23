'use client';

import React, { useState } from 'react';
import { Mic, Music, Volume2, Download, Play, Square, Loader2 } from 'lucide-react';
import {
  createMusicTrackWavDataUrl,
  createSfxWavDataUrl,
  type MusicMoodId,
  type SfxPresetId,
} from '@/lib/audioSynth';
import { useLanguage } from '@/lib/storageHooks';

const MUSIC_MOODS: Array<{ id: MusicMoodId; labelCs: string; labelEn: string }> = [
  { id: 'ambient', labelCs: 'Ambientní prostor', labelEn: 'Ambient Pad' },
  { id: 'cinema', labelCs: 'Filmový trailer', labelEn: 'Cinema Trailer' },
  { id: 'cyber', labelCs: 'Cyber / Synthwave', labelEn: 'Cyber Synth' },
  { id: 'warm', labelCs: 'Teplý analog', labelEn: 'Warm Analog' },
  { id: 'lofi', labelCs: 'Lo-Fi pohoda', labelEn: 'Lo-Fi Chill' },
];

const SFX_PRESETS: Array<{ id: SfxPresetId; labelCs: string; labelEn: string }> = [
  { id: 'whoosh', labelCs: 'Whoosh přechod', labelEn: 'Whoosh Transition' },
  { id: 'riser', labelCs: 'Napětí (Riser)', labelEn: 'Cinema Riser' },
  { id: 'impact', labelCs: 'Hluboký dopad', labelEn: 'Sub Impact' },
  { id: 'rain', labelCs: 'Déšť a atmosféra', labelEn: 'Rain Ambience' },
  { id: 'shimmer', labelCs: 'Světelný třpyt', labelEn: 'Shimmer Chime' },
  { id: 'heartbeat', labelCs: 'Tep srdce', labelEn: 'Heartbeat Pulse' },
];

export default function StudioAudioPanel() {
  const [selectedLang] = useLanguage();
  const isCs = selectedLang.code === 'cs';

  // Music
  const [mood, setMood] = useState<MusicMoodId>('ambient');
  const [musicDuration, setMusicDuration] = useState<number>(8);
  const [musicUrl, setMusicUrl] = useState<string>('');

  // SFX
  const [sfxPreset, setSfxPreset] = useState<SfxPresetId>('whoosh');
  const [sfxUrl, setSfxUrl] = useState<string>('');

  // Voiceover / TTS
  const [voiceText, setVoiceText] = useState<string>(
    isCs
      ? 'Vítejte v AetherCut Studiu. Všechny open-weight nástroje běží zdarma bez API klíčů.'
      : 'Welcome to AetherCut Studio. All open-weight creative tools run free with zero API keys.'
  );
  const [voiceSpeaking, setVoiceSpeaking] = useState(false);
  const [voiceBusy, setVoiceBusy] = useState(false);
  const [voiceUrl, setVoiceUrl] = useState<string>('');
  const [voiceNote, setVoiceNote] = useState<string | null>(null);

  const handleGenerateMusic = () => {
    const url = createMusicTrackWavDataUrl(mood, musicDuration);
    setMusicUrl(url);
  };

  const handleGenerateSfx = () => {
    const url = createSfxWavDataUrl(sfxPreset);
    setSfxUrl(url);
  };

  const handleSpeakBrowser = () => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window) || !voiceText.trim()) return;
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(voiceText.trim());
    utter.lang = isCs ? 'cs-CZ' : 'en-US';
    utter.rate = 0.98;
    utter.onend = () => setVoiceSpeaking(false);
    utter.onerror = () => setVoiceSpeaking(false);
    setVoiceSpeaking(true);
    window.speechSynthesis.speak(utter);
  };

  const handleStopBrowser = () => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setVoiceSpeaking(false);
  };

  const handleGenerateServerVoice = async () => {
    if (!voiceText.trim()) return;
    setVoiceBusy(true);
    setVoiceNote(null);
    setVoiceUrl('');
    try {
      const res = await fetch('/api/gemini/voiceover', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: voiceText.trim(), voiceName: 'alloy' }),
      });
      const data = (await res.json()) as {
        audioDataUrl?: string;
        provider?: string;
        notice?: string;
      };
      if (data.audioDataUrl) {
        setVoiceUrl(data.audioDataUrl);
      }
      if (data.notice || data.provider) {
        setVoiceNote(data.notice || `Syntetizováno přes ${data.provider}.`);
      }
    } catch {
      setVoiceNote(
        isCs
          ? 'Serverová syntéza nedostupná — použijte živé přehrávání v prohlížeči.'
          : 'Server TTS unavailable — use live browser speech preview.'
      );
    } finally {
      setVoiceBusy(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
      {/* Column 1: Ambient Music */}
      <div className="p-4 rounded-xl bg-[#171724] border border-[#262636] flex flex-col justify-between gap-4">
        <div className="space-y-3">
          <div className="flex items-center gap-2 text-sm font-bold text-white">
            <Music className="w-4 h-4 text-[#e23be2]" />
            <span>{isCs ? 'Hudba & ambientní podkres' : 'Music & Ambient Score'}</span>
          </div>
          <div className="space-y-1.5">
            <label className="text-xs text-[#9a9ab0] block">{isCs ? 'Nálada' : 'Mood'}</label>
            <select
              value={mood}
              onChange={(e) => setMood(e.target.value as MusicMoodId)}
              className="w-full p-2.5 rounded-lg bg-[#0e0e16] border border-[#262636] text-xs text-white"
            >
              {MUSIC_MOODS.map((m) => (
                <option key={m.id} value={m.id}>
                  {isCs ? m.labelCs : m.labelEn}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1">
            <div className="flex justify-between text-xs text-[#9a9ab0]">
              <span>{isCs ? 'Délka' : 'Duration'}</span>
              <span className="font-mono tabular-nums text-white">{musicDuration}s</span>
            </div>
            <input
              type="range"
              min={4}
              max={20}
              step={2}
              value={musicDuration}
              onChange={(e) => setMusicDuration(Number(e.target.value))}
              className="w-full accent-[#e23be2]"
            />
          </div>
        </div>

        <div className="space-y-2.5">
          <button
            type="button"
            onClick={handleGenerateMusic}
            className="w-full py-2.5 rounded-lg bg-gradient-to-r from-[#e23be2] to-[#7b5cff] text-xs font-bold text-white cursor-pointer"
          >
            {isCs ? 'Vygenerovat hudbu (WAV zdarma)' : 'Generate Music (Free WAV)'}
          </button>
          {musicUrl && (
            <div className="space-y-2">
              <audio src={musicUrl} controls className="w-full h-9" />
              <a
                href={musicUrl}
                download={`aethercut-music-${mood}-${musicDuration}s.wav`}
                className="w-full inline-flex items-center justify-center gap-1.5 py-2 rounded-lg bg-[#111118] border border-[#2a2a3f] text-xs font-semibold text-white"
              >
                <Download className="w-3.5 h-3.5" />
                <span>{isCs ? 'Stáhnout WAV' : 'Download WAV'}</span>
              </a>
            </div>
          )}
        </div>
      </div>

      {/* Column 2: Sound Effects (SFX) */}
      <div className="p-4 rounded-xl bg-[#171724] border border-[#262636] flex flex-col justify-between gap-4">
        <div className="space-y-3">
          <div className="flex items-center gap-2 text-sm font-bold text-white">
            <Volume2 className="w-4 h-4 text-[#7b5cff]" />
            <span>{isCs ? 'Zvukové efekty (SFX)' : 'Sound Effects (SFX)'}</span>
          </div>
          <div className="grid grid-cols-2 gap-2">
            {SFX_PRESETS.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => setSfxPreset(s.id)}
                className={`p-2 rounded-lg text-[11px] font-semibold border text-left cursor-pointer ${
                  sfxPreset === s.id
                    ? 'bg-[#7b5cff]/20 border-[#7b5cff] text-white'
                    : 'bg-[#0e0e16] border-[#262636] text-[#9a9ab0] hover:text-white'
                }`}
              >
                {isCs ? s.labelCs : s.labelEn}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-2.5">
          <button
            type="button"
            onClick={handleGenerateSfx}
            className="w-full py-2.5 rounded-lg bg-[#7b5cff] hover:bg-[#6a4bee] text-xs font-bold text-white cursor-pointer"
          >
            {isCs ? 'Vygenerovat SFX efekt' : 'Generate SFX'}
          </button>
          {sfxUrl && (
            <div className="space-y-2">
              <audio src={sfxUrl} controls className="w-full h-9" />
              <a
                href={sfxUrl}
                download={`aethercut-sfx-${sfxPreset}.wav`}
                className="w-full inline-flex items-center justify-center gap-1.5 py-2 rounded-lg bg-[#111118] border border-[#2a2a3f] text-xs font-semibold text-white"
              >
                <Download className="w-3.5 h-3.5" />
                <span>{isCs ? 'Stáhnout SFX (WAV)' : 'Download SFX WAV'}</span>
              </a>
            </div>
          )}
        </div>
      </div>

      {/* Column 3: Voiceover / TTS */}
      <div className="p-4 rounded-xl bg-[#171724] border border-[#262636] flex flex-col justify-between gap-4">
        <div className="space-y-3">
          <div className="flex items-center gap-2 text-sm font-bold text-white">
            <Mic className="w-4 h-4 text-emerald-400" />
            <span>{isCs ? 'Hlas a komentář (TTS)' : 'Voiceover & TTS'}</span>
          </div>
          <textarea
            rows={4}
            value={voiceText}
            onChange={(e) => setVoiceText(e.target.value)}
            className="w-full p-2.5 rounded-lg bg-[#0e0e16] border border-[#262636] text-xs text-white focus:outline-none focus:border-[#7b5cff]"
          />
          {voiceNote && <div className="text-[11px] text-[#9a9ab0]">{voiceNote}</div>}
        </div>

        <div className="space-y-2">
          <div className="grid grid-cols-2 gap-2">
            {!voiceSpeaking ? (
              <button
                type="button"
                onClick={handleSpeakBrowser}
                className="inline-flex items-center justify-center gap-1.5 py-2 rounded-lg bg-[#202032] border border-[#34344e] text-xs font-semibold text-white cursor-pointer"
              >
                <Play className="w-3.5 h-3.5 text-emerald-400" />
                <span>{isCs ? 'Přehrát (TTS)' : 'Speak Live'}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={handleStopBrowser}
                className="inline-flex items-center justify-center gap-1.5 py-2 rounded-lg bg-rose-500/20 border border-rose-500/40 text-xs font-semibold text-rose-200 cursor-pointer"
              >
                <Square className="w-3.5 h-3.5" />
                <span>{isCs ? 'Zastavit' : 'Stop'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => void handleGenerateServerVoice()}
              disabled={voiceBusy}
              className="inline-flex items-center justify-center gap-1.5 py-2 rounded-lg bg-[#111118] border border-[#2a2a3f] hover:border-[#7b5cff] text-xs font-semibold text-white cursor-pointer disabled:opacity-50"
            >
              {voiceBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Mic className="w-3.5 h-3.5" />}
              <span>{isCs ? 'WAV / Kokoro' : 'Render WAV'}</span>
            </button>
          </div>
          {voiceUrl && (
            <div className="space-y-2">
              <audio src={voiceUrl} controls className="w-full h-9" />
              <a
                href={voiceUrl}
                download="aethercut-voiceover.wav"
                className="w-full inline-flex items-center justify-center gap-1.5 py-2 rounded-lg bg-[#111118] border border-[#2a2a3f] text-xs font-semibold text-white"
              >
                <Download className="w-3.5 h-3.5" />
                <span>{isCs ? 'Stáhnout hlas (WAV)' : 'Download Voice WAV'}</span>
              </a>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
