'use client';

import {
  AlertCircle,
  Mic,
  Music,
  Sparkles,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { BatchVoiceoverProgress } from '../hooks/use-project-audio';
import type { MusicEnergy } from '../services/music-service';
import type { RoyaltyFreeBedPreset } from '../services/royalty-free-beds';
import type {
  AiErrorFeedback,
  PlannedNarrationSummary,
} from '../services/segment-frames';
import type {
  BackgroundAudioTrack,
  MusicGeneratorModel,
  SavedMusicTrack,
  ScriptPlannerModel,
  TimelineSegment,
  VideoNarrationGoal,
  VoiceoverAsset,
  VoiceoverModel,
  VoiceoverVoice,
} from '../types/cutter.types';
import { VOICEOVER_STYLE_PRESETS } from '../utils/speech-timing';
import { BackgroundAudioBar } from './background-audio-bar';
import { FullNarrationTab } from './full-narration-tab';
import { MusicStudioTab } from './music-studio-tab';
import { VoiceoverClipEditor } from './voiceover-clip-editor';

export type VoiceoverPanelMode = 'full' | 'clip' | 'music';

export interface VoiceoverPanelProps {
  projectName: string;
  projectDuration: number;
  videoSizeBytes: number;
  mode: VoiceoverPanelMode;
  onChangeMode: (mode: VoiceoverPanelMode) => void;
  segments: TimelineSegment[];
  selectedSegment: TimelineSegment | null;
  projectMutedOriginal: boolean;
  voiceovers: Record<string, VoiceoverAsset>;
  backgroundAudio: BackgroundAudioTrack | null;
  musicLibrary: SavedMusicTrack[];
  musicStatus: string | null;
  musicSteps: string[];
  applyingBedId: string | null;
  generatingSegmentId: string | null;
  fittingSegmentId: string | null;
  planningStatus: string | null;
  planningSteps: string[];
  batchProgress: BatchVoiceoverProgress;
  audioError: string | null;
  audioErrorDetail: AiErrorFeedback | null;
  onClearAudioError: () => void;
  onSelectSegment: (segment: TimelineSegment) => void;
  onToggleSegmentMute: (segmentId: string) => void;
  onToggleProjectMute: () => void;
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
  onGenerateVoiceover: (
    segment: TimelineSegment,
    options: {
      script: string;
      voice: VoiceoverVoice;
      model: VoiceoverModel;
      style: string;
      clipPosition?: 'solo' | 'opening' | 'middle' | 'closing';
    },
  ) => Promise<VoiceoverAsset | null>;
  onGenerateAllVoiceovers: (options: {
    voice: VoiceoverVoice;
    model: VoiceoverModel;
    style: string;
  }) => Promise<void>;
  onSaveCustomVoiceover: (
    segment: TimelineSegment,
    params: {
      blob: Blob;
      source: 'recorded' | 'uploaded';
      label: string;
    },
  ) => Promise<VoiceoverAsset | null>;
  onRemoveVoiceover: (segmentId: string) => Promise<void>;
  onUploadBackgroundAudio: (file: File) => Promise<void>;
  onApplySavedMusicTrack: (track: SavedMusicTrack) => Promise<void>;
  onApplyRoyaltyFreeBed: (preset: RoyaltyFreeBedPreset) => Promise<void>;
  onGenerateAiMusic: (options: {
    prompt: string;
    model: MusicGeneratorModel;
    energy: MusicEnergy;
    targetDurationSeconds?: number;
    isRefinement?: boolean;
  }) => Promise<boolean>;
  onOpenBackgroundAudioLibrary: () => void;
  onUpdateBackgroundAudio: (
    patch: Partial<Pick<BackgroundAudioTrack, 'volume' | 'muted'>>,
  ) => Promise<void>;
  onRemoveBackgroundAudio: () => Promise<void>;
}

export function VoiceoverPanel({
  projectName,
  projectDuration,
  videoSizeBytes,
  mode,
  onChangeMode,
  segments,
  selectedSegment,
  projectMutedOriginal,
  voiceovers,
  backgroundAudio,
  musicLibrary,
  musicStatus,
  musicSteps,
  applyingBedId,
  generatingSegmentId,
  fittingSegmentId,
  planningStatus,
  planningSteps,
  batchProgress,
  audioError,
  audioErrorDetail,
  onClearAudioError,
  onSelectSegment,
  onToggleSegmentMute,
  onToggleProjectMute,
  onUpdateSegmentMeta,
  onFitScript,
  onPlanVideoNarration,
  onGenerateVoiceover,
  onGenerateAllVoiceovers,
  onSaveCustomVoiceover,
  onRemoveVoiceover,
  onUploadBackgroundAudio,
  onApplySavedMusicTrack,
  onApplyRoyaltyFreeBed,
  onGenerateAiMusic,
  onOpenBackgroundAudioLibrary,
  onUpdateBackgroundAudio,
  onRemoveBackgroundAudio,
}: VoiceoverPanelProps) {
  const segment = selectedSegment ?? segments[0] ?? null;
  const activeVoiceover = segment ? voiceovers[segment.id] ?? null : null;
  const voicedCount = segments.filter((s) => Boolean(voiceovers[s.id])).length;

  const voice: VoiceoverVoice = segment?.voiceoverVoice ?? 'Kore';
  const model: VoiceoverModel =
    segment?.voiceoverModel ?? 'gemini-3.8-flash-lite-tts';
  const style = segment?.voiceoverStyle ?? VOICEOVER_STYLE_PRESETS[0];

  const segmentIdx = segment
    ? segments.findIndex((s) => s.id === segment.id)
    : -1;
  const prevLine =
    segmentIdx > 0 ? segments[segmentIdx - 1]?.voiceoverScript ?? '' : '';
  const nextLine =
    segmentIdx >= 0 && segmentIdx < segments.length - 1
      ? segments[segmentIdx + 1]?.voiceoverScript ?? ''
      : '';

  return (
    <aside className="flex h-full min-h-0 flex-col overflow-hidden rounded-xl border border-white/8 bg-[#12151C]">
      {/* Studio Inspector Tab Header */}
      <div className="grid grid-cols-3 border-b border-white/8 bg-[#0E1117]">
        <button
          type="button"
          onClick={() => onChangeMode('full')}
          className={`flex items-center justify-center gap-1 border-b-2 px-2 py-2.5 text-[11px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
            mode === 'full'
              ? 'border-teal-400 bg-[#12151C] text-[#F3F5F8]'
              : 'border-transparent text-[#8E96A8] hover:text-[#D5DBE8]'
          }`}
        >
          <Sparkles className="h-3.5 w-3.5 text-teal-300" aria-hidden="true" />
          <span>Director</span>
          {voicedCount > 0 && (
            <span className="font-mono text-[10px] font-normal tabular-nums text-teal-300">
              {voicedCount}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => onChangeMode('clip')}
          className={`flex items-center justify-center gap-1 border-b-2 px-2 py-2.5 text-[11px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
            mode === 'clip'
              ? 'border-amber-400 bg-[#12151C] text-[#F3F5F8]'
              : 'border-transparent text-[#8E96A8] hover:text-[#D5DBE8]'
          }`}
        >
          <Mic className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span className="truncate">
            {segment ? segment.title : 'Clip'}
          </span>
        </button>

        <button
          type="button"
          onClick={() => onChangeMode('music')}
          className={`flex items-center justify-center gap-1 border-b-2 px-2 py-2.5 text-[11px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
            mode === 'music'
              ? 'border-indigo-400 bg-[#12151C] text-[#F3F5F8]'
              : 'border-transparent text-[#8E96A8] hover:text-[#D5DBE8]'
          }`}
        >
          <Music className="h-3.5 w-3.5 text-indigo-300" aria-hidden="true" />
          <span>Music</span>
          {backgroundAudio && (
            <span
              className="h-1.5 w-1.5 rounded-full bg-indigo-400"
              aria-hidden="true"
            />
          )}
        </button>
      </div>

      {/* Original Video Audio Switch + Error Banner */}
      <div className="space-y-2 border-b border-white/8 px-3.5 py-2.5">
        <button
          type="button"
          role="switch"
          aria-checked={!projectMutedOriginal}
          onClick={onToggleProjectMute}
          className="flex w-full items-center justify-between gap-2 rounded-lg border border-white/8 bg-[#151922] px-2.5 py-2 text-xs font-medium text-[#D5DBE8] transition-colors hover:border-white/18 cursor-pointer"
        >
          <span className="flex items-center gap-2">
            {projectMutedOriginal ? (
              <VolumeX
                className="h-3.5 w-3.5 text-amber-300"
                aria-hidden="true"
              />
            ) : (
              <Volume2
                className="h-3.5 w-3.5 text-teal-300"
                aria-hidden="true"
              />
            )}
            <span>Original Video Audio</span>
          </span>

          <span className="flex items-center gap-2">
            <span
              className={`font-mono text-[10px] ${
                projectMutedOriginal ? 'text-amber-300' : 'text-[#8E96A8]'
              }`}
            >
              {projectMutedOriginal ? 'Muted' : 'On'}
            </span>
            <span
              aria-hidden="true"
              className={`flex h-4.5 w-8 items-center rounded-full p-0.5 transition-colors ${
                projectMutedOriginal ? 'bg-white/12' : 'bg-teal-500/80'
              }`}
            >
              <span
                className={`h-3.5 w-3.5 rounded-full bg-[#F3F5F8] transition-transform ${
                  projectMutedOriginal ? 'translate-x-0' : 'translate-x-3.5'
                }`}
              />
            </span>
          </span>
        </button>

        {(audioErrorDetail || audioError) && (
          <div className="rounded-lg border border-red-500/35 bg-red-500/10 p-2.5 text-xs text-red-100 space-y-1.5">
            <div className="flex items-start justify-between gap-2">
              <span className="flex items-start gap-1.5 font-semibold text-red-200">
                <AlertCircle
                  className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-400"
                  aria-hidden="true"
                />
                <span>{audioErrorDetail?.title || 'AI Request Failed'}</span>
              </span>
              <button
                type="button"
                onClick={onClearAudioError}
                aria-label="Dismiss voiceover error"
                className="rounded p-0.5 text-red-300 hover:bg-red-500/20 cursor-pointer"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>

            {audioErrorDetail && (
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono text-[10px] text-red-200/80">
                <span>Stage: {audioErrorDetail.stage}</span>
                {audioErrorDetail.httpStatus && (
                  <span>HTTP {audioErrorDetail.httpStatus}</span>
                )}
                {audioErrorDetail.model && (
                  <span>Model: {audioErrorDetail.model}</span>
                )}
              </div>
            )}

            <p className="text-[11px] leading-snug text-red-100/95 break-words">
              {audioErrorDetail?.message || audioError}
            </p>

            {audioErrorDetail?.suggestion && (
              <p className="border-t border-red-400/20 pt-1.5 text-[11px] leading-snug text-amber-200/95">
                Next step: {audioErrorDetail.suggestion}
              </p>
            )}
          </div>
        )}
      </div>

      {/* Main Inspector Body */}
      {mode === 'full' ? (
        <FullNarrationTab
          projectName={projectName}
          projectDuration={projectDuration}
          videoSizeBytes={videoSizeBytes}
          segments={segments}
          voiceovers={voiceovers}
          backgroundAudio={backgroundAudio}
          defaultVoice={voice}
          defaultModel={model}
          defaultStyle={style}
          fittingSegmentId={fittingSegmentId}
          generatingSegmentId={generatingSegmentId}
          planningStatus={planningStatus}
          planningSteps={planningSteps}
          batchProgress={batchProgress}
          onSelectSegment={onSelectSegment}
          onUpdateSegmentMeta={onUpdateSegmentMeta}
          onFitScript={onFitScript}
          onPlanVideoNarration={onPlanVideoNarration}
          onGenerateAllVoiceovers={onGenerateAllVoiceovers}
        />
      ) : mode === 'music' ? (
        <MusicStudioTab
          projectName={projectName}
          projectDuration={projectDuration}
          segments={segments}
          backgroundAudio={backgroundAudio}
          musicLibrary={musicLibrary}
          musicStatus={musicStatus}
          musicSteps={musicSteps}
          applyingBedId={applyingBedId}
          onGenerateAiMusic={onGenerateAiMusic}
          onApplySavedMusicTrack={onApplySavedMusicTrack}
          onApplyRoyaltyFreeBed={onApplyRoyaltyFreeBed}
          onUploadBackgroundAudio={onUploadBackgroundAudio}
          onOpenBackgroundAudioLibrary={onOpenBackgroundAudioLibrary}
        />
      ) : segment ? (
        <div className="flex-1 overflow-y-auto px-3.5 py-3">
          <VoiceoverClipEditor
            segment={segment}
            prevLine={prevLine}
            nextLine={nextLine}
            activeVoiceover={activeVoiceover}
            projectMutedOriginal={projectMutedOriginal}
            isGenerating={generatingSegmentId === segment.id}
            isFitting={fittingSegmentId === segment.id}
            isBatchBusy={batchProgress.isRunning}
            onToggleSegmentMute={onToggleSegmentMute}
            onUpdateSegmentMeta={onUpdateSegmentMeta}
            onFitScript={onFitScript}
            onGenerateVoiceover={onGenerateVoiceover}
            onSaveCustomVoiceover={onSaveCustomVoiceover}
            onRemoveVoiceover={onRemoveVoiceover}
          />
        </div>
      ) : null}

      {/* Pinned Background Audio Track Control */}
      <BackgroundAudioBar
        backgroundAudio={backgroundAudio}
        onOpenMusicStudio={() => onChangeMode('music')}
        onUpload={onUploadBackgroundAudio}
        onUpdate={onUpdateBackgroundAudio}
        onRemove={onRemoveBackgroundAudio}
      />
    </aside>
  );
}
