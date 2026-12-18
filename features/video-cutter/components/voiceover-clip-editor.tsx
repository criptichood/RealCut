'use client';

import { useRef, useState } from 'react';
import {
  AlertTriangle,
  Loader2,
  Mic,
  Radio,
  Sparkles,
  Upload,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import type {
  TimelineSegment,
  VoiceoverAsset,
  VoiceoverModel,
  VoiceoverSource,
  VoiceoverVoice,
} from '../types/cutter.types';
import {
  estimateSpeechDuration,
  GEMINI_TTS_MODELS,
  GEMINI_TTS_VOICES,
  VOICEOVER_STYLE_PRESETS,
} from '../utils/speech-timing';
import { formatShortDuration } from '../utils/timecode';
import { VoiceoverPreviewCard } from './voiceover-preview-card';
import { VoiceoverRecorder } from './voiceover-recorder';

export interface VoiceoverClipEditorProps {
  segment: TimelineSegment;
  prevLine?: string;
  nextLine?: string;
  activeVoiceover: VoiceoverAsset | null;
  projectMutedOriginal: boolean;
  isGenerating: boolean;
  isFitting: boolean;
  isBatchBusy: boolean;
  onToggleSegmentMute: (segmentId: string) => void;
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
  onGenerateVoiceover: (
    segment: TimelineSegment,
    options: {
      script: string;
      voice: VoiceoverVoice;
      model: VoiceoverModel;
      style: string;
    },
  ) => Promise<VoiceoverAsset | null>;
  onSaveCustomVoiceover: (
    segment: TimelineSegment,
    params: {
      blob: Blob;
      source: 'recorded' | 'uploaded';
      label: string;
    },
  ) => Promise<VoiceoverAsset | null>;
  onRemoveVoiceover: (segmentId: string) => Promise<void>;
}

export function VoiceoverClipEditor({
  segment,
  prevLine = '',
  nextLine = '',
  activeVoiceover,
  projectMutedOriginal,
  isGenerating,
  isFitting,
  isBatchBusy,
  onToggleSegmentMute,
  onUpdateSegmentMeta,
  onFitScript,
  onGenerateVoiceover,
  onSaveCustomVoiceover,
  onRemoveVoiceover,
}: VoiceoverClipEditorProps) {
  const [sourceTab, setSourceTab] = useState<VoiceoverSource>(
    activeVoiceover?.source ?? 'ai',
  );
  const uploadInputRef = useRef<HTMLInputElement | null>(null);

  const script = segment.voiceoverScript ?? '';
  const voice: VoiceoverVoice = segment.voiceoverVoice ?? 'Kore';
  const model: VoiceoverModel =
    segment.voiceoverModel ?? 'gemini-3.8-flash-lite-tts';
  const style = segment.voiceoverStyle ?? VOICEOVER_STYLE_PRESETS[0];

  const clipDuration = Math.max(0.5, segment.endTime - segment.startTime);
  const estimate = estimateSpeechDuration(script, clipDuration);
  const actualOverflow = Boolean(
    activeVoiceover && activeVoiceover.duration > clipDuration + 0.15,
  );
  const needsRephrase = estimate.status === 'overflow' || actualOverflow;
  const selectedModelInfo =
    GEMINI_TTS_MODELS.find((m) => m.id === model) ?? GEMINI_TTS_MODELS[0];

  const isClipMuted = projectMutedOriginal || Boolean(segment.muteOriginalAudio);

  return (
    <div className="space-y-3.5">
      {/* Clip Header + Clip Original Audio Control */}
      <div className="flex items-center justify-between gap-2 rounded-lg border border-white/8 bg-[#151922] px-3 py-2">
        <div className="min-w-0">
          <p className="truncate text-xs font-semibold text-[#F3F5F8]">
            {segment.title}
          </p>
          <p className="font-mono text-[11px] tabular-nums text-[#8E96A8]">
            {formatShortDuration(clipDuration)} · ~{estimate.recommendedMaxWords}{' '}
            words ideal
          </p>
        </div>

        <button
          type="button"
          disabled={projectMutedOriginal}
          onClick={() => onToggleSegmentMute(segment.id)}
          title={
            projectMutedOriginal
              ? 'Original video audio is muted globally for all clips'
              : isClipMuted
                ? 'Unmute original video audio on this clip'
                : 'Mute original video audio on this clip'
          }
          className={`inline-flex shrink-0 items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-[11px] font-medium transition-colors cursor-pointer disabled:opacity-60 ${
            isClipMuted
              ? 'border-amber-500/45 bg-amber-500/18 text-amber-200 hover:bg-amber-500/25'
              : 'border-white/12 bg-[#1D2230] text-[#D5DBE8] hover:border-white/25 hover:text-white'
          }`}
        >
          {isClipMuted ? (
            <>
              <VolumeX className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
              {projectMutedOriginal ? 'All Muted' : 'Clip Muted'}
            </>
          ) : (
            <>
              <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
              Mute Clip
            </>
          )}
        </button>
      </div>

      {/* 3-Mode Source Switcher: AI Voice | Record Mic | Upload Audio */}
      <div className="grid grid-cols-3 gap-1 rounded-lg border border-white/8 bg-[#0B0D11] p-1">
        <button
          type="button"
          onClick={() => setSourceTab('ai')}
          className={`flex items-center justify-center gap-1 rounded-md py-1.5 text-[11px] font-medium transition-colors cursor-pointer ${
            sourceTab === 'ai'
              ? 'bg-teal-500/20 text-teal-200 ring-1 ring-inset ring-teal-400/40'
              : 'text-[#8E96A8] hover:bg-white/[0.04] hover:text-[#E6EBF5]'
          }`}
        >
          <Sparkles className="h-3 w-3" aria-hidden="true" />
          AI Voice
        </button>
        <button
          type="button"
          onClick={() => setSourceTab('recorded')}
          className={`flex items-center justify-center gap-1 rounded-md py-1.5 text-[11px] font-medium transition-colors cursor-pointer ${
            sourceTab === 'recorded'
              ? 'bg-red-500/20 text-red-200 ring-1 ring-inset ring-red-400/40'
              : 'text-[#8E96A8] hover:bg-white/[0.04] hover:text-[#E6EBF5]'
          }`}
        >
          <Radio className="h-3 w-3" aria-hidden="true" />
          Record Mic
        </button>
        <button
          type="button"
          onClick={() => setSourceTab('uploaded')}
          className={`flex items-center justify-center gap-1 rounded-md py-1.5 text-[11px] font-medium transition-colors cursor-pointer ${
            sourceTab === 'uploaded'
              ? 'bg-indigo-500/20 text-indigo-200 ring-1 ring-inset ring-indigo-400/40'
              : 'text-[#8E96A8] hover:bg-white/[0.04] hover:text-[#E6EBF5]'
          }`}
        >
          <Upload className="h-3 w-3" aria-hidden="true" />
          Upload
        </button>
      </div>

      {sourceTab === 'recorded' && (
        <VoiceoverRecorder
          key={segment.id}
          clipTitle={segment.title}
          clipDuration={clipDuration}
          onSaveRecording={async (blob) => {
            await onSaveCustomVoiceover(segment, {
              blob,
              source: 'recorded',
              label: 'Mic Recording',
            });
          }}
        />
      )}

      {sourceTab === 'uploaded' && (
        <div className="rounded-xl border border-dashed border-white/15 bg-[#151922] p-4 text-center">
          <input
            ref={uploadInputRef}
            type="file"
            accept="audio/*"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) {
                void onSaveCustomVoiceover(segment, {
                  blob: file,
                  source: 'uploaded',
                  label: file.name,
                });
              }
              e.target.value = '';
            }}
          />
          <p className="text-xs font-medium text-[#E6EBF5]">
            Attach voiceover audio to {segment.title}
          </p>
          <p className="mt-1 text-[11px] text-[#8E96A8]">
            MP3, WAV, M4A, or OGG stored locally in IndexedDB
          </p>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => uploadInputRef.current?.click()}
            className="mt-3"
          >
            <Upload className="h-3.5 w-3.5" aria-hidden="true" />
            Choose Audio File
          </Button>
        </div>
      )}

      {sourceTab === 'ai' && (
        <div className="space-y-3">
          {/* AI Model Selection with Clear Model Names */}
          <div>
            <label
              htmlFor={`vo-model-${segment.id}`}
              className="mb-1 block text-[11px] font-medium text-[#A8B0C2]"
            >
              AI Voice Model
            </label>
            <select
              id={`vo-model-${segment.id}`}
              value={model}
              onChange={(e) =>
                onUpdateSegmentMeta(segment.id, {
                  voiceoverModel: e.target.value as VoiceoverModel,
                })
              }
              className="h-9 w-full rounded-lg border border-white/12 bg-[#151922] px-2.5 text-xs font-medium text-[#F3F5F8] focus:border-teal-400 focus:outline-none"
            >
              {GEMINI_TTS_MODELS.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name} ({item.badge})
                </option>
              ))}
            </select>
            <p className="mt-1 text-[11px] text-[#7E879A]">
              {selectedModelInfo.description}
            </p>
          </div>

          {/* Full-width Voice Selector (no truncated names) */}
          <div>
            <label
              htmlFor={`vo-voice-${segment.id}`}
              className="mb-1 block text-[11px] font-medium text-[#A8B0C2]"
            >
              Voice Persona
            </label>
            <select
              id={`vo-voice-${segment.id}`}
              value={voice}
              onChange={(e) =>
                onUpdateSegmentMeta(segment.id, {
                  voiceoverVoice: e.target.value as VoiceoverVoice,
                })
              }
              className="h-9 w-full rounded-lg border border-white/12 bg-[#151922] px-2.5 text-xs text-[#F3F5F8] focus:border-teal-400 focus:outline-none"
            >
              {GEMINI_TTS_VOICES.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.label} ({v.character})
                </option>
              ))}
            </select>
          </div>

          {/* Delivery Style */}
          <div>
            <label
              htmlFor={`vo-style-${segment.id}`}
              className="mb-1 block text-[11px] font-medium text-[#A8B0C2]"
            >
              Delivery Style
            </label>
            <input
              id={`vo-style-${segment.id}`}
              type="text"
              value={style}
              onChange={(e) =>
                onUpdateSegmentMeta(segment.id, {
                  voiceoverStyle: e.target.value,
                })
              }
              placeholder="e.g. Warm, confident narrator"
              className="h-9 w-full rounded-lg border border-white/12 bg-[#151922] px-2.5 text-xs text-[#F3F5F8] placeholder:text-[#5F687B] focus:border-teal-400 focus:outline-none"
            />
          </div>

          {/* Script + Live Timing Fit */}
          <div>
            <div className="mb-1 flex items-center justify-between">
              <label
                htmlFor={`vo-script-${segment.id}`}
                className="text-[11px] font-medium text-[#A8B0C2]"
              >
                Script
              </label>
              {estimate.wordCount > 0 && (
                <span
                  className={`font-mono text-[11px] tabular-nums ${
                    estimate.status === 'overflow'
                      ? 'text-amber-300'
                      : estimate.status === 'tight'
                        ? 'text-amber-200'
                        : 'text-emerald-400'
                  }`}
                >
                  ~{estimate.estimatedSeconds.toFixed(1)}s /{' '}
                  {formatShortDuration(clipDuration)}
                </span>
              )}
            </div>

            <textarea
              id={`vo-script-${segment.id}`}
              rows={3}
              value={script}
              onChange={(e) =>
                onUpdateSegmentMeta(segment.id, {
                  voiceoverScript: e.target.value,
                })
              }
              placeholder={`Write narration for ${segment.title}…`}
              className="w-full resize-none rounded-lg border border-white/12 bg-[#0B0D11] px-3 py-2 text-xs leading-relaxed text-[#F3F5F8] placeholder:text-[#565E70] focus:border-teal-400 focus:outline-none"
            />

            {needsRephrase && (
              <div className="mt-2 rounded-lg border border-amber-500/40 bg-amber-500/12 p-2.5">
                <div className="flex items-start gap-2 text-xs text-amber-200">
                  <AlertTriangle
                    className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400"
                    aria-hidden="true"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">
                      {actualOverflow && activeVoiceover
                        ? `Audio is ${formatShortDuration(activeVoiceover.duration)} for a ${formatShortDuration(clipDuration)} clip.`
                        : `Script (~${estimate.estimatedSeconds.toFixed(1)}s) runs longer than ${formatShortDuration(clipDuration)}.`}
                    </p>
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={isFitting}
                      onClick={() =>
                        void onFitScript(segment, {
                          style,
                          contextBefore: prevLine,
                          contextAfter: nextLine,
                        })
                      }
                      className="mt-2 h-7 border-amber-400/45 bg-amber-500/20 px-2.5 text-[11px] text-amber-100 hover:bg-amber-500/30"
                    >
                      {isFitting ? (
                        <>
                          <Loader2 className="h-3 w-3 animate-spin" />
                          Shortening…
                        </>
                      ) : (
                        <>
                          <Sparkles className="h-3 w-3" />
                          Fit Script to {formatShortDuration(clipDuration)}
                        </>
                      )}
                    </Button>
                  </div>
                </div>
              </div>
            )}
          </div>

          <Button
            variant="primary"
            size="sm"
            disabled={isGenerating || !script.trim() || isBatchBusy}
            onClick={() =>
              void onGenerateVoiceover(segment, {
                script,
                voice,
                model,
                style,
              })
            }
            className="w-full"
          >
            {isGenerating ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                Generating with {selectedModelInfo.name}…
              </>
            ) : (
              <>
                <Mic className="h-3.5 w-3.5" aria-hidden="true" />
                {activeVoiceover?.source === 'ai'
                  ? 'Regenerate AI Voiceover'
                  : 'Generate AI Voiceover'}
              </>
            )}
          </Button>
        </div>
      )}

      {/* Saved Voiceover Preview Card */}
      {activeVoiceover && (
        <VoiceoverPreviewCard
          key={activeVoiceover.createdAt}
          asset={activeVoiceover}
          clipDuration={clipDuration}
          onRemove={() => void onRemoveVoiceover(segment.id)}
        />
      )}
    </div>
  );
}
