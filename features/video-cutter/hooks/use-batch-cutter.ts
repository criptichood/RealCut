'use client';

import { useCallback, useRef, useState } from 'react';
import { saveFolderWithClips } from '../services/indexed-db';
import { cutVideoSegments } from '../services/video-cutter';
import type {
  BackgroundAudioTrack,
  CutClip,
  CutFolder,
  CutProgressState,
  VideoProject,
  VoiceoverAsset,
} from '../types/cutter.types';
import { createId } from '../utils/timecode';

const IDLE_PROGRESS: CutProgressState = {
  isRunning: false,
  folderName: '',
  currentClipIndex: 0,
  totalClips: 0,
  currentClipTitle: '',
  currentClipPercent: 0,
  overallPercent: 0,
  error: null,
};

export function useBatchCutter(params: {
  activeProject: VideoProject | null;
  voiceovers: Record<string, VoiceoverAsset>;
  backgroundAudio: BackgroundAudioTrack | null;
  onValidationError: (message: string) => void;
  onCompleted: (folder: CutFolder, clips: CutClip[]) => Promise<void>;
}) {
  const {
    activeProject,
    voiceovers,
    backgroundAudio,
    onValidationError,
    onCompleted,
  } = params;
  const [cutProgress, setCutProgress] =
    useState<CutProgressState>(IDLE_PROGRESS);
  const cutAbortRef = useRef<AbortController | null>(null);

  const startBatchCut = useCallback(
    async (folderName: string) => {
      if (!activeProject) return;
      const enabledSegments = activeProject.segments.filter((s) => s.enabled);
      if (enabledSegments.length === 0) {
        onValidationError('Enable at least one clip before cutting.');
        return;
      }

      const trimmedName =
        folderName.trim() ||
        `${activeProject.name} (${activeProject.intervalSeconds}s cuts)`;
      const folderId = createId('fld');
      const controller = new AbortController();
      cutAbortRef.current = controller;

      setCutProgress({
        isRunning: true,
        folderName: trimmedName,
        currentClipIndex: 1,
        totalClips: enabledSegments.length,
        currentClipTitle: enabledSegments[0].title,
        currentClipPercent: 0,
        overallPercent: 0,
        error: null,
      });

      try {
        const clips = await cutVideoSegments({
          sourceBlob: activeProject.videoBlob,
          projectId: activeProject.id,
          folderId,
          segments: enabledSegments,
          canvasWidth: activeProject.width,
          canvasHeight: activeProject.height,
          projectMutedOriginal: activeProject.muteOriginalAudio,
          voiceovers,
          backgroundAudio,
          signal: controller.signal,
          onProgress: (update) => {
            setCutProgress((prev) => ({
              ...prev,
              currentClipIndex: update.clipIndex,
              totalClips: update.totalClips,
              currentClipTitle: update.clipTitle,
              currentClipPercent: update.clipPercent,
              overallPercent: update.overallPercent,
            }));
          },
        });

        const folder: CutFolder = {
          id: folderId,
          projectId: activeProject.id,
          projectName: activeProject.name,
          name: trimmedName,
          targetIntervalSeconds: activeProject.intervalSeconds,
          clipCount: clips.length,
          totalDuration: clips.reduce((acc, clip) => acc + clip.duration, 0),
          totalSize: clips.reduce((acc, clip) => acc + clip.size, 0),
          createdAt: Date.now(),
        };

        await saveFolderWithClips(folder, clips);
        await onCompleted(folder, clips);
        setCutProgress(IDLE_PROGRESS);
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          setCutProgress(IDLE_PROGRESS);
          return;
        }
        setCutProgress((prev) => ({
          ...prev,
          isRunning: false,
          error:
            err instanceof Error
              ? err.message
              : 'An error occurred while cutting clips.',
        }));
      } finally {
        cutAbortRef.current = null;
      }
    },
    [
      activeProject,
      backgroundAudio,
      onCompleted,
      onValidationError,
      voiceovers,
    ],
  );

  const cancelBatchCut = useCallback(() => {
    cutAbortRef.current?.abort();
  }, []);

  const dismissCutError = useCallback(() => {
    setCutProgress(IDLE_PROGRESS);
  }, []);

  return {
    cutProgress,
    startBatchCut,
    cancelBatchCut,
    dismissCutError,
  };
}
