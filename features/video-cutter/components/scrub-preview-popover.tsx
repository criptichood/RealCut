'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { formatTimecode } from '../utils/timecode';

export interface ScrubPreviewPopoverProps {
  videoUrl: string | null;
  filmstripFrames: string[];
  duration: number;
  previewTime: number | null;
  anchorPercent: number;
  label: string;
  isSnapped?: boolean;
}

const PREVIEW_WIDTH = 192;
const PREVIEW_HEIGHT = 108;

/**
 * Lightweight VLC/YouTube-style floating mini preview popover.
 * Uses a single-in-flight seek queue on a tiny offscreen decoder so dragging
 * renders smooth visual feedback without choking the main video player.
 */
export function ScrubPreviewPopover({
  videoUrl,
  filmstripFrames,
  duration,
  previewTime,
  anchorPercent,
  label,
  isSnapped = false,
}: ScrubPreviewPopoverProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const decoderRef = useRef<HTMLVideoElement | null>(null);
  const seekingRef = useRef(false);
  const latestTargetRef = useRef<number | null>(null);
  const [hasDecodedFrame, setHasDecodedFrame] = useState(false);

  // Create and manage lightweight offscreen video decoder once per videoUrl
  useEffect(() => {
    if (!videoUrl) return;
    const video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;
    video.preload = 'auto';
    video.src = videoUrl;
    decoderRef.current = video;

    const flushNextSeek = () => {
      const target = latestTargetRef.current;
      if (target === null || !decoderRef.current) {
        seekingRef.current = false;
        return;
      }
      latestTargetRef.current = null;
      seekingRef.current = true;
      try {
        decoderRef.current.currentTime = target;
      } catch {
        seekingRef.current = false;
      }
    };

    const handleSeeked = () => {
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d');
      if (canvas && ctx && video.readyState >= 2) {
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        setHasDecodedFrame(true);
      }
      flushNextSeek();
    };

    video.addEventListener('seeked', handleSeeked);

    return () => {
      video.removeEventListener('seeked', handleSeeked);
      video.pause();
      video.removeAttribute('src');
      video.load();
      decoderRef.current = null;
      seekingRef.current = false;
      latestTargetRef.current = null;
      setHasDecodedFrame(false);
    };
  }, [videoUrl]);

  // Queue latest scrub timestamp into the single-in-flight decoder
  useEffect(() => {
    if (previewTime === null) return;
    const video = decoderRef.current;
    if (!video || duration <= 0) return;

    const safeTime = Math.min(Math.max(0, previewTime), Math.max(0, duration - 0.04));

    if (video.readyState < 1) {
      latestTargetRef.current = safeTime;
      return;
    }

    if (seekingRef.current) {
      latestTargetRef.current = safeTime;
      return;
    }

    if (Math.abs(video.currentTime - safeTime) < 0.04) {
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d');
      if (canvas && ctx && video.readyState >= 2) {
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        setHasDecodedFrame(true);
      }
      return;
    }

    seekingRef.current = true;
    try {
      video.currentTime = safeTime;
    } catch {
      seekingRef.current = false;
    }
  }, [duration, previewTime]);

  const fallbackThumb = useMemo(() => {
    if (previewTime === null || filmstripFrames.length === 0 || duration <= 0) {
      return null;
    }
    const idx = Math.min(
      filmstripFrames.length - 1,
      Math.max(0, Math.floor((previewTime / duration) * filmstripFrames.length)),
    );
    return filmstripFrames[idx] ?? null;
  }, [duration, filmstripFrames, previewTime]);

  if (previewTime === null) return null;

  // Keep popover neatly inside timeline edges
  const clampedLeft = Math.min(90, Math.max(10, anchorPercent));

  return (
    <div
      style={{ left: `${clampedLeft}%` }}
      className="pointer-events-none absolute -top-[146px] z-40 w-[196px] -translate-x-1/2 overflow-hidden rounded-lg border border-white/15 bg-[#0E1117] shadow-2xl"
    >
      <div className="relative aspect-video w-full bg-[#07090C]">
        {fallbackThumb && (
          <img
            src={fallbackThumb}
            alt=""
            className={`absolute inset-0 h-full w-full object-cover ${
              hasDecodedFrame ? 'opacity-0' : 'opacity-100'
            }`}
          />
        )}
        <canvas
          ref={canvasRef}
          width={PREVIEW_WIDTH}
          height={PREVIEW_HEIGHT}
          className={`relative h-full w-full object-cover ${
            hasDecodedFrame ? 'opacity-100' : 'opacity-0'
          }`}
        />
      </div>

      <div className="flex items-center justify-between gap-2 border-t border-white/8 bg-[#12151C] px-2.5 py-1.5">
        <span
          className={`truncate text-[11px] font-medium ${
            isSnapped ? 'text-emerald-400' : 'text-[#D5DBE8]'
          }`}
        >
          {label}
        </span>
        <span className="shrink-0 font-mono text-[11px] font-semibold tabular-nums text-amber-400">
          {formatTimecode(previewTime)}
        </span>
      </div>
    </div>
  );
}
