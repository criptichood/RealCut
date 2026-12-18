'use client';

import { useCallback } from 'react';
import { updateProjectOriginalMute } from '../services/indexed-db';
import type {
  SegmentTransition,
  StagedImageItem,
  TimelineMarker,
  TimelineSegment,
  VideoProject,
  VideoProjectSummary,
} from '../types/cutter.types';
import { normalizeTransition } from '../utils/transitions';
import {
  buildIntervalSegments,
  createId,
  deleteSegmentsByIds,
  mergeAdjacentSegments,
  mergeSelectedSegments,
  moveCutBoundary,
  roundTime,
  splitSegmentAtTime,
  trimSegmentEdge,
} from '../utils/timecode';
import {
  computeSequenceDuration,
  hasNonLinearOrImageSegments,
  insertImageSegmentsAt,
  isImageSegment,
  reorderTimelineSegments,
  repackSegmentsSequentially,
  resizeImageSegmentDuration,
} from '../utils/timeline-sequence';
import type { useSegmentHistory } from './use-segment-history';

type SegmentHistoryApi = ReturnType<typeof useSegmentHistory>;

export function useTimelineActions(params: {
  activeProject: VideoProject | null;
  setActiveProject: React.Dispatch<React.SetStateAction<VideoProject | null>>;
  setProjects: React.Dispatch<React.SetStateAction<VideoProjectSummary[]>>;
  setSelectedSegmentIds: React.Dispatch<React.SetStateAction<string[]>>;
  history: SegmentHistoryApi;
}) {
  const {
    activeProject,
    setActiveProject,
    setProjects,
    setSelectedSegmentIds,
    history,
  } = params;

  const captureUndoCheckpoint = useCallback(() => {
    if (!activeProject) return;
    history.pushSnapshot({
      segments: activeProject.segments,
      markers: activeProject.markers ?? [],
      intervalSeconds: activeProject.intervalSeconds,
      duration: activeProject.duration,
    });
  }, [activeProject, history]);

  const syncProjectSummary = useCallback(
    (
      projectId: string,
      patch: Partial<
        Pick<
          VideoProjectSummary,
          'segments' | 'markers' | 'intervalSeconds' | 'duration' | 'muteOriginalAudio' | 'updatedAt'
        >
      >,
    ) => {
      setProjects((prev) =>
        prev.map((item) => (item.id === projectId ? { ...item, ...patch } : item)),
      );
    },
    [setProjects],
  );

  const applyDiscreteEdit = useCallback(
    (
      updater: (project: VideoProject) => {
        segments?: TimelineSegment[];
        markers?: TimelineMarker[];
        intervalSeconds?: number;
        duration?: number;
        nextSelectedIds?: string[];
      },
    ) => {
      if (!activeProject) return;
      const currentMarkers = activeProject.markers ?? [];
      const result = updater(activeProject);
      const nextSegments = result.segments ?? activeProject.segments;
      const nextMarkers = result.markers ?? currentMarkers;
      const nextInterval = result.intervalSeconds ?? activeProject.intervalSeconds;
      const nextDuration = result.duration ?? activeProject.duration;

      if (
        nextSegments === activeProject.segments &&
        nextMarkers === currentMarkers &&
        nextInterval === activeProject.intervalSeconds &&
        nextDuration === activeProject.duration
      ) {
        return;
      }

      history.pushSnapshot({
        segments: activeProject.segments,
        markers: currentMarkers,
        intervalSeconds: activeProject.intervalSeconds,
        duration: activeProject.duration,
      });

      const updatedAt = Date.now();
      const patch = {
        segments: nextSegments,
        markers: nextMarkers,
        intervalSeconds: nextInterval,
        duration: nextDuration,
        updatedAt,
      };
      setActiveProject({ ...activeProject, ...patch });
      if (result.nextSelectedIds !== undefined) {
        setSelectedSegmentIds(result.nextSelectedIds);
      }
      history.persistNow(
        activeProject.id,
        nextSegments,
        nextInterval,
        nextMarkers,
        nextDuration,
      );
      syncProjectSummary(activeProject.id, patch);
    },
    [
      activeProject,
      history,
      setActiveProject,
      setSelectedSegmentIds,
      syncProjectSummary,
    ],
  );

  const applyDemarcationInterval = useCallback(
    (intervalSeconds: number) => {
      applyDiscreteEdit((proj) => {
        const segments = buildIntervalSegments(proj.duration, intervalSeconds);
        return {
          segments,
          intervalSeconds,
          nextSelectedIds: segments[0] ? [segments[0].id] : [],
        };
      });
    },
    [applyDiscreteEdit],
  );

  const adjustBoundary = useCallback(
    (boundaryIndex: number, targetTime: number, recordHistory = false) => {
      if (recordHistory) captureUndoCheckpoint();
      setActiveProject((prev) => {
        if (!prev) return prev;
        const nextSegments = moveCutBoundary(prev.segments, boundaryIndex, targetTime);
        if (nextSegments === prev.segments) return prev;
        const persist = recordHistory ? history.persistNow : history.persistDebounced;
        persist(prev.id, nextSegments, prev.intervalSeconds, prev.markers ?? []);
        return { ...prev, segments: nextSegments, updatedAt: Date.now() };
      });
    },
    [captureUndoCheckpoint, history, setActiveProject],
  );

  const resizeImageSegment = useCallback(
    (segmentIndex: number, nextDurationSeconds: number, recordHistory = false) => {
      if (recordHistory) captureUndoCheckpoint();
      setActiveProject((prev) => {
        if (!prev) return prev;
        const resized = resizeImageSegmentDuration(
          prev.segments,
          segmentIndex,
          nextDurationSeconds,
        );
        if (!resized) return prev;
        const nextDuration = computeSequenceDuration(resized.segments, resized.duration);
        const persist = recordHistory ? history.persistNow : history.persistDebounced;
        persist(prev.id, resized.segments, prev.intervalSeconds, prev.markers ?? [], nextDuration);
        syncProjectSummary(prev.id, { segments: resized.segments, duration: nextDuration });
        return {
          ...prev,
          segments: resized.segments,
          duration: nextDuration,
          updatedAt: Date.now(),
        };
      });
    },
    [captureUndoCheckpoint, history, setActiveProject, syncProjectSummary],
  );

  const adjustSegmentEdge = useCallback(
    (
      segmentIndex: number,
      edge: 'start' | 'end',
      targetTime: number,
      recordHistory = false,
    ) => {
      const seg = activeProject?.segments[segmentIndex];
      if (seg && edge === 'end' && isImageSegment(seg)) {
        resizeImageSegment(segmentIndex, targetTime - seg.startTime, recordHistory);
        return;
      }
      if (recordHistory) captureUndoCheckpoint();
      setActiveProject((prev) => {
        if (!prev) return prev;
        const nextSegments = trimSegmentEdge(
          prev.segments,
          segmentIndex,
          edge,
          targetTime,
          prev.duration,
        );
        if (nextSegments === prev.segments) return prev;
        const markers = prev.markers ?? [];
        const persist = recordHistory ? history.persistNow : history.persistDebounced;
        persist(prev.id, nextSegments, prev.intervalSeconds, markers);
        return { ...prev, segments: nextSegments, updatedAt: Date.now() };
      });
    },
    [activeProject, captureUndoCheckpoint, history, resizeImageSegment, setActiveProject],
  );

  const splitAtPlayhead = useCallback(
    (time: number) => {
      applyDiscreteEdit((proj) => {
        const nextSegments = splitSegmentAtTime(proj.segments, time);
        if (nextSegments === proj.segments) return {};
        const splitRight = nextSegments.find(
          (seg) => Math.abs(seg.startTime - roundTime(time)) <= 0.05,
        );
        return {
          segments: nextSegments,
          nextSelectedIds: splitRight ? [splitRight.id] : undefined,
        };
      });
    },
    [applyDiscreteEdit],
  );

  const deleteSegments = useCallback(
    (segmentIds: string[]) => {
      applyDiscreteEdit((proj) => {
        const result = deleteSegmentsByIds(proj.segments, segmentIds);
        if (!result) return {};
        const shouldRepack =
          proj.projectType === 'images' || hasNonLinearOrImageSegments(proj.segments);
        if (shouldRepack) {
          const packed = repackSegmentsSequentially(result.segments);
          return {
            segments: packed.segments,
            duration: packed.duration,
            nextSelectedIds: result.nextFocusId ? [result.nextFocusId] : [],
          };
        }
        return {
          segments: result.segments,
          nextSelectedIds: result.nextFocusId ? [result.nextFocusId] : [],
        };
      });
    },
    [applyDiscreteEdit],
  );

  const reorderSegments = useCallback(
    (fromIndex: number, toIndex: number) => {
      applyDiscreteEdit((proj) => {
        const reordered = reorderTimelineSegments(proj.segments, fromIndex, toIndex);
        if (!reordered) return {};
        const movedSeg = reordered.segments[toIndex];
        return {
          segments: reordered.segments,
          duration: reordered.duration,
          nextSelectedIds: movedSeg ? [movedSeg.id] : undefined,
        };
      });
    },
    [applyDiscreteEdit],
  );

  const insertImageClips = useCallback(
    (images: StagedImageItem[], insertIndex: number, slideDurationSeconds = 5) => {
      if (images.length === 0) return;
      applyDiscreteEdit((proj) => {
        const inserted = insertImageSegmentsAt(
          proj.segments,
          insertIndex,
          images,
          slideDurationSeconds,
        );
        return {
          segments: inserted.segments,
          duration: inserted.duration,
          nextSelectedIds: inserted.insertedIds[0]
            ? [inserted.insertedIds[0]]
            : undefined,
        };
      });
    },
    [applyDiscreteEdit],
  );

  const mergeWithNext = useCallback(
    (firstIndex: number) =>
      applyDiscreteEdit((proj) => {
        const nextSegments = mergeAdjacentSegments(proj.segments, firstIndex);
        const focusId = nextSegments[firstIndex]?.id ?? nextSegments[0]?.id;
        return { segments: nextSegments, nextSelectedIds: focusId ? [focusId] : [] };
      }),
    [applyDiscreteEdit],
  );

  const mergeSelection = useCallback(
    (selectedIds: string[]) =>
      applyDiscreteEdit((proj) => {
        const merged = mergeSelectedSegments(proj.segments, selectedIds);
        return merged ? { segments: merged.segments, nextSelectedIds: [merged.mergedId] } : {};
      }),
    [applyDiscreteEdit],
  );

  const toggleSegmentEnabled = useCallback(
    (segmentId: string) =>
      applyDiscreteEdit((proj) => ({
        segments: proj.segments.map((seg) =>
          seg.id === segmentId ? { ...seg, enabled: !seg.enabled } : seg,
        ),
      })),
    [applyDiscreteEdit],
  );

  const toggleSegmentOriginalMute = useCallback(
    (segmentId: string) =>
      applyDiscreteEdit((proj) => ({
        segments: proj.segments.map((seg) =>
          seg.id === segmentId
            ? { ...seg, muteOriginalAudio: !seg.muteOriginalAudio }
            : seg,
        ),
      })),
    [applyDiscreteEdit],
  );

  const toggleProjectOriginalMute = useCallback(() => {
    setActiveProject((prev) => {
      if (!prev) return prev;
      const nextMuted = !prev.muteOriginalAudio;
      void updateProjectOriginalMute(prev.id, nextMuted);
      syncProjectSummary(prev.id, { muteOriginalAudio: nextMuted });
      return { ...prev, muteOriginalAudio: nextMuted, updatedAt: Date.now() };
    });
  }, [setActiveProject, syncProjectSummary]);

  const updateSegmentMeta = useCallback(
    (segmentId: string, patch: Partial<TimelineSegment>) => {
      setActiveProject((prev) => {
        if (!prev) return prev;
        const nextSegments = prev.segments.map((seg) =>
          seg.id === segmentId ? { ...seg, ...patch } : seg,
        );
        history.persistDebounced(prev.id, nextSegments, prev.intervalSeconds, prev.markers ?? []);
        return { ...prev, segments: nextSegments, updatedAt: Date.now() };
      });
    },
    [history, setActiveProject],
  );

  const toggleMarkerAtTime = useCallback(
    (time: number) =>
      applyDiscreteEdit((proj) => {
        const safeTime = roundTime(Math.min(proj.duration, Math.max(0, time)));
        const existing = proj.markers ?? [];
        const nearby = existing.find((m) => Math.abs(m.time - safeTime) <= 0.15);
        if (nearby) return { markers: existing.filter((m) => m.id !== nearby.id) };
        const nextMarkers = [...existing, { id: createId('mrk'), time: safeTime }].sort(
          (a, b) => a.time - b.time,
        );
        return { markers: nextMarkers };
      }),
    [applyDiscreteEdit],
  );

  const removeMarker = useCallback(
    (markerId: string) =>
      applyDiscreteEdit((proj) => ({
        markers: (proj.markers ?? []).filter((m) => m.id !== markerId),
      })),
    [applyDiscreteEdit],
  );

  const renameSegment = useCallback(
    (segmentId: string, title: string) => updateSegmentMeta(segmentId, { title }),
    [updateSegmentMeta],
  );

  const applyRestoredSnapshot = useCallback(
    (
      snapshot: {
        segments: TimelineSegment[];
        markers: TimelineMarker[];
        intervalSeconds: number;
        duration?: number;
      } | null,
    ) => {
      if (!activeProject || !snapshot) return;
      const restoredDuration = snapshot.duration ?? activeProject.duration;
      setActiveProject({
        ...activeProject,
        segments: snapshot.segments,
        markers: snapshot.markers,
        intervalSeconds: snapshot.intervalSeconds,
        duration: restoredDuration,
        updatedAt: Date.now(),
      });
      setSelectedSegmentIds((curr) => {
        const valid = curr.filter((id) =>
          snapshot.segments.some((s) => s.id === id),
        );
        if (valid.length > 0) return valid;
        return snapshot.segments[0] ? [snapshot.segments[0].id] : [];
      });
      history.persistNow(
        activeProject.id,
        snapshot.segments,
        snapshot.intervalSeconds,
        snapshot.markers,
        restoredDuration,
      );
    },
    [activeProject, history, setActiveProject, setSelectedSegmentIds],
  );

  const currentSnapshot = useCallback(
    () =>
      activeProject
        ? {
            segments: activeProject.segments,
            markers: activeProject.markers ?? [],
            intervalSeconds: activeProject.intervalSeconds,
            duration: activeProject.duration,
          }
        : null,
    [activeProject],
  );

  const undoEdit = useCallback(() => {
    const snap = currentSnapshot();
    if (snap) applyRestoredSnapshot(history.stepUndo(snap));
  }, [applyRestoredSnapshot, currentSnapshot, history]);

  const redoEdit = useCallback(() => {
    const snap = currentSnapshot();
    if (snap) applyRestoredSnapshot(history.stepRedo(snap));
  }, [applyRestoredSnapshot, currentSnapshot, history]);

  const setSegmentTransition = useCallback(
    (segmentId: string, transition: SegmentTransition) => {
      const normalized = normalizeTransition(transition);
      applyDiscreteEdit((proj) => ({
        segments: proj.segments.map((seg) =>
          seg.id === segmentId
            ? { ...seg, transitionOut: normalized.type === 'none' ? undefined : normalized }
            : seg,
        ),
      }));
    },
    [applyDiscreteEdit],
  );

  const applyTransitionToAll = useCallback(
    (transition: SegmentTransition) => {
      const normalized = normalizeTransition(transition);
      applyDiscreteEdit((proj) => ({
        segments: proj.segments.map((seg, idx) =>
          idx < proj.segments.length - 1
            ? { ...seg, transitionOut: normalized.type === 'none' ? undefined : normalized }
            : { ...seg, transitionOut: undefined },
        ),
      }));
    },
    [applyDiscreteEdit],
  );

  return {
    captureUndoCheckpoint, applyDemarcationInterval, adjustBoundary,
    adjustSegmentEdge, splitAtPlayhead, deleteSegments, reorderSegments,
    insertImageClips, resizeImageSegment, mergeWithNext, mergeSelection,
    toggleSegmentEnabled, toggleSegmentOriginalMute, toggleProjectOriginalMute,
    updateSegmentMeta, toggleMarkerAtTime, removeMarker, renameSegment,
    setSegmentTransition, applyTransitionToAll, undoEdit, redoEdit,
  };
}
