'use client';

import { useState } from 'react';
import { GripHorizontal, ImagePlus, Images, VolumeX } from 'lucide-react';
import type { DeletedGap, TimelineSegment } from '../types/cutter.types';
import { formatShortDuration } from '../utils/timecode';
import { isImageSegment } from '../utils/timeline-sequence';

export interface TimelineClipTrackProps {
  duration: number;
  trackSpan: number;
  filmstripFrames: string[];
  deletedGaps: DeletedGap[];
  segments: TimelineSegment[];
  selectedSet: Set<string>;
  projectMutedOriginal: boolean;
  panToolActive: boolean;
  panCursorClass: string;
  didPanRef: React.RefObject<boolean>;
  onTrackPanPointerDown: (event: React.PointerEvent) => void;
  onClickSegment: (
    segment: TimelineSegment,
    modifiers: { ctrlOrMeta: boolean; shiftKey: boolean },
  ) => void;
  onReorderSegments: (fromIndex: number, toIndex: number) => void;
  onAddImagesAtEnd: () => void;
  onDropImageFilesAtIndex: (files: File[], insertIndex: number) => void;
  children?: React.ReactNode;
}

export function TimelineClipTrack({
  duration,
  trackSpan,
  filmstripFrames,
  deletedGaps,
  segments,
  selectedSet,
  projectMutedOriginal,
  panToolActive,
  panCursorClass,
  didPanRef,
  onTrackPanPointerDown,
  onClickSegment,
  onReorderSegments,
  onAddImagesAtEnd,
  onDropImageFilesAtIndex,
  children,
}: TimelineClipTrackProps) {
  const [dragFromIndex, setDragFromIndex] = useState<number | null>(null);
  const [dropInsertIndex, setDropInsertIndex] = useState<number | null>(null);
  const [isTailFileDrag, setIsTailFileDrag] = useState(false);

  const safeSpan = Math.max(0.5, trackSpan);
  const contentWidthPct = Math.min(100, (duration / safeSpan) * 100);
  const tailWidthPct = Math.max(0, 100 - contentWidthPct);

  const computeDropIndicatorLeftPct = (): number | null => {
    if (dropInsertIndex === null) return null;
    if (segments.length === 0) return 0;
    if (dropInsertIndex <= 0) {
      return (segments[0].startTime / safeSpan) * 100;
    }
    if (dropInsertIndex >= segments.length) {
      return (segments[segments.length - 1].endTime / safeSpan) * 100;
    }
    return (segments[dropInsertIndex].startTime / safeSpan) * 100;
  };

  const indicatorLeftPct = computeDropIndicatorLeftPct();

  const commitReorderDrop = (targetInsertIndex: number) => {
    if (dragFromIndex === null) return;
    const adjustedTarget =
      targetInsertIndex > dragFromIndex
        ? targetInsertIndex - 1
        : targetInsertIndex;
    const clampedTarget = Math.max(
      0,
      Math.min(segments.length - 1, adjustedTarget),
    );
    if (clampedTarget !== dragFromIndex) {
      onReorderSegments(dragFromIndex, clampedTarget);
    }
    setDragFromIndex(null);
    setDropInsertIndex(null);
  };

  return (
    <div
      onPointerDown={onTrackPanPointerDown}
      className="relative h-24 w-full overflow-visible rounded-b-lg border border-t-0 border-white/10 bg-[#0B0D11]"
    >
      {/* Background filmstrip scoped to active content duration */}
      <div
        style={{ width: `${contentWidthPct}%` }}
        className="pointer-events-none absolute top-0 bottom-0 left-0 flex overflow-hidden rounded-bl-lg"
      >
        {filmstripFrames.length > 0 ? (
          filmstripFrames.map((frameUrl, idx) => (
            <img
              key={idx}
              src={frameUrl}
              alt=""
              draggable={false}
              className="h-full flex-1 object-cover opacity-45"
            />
          ))
        ) : (
          <div className="h-full w-full bg-[#151923]" />
        )}
      </div>

      {/* Free Trailing Workspace Area (for stretching image slides or appending new clips) */}
      {tailWidthPct > 1 && (
        <div
          style={{ left: `${contentWidthPct}%`, width: `${tailWidthPct}%` }}
          onDragOver={(e) => {
            e.preventDefault();
            if (dragFromIndex !== null) {
              setDropInsertIndex(segments.length);
            } else if (e.dataTransfer.types.includes('Files')) {
              setIsTailFileDrag(true);
            }
          }}
          onDragLeave={() => setIsTailFileDrag(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsTailFileDrag(false);
            if (dragFromIndex !== null) {
              commitReorderDrop(segments.length);
              return;
            }
            const files = Array.from(e.dataTransfer.files ?? []).filter((f) =>
              f.type.startsWith('image/'),
            );
            if (files.length > 0) {
              onDropImageFilesAtIndex(files, segments.length);
            }
          }}
          className={`absolute top-0 bottom-0 flex items-center justify-center rounded-br-lg border-l border-dashed transition-colors ${
            isTailFileDrag
              ? 'border-amber-400 bg-amber-500/12'
              : 'border-white/15 bg-[#090B0F]'
          }`}
        >
          <button
            type="button"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              onAddImagesAtEnd();
            }}
            title="Append image slides into the free timeline space"
            className="flex items-center gap-1.5 rounded-md border border-dashed border-white/15 bg-[#121620]/80 px-2.5 py-1.5 text-[11px] text-[#8E96A8] transition-colors hover:border-amber-400/50 hover:text-amber-200 cursor-pointer"
          >
            <ImagePlus className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span className="hidden truncate md:inline">Add Image</span>
          </button>
        </div>
      )}

      {/* Deleted gaps */}
      {deletedGaps.map((gap) => {
        const leftPct = (gap.startTime / safeSpan) * 100;
        const widthPct = ((gap.endTime - gap.startTime) / safeSpan) * 100;
        return (
          <div
            key={`gap-${gap.startTime}-${gap.endTime}`}
            style={{
              left: `${leftPct}%`,
              width: `${widthPct}%`,
              backgroundImage:
                'repeating-linear-gradient(-45deg, rgba(11,13,17,0.88), rgba(11,13,17,0.88) 6px, rgba(35,41,54,0.85) 6px, rgba(35,41,54,0.85) 12px)',
            }}
            className="pointer-events-none absolute top-0 bottom-0 flex items-center justify-center border-x border-white/10"
          >
            <span className="truncate px-1 font-mono text-[9px] uppercase tracking-wider text-[#6E778A]">
              Cut
            </span>
          </div>
        );
      })}

      {/* Draggable Video & Image Segments */}
      {segments.map((segment, index) => {
        const leftPct = (segment.startTime / safeSpan) * 100;
        const widthPct = ((segment.endTime - segment.startTime) / safeSpan) * 100;
        const isSelected = selectedSet.has(segment.id);
        const segDuration = segment.endTime - segment.startTime;
        const isImg = isImageSegment(segment);
        const isAudioMuted =
          !isImg && (projectMutedOriginal || Boolean(segment.muteOriginalAudio));
        const isBeingDragged = dragFromIndex === index;

        return (
          <div
            key={segment.id}
            role="button"
            tabIndex={0}
            draggable={!panToolActive && segments.length > 1}
            style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
            onDragStart={(e) => {
              e.stopPropagation();
              setDragFromIndex(index);
              e.dataTransfer.effectAllowed = 'move';
              e.dataTransfer.setData('text/plain', String(index));
            }}
            onDragOver={(e) => {
              e.preventDefault();
              e.stopPropagation();
              const rect = e.currentTarget.getBoundingClientRect();
              const isAfterMid = e.clientX > rect.left + rect.width / 2;
              setDropInsertIndex(isAfterMid ? index + 1 : index);
            }}
            onDrop={(e) => {
              e.preventDefault();
              e.stopPropagation();
              const rect = e.currentTarget.getBoundingClientRect();
              const isAfterMid = e.clientX > rect.left + rect.width / 2;
              const targetIdx = isAfterMid ? index + 1 : index;

              if (dragFromIndex !== null) {
                commitReorderDrop(targetIdx);
                return;
              }
              const files = Array.from(e.dataTransfer.files ?? []).filter((f) =>
                f.type.startsWith('image/'),
              );
              if (files.length > 0) {
                setDropInsertIndex(null);
                onDropImageFilesAtIndex(files, targetIdx);
              }
            }}
            onDragEnd={() => {
              setDragFromIndex(null);
              setDropInsertIndex(null);
            }}
            onClick={(event) => {
              if (didPanRef.current || panToolActive) return;
              onClickSegment(segment, {
                ctrlOrMeta: event.ctrlKey || event.metaKey,
                shiftKey: event.shiftKey,
              });
            }}
            onKeyDown={(event) => {
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                onClickSegment(segment, { ctrlOrMeta: false, shiftKey: false });
              }
            }}
            title={`${segment.title} (${formatShortDuration(segDuration)})${
              segments.length > 1 ? ' · Drag to reorder clip' : ''
            }`}
            className={`group absolute top-0 bottom-0 overflow-hidden text-left transition-colors ${panCursorClass} focus-visible:z-10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${
              isBeingDragged
                ? 'opacity-40 ring-1 ring-amber-400'
                : !segment.enabled
                  ? 'bg-[#0B0D11]/80 opacity-55'
                  : isSelected
                    ? 'bg-amber-500/24 ring-1 ring-inset ring-amber-400/90'
                    : isImg
                      ? 'bg-[#121926]/65 ring-1 ring-inset ring-sky-400/30 hover:bg-sky-500/18'
                      : index % 2 === 0
                        ? 'bg-[#0B0D11]/25 hover:bg-amber-500/12'
                        : 'bg-[#121722]/35 hover:bg-amber-500/12'
            }`}
          >
            {isImg && segment.imageDataUrl && (
              <img
                src={segment.imageDataUrl}
                alt=""
                draggable={false}
                className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-55"
              />
            )}

            <div className="pointer-events-none relative flex h-full flex-col justify-between overflow-hidden bg-gradient-to-b from-black/50 via-transparent to-black/65 p-1.5">
              <div className="flex items-center justify-between gap-1">
                <div className="flex min-w-0 items-center gap-1">
                  {segments.length > 1 && (
                    <GripHorizontal
                      className="h-3 w-3 shrink-0 text-white/40 group-hover:text-amber-300"
                      aria-hidden="true"
                    />
                  )}
                  <span className="truncate text-[11px] font-medium text-[#F3F5F8] drop-shadow">
                    {segment.title}
                  </span>
                </div>
                {isImg ? (
                  <Images
                    className="h-3 w-3 shrink-0 text-sky-300"
                    aria-hidden="true"
                  />
                ) : isAudioMuted ? (
                  <VolumeX
                    className="h-3 w-3 shrink-0 text-amber-300/85"
                    aria-hidden="true"
                  />
                ) : null}
              </div>
              <span className="truncate font-mono text-[10px] tabular-nums text-[#D5DBE8] drop-shadow">
                {formatShortDuration(segDuration)}
              </span>
            </div>
          </div>
        );
      })}

      {/* Drop insertion indicator bar when reordering clips */}
      {indicatorLeftPct !== null && (
        <div
          style={{ left: `${indicatorLeftPct}%` }}
          className="pointer-events-none absolute -top-1 -bottom-1 z-35 w-1 -translate-x-1/2 rounded-full bg-amber-400 shadow-[0_0_10px_rgba(251,191,36,0.9)]"
        />
      )}

      {children}
    </div>
  );
}
