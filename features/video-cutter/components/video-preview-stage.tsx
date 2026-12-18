'use client';

import { useRef, useState } from 'react';
import {
  Captions,
  ChevronLeft,
  ChevronRight,
  Images,
  Pause,
  Play,
  Repeat,
  SkipBack,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { TimelineSegment, VideoProject } from '../types/cutter.types';
import { formatShortDuration, formatTimecode } from '../utils/timecode';
import { isImageSegment } from '../utils/timeline-sequence';
import {
  computeLiveTransitionPreview,
  getTransitionMeta,
} from '../utils/transitions';

export interface VideoPreviewStageProps {
  project: VideoProject;
  videoUrl: string | null;
  videoRef: React.RefObject<HTMLVideoElement | null>;
  currentTime: number;
  isPlaying: boolean;
  isMuted: boolean;
  loopSelected: boolean;
  selectedSegment: TimelineSegment | null;
  onTogglePlay: () => void;
  onToggleMute: () => void;
  onToggleLoopSelected: () => void;
  onSeek: (time: number) => void;
  onStep: (deltaSeconds: number) => void;
}

export function VideoPreviewStage({
  project,
  videoUrl,
  videoRef,
  currentTime,
  isPlaying,
  isMuted,
  loopSelected,
  selectedSegment,
  onTogglePlay,
  onToggleMute,
  onToggleLoopSelected,
  onSeek,
  onStep,
}: VideoPreviewStageProps) {
  const scrubberRef = useRef<HTMLDivElement | null>(null);
  const [showCaptions, setShowCaptions] = useState(true);

  const hasAnyScript = project.segments.some((s) =>
    Boolean(s.voiceoverScript?.trim()),
  );
  const playingSegment =
    project.segments.find(
      (seg) => currentTime >= seg.startTime - 0.03 && currentTime <= seg.endTime + 0.03,
    ) ?? selectedSegment;
  const activeImageSlide =
    playingSegment && isImageSegment(playingSegment) ? playingSegment : null;
  const activeCaption = playingSegment?.voiceoverScript?.trim() || '';
  const liveTransition = computeLiveTransitionPreview(project.segments, currentTime);
  const progressPct =
    project.duration > 0
      ? Math.min(100, Math.max(0, (currentTime / project.duration) * 100))
      : 0;

  // Compute live preview style for non-none transitions so users see transitions before exporting
  const transitionMediaStyle: React.CSSProperties = (() => {
    if (!liveTransition || liveTransition.type === 'none') return {};
    const p = liveTransition.progress;
    const isSecondHalf = p >= 0.5;
    const halfP = isSecondHalf ? (p - 0.5) * 2 : p * 2;
    if (liveTransition.type === 'crossfade') {
      return { opacity: isSecondHalf ? 0.25 + halfP * 0.75 : 1 - halfP * 0.75 };
    }
    if (liveTransition.type === 'slide-left') {
      const pct = isSecondHalf ? (1 - halfP) * 18 : -halfP * 18;
      return { transform: `translateX(${pct}%)` };
    }
    if (liveTransition.type === 'slide-up') {
      const pct = isSecondHalf ? (1 - halfP) * 18 : -halfP * 18;
      return { transform: `translateY(${pct}%)` };
    }
    if (liveTransition.type === 'wipe-left' && isSecondHalf) {
      return { clipPath: `inset(0 0 0 ${(1 - halfP) * 100}%)` };
    }
    if (liveTransition.type === 'zoom-in') {
      const scale = isSecondHalf ? 0.94 + halfP * 0.06 : 1 + halfP * 0.08;
      return { transform: `scale(${scale})`, opacity: isSecondHalf ? 0.35 + halfP * 0.65 : 1 - halfP * 0.5 };
    }
    return {};
  })();

  const blackDipOpacity =
    liveTransition?.type === 'fade-black'
      ? Math.max(0, 1 - Math.abs(liveTransition.progress - 0.5) * 2)
      : 0;

  const seekFromClientX = (clientX: number) => {
    const rect = scrubberRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0 || project.duration <= 0) return;
    const ratio = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
    onSeek(ratio * project.duration);
  };

  const handleScrubberPointerDown = (event: React.PointerEvent) => {
    event.preventDefault();
    seekFromClientX(event.clientX);
    const onMove = (moveEvent: PointerEvent) => seekFromClientX(moveEvent.clientX);
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  return (
    <div className="flex flex-col overflow-hidden rounded-xl border border-white/8 bg-[#12151C]">
      {/* Clean Full-Focus Media Viewport */}
      <div className="relative flex aspect-video max-h-[410px] w-full items-center justify-center overflow-hidden bg-[#07090C]">
        {videoUrl && (
          <video
            ref={videoRef}
            src={videoUrl}
            muted={isMuted}
            playsInline
            preload="auto"
            onClick={onTogglePlay}
            style={activeImageSlide ? undefined : transitionMediaStyle}
            className={
              activeImageSlide
                ? 'hidden'
                : 'h-full w-full cursor-pointer object-contain'
            }
          />
        )}

        {activeImageSlide?.imageDataUrl ? (
          <img
            src={activeImageSlide.imageDataUrl}
            alt={activeImageSlide.title}
            onClick={onTogglePlay}
            draggable={false}
            style={transitionMediaStyle}
            className="h-full w-full cursor-pointer object-contain select-none"
          />
        ) : !videoUrl ? (
          <div className="flex flex-col items-center gap-2 text-sm text-[#7E879A]">
            <Images className="h-6 w-6 opacity-60" aria-hidden="true" />
            <span>Loading media preview...</span>
          </div>
        ) : null}

        {blackDipOpacity > 0.01 && (
          <div
            style={{ opacity: blackDipOpacity }}
            className="pointer-events-none absolute inset-0 bg-black"
          />
        )}

        {liveTransition && liveTransition.type !== 'none' && (
          <div className="pointer-events-none absolute top-3 right-3 rounded-md border border-violet-400/40 bg-black/75 px-2 py-0.5 font-mono text-[10px] text-violet-200">
            {getTransitionMeta(liveTransition.type).label}
          </div>
        )}

        {/* Live Voiceover Subtitle Preview Overlay */}
        {showCaptions && activeCaption && (
          <div className="pointer-events-none absolute right-4 bottom-3 left-4 flex justify-center">
            <p className="max-w-xl rounded-md bg-black/75 px-3 py-1.5 text-center text-xs font-medium leading-snug text-[#F3F5F8] backdrop-blur-xs">
              {activeCaption}
            </p>
          </div>
        )}
      </div>

      {/* Interactive Thin Scrubber Bar */}
      <div
        ref={scrubberRef}
        role="slider"
        aria-label="Video playback position"
        aria-valuemin={0}
        aria-valuemax={Math.round(project.duration * 10) / 10}
        aria-valuenow={Math.round(currentTime * 10) / 10}
        tabIndex={0}
        onPointerDown={handleScrubberPointerDown}
        className="group relative flex h-3.5 w-full cursor-pointer items-center bg-[#0E1117] px-0 select-none touch-none"
      >
        <div className="h-1 w-full bg-white/10 transition-all group-hover:h-1.5">
          <div
            style={{ width: `${progressPct}%` }}
            className="h-full bg-amber-400"
          />
        </div>
        <span
          style={{ left: `${progressPct}%` }}
          className="pointer-events-none absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border border-[#0B0D11] bg-[#F3F5F8] shadow-sm transition-transform group-hover:scale-115"
        />
      </div>

      {/* Balanced 3-Zone NLE Transport Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/8 bg-[#10131A] px-3.5 py-2">
        {/* Left: Current Timecode + Active Shot Summary */}
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="font-mono text-xs tabular-nums text-[#F3F5F8] whitespace-nowrap">
            <span>{formatTimecode(currentTime)}</span>
            <span className="mx-1 text-[#5A6275]">/</span>
            <span className="text-[#8E96A8]">
              {formatTimecode(project.duration)}
            </span>
          </div>

          {selectedSegment && (
            <div className="hidden items-center gap-1.5 text-[11px] text-[#8E96A8] xl:flex">
              <span aria-hidden="true" className="text-white/20">
                |
              </span>
              <span className="max-w-[110px] truncate font-medium text-[#D5DBE8]">
                {selectedSegment.title}
              </span>
              <span className="font-mono tabular-nums text-amber-400">
                {formatShortDuration(
                  selectedSegment.endTime - selectedSegment.startTime,
                )}
              </span>
            </div>
          )}
        </div>

        {/* Center: Playback Controls */}
        <div className="flex items-center gap-1">
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8"
            title="Jump to start of selected shot"
            aria-label="Jump to start of selected shot"
            onClick={() => onSeek(selectedSegment ? selectedSegment.startTime : 0)}
          >
            <SkipBack className="h-3.5 w-3.5" aria-hidden="true" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8"
            title="Step back 0.1s (Left Arrow)"
            aria-label="Step back 0.1 seconds"
            onClick={() => onStep(-0.1)}
          >
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          </Button>
          <Button
            variant="primary"
            size="icon"
            className="h-8.5 w-8.5"
            title="Play or pause (Space)"
            aria-label={isPlaying ? 'Pause video' : 'Play video'}
            onClick={onTogglePlay}
          >
            {isPlaying ? (
              <Pause className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Play className="h-4 w-4 translate-x-[1px]" aria-hidden="true" />
            )}
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8"
            title="Step forward 0.1s (Right Arrow)"
            aria-label="Step forward 0.1 seconds"
            onClick={() => onStep(0.1)}
          >
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </Button>
        </div>

        {/* Right: Captions Preview, Loop Clip & Monitor Speakers */}
        <div className="flex items-center gap-1.5">
          {hasAnyScript && (
            <Button
              variant={showCaptions ? 'secondary' : 'ghost'}
              size="icon"
              className={`h-8 w-8 ${
                showCaptions
                  ? 'border-teal-500/40 bg-teal-500/15 text-teal-200'
                  : 'text-[#8E96A8]'
              }`}
              title={
                showCaptions
                  ? 'Hide voiceover caption preview'
                  : 'Show voiceover caption preview'
              }
              aria-label="Toggle voiceover caption preview"
              onClick={() => setShowCaptions((prev) => !prev)}
            >
              <Captions className="h-3.5 w-3.5" aria-hidden="true" />
            </Button>
          )}

          <Button
            variant={loopSelected ? 'secondary' : 'ghost'}
            size="sm"
            onClick={onToggleLoopSelected}
            className={`h-8 px-2.5 text-xs whitespace-nowrap ${
              loopSelected
                ? 'border-amber-500/40 bg-amber-500/15 text-amber-300 hover:bg-amber-500/20'
                : 'text-[#C5CCDB]'
            }`}
          >
            <Repeat className="h-3.5 w-3.5" aria-hidden="true" />
            Loop Clip
          </Button>

          <Button
            variant={isMuted ? 'secondary' : 'ghost'}
            size="sm"
            title={
              isMuted
                ? 'Unmute preview speakers (monitoring only, does not mute exported clips)'
                : 'Mute preview speakers (monitoring only, does not mute exported clips)'
            }
            aria-label={isMuted ? 'Unmute preview speakers' : 'Mute preview speakers'}
            onClick={onToggleMute}
            className={`h-8 px-2.5 text-xs whitespace-nowrap ${
              isMuted
                ? 'border-amber-500/40 bg-amber-500/15 text-amber-300'
                : 'text-[#C5CCDB]'
            }`}
          >
            {isMuted ? (
              <VolumeX className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span className="hidden sm:inline">
              {isMuted ? 'Off' : 'Speakers'}
            </span>
          </Button>
        </div>
      </div>
    </div>
  );
}
