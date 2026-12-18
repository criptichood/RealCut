'use client';

import { useState } from 'react';
import {
  AlertTriangle,
  Check,
  ChevronDown,
  ChevronUp,
  ListChecks,
  Loader2,
  Mic,
  Sparkles,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { BatchVoiceoverProgress } from '../hooks/use-project-audio';
import type { PlannedNarrationSummary } from '../services/segment-frames';
import type {
  BackgroundAudioTrack,
  ScriptPlannerModel,
  TimelineSegment,
  VideoNarrationGoal,
  VoiceoverAsset,
  VoiceoverModel,
  VoiceoverVoice,
} from '../types/cutter.types';
import {
  estimateSpeechDuration,
  GEMINI_TTS_MODELS,
  GEMINI_TTS_VOICES,
  VOICEOVER_STYLE_PRESETS,
} from '../utils/speech-timing';
import { formatShortDuration } from '../utils/timecode';
import { AiDirectorTab } from './ai-director-tab';
import { AudioExportStrip } from './audio-export-strip';

export interface FullNarrationTabProps {
  projectName: string;
  projectDuration: number;
  videoSizeBytes: number;
  segments: TimelineSegment[];
  voiceovers: Record<string, VoiceoverAsset>;
  backgroundAudio: BackgroundAudioTrack | null;
  defaultVoice: VoiceoverVoice;
  defaultModel: VoiceoverModel;
  defaultStyle: string;
  fittingSegmentId: string | null;
  generatingSegmentId: string | null;
  planningStatus: string | null;
  planningSteps: string[];
  batchProgress: BatchVoiceoverProgress;
  onSelectSegment: (segment: TimelineSegment) => void;
  onUpdateSegmentMeta: (
    segmentId: string,
    patch: Partial<TimelineSegment>,
  ) => void;
  onFitScript: (
    segment: TimelineSegment,
    options?: {
      scriptOverride?: string;
      style?: string;
      contextBefore?: string;
      contextAfter?: string;
    },
  ) => Promise<string | null>;
  onPlanVideoNarration: (options: {
    brief: string;
    goal: VideoNarrationGoal;
    model: ScriptPlannerModel;
    includeFrames: boolean;
    forceMultiFrame?: boolean;
  }) => Promise<PlannedNarrationSummary | null>;
  onGenerateAllVoiceovers: (options: {
    voice: VoiceoverVoice;
    model: VoiceoverModel;
    style: string;
  }) => Promise<void>;
}

export function FullNarrationTab({
  projectName,
  projectDuration,
  videoSizeBytes,
  segments,
  voiceovers,
  backgroundAudio,
  defaultVoice,
  defaultModel,
  defaultStyle,
  fittingSegmentId,
  generatingSegmentId,
  planningStatus,
  planningSteps,
  batchProgress,
  onSelectSegment,
  onUpdateSegmentMeta,
  onFitScript,
  onPlanVideoNarration,
  onGenerateAllVoiceovers,
}: FullNarrationTabProps) {
  const [subMode, setSubMode] = useState<'brief' | 'per-clip'>('brief');
  const [voiceSettingsOpen, setVoiceSettingsOpen] = useState(false);
  const [voice, setVoice] = useState<VoiceoverVoice>(defaultVoice);
  const [model, setModel] = useState<VoiceoverModel>(defaultModel);
  const [style, setStyle] = useState<string>(defaultStyle);

  const activeSegments = segments.filter((s) => s.enabled);
  const scriptedCount = activeSegments.filter((s) =>
    Boolean(s.voiceoverScript?.trim()),
  ).length;
  const isBusy = batchProgress.isRunning || generatingSegmentId !== null;
  const activeModelName =
    GEMINI_TTS_MODELS.find((m) => m.id === model)?.name ?? model;

  return (
    <div className="flex flex-1 flex-col overflow-hidden">
      {/* Sub-mode switcher: AI Brief vs Per-Clip Scripts */}
      <div className="space-y-2 border-b border-white/8 px-3.5 py-2.5">
        <div className="grid grid-cols-2 gap-1 rounded-lg border border-white/10 bg-[#0B0D11] p-1">
          <button
            type="button"
            onClick={() => setSubMode('brief')}
            className={`inline-flex items-center justify-center gap-1.5 rounded-md py-1.5 text-[11px] font-medium transition-colors cursor-pointer ${
              subMode === 'brief'
                ? 'bg-teal-500/20 text-teal-200'
                : 'text-[#8E96A8] hover:text-[#D5DBE8]'
            }`}
          >
            <Sparkles className="h-3 w-3" aria-hidden="true" />
            AI Brief
          </button>
          <button
            type="button"
            onClick={() => setSubMode('per-clip')}
            className={`inline-flex items-center justify-center gap-1.5 rounded-md py-1.5 text-[11px] font-medium transition-colors cursor-pointer ${
              subMode === 'per-clip'
                ? 'bg-[#1D2330] text-[#F3F5F8]'
                : 'text-[#8E96A8] hover:text-[#D5DBE8]'
            }`}
          >
            <ListChecks className="h-3 w-3" aria-hidden="true" />
            Per-Clip ({scriptedCount})
          </button>
        </div>

        {/* Shared Narrator & Model Bar (expandable) */}
        <button
          type="button"
          onClick={() => setVoiceSettingsOpen((prev) => !prev)}
          className="flex w-full items-center justify-between gap-2 rounded-lg border border-white/10 bg-[#151922] px-2.5 py-1.5 text-left text-[11px] text-[#C5CCDB] hover:border-white/20 cursor-pointer"
        >
          <span className="truncate">
            <span className="font-medium text-[#F3F5F8]">{voice}</span>
            <span className="mx-1 text-[#6F788C]">·</span>
            <span className="text-[#8E96A8]">{activeModelName}</span>
          </span>
          {voiceSettingsOpen ? (
            <ChevronUp className="h-3.5 w-3.5 shrink-0 text-[#8E96A8]" />
          ) : (
            <ChevronDown className="h-3.5 w-3.5 shrink-0 text-[#8E96A8]" />
          )}
        </button>

        {voiceSettingsOpen && (
          <div className="space-y-2 rounded-lg border border-white/8 bg-[#0D1017] p-2.5">
            <div>
              <label
                htmlFor="batch-vo-model"
                className="mb-1 block text-[11px] font-medium text-[#A8B0C2]"
              >
                AI Voice Model
              </label>
              <select
                id="batch-vo-model"
                value={model}
                onChange={(e) => setModel(e.target.value as VoiceoverModel)}
                className="h-8.5 w-full rounded-lg border border-white/12 bg-[#151922] px-2.5 text-xs font-medium text-[#F3F5F8] focus:border-teal-400 focus:outline-none"
              >
                {GEMINI_TTS_MODELS.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name} ({item.badge})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="batch-vo-voice"
                className="mb-1 block text-[11px] font-medium text-[#A8B0C2]"
              >
                Narrator Voice
              </label>
              <select
                id="batch-vo-voice"
                value={voice}
                onChange={(e) => setVoice(e.target.value as VoiceoverVoice)}
                className="h-8.5 w-full rounded-lg border border-white/12 bg-[#151922] px-2.5 text-xs text-[#F3F5F8] focus:border-teal-400 focus:outline-none"
              >
                {GEMINI_TTS_VOICES.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.label} ({v.character})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="batch-vo-style"
                className="mb-1 block text-[11px] font-medium text-[#8E96A8]"
              >
                Consistent Delivery Style
              </label>
              <input
                id="batch-vo-style"
                type="text"
                value={style}
                onChange={(e) => setStyle(e.target.value)}
                placeholder={VOICEOVER_STYLE_PRESETS[0]}
                className="h-8 w-full rounded-lg border border-white/10 bg-[#0B0D11] px-2.5 text-xs text-[#F3F5F8] placeholder:text-[#5F687B] focus:border-teal-400 focus:outline-none"
              />
            </div>
          </div>
        )}
      </div>

      {subMode === 'brief' ? (
        <AiDirectorTab
          videoSizeBytes={videoSizeBytes}
          segments={segments}
          voiceovers={voiceovers}
          planningStatus={planningStatus}
          planningSteps={planningSteps}
          batchProgress={batchProgress}
          isVoiceBusy={isBusy}
          onSelectSegment={onSelectSegment}
          onUpdateSegmentMeta={onUpdateSegmentMeta}
          onPlanVideoNarration={onPlanVideoNarration}
          onStyleRecommended={setStyle}
          onGenerateAll={() => void onGenerateAllVoiceovers({ voice, model, style })}
        />
      ) : (
        <div className="flex flex-1 flex-col overflow-hidden">
          <div className="border-b border-white/8 px-3.5 py-2.5">
            <Button
              variant="primary"
              size="sm"
              disabled={isBusy || scriptedCount === 0}
              onClick={() => onGenerateAllVoiceovers({ voice, model, style })}
              className="w-full"
            >
              {batchProgress.isRunning ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  Generating {batchProgress.currentIndex}/{batchProgress.total} ·{' '}
                  {batchProgress.currentTitle}
                </>
              ) : (
                <>
                  <Mic className="h-3.5 w-3.5" aria-hidden="true" />
                  Generate All Voiceovers ({scriptedCount} clips)
                </>
              )}
            </Button>
          </div>

          <div className="flex-1 space-y-2.5 overflow-y-auto px-3.5 py-3">
            {activeSegments.map((seg, idx) => {
              const clipDuration = seg.endTime - seg.startTime;
              const script = seg.voiceoverScript ?? '';
              const estimate = estimateSpeechDuration(script, clipDuration);
              const vo = voiceovers[seg.id];
              const actualOverflow = Boolean(
                vo && vo.duration > clipDuration + 0.15,
              );
              const isOverflow = estimate.status === 'overflow' || actualOverflow;
              const isFitting = fittingSegmentId === seg.id;
              const prevLine = activeSegments[idx - 1]?.voiceoverScript ?? '';
              const nextLine = activeSegments[idx + 1]?.voiceoverScript ?? '';

              return (
                <div
                  key={seg.id}
                  onClick={() => onSelectSegment(seg)}
                  className="rounded-lg border border-white/8 bg-[#0D1017] p-2.5"
                >
                  <div className="mb-1.5 flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-[#F3F5F8]">
                      {seg.title}{' '}
                      <span className="font-mono text-[11px] text-[#8E96A8]">
                        ({formatShortDuration(clipDuration)})
                      </span>
                    </span>

                    <div className="flex items-center gap-1.5">
                      {vo && !actualOverflow && (
                        <span className="inline-flex items-center gap-0.5 font-mono text-[10px] text-teal-300">
                          <Check className="h-3 w-3" aria-hidden="true" />
                          {formatShortDuration(vo.duration)}
                        </span>
                      )}
                      {isOverflow && (
                        <button
                          type="button"
                          disabled={isFitting}
                          onClick={(e) => {
                            e.stopPropagation();
                            void onFitScript(seg, {
                              style,
                              contextBefore: prevLine,
                              contextAfter: nextLine,
                            });
                          }}
                          className="inline-flex items-center gap-1 rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-medium text-amber-300 hover:bg-amber-500/25 cursor-pointer"
                        >
                          {isFitting ? (
                            <Loader2 className="h-2.5 w-2.5 animate-spin" />
                          ) : (
                            <Sparkles className="h-2.5 w-2.5" />
                          )}
                          Fit to {formatShortDuration(clipDuration)}
                        </button>
                      )}
                    </div>
                  </div>

                  <textarea
                    rows={2}
                    value={script}
                    onClick={(e) => e.stopPropagation()}
                    onChange={(e) =>
                      onUpdateSegmentMeta(seg.id, {
                        voiceoverScript: e.target.value,
                      })
                    }
                    placeholder={`Narration for ${seg.title} (~${estimate.recommendedMaxWords} words max)...`}
                    className="w-full resize-none rounded-md border border-white/8 bg-[#090B10] px-2.5 py-1.5 text-xs text-[#F3F5F8] placeholder:text-[#565E70] focus:border-teal-400 focus:outline-none"
                  />

                  {estimate.wordCount > 0 && (
                    <div className="mt-1 flex items-center justify-between text-[10px]">
                      <span
                        className={`inline-flex items-center gap-1 font-mono tabular-nums ${
                          isOverflow ? 'text-amber-300' : 'text-[#8E96A8]'
                        }`}
                      >
                        {isOverflow && (
                          <AlertTriangle
                            className="h-2.5 w-2.5"
                            aria-hidden="true"
                          />
                        )}
                        ~{estimate.estimatedSeconds.toFixed(1)}s /{' '}
                        {formatShortDuration(clipDuration)}
                      </span>
                      <span className="font-mono tabular-nums text-[#6C7589]">
                        {estimate.wordCount}w
                      </span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      <AudioExportStrip
        projectName={projectName}
        projectDuration={projectDuration}
        segments={segments}
        voiceovers={voiceovers}
        backgroundAudio={backgroundAudio}
        compact
      />
    </div>
  );
}
