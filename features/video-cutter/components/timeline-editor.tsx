'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTimelineViewport } from '../hooks/use-timeline-viewport';
import type {
  BackgroundAudioTrack,
  TimelineMarker,
  TimelineSegment,
  VoiceoverAsset,
} from '../types/cutter.types';
import {
  computeDeletedGaps,
  formatTimecode,
} from '../utils/timecode';
import {
  computeTimelineRulerSpan,
  isImageSegment,
} from '../utils/timeline-sequence';
import { ScrubPreviewPopover } from './scrub-preview-popover';
import {
  TimelineAudioTracks,
  TimelineTrackHeaders,
} from './timeline-audio-tracks';
import { TimelineClipTrack } from './timeline-clip-track';
import {
  TimelineCutHandles,
  type TimelineDragMode,
  TimelineMarkersOverlay,
  TimelinePlayheadOverlay,
  type TimelineSnapFeedback,
} from './timeline-overlays';
import { MIN_TIMELINE_ZOOM } from './timeline-toolbox';

export interface TimelineEditorProps {
  videoUrl: string | null;
  duration: number;
  currentTime: number;
  filmstripFrames: string[];
  segments: TimelineSegment[];
  markers: TimelineMarker[];
  voiceovers: Record<string, VoiceoverAsset>;
  backgroundAudio: BackgroundAudioTrack | null;
  projectMutedOriginal: boolean;
  selectedSegmentIds: string[];
  zoomLevel: number;
  panToolActive: boolean;
  onChangeZoom: (zoom: number) => void;
  onScrubStart: (time: number) => void;
  onScrubMove: (time: number) => void;
  onScrubEnd: (time: number) => void;
  onJumpToTime: (time: number) => void;
  onClickSegment: (
    segment: TimelineSegment,
    modifiers: { ctrlOrMeta: boolean; shiftKey: boolean },
  ) => void;
  onReorderSegments: (fromIndex: number, toIndex: number) => void;
  onAddImagesAtEnd: () => void;
  onDropImageFilesAtIndex: (files: File[], insertIndex: number) => void;
  onSelectClipVoiceover: (segment: TimelineSegment) => void;
  onOpenBackgroundAudio: () => void;
  onBoundaryDragStart: () => void;
  onMoveBoundary: (boundaryIndex: number, targetTime: number) => void;
  onTrimSegmentEdge: (
    segmentIndex: number,
    edge: 'start' | 'end',
    targetTime: number,
  ) => void;
  onRemoveMarker: (markerId: string) => void;
  onOpenTransitionPicker: (segmentIndex: number) => void;
  onLiveStatusChange: (status: { text: string | null; isSnap: boolean }) => void;
}

const SNAP_PIXEL_THRESHOLD = 12;

export function TimelineEditor({
  videoUrl,
  duration,
  currentTime,
  filmstripFrames,
  segments,
  markers,
  voiceovers,
  backgroundAudio,
  projectMutedOriginal,
  selectedSegmentIds,
  zoomLevel,
  panToolActive,
  onChangeZoom,
  onScrubStart,
  onScrubMove,
  onScrubEnd,
  onJumpToTime,
  onClickSegment,
  onReorderSegments,
  onAddImagesAtEnd,
  onDropImageFilesAtIndex,
  onSelectClipVoiceover,
  onOpenBackgroundAudio,
  onBoundaryDragStart,
  onMoveBoundary,
  onTrimSegmentEdge,
  onRemoveMarker,
  onOpenTransitionPicker,
  onLiveStatusChange,
}: TimelineEditorProps) {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const lastDragTimeRef = useRef<number>(0);
  const [dragMode, setDragMode] = useState<TimelineDragMode | null>(null);
  const [previewTime, setPreviewTime] = useState<number | null>(null);
  const [snapFeedback, setSnapFeedback] = useState<TimelineSnapFeedback>(null);

  const trackSpan = useMemo(
    () => computeTimelineRulerSpan(duration),
    [duration],
  );

  const {
    scrollContainerRef,
    isPanning,
    didPanRef,
    handleTrackPanPointerDown,
  } = useTimelineViewport({
    zoomLevel,
    duration: trackSpan,
    currentTime,
    panToolActive,
    onChangeZoom,
  });

  const selectedSet = useMemo(
    () => new Set(selectedSegmentIds),
    [selectedSegmentIds],
  );
  const deletedGaps = useMemo(
    () => computeDeletedGaps(segments, duration),
    [duration, segments],
  );

  const clientXToTime = useCallback(
    (clientX: number, allowTailSpace = false): number => {
      const rect = trackRef.current?.getBoundingClientRect();
      if (!rect || rect.width <= 0 || trackSpan <= 0) return 0;
      const ratio = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
      const maxTime = allowTailSpace ? trackSpan : duration;
      return Math.min(maxTime, ratio * trackSpan);
    },
    [duration, trackSpan],
  );

  const applyMagneticSnap = useCallback(
    (rawTime: number): { snappedTime: number; snap: TimelineSnapFeedback } => {
      const rect = trackRef.current?.getBoundingClientRect();
      if (!rect || rect.width <= 0 || trackSpan <= 0) {
        return { snappedTime: rawTime, snap: null };
      }

      const thresholdSeconds = (SNAP_PIXEL_THRESHOLD / rect.width) * trackSpan;
      let bestTime = rawTime;
      let bestDistance = thresholdSeconds;
      let bestSnap: TimelineSnapFeedback = null;

      const playheadDist = Math.abs(rawTime - currentTime);
      if (playheadDist <= bestDistance) {
        bestDistance = playheadDist;
        bestTime = currentTime;
        bestSnap = { kind: 'playhead', time: currentTime };
      }

      for (const marker of markers) {
        const dist = Math.abs(rawTime - marker.time);
        if (dist <= bestDistance) {
          bestDistance = dist;
          bestTime = marker.time;
          bestSnap = { kind: 'marker', markerId: marker.id, time: marker.time };
        }
      }

      return { snappedTime: bestTime, snap: bestSnap };
    },
    [currentTime, markers, trackSpan],
  );

  useEffect(() => {
    if (!dragMode) return;

    const handlePointerMove = (event: PointerEvent) => {
      event.preventDefault();
      const isStretchingImage =
        dragMode.type === 'edge' &&
        dragMode.edge === 'end' &&
        isImageSegment(segments[dragMode.index]);
      const rawTime = clientXToTime(event.clientX, isStretchingImage);

      if (dragMode.type === 'playhead') {
        lastDragTimeRef.current = rawTime;
        setPreviewTime(rawTime);
        setSnapFeedback(null);
        onLiveStatusChange({
          text: `Playhead · ${formatTimecode(rawTime)}`,
          isSnap: false,
        });
        onScrubMove(rawTime);
        return;
      }

      const { snappedTime, snap } = applyMagneticSnap(rawTime);
      lastDragTimeRef.current = snappedTime;
      setPreviewTime(snappedTime);
      setSnapFeedback(snap);
      const label =
        snap?.kind === 'playhead'
          ? `Snapped to playhead · ${formatTimecode(snappedTime)}`
          : snap?.kind === 'marker'
            ? `Snapped to marker · ${formatTimecode(snappedTime)}`
            : isStretchingImage
              ? `Slide end · ${formatTimecode(snappedTime)}`
              : `Cut · ${formatTimecode(snappedTime)}`;
      onLiveStatusChange({ text: label, isSnap: snap !== null });

      if (dragMode.type === 'boundary') {
        onMoveBoundary(dragMode.index, snappedTime);
      } else {
        onTrimSegmentEdge(dragMode.index, dragMode.edge, snappedTime);
      }
    };

    const handlePointerUp = () => {
      const committedTime = lastDragTimeRef.current;
      const finishedMode = dragMode;
      setDragMode(null);
      setPreviewTime(null);
      setSnapFeedback(null);
      onLiveStatusChange({ text: null, isSnap: false });

      if (finishedMode.type === 'playhead') {
        onScrubEnd(committedTime);
      }
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerUp);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerUp);
    };
  }, [
    applyMagneticSnap,
    clientXToTime,
    dragMode,
    onLiveStatusChange,
    onMoveBoundary,
    onScrubEnd,
    onScrubMove,
    onTrimSegmentEdge,
    segments,
  ]);

  const startPlayheadScrub = (event: React.PointerEvent) => {
    event.preventDefault();
    event.stopPropagation();
    const nextTime = clientXToTime(event.clientX, false);
    lastDragTimeRef.current = nextTime;
    setPreviewTime(nextTime);
    setSnapFeedback(null);
    setDragMode({ type: 'playhead' });
    onLiveStatusChange({
      text: `Playhead · ${formatTimecode(nextTime)}`,
      isSnap: false,
    });
    onScrubStart(nextTime);
  };

  const handleStartCutDrag = useCallback(
    (
      mode: Exclude<TimelineDragMode, { type: 'playhead' }>,
      initialTime: number,
    ) => {
      onBoundaryDragStart();
      lastDragTimeRef.current = initialTime;
      setPreviewTime(initialTime);
      setDragMode(mode);
      setSnapFeedback(null);
      onLiveStatusChange({
        text: `Cut · ${formatTimecode(initialTime)}`,
        isSnap: false,
      });
    },
    [onBoundaryDragStart, onLiveStatusChange],
  );

  const rulerTicks = useMemo(() => {
    if (trackSpan <= 0) return [];
    const targetTickCount = Math.round(9 * zoomLevel);
    const rawStep = trackSpan / Math.max(4, targetTickCount);
    const niceSteps = [0.25, 0.5, 1, 2, 5, 10, 15, 30, 60, 120, 300, 600];
    const step =
      niceSteps.find((candidate) => candidate >= rawStep) ??
      Math.ceil(rawStep);

    const ticks: number[] = [];
    for (let t = 0; t <= trackSpan + 0.001; t += step) {
      ticks.push(Math.round(t * 100) / 100);
    }
    return ticks;
  }, [trackSpan, zoomLevel]);

  const playheadPercent =
    trackSpan > 0 ? Math.min(100, Math.max(0, (currentTime / trackSpan) * 100)) : 0;
  const previewAnchorPercent =
    previewTime !== null && trackSpan > 0
      ? Math.min(100, Math.max(0, (previewTime / trackSpan) * 100))
      : playheadPercent;

  const previewLabel = useMemo(() => {
    if (previewTime === null) return '';
    if (snapFeedback?.kind === 'playhead') return 'Snapped to playhead';
    if (snapFeedback?.kind === 'marker') return 'Snapped to marker';
    if (dragMode?.type === 'boundary' || dragMode?.type === 'edge') {
      return 'Slide / cut edge';
    }
    const hit = segments.find(
      (seg) => previewTime >= seg.startTime && previewTime <= seg.endTime,
    );
    return hit?.title ?? 'Free space';
  }, [dragMode?.type, previewTime, segments, snapFeedback?.kind]);

  const isDraggingPlayhead = dragMode?.type === 'playhead';
  const isPlayheadSnapped = snapFeedback?.kind === 'playhead';
  const panCursorClass = isPanning
    ? 'cursor-grabbing'
    : panToolActive || zoomLevel > MIN_TIMELINE_ZOOM
      ? 'cursor-grab'
      : 'cursor-pointer';

  return (
    <div className="flex rounded-b-xl bg-[#12151C]">
      <TimelineTrackHeaders />

      <div className="min-w-0 flex-1 px-3 py-3">
        <div
          ref={scrollContainerRef}
          className={`overflow-x-auto pb-1.5 pt-28 -mt-28 ${
            isPanning ? 'cursor-grabbing' : ''
          }`}
        >
          <div
            ref={trackRef}
            style={{ width: `${zoomLevel * 100}%` }}
            className="relative min-w-full select-none touch-none"
          >
            <ScrubPreviewPopover
              videoUrl={videoUrl}
              filmstripFrames={filmstripFrames}
              duration={duration}
              previewTime={previewTime}
              anchorPercent={previewAnchorPercent}
              label={previewLabel}
              isSnapped={snapFeedback !== null}
            />

            <div
              onPointerDown={startPlayheadScrub}
              className="relative h-8 cursor-ew-resize border-b border-white/10"
            >
              {rulerTicks.map((tick) => {
                const pct = trackSpan > 0 ? (tick / trackSpan) * 100 : 0;
                const isPastEnd = tick > duration + 0.05;
                return (
                  <div
                    key={tick}
                    style={{ left: `${pct}%` }}
                    className="pointer-events-none absolute top-0 bottom-0 -translate-x-1/2"
                  >
                    <span
                      className={`block font-mono text-[10px] tabular-nums ${
                        isPastEnd ? 'text-[#4B5366]' : 'text-[#7E879A]'
                      }`}
                    >
                      {tick % 1 !== 0
                        ? formatTimecode(tick).slice(3, 7)
                        : formatTimecode(tick).slice(0, 5)}
                    </span>
                    <span
                      className={`mx-auto mt-1 block h-2 w-px ${
                        isPastEnd ? 'bg-white/10' : 'bg-white/20'
                      }`}
                    />
                  </div>
                );
              })}
            </div>

            <TimelineClipTrack
              duration={duration}
              trackSpan={trackSpan}
              filmstripFrames={filmstripFrames}
              deletedGaps={deletedGaps}
              segments={segments}
              selectedSet={selectedSet}
              projectMutedOriginal={projectMutedOriginal}
              panToolActive={panToolActive}
              panCursorClass={panCursorClass}
              didPanRef={didPanRef}
              onTrackPanPointerDown={handleTrackPanPointerDown}
              onClickSegment={onClickSegment}
              onReorderSegments={onReorderSegments}
              onAddImagesAtEnd={onAddImagesAtEnd}
              onDropImageFilesAtIndex={onDropImageFilesAtIndex}
            >
              <TimelineCutHandles
                segments={segments}
                duration={duration}
                trackSpan={trackSpan}
                dragMode={dragMode}
                snapFeedback={snapFeedback}
                onStartHandleDrag={handleStartCutDrag}
                onOpenTransitionPicker={onOpenTransitionPicker}
              />
            </TimelineClipTrack>

            <TimelineAudioTracks
              duration={duration}
              trackSpan={trackSpan}
              segments={segments}
              voiceovers={voiceovers}
              backgroundAudio={backgroundAudio}
              selectedSegmentIds={selectedSegmentIds}
              onSelectClipVoiceover={onSelectClipVoiceover}
              onOpenBackgroundAudio={onOpenBackgroundAudio}
            />

            <TimelineMarkersOverlay
              markers={markers}
              trackSpan={trackSpan}
              snapFeedback={snapFeedback}
              onJumpToTime={onJumpToTime}
              onRemoveMarker={onRemoveMarker}
            />

            <TimelinePlayheadOverlay
              playheadPercent={playheadPercent}
              isDraggingPlayhead={isDraggingPlayhead}
              isPlayheadSnapped={isPlayheadSnapped}
              onStartScrub={startPlayheadScrub}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
