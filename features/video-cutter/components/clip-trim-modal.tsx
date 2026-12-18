'use client';

import { useEffect, useRef, useState } from 'react';
import { Download, Pause, Play, Scissors, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useBlobUrl } from '../hooks/use-blob-url';
import { downloadSingleClip } from '../services/clip-export';
import type { CutClip } from '../types/cutter.types';
import {
  formatFileSize,
  formatShortDuration,
  formatTimecode,
  MIN_SEGMENT_DURATION,
  roundTime,
} from '../utils/timecode';

export interface ClipTrimModalProps {
  clip: CutClip | null;
  folderName: string;
  onClose: () => void;
  onSaveTrim: (
    clip: CutClip,
    trimStart: number,
    trimEnd: number,
    nextTitle: string,
    onProgress?: (percent: number) => void,
  ) => Promise<void>;
}

export function ClipTrimModal({
  clip,
  folderName,
  onClose,
  onSaveTrim,
}: ClipTrimModalProps) {
  if (!clip) return null;

  return (
    <ClipTrimDialogContent
      key={clip.id}
      clip={clip}
      folderName={folderName}
      onClose={onClose}
      onSaveTrim={onSaveTrim}
    />
  );
}

interface ClipTrimDialogContentProps {
  clip: CutClip;
  folderName: string;
  onClose: () => void;
  onSaveTrim: ClipTrimModalProps['onSaveTrim'];
}

function ClipTrimDialogContent({
  clip,
  folderName,
  onClose,
  onSaveTrim,
}: ClipTrimDialogContentProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [title, setTitle] = useState(clip.title);
  const [trimStart, setTrimStart] = useState(0);
  const [trimEnd, setTrimEnd] = useState(clip.duration);
  const [currentTime, setCurrentTime] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [trimProgress, setTrimProgress] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const videoUrl = useBlobUrl(clip.videoBlob);

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !videoUrl) return;

    const handleTimeUpdate = () => {
      const t = video.currentTime;
      setCurrentTime(t);
      if (t >= trimEnd - 0.03) {
        video.currentTime = trimStart;
      }
    };
    const handlePlay = () => setIsPlaying(true);
    const handlePause = () => setIsPlaying(false);
    const handleEnded = () => {
      setIsPlaying(false);
      video.currentTime = trimStart;
      setCurrentTime(trimStart);
    };

    video.addEventListener('timeupdate', handleTimeUpdate);
    video.addEventListener('play', handlePlay);
    video.addEventListener('pause', handlePause);
    video.addEventListener('ended', handleEnded);
    return () => {
      video.removeEventListener('timeupdate', handleTimeUpdate);
      video.removeEventListener('play', handlePlay);
      video.removeEventListener('pause', handlePause);
      video.removeEventListener('ended', handleEnded);
    };
  }, [trimStart, trimEnd, videoUrl]);

  const maxDuration = Math.max(MIN_SEGMENT_DURATION, clip.duration);
  const trimmedDuration = Math.max(0, trimEnd - trimStart);
  const hasRangeChanged =
    trimStart > 0.05 ||
    trimEnd < maxDuration - 0.05 ||
    title.trim() !== clip.title;

  const togglePlayback = () => {
    const video = videoRef.current;
    if (!video || !videoUrl) return;
    if (video.paused) {
      if (video.currentTime < trimStart || video.currentTime >= trimEnd - 0.05) {
        video.currentTime = trimStart;
      }
      video.play().catch((err) => {
        setError(
          err instanceof Error ? err.message : 'Unable to play this clip.',
        );
      });
    } else {
      video.pause();
    }
  };

  const updateStart = (value: number) => {
    const clamped = roundTime(
      Math.min(Math.max(0, value), trimEnd - MIN_SEGMENT_DURATION),
    );
    setTrimStart(clamped);
    if (videoRef.current) {
      videoRef.current.currentTime = clamped;
    }
  };

  const updateEnd = (value: number) => {
    const clamped = roundTime(
      Math.max(Math.min(maxDuration, value), trimStart + MIN_SEGMENT_DURATION),
    );
    setTrimEnd(clamped);
    if (videoRef.current) {
      videoRef.current.currentTime = Math.max(trimStart, clamped - 0.2);
    }
  };

  const handleSave = async () => {
    setError(null);
    setTrimProgress(0);
    videoRef.current?.pause();
    try {
      await onSaveTrim(clip, trimStart, trimEnd, title, (pct) =>
        setTrimProgress(pct),
      );
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to save trimmed clip.',
      );
      setTrimProgress(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="clip-trim-title"
    >
      <div className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl border border-white/10 bg-[#12151C]">
        <div className="flex items-center justify-between gap-4 border-b border-white/8 px-5 py-3.5">
          <div className="min-w-0">
            <h2
              id="clip-trim-title"
              className="truncate font-display text-base font-semibold text-[#F3F5F8]"
            >
              Review &amp; Trim Clip
            </h2>
            <p className="mt-0.5 font-mono text-xs tabular-nums text-[#8E96A8]">
              {folderName} · Original {formatShortDuration(clip.duration)} ·{' '}
              {formatFileSize(clip.size)}
            </p>
          </div>
          <Button
            variant="ghost"
            size="icon"
            aria-label="Close clip reviewer"
            disabled={trimProgress !== null}
            onClick={onClose}
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </Button>
        </div>

        <div className="overflow-y-auto p-5">
          <div className="relative overflow-hidden rounded-lg bg-[#07090C]">
            {videoUrl ? (
              <video
                ref={videoRef}
                src={videoUrl}
                poster={clip.thumbnailDataUrl || undefined}
                preload="auto"
                playsInline
                onClick={togglePlayback}
                className="aspect-video max-h-[360px] w-full cursor-pointer object-contain"
              />
            ) : (
              <div className="aspect-video max-h-[360px] w-full bg-[#07090C]" />
            )}

            {!isPlaying && videoUrl && (
              <button
                type="button"
                aria-label="Play clip preview"
                onClick={togglePlayback}
                className="absolute inset-0 flex items-center justify-center bg-black/20 transition-colors hover:bg-black/35 cursor-pointer"
              >
                <span className="flex h-12 w-12 items-center justify-center rounded-full bg-amber-500 text-[#0B0D11] shadow-lg">
                  <Play className="h-5 w-5 translate-x-[1px]" aria-hidden="true" />
                </span>
              </button>
            )}
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <Button variant="primary" size="sm" onClick={togglePlayback}>
                {isPlaying ? (
                  <>
                    <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                    Pause
                  </>
                ) : (
                  <>
                    <Play className="h-3.5 w-3.5" aria-hidden="true" />
                    Preview Trim
                  </>
                )}
              </Button>
              <span className="font-mono text-xs tabular-nums text-[#D5DBE8]">
                {formatTimecode(currentTime)} / {formatTimecode(maxDuration)}
              </span>
            </div>

            <Button
              variant="secondary"
              size="sm"
              onClick={() => downloadSingleClip(clip, folderName)}
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              Download Current Clip
            </Button>
          </div>

          <div className="mt-5 grid gap-4 border-t border-white/8 pt-5 sm:grid-cols-2">
            <div>
              <div className="mb-1.5 flex items-center justify-between text-xs">
                <label htmlFor="trim-in-range" className="text-[#9AA2B5]">
                  Trim In Point
                </label>
                <span className="font-mono tabular-nums text-amber-400">
                  {formatTimecode(trimStart)}
                </span>
              </div>
              <input
                id="trim-in-range"
                type="range"
                min={0}
                max={maxDuration}
                step={0.05}
                value={trimStart}
                onChange={(e) => updateStart(Number(e.target.value))}
                className="w-full accent-amber-500"
              />
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between text-xs">
                <label htmlFor="trim-out-range" className="text-[#9AA2B5]">
                  Trim Out Point
                </label>
                <span className="font-mono tabular-nums text-amber-400">
                  {formatTimecode(trimEnd)}
                </span>
              </div>
              <input
                id="trim-out-range"
                type="range"
                min={0}
                max={maxDuration}
                step={0.05}
                value={trimEnd}
                onChange={(e) => updateEnd(Number(e.target.value))}
                className="w-full accent-amber-500"
              />
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-4">
            <div className="min-w-[200px] flex-1">
              <label
                htmlFor="clip-rename-input"
                className="block text-xs text-[#9AA2B5]"
              >
                Clip Title
              </label>
              <input
                id="clip-rename-input"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="mt-1 h-9 w-full rounded-lg border border-white/10 bg-[#0B0D11] px-3 text-sm text-[#F3F5F8] focus:border-amber-400 focus:outline-none"
              />
            </div>

            <div className="text-right">
              <p className="text-xs text-[#8E96A8]">Resulting length</p>
              <p className="mt-1 font-mono text-sm font-semibold tabular-nums text-[#F3F5F8]">
                {formatShortDuration(trimmedDuration)}
              </p>
            </div>
          </div>

          {trimProgress !== null && (
            <div className="mt-4 space-y-1.5">
              <div className="flex justify-between text-xs">
                <span className="text-[#9AA2B5]">
                  Re-cutting trimmed clip into IndexedDB…
                </span>
                <span className="font-mono tabular-nums text-amber-400">
                  {trimProgress}%
                </span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                <div
                  className="h-full bg-amber-500 transition-[width] duration-150"
                  style={{ width: `${trimProgress}%` }}
                />
              </div>
            </div>
          )}

          {error && <p className="mt-3 text-xs text-red-400">{error}</p>}
        </div>

        <div className="flex items-center justify-end gap-3 border-t border-white/8 bg-[#10131A] px-5 py-3.5">
          <Button
            variant="ghost"
            size="sm"
            disabled={trimProgress !== null}
            onClick={onClose}
          >
            Cancel
          </Button>
          <Button
            variant="primary"
            size="sm"
            disabled={trimProgress !== null || !hasRangeChanged}
            onClick={handleSave}
          >
            <Scissors className="h-3.5 w-3.5" aria-hidden="true" />
            Save Trimmed Clip
          </Button>
        </div>
      </div>
    </div>
  );
}
