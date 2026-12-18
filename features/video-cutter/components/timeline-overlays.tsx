'use client';

import { GripVertical, Scissors, Sparkles, X } from 'lucide-react';
import type { TimelineMarker, TimelineSegment } from '../types/cutter.types';
import { areSegmentsTouching, formatTimecode } from '../utils/timecode';
import { isImageSegment } from '../utils/timeline-sequence';
import { getTransitionMeta, normalizeTransition } from '../utils/transitions';

export type TimelineDragMode =
  | { type: 'playhead' }
  | { type: 'boundary'; index: number }
  | { type: 'edge'; index: number; edge: 'start' | 'end' };

export type TimelineSnapFeedback =
  | { kind: 'playhead'; time: number }
  | { kind: 'marker'; markerId: string; time: number }
  | null;

interface CutHandleButtonProps {
  leftPct: number;
  ariaLabel: string;
  title?: string;
  isImageStretch?: boolean;
  isDragging: boolean;
  isSnapped: boolean;
  onStartDrag: (event: React.PointerEvent) => void;
}

function CutHandleButton({
  leftPct,
  ariaLabel,
  title,
  isImageStretch,
  isDragging,
  isSnapped,
  onStartDrag,
}: CutHandleButtonProps) {
  return (
    <button
      type="button"
      title={title}
      aria-label={ariaLabel}
      onPointerDown={onStartDrag}
      style={{ left: `${leftPct}%` }}
      className="group absolute -top-1 -bottom-1 z-20 flex w-4 -translate-x-1/2 cursor-col-resize items-center justify-center focus-visible:outline-none"
    >
      <span
        className={`h-full w-0.5 transition-colors ${
          isSnapped
            ? 'bg-emerald-400'
            : isDragging
              ? 'bg-amber-300'
              : isImageStretch
                ? 'bg-sky-400 group-hover:bg-sky-300'
                : 'bg-amber-500 group-hover:bg-amber-300'
        }`}
      />
      <span
        className={`absolute flex h-6 w-3.5 items-center justify-center rounded-sm border transition-transform ${
          isSnapped
            ? 'scale-110 border-emerald-200 bg-emerald-400 text-[#0B0D11]'
            : isDragging
              ? 'scale-110 border-amber-200 bg-amber-400 text-[#0B0D11]'
              : isImageStretch
                ? 'border-sky-300/60 bg-[#121926] text-sky-300 group-hover:bg-sky-400 group-hover:text-[#0B0D11]'
                : 'border-amber-300/60 bg-[#141821] text-amber-400 group-hover:bg-amber-400 group-hover:text-[#0B0D11]'
        }`}
      >
        <GripVertical className="h-3 w-3" aria-hidden="true" />
      </span>
    </button>
  );
}

export interface TimelineCutHandlesProps {
  segments: TimelineSegment[];
  duration: number;
  trackSpan: number;
  dragMode: TimelineDragMode | null;
  snapFeedback: TimelineSnapFeedback;
  onStartHandleDrag: (
    mode: Exclude<TimelineDragMode, { type: 'playhead' }>,
    initialTime: number,
  ) => void;
  onOpenTransitionPicker: (segmentIndex: number) => void;
}

export function TimelineCutHandles({
  segments,
  duration,
  trackSpan,
  dragMode,
  snapFeedback,
  onStartHandleDrag,
  onOpenTransitionPicker,
}: TimelineCutHandlesProps) {
  const safeSpan = Math.max(0.5, trackSpan);

  const isModeActive = (mode: Exclude<TimelineDragMode, { type: 'playhead' }>) => {
    if (!dragMode || dragMode.type === 'playhead') return false;
    if (dragMode.type !== mode.type || dragMode.index !== mode.index) return false;
    if (dragMode.type === 'edge' && mode.type === 'edge') {
      return dragMode.edge === mode.edge;
    }
    return true;
  };

  return (
    <>
      {segments.map((segment, index) => {
        const prevSeg = index > 0 ? segments[index - 1] : null;
        const nextSeg = index < segments.length - 1 ? segments[index + 1] : null;
        const touchesPrev = prevSeg ? areSegmentsTouching(prevSeg, segment) : false;
        const touchesNext = nextSeg ? areSegmentsTouching(segment, nextSeg) : false;
        const isImg = isImageSegment(segment);

        const startMode: Exclude<TimelineDragMode, { type: 'playhead' }> = {
          type: 'edge',
          index,
          edge: 'start',
        };
        // Image slides always use an independent right-edge stretch handle so dragging
        // extends or shortens the slide freely and ripples subsequent clips cleanly.
        const endMode: Exclude<TimelineDragMode, { type: 'playhead' }> =
          isImg || !touchesNext
            ? { type: 'edge', index, edge: 'end' }
            : { type: 'boundary', index };

        const startActive = isModeActive(startMode);
        const endActive = isModeActive(endMode);
        const showEndHandle =
          isImg || touchesNext || segment.endTime < duration - 0.05;

        return (
          <div key={`handles-${segment.id}`}>
            {!touchesPrev && !isImg && segment.startTime > 0.05 && (
              <CutHandleButton
                leftPct={(segment.startTime / safeSpan) * 100}
                ariaLabel={`Adjust start of ${segment.title}`}
                isDragging={startActive}
                isSnapped={startActive && snapFeedback !== null}
                onStartDrag={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  onStartHandleDrag(startMode, segment.startTime);
                }}
              />
            )}

            {showEndHandle && (
              <CutHandleButton
                leftPct={(segment.endTime / safeSpan) * 100}
                isImageStretch={isImg}
                title={
                  isImg
                    ? `Drag right edge to extend or shorten ${segment.title}`
                    : touchesNext
                      ? `Adjust cut boundary after ${segment.title}`
                      : `Adjust end of ${segment.title}`
                }
                ariaLabel={
                  isImg
                    ? `Stretch duration of ${segment.title}`
                    : touchesNext
                      ? `Adjust cut boundary after ${segment.title}`
                      : `Adjust end of ${segment.title}`
                }
                isDragging={endActive}
                isSnapped={endActive && snapFeedback !== null}
                onStartDrag={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  onStartHandleDrag(endMode, segment.endTime);
                }}
              />
            )}

            {nextSeg && (() => {
              const tr = normalizeTransition(segment.transitionOut);
              const meta = getTransitionMeta(tr.type);
              const hasAnim = tr.type !== 'none';
              return (
                <button
                  type="button"
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={(e) => {
                    e.stopPropagation();
                    onOpenTransitionPicker(index);
                  }}
                  style={{ left: `${(segment.endTime / safeSpan) * 100}%` }}
                  title={
                    hasAnim
                      ? `Transition: ${meta.label} (${tr.duration.toFixed(1)}s) · Click to change`
                      : `Transition: None (Smooth Cut) · Click to add or inspect transition`
                  }
                  aria-label={`Set transition between ${segment.title} and ${nextSeg.title}`}
                  className={`absolute bottom-1 z-25 flex h-4.5 -translate-x-1/2 items-center gap-0.5 rounded px-1 font-mono text-[9px] font-medium transition-colors cursor-pointer ${
                    hasAnim
                      ? 'border border-violet-400/70 bg-violet-600/90 text-white shadow-sm hover:bg-violet-500'
                      : 'border border-white/15 bg-[#0D1017]/90 text-[#8E96A8] hover:border-amber-400/60 hover:text-amber-200'
                  }`}
                >
                  {hasAnim ? (
                    <Sparkles className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
                  ) : (
                    <Scissors className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
                  )}
                  <span>{hasAnim ? meta.shortLabel : 'Cut'}</span>
                </button>
              );
            })()}
          </div>
        );
      })}
    </>
  );
}

export interface TimelineMarkersOverlayProps {
  markers: TimelineMarker[];
  trackSpan: number;
  snapFeedback: TimelineSnapFeedback;
  onJumpToTime: (time: number) => void;
  onRemoveMarker: (markerId: string) => void;
}

export function TimelineMarkersOverlay({
  markers,
  trackSpan,
  snapFeedback,
  onJumpToTime,
  onRemoveMarker,
}: TimelineMarkersOverlayProps) {
  const safeSpan = Math.max(0.5, trackSpan);
  return (
    <>
      {markers.map((marker) => {
        const pct = (marker.time / safeSpan) * 100;
        const isSnapped =
          snapFeedback?.kind === 'marker' && snapFeedback.markerId === marker.id;

        return (
          <div
            key={marker.id}
            style={{ left: `${pct}%` }}
            className="pointer-events-none absolute top-0 bottom-0 z-25 -translate-x-1/2"
          >
            <div className="group pointer-events-auto absolute top-0 left-1/2 flex -translate-x-1/2 items-center">
              <button
                type="button"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.stopPropagation();
                  onJumpToTime(marker.time);
                }}
                aria-label={`Jump to marker at ${formatTimecode(marker.time)}`}
                className={`flex h-5 w-4 items-center justify-center rounded-b-sm transition-transform cursor-pointer ${
                  isSnapped
                    ? 'scale-125 bg-emerald-300 text-[#0B0D11]'
                    : 'bg-emerald-500 text-[#0B0D11] hover:bg-emerald-400'
                }`}
              >
                <span className="h-1.5 w-1.5 rotate-45 bg-[#0B0D11]" />
              </button>
              <button
                type="button"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.stopPropagation();
                  onRemoveMarker(marker.id);
                }}
                aria-label={`Remove marker at ${formatTimecode(marker.time)}`}
                className="ml-0.5 hidden h-4 w-4 items-center justify-center rounded bg-[#181C25] text-[#D5DBE8] ring-1 ring-white/15 hover:bg-red-500/80 hover:text-white group-hover:flex cursor-pointer"
              >
                <X className="h-2.5 w-2.5" aria-hidden="true" />
              </button>
            </div>

            <div
              className={`mx-auto mt-5 h-[calc(100%-1.25rem)] w-px border-l border-dashed ${
                isSnapped ? 'border-emerald-300' : 'border-emerald-400/65'
              }`}
            />
          </div>
        );
      })}
    </>
  );
}

export interface TimelinePlayheadOverlayProps {
  playheadPercent: number;
  isDraggingPlayhead: boolean;
  isPlayheadSnapped: boolean;
  onStartScrub: (event: React.PointerEvent) => void;
}

export function TimelinePlayheadOverlay({
  playheadPercent,
  isDraggingPlayhead,
  isPlayheadSnapped,
  onStartScrub,
}: TimelinePlayheadOverlayProps) {
  return (
    <div
      style={{ left: `${playheadPercent}%` }}
      className="pointer-events-none absolute top-0 bottom-0 z-30 -translate-x-1/2"
    >
      <button
        type="button"
        aria-label="Drag playhead"
        onPointerDown={onStartScrub}
        className={`pointer-events-auto absolute top-0 left-1/2 flex h-8 w-7 -translate-x-1/2 items-end justify-center pb-0.5 focus-visible:outline-none ${
          isDraggingPlayhead ? 'cursor-grabbing' : 'cursor-grab'
        }`}
      >
        <span
          className={`flex h-5 w-4 items-center justify-center rounded-t-sm rounded-b-[6px] border shadow-sm transition-transform ${
            isPlayheadSnapped
              ? 'scale-115 border-emerald-200 bg-emerald-400'
              : isDraggingPlayhead
                ? 'scale-110 border-amber-300 bg-amber-400'
                : 'border-white/90 bg-[#F3F5F8] hover:border-amber-200 hover:bg-amber-300'
          }`}
        >
          <span className="h-2.5 w-0.5 rounded-full bg-[#0B0D11]/75" />
        </span>
      </button>

      <div
        className={`mx-auto mt-8 h-[calc(100%-2rem)] w-0.5 ${
          isPlayheadSnapped
            ? 'bg-emerald-400'
            : isDraggingPlayhead
              ? 'bg-amber-400'
              : 'bg-[#F3F5F8]'
        }`}
      />
    </div>
  );
}
