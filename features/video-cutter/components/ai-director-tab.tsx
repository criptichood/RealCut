'use client';

import { useState } from 'react';
import {
  Check,
  Eye,
  Loader2,
  Mic,
  Music2,
  ScanText,
  Sparkles,
  Volume2,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { BatchVoiceoverProgress } from '../hooks/use-project-audio';
import {
  MAX_FULL_VIDEO_UPLOAD_BYTES,
  type PlannedNarrationSummary,
} from '../services/segment-frames';
import type {
  ScriptPlannerModel,
  TimelineSegment,
  VideoNarrationGoal,
  VoiceoverAsset,
} from '../types/cutter.types';
import { estimateSpeechDuration } from '../utils/speech-timing';
import { formatShortDuration } from '../utils/timecode';

const GOAL_OPTIONS: Array<{ id: VideoNarrationGoal; label: string }> = [
  { id: 'commercial', label: 'Commercial' },
  { id: 'explainer', label: 'Explainer' },
  { id: 'social', label: 'Social Reel' },
  { id: 'documentary', label: 'Story' },
];

const PLANNER_MODELS: Array<{ id: ScriptPlannerModel; label: string }> = [
  { id: 'gemini-3.5-flash-lite', label: 'Gemini 3.5 Flash Lite (Fast)' },
  { id: 'gemini-4-hydrogen', label: 'Gemini 4 Hydrogen (Deep)' },
];

export interface AiDirectorTabProps {
  videoSizeBytes: number;
  segments: TimelineSegment[];
  voiceovers: Record<string, VoiceoverAsset>;
  planningStatus: string | null;
  planningSteps: string[];
  batchProgress: BatchVoiceoverProgress;
  isVoiceBusy: boolean;
  onSelectSegment: (segment: TimelineSegment) => void;
  onUpdateSegmentMeta: (
    segmentId: string,
    patch: Partial<TimelineSegment>,
  ) => void;
  onPlanVideoNarration: (options: {
    brief: string;
    goal: VideoNarrationGoal;
    model: ScriptPlannerModel;
    includeFrames: boolean;
    forceMultiFrame?: boolean;
  }) => Promise<PlannedNarrationSummary | null>;
  onStyleRecommended: (style: string) => void;
  onGenerateAll: () => void;
}

export function AiDirectorTab({
  videoSizeBytes,
  segments,
  voiceovers,
  planningStatus,
  planningSteps,
  batchProgress,
  isVoiceBusy,
  onSelectSegment,
  onUpdateSegmentMeta,
  onPlanVideoNarration,
  onStyleRecommended,
  onGenerateAll,
}: AiDirectorTabProps) {
  const [goal, setGoal] = useState<VideoNarrationGoal>('commercial');
  const [plannerModel, setPlannerModel] = useState<ScriptPlannerModel>(
    'gemini-3.5-flash-lite',
  );
  const [brief, setBrief] = useState('');
  const [includeFrames, setIncludeFrames] = useState(true);
  const [lastSummary, setLastSummary] =
    useState<PlannedNarrationSummary | null>(null);

  const activeSegments = segments.filter((s) => s.enabled);
  const scriptedCount = activeSegments.filter((s) =>
    Boolean(s.voiceoverScript?.trim()),
  ).length;
  const voicedCount = activeSegments.filter((s) =>
    Boolean(voiceovers[s.id]),
  ).length;
  const isPlanning = planningStatus !== null;
  const supportsFullVideo =
    videoSizeBytes > 0 && videoSizeBytes <= MAX_FULL_VIDEO_UPLOAD_BYTES;
  const batchPct =
    batchProgress.total > 0
      ? Math.round((batchProgress.currentIndex / batchProgress.total) * 100)
      : 0;

  const handleDraftScript = async () => {
    const summary = await onPlanVideoNarration({
      brief,
      goal,
      model: plannerModel,
      includeFrames,
    });
    if (summary) {
      setLastSummary(summary);
      if (summary.recommendedStyle) {
        onStyleRecommended(summary.recommendedStyle);
      }
    }
  };

  return (
    <div className="flex flex-1 flex-col overflow-y-auto px-3.5 py-3 space-y-3">
      {/* Goal Selector */}
      <div className="space-y-1.5">
        <span className="block text-[11px] font-medium text-[#A8B0C2]">
          Video Format
        </span>
        <div className="grid grid-cols-4 gap-1 rounded-lg border border-white/10 bg-[#0B0D11] p-1">
          {GOAL_OPTIONS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setGoal(item.id)}
              className={`rounded-md py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                goal === item.id
                  ? 'bg-teal-500/20 text-teal-200'
                  : 'text-[#8E96A8] hover:text-[#D5DBE8]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {/* Script Planner Model */}
      <div>
        <label
          htmlFor="ai-director-model"
          className="mb-1 block text-[11px] font-medium text-[#A8B0C2]"
        >
          Script AI Model
        </label>
        <select
          id="ai-director-model"
          value={plannerModel}
          onChange={(e) =>
            setPlannerModel(e.target.value as ScriptPlannerModel)
          }
          className="h-8.5 w-full rounded-lg border border-white/12 bg-[#151922] px-2.5 text-xs font-medium text-[#F3F5F8] focus:border-teal-400 focus:outline-none"
        >
          {PLANNER_MODELS.map((m) => (
            <option key={m.id} value={m.id}>
              {m.label}
            </option>
          ))}
        </select>
      </div>

      {/* Creative Brief (optional when visual analysis is enabled) */}
      <div>
        <div className="mb-1 flex items-center justify-between">
          <label
            htmlFor="ai-director-brief"
            className="text-[11px] font-medium text-[#A8B0C2]"
          >
            Creative Brief
          </label>
          <span className="text-[10px] text-[#6E778B]">Optional</span>
        </div>
        <textarea
          id="ai-director-brief"
          rows={3}
          value={brief}
          onChange={(e) => setBrief(e.target.value)}
          placeholder="Leave blank to let Gemini infer from the video & on-screen text, or describe your brand, audience, and CTA."
          className="w-full resize-none rounded-lg border border-white/12 bg-[#0B0D11] p-2.5 text-xs text-[#F3F5F8] placeholder:text-[#5F687B] focus:border-teal-400 focus:outline-none"
        />
      </div>

      {/* Visual + On-Screen Text Inspection Toggle */}
      <label className="flex items-center justify-between gap-2 rounded-lg border border-white/10 bg-[#151922] px-2.5 py-2 text-xs text-[#D5DBE8] cursor-pointer">
        <span className="flex min-w-0 items-center gap-2">
          <Eye className="h-3.5 w-3.5 shrink-0 text-teal-300" aria-hidden="true" />
          <span className="truncate">Watch video & read on-screen text</span>
        </span>
        <span className="flex shrink-0 items-center gap-2">
          <span className="font-mono text-[10px] text-[#9EA7B8]">
            {supportsFullVideo ? 'Full video' : 'Multi-frame'}
          </span>
          <input
            type="checkbox"
            checked={includeFrames}
            onChange={(e) => setIncludeFrames(e.target.checked)}
            className="h-3.5 w-3.5 accent-teal-400 cursor-pointer"
          />
        </span>
      </label>

      {/* Step 1: Script Drafting Only */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-[10px] text-[#8E96A8]">
          <span className="font-semibold text-[#C5CCDB]">Step 1 · Draft Script</span>
          <span>Text only (review before audio)</span>
        </div>
        <Button
          variant="secondary"
          size="sm"
          disabled={isPlanning || isVoiceBusy || activeSegments.length === 0}
          onClick={() => void handleDraftScript()}
          className="w-full border-teal-500/40 bg-teal-500/15 text-teal-100 hover:bg-teal-500/25"
        >
          {isPlanning ? (
            <>
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              <span className="truncate">{planningStatus}</span>
            </>
          ) : (
            <>
              <Sparkles className="h-3.5 w-3.5 text-teal-300" aria-hidden="true" />
              {scriptedCount > 0
                ? `Regenerate Script (${activeSegments.length} shots)`
                : `Analyze Video & Draft Script (${activeSegments.length})`}
            </>
          )}
        </Button>

        {/* Live Step-by-Step Script Progress Feedback */}
        {isPlanning && planningSteps.length > 0 && (
          <div className="rounded-lg border border-teal-500/25 bg-[#0D1119] px-2.5 py-2 space-y-1">
            {planningSteps.map((step, idx) => (
              <div
                key={`${idx}-${step}`}
                className="flex items-start gap-1.5 text-[11px] leading-snug text-[#C5CCDB]"
              >
                {idx === planningSteps.length - 1 ? (
                  <Loader2
                    className="mt-0.5 h-3 w-3 shrink-0 animate-spin text-teal-300"
                    aria-hidden="true"
                  />
                ) : (
                  <Check
                    className="mt-0.5 h-3 w-3 shrink-0 text-emerald-400"
                    aria-hidden="true"
                  />
                )}
                <span>{step}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* AI Video Understanding Summary */}
      {!isPlanning && lastSummary && (
        <div className="rounded-lg border border-teal-500/25 bg-teal-500/8 px-2.5 py-2 text-[11px] space-y-1">
          <div className="flex items-center justify-between gap-2 text-[10px] text-teal-200/85">
            <span className="font-medium">
              {lastSummary.analysisMode === 'full-video'
                ? 'Full-Video Analysis'
                : lastSummary.analysisMode === 'multi-frame'
                  ? 'Multi-Frame Analysis'
                  : 'Brief Analysis'}
              {lastSummary.elapsedMs
                ? ` · ${(lastSummary.elapsedMs / 1000).toFixed(1)}s`
                : ''}
            </span>
            <span className="font-mono text-[#9EA7B8]">
              {lastSummary.modelUsed === 'gemini-4-hydrogen'
                ? 'Gemini 4 Hydrogen'
                : 'Gemini 3.5 Lite'}
            </span>
          </div>
          {lastSummary.inferredContext && (
            <p className="text-[#D5DBE8] leading-snug">
              {lastSummary.inferredContext}
            </p>
          )}
          {lastSummary.fallbackNotice && (
            <p className="text-[10px] text-amber-200/90 leading-snug">
              {lastSummary.fallbackNotice}
            </p>
          )}
        </div>
      )}

      {/* Step 2: Manual Audio Generation Trigger (only after script exists) */}
      {scriptedCount > 0 && (
        <div className="space-y-1.5 border-t border-white/8 pt-2.5">
          <div className="flex items-center justify-between text-[10px] text-[#8E96A8]">
            <span className="font-semibold text-[#C5CCDB]">
              Step 2 · Generate Voiceover Audio
            </span>
            <span className="font-mono tabular-nums">
              {voicedCount}/{scriptedCount} generated
            </span>
          </div>
          <Button
            variant="primary"
            size="sm"
            disabled={isPlanning || isVoiceBusy}
            onClick={onGenerateAll}
            className="w-full"
          >
            {batchProgress.isRunning ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                Generating Audio {batchProgress.currentIndex}/{batchProgress.total} ·{' '}
                {batchProgress.currentTitle}
              </>
            ) : (
              <>
                <Mic className="h-3.5 w-3.5" aria-hidden="true" />
                {voicedCount > 0
                  ? `Regenerate All Audio (${scriptedCount} shots)`
                  : `Generate Voiceover Audio (${scriptedCount} shots)`}
              </>
            )}
          </Button>

          {batchProgress.isRunning && (
            <div className="rounded-lg border border-amber-500/25 bg-[#0D1119] px-2.5 py-2 space-y-1.5">
              <div className="flex items-center justify-between text-[10px] text-[#C5CCDB]">
                <span>Synthesizing voice tracks (3 in parallel)...</span>
                <span className="font-mono tabular-nums text-amber-300">
                  {batchPct}%
                </span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                <div
                  style={{ width: `${Math.max(8, batchPct)}%` }}
                  className="h-full bg-amber-400 transition-all"
                />
              </div>
            </div>
          )}
        </div>
      )}

      {/* Drafted Script Preview, OCR, Vocal Tone & Quick Edit */}
      {scriptedCount > 0 && (
        <div className="space-y-2 border-t border-white/8 pt-2.5">
          <div className="flex items-center justify-between text-[11px] text-[#8E96A8]">
            <span>Review & Edit Shot Scripts</span>
            <span className="font-mono tabular-nums">
              {scriptedCount}/{activeSegments.length} ready
            </span>
          </div>

          {activeSegments.map((seg) => {
            const clipDuration = seg.endTime - seg.startTime;
            const script = seg.voiceoverScript ?? '';
            const tone = seg.voiceoverStyle ?? '';
            const estimate = estimateSpeechDuration(script, clipDuration);
            const vo = voiceovers[seg.id];

            return (
              <div
                key={seg.id}
                onClick={() => onSelectSegment(seg)}
                className="rounded-lg border border-white/10 bg-[#0D1017] p-2.5 space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-xs font-medium text-[#F3F5F8]">
                    {seg.title}{' '}
                    <span className="font-mono text-[10px] text-[#8E96A8]">
                      ({formatShortDuration(clipDuration)})
                    </span>
                  </span>
                  {vo && (
                    <span className="inline-flex items-center gap-0.5 font-mono text-[10px] text-teal-300">
                      <Check className="h-3 w-3" aria-hidden="true" />
                      {formatShortDuration(vo.duration)}
                    </span>
                  )}
                </div>

                {seg.sceneSummary && (
                  <p className="text-[10px] text-[#8E96A8] leading-snug">
                    Visual: {seg.sceneSummary}
                  </p>
                )}

                {seg.onScreenText && (
                  <div className="flex items-start gap-1 rounded bg-white/[0.04] px-1.5 py-1 text-[10px] text-[#B8C1D4]">
                    <ScanText
                      className="mt-0.5 h-2.5 w-2.5 shrink-0 text-teal-300"
                      aria-hidden="true"
                    />
                    <span className="line-clamp-2">{seg.onScreenText}</span>
                  </div>
                )}

                <div
                  className="flex items-center gap-1.5"
                  onClick={(e) => e.stopPropagation()}
                >
                  <Volume2
                    className="h-3 w-3 shrink-0 text-teal-300/80"
                    aria-hidden="true"
                  />
                  <input
                    type="text"
                    value={tone}
                    onChange={(e) =>
                      onUpdateSegmentMeta(seg.id, {
                        voiceoverStyle: e.target.value,
                      })
                    }
                    placeholder="Vocal tone for TTS..."
                    aria-label={`Vocal tone for ${seg.title}`}
                    className="h-6.5 w-full rounded border border-white/8 bg-[#090B10] px-2 text-[11px] text-teal-200 placeholder:text-[#5F687B] focus:border-teal-400 focus:outline-none"
                  />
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
                  className="w-full resize-none rounded-md border border-white/8 bg-[#090B10] px-2 py-1.5 text-xs text-[#F3F5F8] focus:border-teal-400 focus:outline-none"
                />

                <div className="flex items-center justify-between gap-2 text-[10px]">
                  {seg.soundCue ? (
                    <span className="inline-flex min-w-0 items-center gap-1 truncate text-[#8E96A8]">
                      <Music2 className="h-2.5 w-2.5 shrink-0 text-amber-300" />
                      <span className="truncate">{seg.soundCue}</span>
                    </span>
                  ) : (
                    <span />
                  )}
                  <span
                    className={`shrink-0 font-mono tabular-nums ${
                      estimate.status === 'overflow'
                        ? 'text-amber-300'
                        : 'text-[#8E96A8]'
                    }`}
                  >
                    ~{estimate.estimatedSeconds.toFixed(1)}s /{' '}
                    {formatShortDuration(clipDuration)}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
