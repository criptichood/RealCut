'use client';

import { useEffect, useRef, useState } from 'react';
import {
  Clock,
  Loader2,
  Music,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Upload,
  Wand2,
} from 'lucide-react';
import {
  buildVideoMatchedMusicPrompt,
  formatCompactDuration,
  LYRIA4_DURATION_OPTIONS,
  LYRIA_MODEL_OPTIONS,
  LYRIA_STYLE_PRESETS,
  MUSIC_ENERGY_OPTIONS,
  type MusicDurationChoice,
  type MusicEnergy,
} from '../services/music-service';
import {
  type RoyaltyFreeBedPreset,
  synthesizeRoyaltyFreeBed,
} from '../services/royalty-free-beds';
import type {
  BackgroundAudioTrack,
  MusicGeneratorModel,
  SavedMusicTrack,
  TimelineSegment,
} from '../types/cutter.types';
import {
  RoyaltyFreeBedsSection,
  SavedMusicLibrarySection,
} from './music-library-sections';

export interface MusicStudioTabProps {
  projectName: string;
  projectDuration: number;
  segments: TimelineSegment[];
  backgroundAudio: BackgroundAudioTrack | null;
  musicLibrary: SavedMusicTrack[];
  musicStatus: string | null;
  musicSteps: string[];
  applyingBedId: string | null;
  onGenerateAiMusic: (options: {
    prompt: string;
    model: MusicGeneratorModel;
    energy: MusicEnergy;
    targetDurationSeconds?: number;
    isRefinement?: boolean;
  }) => Promise<boolean>;
  onApplySavedMusicTrack: (track: SavedMusicTrack) => Promise<void>;
  onApplyRoyaltyFreeBed: (preset: RoyaltyFreeBedPreset) => Promise<void>;
  onUploadBackgroundAudio: (file: File) => Promise<void>;
  onOpenBackgroundAudioLibrary: () => void;
}

export function MusicStudioTab({
  projectName,
  projectDuration,
  segments,
  backgroundAudio,
  musicLibrary,
  musicStatus,
  musicSteps,
  applyingBedId,
  onGenerateAiMusic,
  onApplySavedMusicTrack,
  onApplyRoyaltyFreeBed,
  onUploadBackgroundAudio,
  onOpenBackgroundAudioLibrary,
}: MusicStudioTabProps) {
  const [model, setModel] = useState<MusicGeneratorModel>('lyria-4');
  const [energy, setEnergy] = useState<MusicEnergy>('mid');
  const [durationChoice, setDurationChoice] =
    useState<MusicDurationChoice>('match');
  const [prompt, setPrompt] = useState<string>(LYRIA_STYLE_PRESETS[0].prompt);
  const [refinePrompt, setRefinePrompt] = useState('');
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [previewingId, setPreviewingId] = useState<string | null>(null);
  const [loadingPreviewId, setLoadingPreviewId] = useState<string | null>(null);

  const previewAudioRef = useRef<HTMLAudioElement | null>(null);
  const previewUrlRef = useRef<string | null>(null);
  const uploadInputRef = useRef<HTMLInputElement | null>(null);

  const isGenerating = musicStatus !== null;
  const canRefineLyria4 =
    backgroundAudio?.source === 'ai-lyria' &&
    backgroundAudio.model === 'lyria-4' &&
    Boolean(backgroundAudio.interactionId);

  const resolvedTargetSeconds =
    model === 'lyria-3-clip-preview'
      ? 30
      : durationChoice === 'match'
        ? Math.max(45, Math.min(300, Math.round(projectDuration)))
        : durationChoice;

  useEffect(() => {
    if (!isGenerating) return;
    const startedAt = Date.now();
    const timer = window.setInterval(() => {
      setElapsedSeconds(Math.max(1, Math.floor((Date.now() - startedAt) / 1000)));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isGenerating]);

  const stopPreview = () => {
    previewAudioRef.current?.pause();
    previewAudioRef.current = null;
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
      previewUrlRef.current = null;
    }
    setPreviewingId(null);
  };

  useEffect(() => () => stopPreview(), []);

  const playBlobPreview = async (key: string, blob: Blob) => {
    stopPreview();
    const url = URL.createObjectURL(blob);
    previewUrlRef.current = url;
    const audio = new Audio(url);
    audio.volume = 0.6;
    audio.onended = () => stopPreview();
    previewAudioRef.current = audio;
    setPreviewingId(key);
    await audio.play();
  };

  const handleToggleLibraryPreview = async (track: SavedMusicTrack) => {
    const key = `lib:${track.id}`;
    if (previewingId === key) return stopPreview();
    try { await playBlobPreview(key, track.blob); } catch { stopPreview(); }
  };

  const handleToggleBedPreview = async (preset: RoyaltyFreeBedPreset) => {
    const key = `bed:${preset.id}`;
    if (previewingId === key) return stopPreview();
    stopPreview();
    setLoadingPreviewId(preset.id);
    try {
      const rendered = await synthesizeRoyaltyFreeBed(preset, 10);
      await playBlobPreview(key, rendered.blob);
    } catch { stopPreview(); } finally { setLoadingPreviewId(null); }
  };

  const handleRefineSubmit = async () => {
    const trimmed = refinePrompt.trim();
    if (!trimmed) return;
    setElapsedSeconds(0);
    const ok = await onGenerateAiMusic({ prompt: trimmed, model: 'lyria-4', energy, targetDurationSeconds: resolvedTargetSeconds, isRefinement: true });
    if (ok) setRefinePrompt('');
  };

  const selectedModelMeta =
    LYRIA_MODEL_OPTIONS.find((m) => m.id === model) ?? LYRIA_MODEL_OPTIONS[0];

  return (
    <div className="flex-1 space-y-3 overflow-y-auto px-3.5 py-3">
      {/* Commercial-Safe Header Note */}
      <div className="flex items-start gap-2 rounded-lg border border-emerald-400/20 bg-emerald-500/8 px-2.5 py-2 text-[11px] text-emerald-100/90">
        <ShieldCheck
          className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-300"
          aria-hidden="true"
        />
        <p className="leading-snug">
          <strong className="font-semibold text-emerald-200">
            Instrumental only (no vocals)
          </strong>{' '}
          saved locally to your reusable Background Audio folder.
        </p>
      </div>

      {/* Section 1: Lyria 4 AI Instrumental Beat Generator */}
      <div className="rounded-lg border border-indigo-400/25 bg-[#151922] p-3 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-[#F3F5F8]">
            <Sparkles className="h-3.5 w-3.5 text-indigo-300" aria-hidden="true" />
            <span>AI Instrumental Generator</span>
          </div>
          <span className="font-mono text-[10px] text-indigo-300">
            No Voice
          </span>
        </div>

        {/* Model Selector */}
        <div className="grid grid-cols-2 gap-1.5">
          {LYRIA_MODEL_OPTIONS.map((option) => (
            <button
              key={option.id}
              type="button"
              disabled={isGenerating}
              onClick={() => setModel(option.id)}
              className={`rounded-md border px-2 py-1.5 text-left transition-colors cursor-pointer ${
                model === option.id
                  ? 'border-indigo-400/70 bg-indigo-500/15 text-[#F3F5F8]'
                  : 'border-white/8 bg-[#0E1117] text-[#8E96A8] hover:text-[#D5DBE8]'
              }`}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="text-[11px] font-semibold">{option.name}</span>
                <span className="font-mono text-[9px] text-indigo-300">
                  {option.badge}
                </span>
              </div>
            </button>
          ))}
        </div>
        <p className="text-[10px] text-[#8E96A8]">{selectedModelMeta.description}</p>

        {/* Target Track Length Control */}
        <div className="space-y-1">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1 text-[10px] font-medium uppercase tracking-wider text-[#8E96A8]">
              <Clock className="h-2.5 w-2.5" aria-hidden="true" />
              Target Length
            </span>
            <span className="font-mono text-[10px] text-indigo-300">
              {model === 'lyria-3-clip-preview'
                ? 'Fixed 30s loop'
                : `~${formatCompactDuration(resolvedTargetSeconds)}`}
            </span>
          </div>
          {model === 'lyria-4' ? (
            <>
              <div className="grid grid-cols-3 gap-1">
                {LYRIA4_DURATION_OPTIONS.map((opt) => (
                  <button
                    key={String(opt.id)}
                    type="button"
                    disabled={isGenerating}
                    onClick={() => setDurationChoice(opt.id)}
                    className={`rounded border py-1 text-[10px] font-medium transition-colors cursor-pointer ${
                      durationChoice === opt.id
                        ? 'border-indigo-400/60 bg-indigo-500/15 text-indigo-200'
                        : 'border-white/8 bg-[#0E1117] text-[#8E96A8] hover:text-[#D5DBE8]'
                    }`}
                  >
                    {opt.id === 'match'
                      ? `Video (${formatCompactDuration(projectDuration)})`
                      : opt.label}
                  </button>
                ))}
              </div>
              <p className="text-[10px] leading-snug text-[#7E879A]">
                Lyria 4 composes ~45s to 5m tracks. Pick a longer track to reuse
                across videos, or Match Video for this edit.
              </p>
            </>
          ) : (
            <p className="text-[10px] leading-snug text-[#7E879A]">
              Lyria 3 Clip always outputs a 30s instrumental loop that repeats
              seamlessly to cover your timeline.
            </p>
          )}
        </div>

        {/* Style Preset Chips */}
        <div className="space-y-1">
          <span className="text-[10px] font-medium uppercase tracking-wider text-[#8E96A8]">
            Beat Style
          </span>
          <div className="grid grid-cols-2 gap-1">
            {LYRIA_STYLE_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                disabled={isGenerating}
                onClick={() => {
                  setPrompt(preset.prompt);
                  setEnergy(preset.energy);
                }}
                className={`rounded border px-2 py-1 text-left text-[11px] transition-colors cursor-pointer ${
                  prompt === preset.prompt
                    ? 'border-indigo-400/60 bg-indigo-500/15 text-indigo-200'
                    : 'border-white/8 bg-[#0E1117] text-[#A8B0C2] hover:border-white/15 hover:text-[#F3F5F8]'
                }`}
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>

        {/* Energy Selector */}
        <div className="grid grid-cols-3 gap-1">
          {MUSIC_ENERGY_OPTIONS.map((item) => (
            <button
              key={item.id}
              type="button"
              disabled={isGenerating}
              onClick={() => setEnergy(item.id)}
              className={`rounded border py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                energy === item.id
                  ? 'border-indigo-400/60 bg-indigo-500/15 text-indigo-200'
                  : 'border-white/8 bg-[#0E1117] text-[#8E96A8] hover:text-[#D5DBE8]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {/* Prompt Input */}
        <div>
          <div className="mb-1 flex items-center justify-between gap-2">
            <label
              htmlFor="lyria-music-prompt"
              className="text-[10px] font-medium uppercase tracking-wider text-[#8E96A8]"
            >
              Instrumental Prompt
            </label>
            <button
              type="button"
              disabled={isGenerating}
              onClick={() =>
                setPrompt(buildVideoMatchedMusicPrompt(projectName, segments))
              }
              className="inline-flex items-center gap-1 rounded border border-white/10 bg-[#0E1117] px-1.5 py-0.5 text-[10px] font-medium text-indigo-300 transition-colors hover:border-indigo-400/40 hover:text-indigo-200 cursor-pointer"
            >
              <Wand2 className="h-2.5 w-2.5" aria-hidden="true" />
              Match My Video
            </button>
          </div>
          <textarea
            id="lyria-music-prompt"
            rows={3}
            disabled={isGenerating}
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder="Describe instruments, groove, and mood (e.g. warm Rhodes beat, soft drums, clean bass)..."
            className="w-full resize-none rounded-lg border border-white/10 bg-[#0E1117] px-2.5 py-2 text-xs text-[#F3F5F8] placeholder:text-[#5F6779] focus:border-indigo-400/60 focus:outline-none"
          />
        </div>

        {/* Generate CTA */}
        <button
          type="button"
          disabled={isGenerating || !prompt.trim()}
          onClick={() => {
            stopPreview();
            setElapsedSeconds(0);
            void onGenerateAiMusic({
              prompt,
              model,
              energy,
              targetDurationSeconds: resolvedTargetSeconds,
            });
          }}
          className="flex w-full items-center justify-center gap-2 rounded-lg bg-indigo-500 px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-indigo-400 disabled:opacity-45 cursor-pointer"
        >
          {isGenerating ? (
            <>
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              <span>Composing Instrumental... {elapsedSeconds}s</span>
            </>
          ) : (
            <>
              <Music className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                Generate Instrumental (~{formatCompactDuration(resolvedTargetSeconds)})
              </span>
            </>
          )}
        </button>

        {/* Live Step Feedback */}
        {(isGenerating || musicSteps.length > 0) && (
          <div className="rounded-md border border-indigo-400/25 bg-[#0E1117] px-2.5 py-2 space-y-1">
            {musicStatus && (
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-indigo-200">
                <Loader2 className="h-3 w-3 shrink-0 animate-spin text-indigo-300" />
                <span className="truncate">{musicStatus}</span>
              </div>
            )}
            <div className="space-y-0.5 font-mono text-[10px] text-[#8E96A8]">
              {musicSteps.map((step, i) => (
                <p key={`${i}-${step}`} className="truncate">
                  {i + 1}. {step}
                </p>
              ))}
            </div>
          </div>
        )}

        {/* Lyria 4 Multi-Turn Beat Refinement */}
        {canRefineLyria4 && !isGenerating && (
          <div className="border-t border-white/8 pt-2.5 space-y-1.5">
            <label
              htmlFor="lyria-refine-input"
              className="flex items-center gap-1 text-[10px] font-medium uppercase tracking-wider text-indigo-300"
            >
              <RefreshCw className="h-2.5 w-2.5" aria-hidden="true" />
              Refine Current Lyria 4 Track
            </label>
            <div className="flex gap-1.5">
              <input
                id="lyria-refine-input"
                type="text"
                value={refinePrompt}
                onChange={(e) => setRefinePrompt(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') void handleRefineSubmit();
                }}
                placeholder="e.g. Softer drums, warmer bass..."
                className="min-w-0 flex-1 rounded-md border border-white/10 bg-[#0E1117] px-2 py-1.5 text-xs text-[#F3F5F8] placeholder:text-[#5F6779] focus:border-indigo-400/60 focus:outline-none"
              />
              <button
                type="button"
                disabled={!refinePrompt.trim()}
                onClick={() => void handleRefineSubmit()}
                className="rounded-md border border-indigo-400/40 bg-indigo-500/20 px-2.5 py-1.5 text-xs font-semibold text-indigo-200 hover:bg-indigo-500/30 disabled:opacity-40 cursor-pointer"
              >
                Refine
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Section 2: Saved Reusable Background Audio Library */}
      <SavedMusicLibrarySection
        tracks={musicLibrary}
        backgroundAudio={backgroundAudio}
        previewingId={previewingId}
        disabled={isGenerating}
        onTogglePreview={(track) => void handleToggleLibraryPreview(track)}
        onApplyTrack={(track) => {
          stopPreview();
          void onApplySavedMusicTrack(track);
        }}
        onOpenFolder={onOpenBackgroundAudioLibrary}
      />

      {/* Section 3: Instant Free Commercial Beds */}
      <RoyaltyFreeBedsSection
        backgroundAudio={backgroundAudio}
        previewingId={previewingId}
        loadingPreviewId={loadingPreviewId}
        applyingBedId={applyingBedId}
        disabled={isGenerating}
        onTogglePreview={(preset) => void handleToggleBedPreview(preset)}
        onApplyBed={(preset) => {
          stopPreview();
          void onApplyRoyaltyFreeBed(preset);
        }}
      />

      {/* Section 4: Upload Own Audio File */}
      <div className="pt-0.5">
        <input
          ref={uploadInputRef}
          type="file"
          accept="audio/*"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) {
              stopPreview();
              void onUploadBackgroundAudio(file);
            }
            e.target.value = '';
          }}
        />
        <button
          type="button"
          onClick={() => uploadInputRef.current?.click()}
          className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-dashed border-white/15 bg-[#151922] py-2 text-xs font-medium text-[#A8B0C2] transition-colors hover:border-indigo-400/50 hover:text-indigo-200 cursor-pointer"
        >
          <Upload className="h-3.5 w-3.5" aria-hidden="true" />
          Upload Background Audio (Saved to Library)
        </button>
      </div>
    </div>
  );
}
