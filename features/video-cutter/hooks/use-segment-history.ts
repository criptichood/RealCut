'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { updateProjectSegments } from '../services/indexed-db';
import type { TimelineMarker, TimelineSegment } from '../types/cutter.types';

export type SaveStatus = 'saved' | 'saving' | 'error';

export interface SegmentSnapshot {
  segments: TimelineSegment[];
  markers: TimelineMarker[];
  intervalSeconds: number;
  duration?: number;
}

const MAX_HISTORY_ENTRIES = 50;

export function useSegmentHistory() {
  const [past, setPast] = useState<SegmentSnapshot[]>([]);
  const [future, setFuture] = useState<SegmentSnapshot[]>([]);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('saved');

  const persistTimerRef = useRef<number | null>(null);
  const pendingFlushRef = useRef<(() => void) | null>(null);

  const persistNow = useCallback(
    (
      projectId: string,
      segments: TimelineSegment[],
      intervalSeconds: number,
      markers: TimelineMarker[],
      duration?: number,
    ) => {
      if (persistTimerRef.current) {
        window.clearTimeout(persistTimerRef.current);
        persistTimerRef.current = null;
      }
      pendingFlushRef.current = null;
      setSaveStatus('saving');

      updateProjectSegments(
        projectId,
        segments,
        intervalSeconds,
        markers,
        duration,
      )
        .then(() => setSaveStatus('saved'))
        .catch(() => setSaveStatus('error'));
    },
    [],
  );

  const persistDebounced = useCallback(
    (
      projectId: string,
      segments: TimelineSegment[],
      intervalSeconds: number,
      markers: TimelineMarker[],
      duration?: number,
    ) => {
      if (persistTimerRef.current) {
        window.clearTimeout(persistTimerRef.current);
      }
      setSaveStatus('saving');

      const flush = () => {
        persistTimerRef.current = null;
        pendingFlushRef.current = null;
        updateProjectSegments(
          projectId,
          segments,
          intervalSeconds,
          markers,
          duration,
        )
          .then(() => setSaveStatus('saved'))
          .catch(() => setSaveStatus('error'));
      };

      pendingFlushRef.current = flush;
      persistTimerRef.current = window.setTimeout(flush, 180);
    },
    [],
  );

  useEffect(() => {
    const flushPending = () => {
      pendingFlushRef.current?.();
    };
    window.addEventListener('beforeunload', flushPending);
    return () => {
      window.removeEventListener('beforeunload', flushPending);
      flushPending();
    };
  }, []);

  const resetHistory = useCallback(() => {
    setPast([]);
    setFuture([]);
    setSaveStatus('saved');
  }, []);

  const pushSnapshot = useCallback((snapshot: SegmentSnapshot) => {
    setPast((prev) => [...prev.slice(-(MAX_HISTORY_ENTRIES - 1)), snapshot]);
    setFuture([]);
  }, []);

  const stepUndo = useCallback(
    (current: SegmentSnapshot): SegmentSnapshot | null => {
      if (past.length === 0) return null;
      const previous = past[past.length - 1];
      setPast((prev) => prev.slice(0, -1));
      setFuture((prev) => [current, ...prev.slice(0, MAX_HISTORY_ENTRIES - 1)]);
      return previous;
    },
    [past],
  );

  const stepRedo = useCallback(
    (current: SegmentSnapshot): SegmentSnapshot | null => {
      if (future.length === 0) return null;
      const next = future[0];
      setFuture((prev) => prev.slice(1));
      setPast((prev) => [...prev.slice(-(MAX_HISTORY_ENTRIES - 1)), current]);
      return next;
    },
    [future],
  );

  return {
    canUndo: past.length > 0,
    canRedo: future.length > 0,
    saveStatus,
    resetHistory,
    pushSnapshot,
    stepUndo,
    stepRedo,
    persistNow,
    persistDebounced,
  };
}
