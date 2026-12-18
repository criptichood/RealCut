'use client';

import { useRef } from 'react';
import { Music, Trash2, Upload, Volume2, VolumeX } from 'lucide-react';
import type { BackgroundAudioTrack } from '../types/cutter.types';

export interface BackgroundAudioBarProps {
  backgroundAudio: BackgroundAudioTrack | null;
  onOpenMusicStudio?: () => void;
  onUpload: (file: File) => Promise<void>;
  onUpdate: (
    patch: Partial<Pick<BackgroundAudioTrack, 'volume' | 'muted'>>,
  ) => Promise<void>;
  onRemove: () => Promise<void>;
}

export function BackgroundAudioBar({
  backgroundAudio,
  onOpenMusicStudio,
  onUpload,
  onUpdate,
  onRemove,
}: BackgroundAudioBarProps) {
  const bgFileInputRef = useRef<HTMLInputElement | null>(null);

  const sourceTag =
    backgroundAudio?.source === 'ai-lyria'
      ? backgroundAudio.model === 'lyria-4'
        ? 'Lyria 4'
        : 'Lyria 3'
      : backgroundAudio?.source === 'builtin-bed'
        ? 'Free Bed'
        : null;

  return (
    <div className="border-t border-white/8 bg-[#0E1117] px-3.5 py-2.5">
      <input
        ref={bgFileInputRef}
        type="file"
        accept="audio/*"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) void onUpload(file);
          e.target.value = '';
        }}
      />

      {backgroundAudio ? (
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={onOpenMusicStudio}
              className="flex min-w-0 items-center gap-1.5 text-left text-xs font-medium text-indigo-200 hover:text-indigo-100 cursor-pointer"
            >
              <Music className="h-3.5 w-3.5 shrink-0 text-indigo-400" />
              <span className="truncate">{backgroundAudio.fileName}</span>
              {sourceTag && (
                <span className="shrink-0 rounded bg-indigo-500/20 px-1 py-0.5 font-mono text-[9px] text-indigo-300">
                  {sourceTag}
                </span>
              )}
            </button>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() =>
                  void onUpdate({
                    muted: !backgroundAudio.muted,
                  })
                }
                aria-label="Toggle background audio mute"
                className="rounded p-1 text-[#8E96A8] hover:bg-white/10 hover:text-[#F3F5F8] cursor-pointer"
              >
                {backgroundAudio.muted ? (
                  <VolumeX className="h-3.5 w-3.5 text-amber-300" />
                ) : (
                  <Volume2 className="h-3.5 w-3.5" />
                )}
              </button>
              <button
                type="button"
                onClick={() => void onRemove()}
                aria-label="Remove background audio"
                className="rounded p-1 text-[#8E96A8] hover:bg-red-500/15 hover:text-red-300 cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-[10px] text-[#8E96A8]">Music vol</span>
            <input
              type="range"
              aria-label="Background music volume"
              min={0}
              max={1}
              step={0.05}
              value={backgroundAudio.volume}
              onChange={(e) =>
                void onUpdate({
                  volume: Number(e.target.value),
                  muted: false,
                })
              }
              className="h-1 flex-1 cursor-pointer accent-indigo-400"
            />
            <span className="w-8 text-right font-mono text-[10px] tabular-nums text-[#A8B0C2]">
              {Math.round(backgroundAudio.volume * 100)}%
            </span>
          </div>
        </div>
      ) : (
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onOpenMusicStudio}
            className="flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-indigo-400/30 bg-indigo-500/10 py-1.5 text-xs font-medium text-indigo-200 transition-colors hover:bg-indigo-500/20 cursor-pointer"
          >
            <Music className="h-3.5 w-3.5" aria-hidden="true" />
            AI Beat &amp; Free Music
          </button>
          <button
            type="button"
            onClick={() => bgFileInputRef.current?.click()}
            aria-label="Upload background audio file"
            title="Upload MP3 / WAV"
            className="flex items-center justify-center rounded-lg border border-dashed border-white/15 px-2.5 py-1.5 text-xs text-[#8E96A8] transition-colors hover:border-indigo-400/50 hover:text-indigo-200 cursor-pointer"
          >
            <Upload className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      )}
    </div>
  );
}
