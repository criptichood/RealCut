'use client';

import { useEffect } from 'react';
import { AlertCircle, Mic, X } from 'lucide-react';
import type {
  TimelineSegment,
  VoiceoverAsset,
  VoiceoverModel,
  VoiceoverVoice,
} from '../types/cutter.types';
import { formatTimecode } from '../utils/timecode';
import { VoiceoverClipEditor } from './voiceover-clip-editor';

export interface ClipVoiceoverModalProps {
  isOpen: boolean;
  segment: TimelineSegment | null;
  prevLine?: string;
  nextLine?: string;
  activeVoiceover: VoiceoverAsset | null;
  projectMutedOriginal: boolean;
  isGenerating: boolean;
  isFitting: boolean;
  isBatchBusy: boolean;
  audioError: string | null;
  onClearAudioError: () => void;
  onClose: () => void;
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

export function ClipVoiceoverModal({
  isOpen,
  segment,
  prevLine,
  nextLine,
  activeVoiceover,
  projectMutedOriginal,
  isGenerating,
  isFitting,
  isBatchBusy,
  audioError,
  onClearAudioError,
  onClose,
  onToggleSegmentMute,
  onUpdateSegmentMeta,
  onFitScript,
  onGenerateVoiceover,
  onSaveCustomVoiceover,
  onRemoveVoiceover,
}: ClipVoiceoverModalProps) {
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen || !segment) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Voiceover for ${segment.title}`}
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[88vh] w-full max-w-md flex-col overflow-hidden rounded-2xl border border-white/12 bg-[#12151C] shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-white/8 bg-[#0E1117] px-4 py-3">
          <div className="flex items-center gap-2">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-teal-500/18 text-teal-300">
              <Mic className="h-4 w-4" aria-hidden="true" />
            </span>
            <div>
              <h2 className="font-display text-sm font-semibold text-[#F3F5F8]">
                Clip Voiceover · {segment.title}
              </h2>
              <p className="font-mono text-[11px] tabular-nums text-[#8E96A8]">
                {formatTimecode(segment.startTime)} →{' '}
                {formatTimecode(segment.endTime)}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close voiceover modal"
            className="rounded-lg border border-white/10 bg-[#181D27] p-1.5 text-[#A8B0C2] hover:border-white/20 hover:text-white cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="flex-1 space-y-3 overflow-y-auto p-4">
          {audioError && (
            <div className="flex items-start justify-between gap-2 rounded-lg border border-red-500/30 bg-red-500/10 px-2.5 py-2 text-xs text-red-200">
              <span className="flex items-start gap-1.5">
                <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-400" />
                <span>{audioError}</span>
              </span>
              <button
                type="button"
                onClick={onClearAudioError}
                aria-label="Dismiss error"
                className="rounded p-0.5 text-red-300 hover:bg-red-500/20 cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          <VoiceoverClipEditor
            segment={segment}
            prevLine={prevLine}
            nextLine={nextLine}
            activeVoiceover={activeVoiceover}
            projectMutedOriginal={projectMutedOriginal}
            isGenerating={isGenerating}
            isFitting={isFitting}
            isBatchBusy={isBatchBusy}
            onToggleSegmentMute={onToggleSegmentMute}
            onUpdateSegmentMeta={onUpdateSegmentMeta}
            onFitScript={onFitScript}
            onGenerateVoiceover={onGenerateVoiceover}
            onSaveCustomVoiceover={onSaveCustomVoiceover}
            onRemoveVoiceover={onRemoveVoiceover}
          />
        </div>
      </div>
    </div>
  );
}
