'use client';

import { Check, FolderOpen, Loader2, Play, Square } from 'lucide-react';
import {
  ROYALTY_FREE_BEDS,
  type RoyaltyFreeBedPreset,
} from '../services/royalty-free-beds';
import type {
  BackgroundAudioTrack,
  SavedMusicTrack,
} from '../types/cutter.types';
import { formatTimecode } from '../utils/timecode';

export function SavedMusicLibrarySection(props: {
  tracks: SavedMusicTrack[];
  backgroundAudio: BackgroundAudioTrack | null;
  previewingId: string | null;
  disabled: boolean;
  onTogglePreview: (track: SavedMusicTrack) => void;
  onApplyTrack: (track: SavedMusicTrack) => void;
  onOpenFolder: () => void;
}) {
  const {
    tracks,
    backgroundAudio,
    previewingId,
    disabled,
    onTogglePreview,
    onApplyTrack,
    onOpenFolder,
  } = props;

  return (
    <div className="rounded-lg border border-white/8 bg-[#151922] p-3 space-y-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-[#F3F5F8]">
          Saved Background Audio ({tracks.length})
        </span>
        <button
          type="button"
          onClick={onOpenFolder}
          className="inline-flex items-center gap-1 rounded border border-white/10 bg-[#0E1117] px-1.5 py-0.5 text-[10px] font-medium text-indigo-300 hover:border-indigo-400/40 hover:text-indigo-200 cursor-pointer"
        >
          <FolderOpen className="h-2.5 w-2.5" aria-hidden="true" />
          Open Folder
        </button>
      </div>

      {tracks.length === 0 ? (
        <p className="text-[11px] leading-snug text-[#8E96A8]">
          Generated Lyria beats and uploaded tracks save here locally so you can
          reuse them across any project.
        </p>
      ) : (
        <div className="space-y-1.5">
          {tracks.slice(0, 5).map((track) => {
            const isPreviewing = previewingId === `lib:${track.id}`;
            const isCurrent = backgroundAudio?.libraryTrackId === track.id;
            return (
              <div
                key={track.id}
                className={`flex items-center justify-between gap-2 rounded-md border px-2.5 py-2 ${
                  isCurrent
                    ? 'border-indigo-400/45 bg-indigo-500/12'
                    : 'border-white/8 bg-[#0E1117]'
                }`}
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-medium text-[#F3F5F8]">
                    {track.title}
                  </p>
                  <p className="font-mono text-[10px] text-[#8E96A8]">
                    {track.source === 'ai-lyria'
                      ? track.model === 'lyria-4'
                        ? 'Lyria 4'
                        : 'Lyria 3'
                      : 'Uploaded'}{' '}
                    · {formatTimecode(track.duration)}
                  </p>
                </div>

                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => onTogglePreview(track)}
                    aria-label={isPreviewing ? `Stop ${track.title}` : `Preview ${track.title}`}
                    className="flex h-7 w-7 items-center justify-center rounded border border-white/10 bg-[#151922] text-[#D5DBE8] hover:border-white/25 hover:text-white cursor-pointer"
                  >
                    {isPreviewing ? (
                      <Square className="h-3 w-3 text-amber-300" />
                    ) : (
                      <Play className="h-3 w-3" />
                    )}
                  </button>
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => onApplyTrack(track)}
                    className={`inline-flex h-7 items-center gap-1 rounded px-2 text-[11px] font-semibold transition-colors cursor-pointer ${
                      isCurrent
                        ? 'bg-indigo-500/25 text-indigo-200'
                        : 'bg-white/8 text-[#D5DBE8] hover:bg-indigo-500/25 hover:text-indigo-100'
                    }`}
                  >
                    {isCurrent ? (
                      <>
                        <Check className="h-3 w-3" />
                        <span>Active</span>
                      </>
                    ) : (
                      <span>Use</span>
                    )}
                  </button>
                </div>
              </div>
            );
          })}
          {tracks.length > 5 && (
            <button
              type="button"
              onClick={onOpenFolder}
              className="w-full rounded py-1 text-center text-[11px] font-medium text-indigo-300 hover:bg-white/5 cursor-pointer"
            >
              View all {tracks.length} saved tracks in Background Audio folder
            </button>
          )}
        </div>
      )}
    </div>
  );
}

export function RoyaltyFreeBedsSection(props: {
  backgroundAudio: BackgroundAudioTrack | null;
  previewingId: string | null;
  loadingPreviewId: string | null;
  applyingBedId: string | null;
  disabled: boolean;
  onTogglePreview: (preset: RoyaltyFreeBedPreset) => void;
  onApplyBed: (preset: RoyaltyFreeBedPreset) => void;
}) {
  const {
    backgroundAudio,
    previewingId,
    loadingPreviewId,
    applyingBedId,
    disabled,
    onTogglePreview,
    onApplyBed,
  } = props;

  return (
    <div className="rounded-lg border border-white/8 bg-[#151922] p-3 space-y-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-[#F3F5F8]">
          Instant Free Commercial Beds
        </span>
        <span className="font-mono text-[10px] text-emerald-300">
          Zero License
        </span>
      </div>
      <p className="text-[11px] leading-snug text-[#8E96A8]">
        Original synthesized instrumental loops generated locally with zero
        third-party samples or social-media copyright risk.
      </p>

      <div className="space-y-1.5">
        {ROYALTY_FREE_BEDS.map((preset) => {
          const isPreviewing = previewingId === `bed:${preset.id}`;
          const isLoadingPreview = loadingPreviewId === preset.id;
          const isApplying = applyingBedId === preset.id;
          const isCurrent =
            backgroundAudio?.source === 'builtin-bed' &&
            backgroundAudio.fileName.startsWith(preset.name);

          return (
            <div
              key={preset.id}
              className={`flex items-center justify-between gap-2 rounded-md border px-2.5 py-2 transition-colors ${
                isCurrent
                  ? 'border-emerald-400/45 bg-emerald-500/10'
                  : 'border-white/8 bg-[#0E1117]'
              }`}
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <span className="truncate text-xs font-medium text-[#F3F5F8]">
                    {preset.name}
                  </span>
                  <span className="font-mono text-[10px] text-[#8E96A8]">
                    {preset.bpm} BPM
                  </span>
                </div>
                <p className="truncate text-[10px] text-[#8E96A8]">
                  {preset.vibe}
                </p>
              </div>

              <div className="flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  disabled={isLoadingPreview || disabled}
                  onClick={() => onTogglePreview(preset)}
                  aria-label={
                    isPreviewing
                      ? `Stop ${preset.name} preview`
                      : `Preview ${preset.name}`
                  }
                  className="flex h-7 w-7 items-center justify-center rounded border border-white/10 bg-[#151922] text-[#D5DBE8] hover:border-white/25 hover:text-white cursor-pointer"
                >
                  {isLoadingPreview ? (
                    <Loader2 className="h-3 w-3 animate-spin" />
                  ) : isPreviewing ? (
                    <Square className="h-3 w-3 text-amber-300" />
                  ) : (
                    <Play className="h-3 w-3" />
                  )}
                </button>

                <button
                  type="button"
                  disabled={isApplying || disabled}
                  onClick={() => onApplyBed(preset)}
                  className={`inline-flex h-7 items-center gap-1 rounded px-2 text-[11px] font-semibold transition-colors cursor-pointer ${
                    isCurrent
                      ? 'bg-emerald-500/20 text-emerald-200'
                      : 'bg-white/8 text-[#D5DBE8] hover:bg-indigo-500/25 hover:text-indigo-100'
                  }`}
                >
                  {isApplying ? (
                    <Loader2 className="h-3 w-3 animate-spin" />
                  ) : isCurrent ? (
                    <>
                      <Check className="h-3 w-3" />
                      <span>Active</span>
                    </>
                  ) : (
                    <span>Use</span>
                  )}
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
