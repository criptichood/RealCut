'use client';

import { useRef, useState } from 'react';
import { AlertTriangle, Pause, Play, Trash2 } from 'lucide-react';
import { useBlobUrl } from '../hooks/use-blob-url';
import type { VoiceoverAsset } from '../types/cutter.types';
import { GEMINI_TTS_MODELS } from '../utils/speech-timing';
import { formatShortDuration } from '../utils/timecode';

export interface VoiceoverPreviewCardProps {
  asset: VoiceoverAsset;
  clipDuration?: number;
  onRemove: () => void;
}

export function VoiceoverPreviewCard({
  asset,
  clipDuration,
  onRemove,
}: VoiceoverPreviewCardProps) {
  const [isPlaying, setIsPlaying] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const previewUrl = useBlobUrl(asset.blob);

  const togglePreview = () => {
    const audio = audioRef.current;
    if (!audio) return;
    if (audio.paused) {
      audio.currentTime = 0;
      audio.play().catch(() => undefined);
    } else {
      audio.pause();
    }
  };

  const isOverflow = Boolean(
    clipDuration && asset.duration > clipDuration + 0.15,
  );
  const modelName =
    GEMINI_TTS_MODELS.find((m) => m.id === asset.model)?.name ?? asset.model;

  const titleText =
    asset.source === 'recorded'
      ? `Mic Recording · ${formatShortDuration(asset.duration)}`
      : asset.source === 'uploaded'
        ? `${asset.label || 'Uploaded Audio'} · ${formatShortDuration(asset.duration)}`
        : `${asset.voice} · ${formatShortDuration(asset.duration)}`;

  const subtitleText =
    asset.source === 'recorded'
      ? 'Recorded in browser · Saved locally'
      : asset.source === 'uploaded'
        ? 'Uploaded clip audio · Saved locally'
        : modelName;

  return (
    <div
      className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-2 ${
        isOverflow
          ? 'border-amber-500/45 bg-amber-500/12'
          : 'border-teal-500/35 bg-teal-500/12'
      }`}
    >
      {previewUrl && (
        <audio
          ref={audioRef}
          src={previewUrl}
          onPlay={() => setIsPlaying(true)}
          onPause={() => setIsPlaying(false)}
          onEnded={() => setIsPlaying(false)}
        />
      )}
      <div className="flex min-w-0 items-center gap-2.5">
        <button
          type="button"
          onClick={togglePreview}
          aria-label={isPlaying ? 'Pause voiceover' : 'Play voiceover'}
          className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-[#0B0D11] cursor-pointer ${
            isOverflow
              ? 'bg-amber-400 hover:bg-amber-300'
              : 'bg-teal-400 hover:bg-teal-300'
          }`}
        >
          {isPlaying ? (
            <Pause className="h-3.5 w-3.5" aria-hidden="true" />
          ) : (
            <Play className="h-3.5 w-3.5 translate-x-[1px]" aria-hidden="true" />
          )}
        </button>
        <div className="min-w-0">
          <p className="flex items-center gap-1 truncate text-xs font-medium text-[#F3F5F8]">
            {isOverflow && (
              <AlertTriangle className="h-3 w-3 shrink-0 text-amber-300" />
            )}
            <span className="truncate">{titleText}</span>
          </p>
          <p className="truncate text-[10px] text-[#A8B0C2]">{subtitleText}</p>
        </div>
      </div>

      <button
        type="button"
        title="Remove clip voiceover"
        aria-label="Remove clip voiceover"
        onClick={onRemove}
        className="rounded-md border border-white/10 bg-[#141821] p-1.5 text-[#C5CCDB] hover:border-red-400/50 hover:bg-red-500/20 hover:text-red-300 cursor-pointer"
      >
        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
      </button>
    </div>
  );
}
