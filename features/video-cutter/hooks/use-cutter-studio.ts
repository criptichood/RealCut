'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  deleteProject,
  getProjectById,
  getStorageUsageSummary,
  listFolders,
  listProjectSummaries,
  saveProject,
} from '../services/indexed-db';
import { generateSampleReelFile } from '../services/sample-video';
import { inspectVideoBlob } from '../services/video-metadata';
import type {
  CutClip,
  CutFolder,
  PendingVideoDraft,
  StagedImageItem,
  StorageUsageSummary,
  StudioView,
  VideoProject,
  VideoProjectSummary,
} from '../types/cutter.types';
import { buildIntervalSegments, createId } from '../utils/timecode';
import { buildImageProjectSegments } from '../utils/timeline-sequence';
import { useBatchCutter } from './use-batch-cutter';
import { useBlobUrl } from './use-blob-url';
import { useFolderLibrary } from './use-folder-library';
import { useProjectAudio } from './use-project-audio';
import { useSegmentHistory } from './use-segment-history';
import { useTimelineActions } from './use-timeline-actions';

const EMPTY_STORAGE: StorageUsageSummary = {
  projectCount: 0,
  folderCount: 0,
  clipCount: 0,
  musicCount: 0,
  totalBytes: 0,
};

export function useCutterStudio() {
  const [activeView, setActiveView] = useState<StudioView>('dashboard');
  const [isHydrating, setIsHydrating] = useState(true);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [sampleProgress, setSampleProgress] = useState<number | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [pendingDraft, setPendingDraft] = useState<PendingVideoDraft | null>(
    null,
  );
  const [projects, setProjects] = useState<VideoProjectSummary[]>([]);
  const [activeProject, setActiveProject] = useState<VideoProject | null>(null);
  const [selectedSegmentIds, setSelectedSegmentIds] = useState<string[]>([]);
  const [storageSummary, setStorageSummary] =
    useState<StorageUsageSummary>(EMPTY_STORAGE);

  const sampleAbortRef = useRef<AbortController | null>(null);
  const setFoldersRef = useRef<(folders: CutFolder[]) => void>(() => undefined);
  const history = useSegmentHistory();

  const refreshMetadataLists = useCallback(async () => {
    const [nextProjects, nextFolders, usage] = await Promise.all([
      listProjectSummaries(),
      listFolders(),
      getStorageUsageSummary(),
    ]);
    setProjects(nextProjects);
    setFoldersRef.current(nextFolders);
    setStorageSummary(usage);
    return { nextProjects, nextFolders };
  }, []);

  const folderLibrary = useFolderLibrary(refreshMetadataLists);

  useEffect(() => {
    setFoldersRef.current = folderLibrary.setFolders;
  }, [folderLibrary.setFolders]);

  const timelineActions = useTimelineActions({
    activeProject,
    setActiveProject,
    setProjects,
    setSelectedSegmentIds,
    history,
  });

  const projectAudio = useProjectAudio({
    activeProject,
    onUpdateSegmentMeta: timelineActions.updateSegmentMeta,
    onStorageChanged: refreshMetadataLists,
  });

  const handleBatchCutCompleted = useCallback(
    async (folder: CutFolder, clips: CutClip[]) => {
      await refreshMetadataLists();
      folderLibrary.setActiveFolderId(folder.id);
      folderLibrary.setActiveClips(clips);
      setActiveView('folders');
    },
    [folderLibrary, refreshMetadataLists],
  );

  const batchCutter = useBatchCutter({
    activeProject,
    voiceovers: projectAudio.voiceovers,
    backgroundAudio: projectAudio.backgroundAudio,
    onValidationError: setErrorMessage,
    onCompleted: handleBatchCutCompleted,
  });

  const activeVideoBlob =
    activeProject && activeProject.videoBlob && activeProject.videoBlob.size > 0
      ? activeProject.videoBlob
      : null;
  const activeVideoUrl = useBlobUrl(activeVideoBlob);

  useEffect(() => {
    let cancelled = false;

    async function hydrate() {
      try {
        const { nextFolders } = await refreshMetadataLists();
        if (cancelled) return;
        if (nextFolders.length > 0) {
          folderLibrary.setActiveFolderId(nextFolders[0].id);
        }
      } catch (err) {
        if (!cancelled) {
          setErrorMessage(
            err instanceof Error
              ? err.message
              : 'Failed to load workspace from IndexedDB.',
          );
        }
      } finally {
        if (!cancelled) setIsHydrating(false);
      }
    }

    hydrate();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refreshMetadataLists]);

  const stageVideoFile = useCallback(async (file: File) => {
    if (!file.type.startsWith('video/')) {
      setErrorMessage('Please select a valid video file (MP4, WebM, or MOV).');
      return;
    }
    setErrorMessage(null);
    setIsAnalyzing(true);

    try {
      const detected = await inspectVideoBlob(file, 16);
      setPendingDraft({
        file,
        name: file.name.replace(/\.[^/.]+$/, '') || 'Untitled Video',
        duration: detected.duration,
        width: detected.width,
        height: detected.height,
        size: file.size,
        mimeType: file.type || 'video/mp4',
        posterDataUrl: detected.posterDataUrl,
        filmstripFrames: detected.filmstripFrames,
      });
      setActiveView('dashboard');
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Unable to analyze this video file.',
      );
    } finally {
      setIsAnalyzing(false);
    }
  }, []);

  const createVideoProjectDirect = useCallback(
    async (
      projectName: string,
      draft: PendingVideoDraft,
      intervalSeconds: number,
    ) => {
      setErrorMessage(null);

      const segments = buildIntervalSegments(draft.duration, intervalSeconds);
      const now = Date.now();
      const project: VideoProject = {
        id: createId('proj'),
        name: projectName.trim() || draft.name,
        projectType: 'video',
        fileName: draft.file.name,
        mimeType: draft.mimeType,
        size: draft.size,
        duration: draft.duration,
        width: draft.width,
        height: draft.height,
        intervalSeconds,
        posterDataUrl: draft.posterDataUrl,
        filmstripFrames: draft.filmstripFrames,
        videoBlob: draft.file,
        segments,
        markers: [],
        muteOriginalAudio: false,
        createdAt: now,
        updatedAt: now,
      };

      await saveProject(project);
      await refreshMetadataLists();
      history.resetHistory();
      setPendingDraft(null);
      setActiveProject(project);
      setSelectedSegmentIds(segments[0] ? [segments[0].id] : []);
      setActiveView('editor');
    },
    [history, refreshMetadataLists],
  );

  const createProjectFromDraft = useCallback(
    async (projectName: string, intervalSeconds: number) => {
      if (!pendingDraft) return;
      await createVideoProjectDirect(projectName, pendingDraft, intervalSeconds);
    },
    [createVideoProjectDirect, pendingDraft],
  );

  const createImageProject = useCallback(
    async (
      projectName: string,
      images: StagedImageItem[],
      slideDurationSeconds: number,
    ) => {
      if (images.length === 0) return;
      setErrorMessage(null);

      const { segments, duration } = buildImageProjectSegments(
        images,
        slideDurationSeconds,
      );
      const first = images[0];
      const totalSize = images.reduce((sum, img) => sum + img.size, 0);
      const now = Date.now();
      const project: VideoProject = {
        id: createId('proj'),
        name: projectName.trim() || first.name || 'Untitled Image Project',
        projectType: 'images',
        fileName: `${images.length}-images`,
        mimeType: 'image/png',
        size: totalSize,
        duration,
        width: Math.max(1280, first.width),
        height: Math.max(720, first.height),
        intervalSeconds: slideDurationSeconds,
        posterDataUrl: first.thumbnailDataUrl,
        filmstripFrames: images.map((img) => img.thumbnailDataUrl),
        videoBlob: new Blob([], { type: 'image/png' }),
        segments,
        markers: [],
        muteOriginalAudio: true,
        createdAt: now,
        updatedAt: now,
      };

      await saveProject(project);
      await refreshMetadataLists();
      history.resetHistory();
      setPendingDraft(null);
      setActiveProject(project);
      setSelectedSegmentIds(segments[0] ? [segments[0].id] : []);
      setActiveView('editor');
    },
    [history, refreshMetadataLists],
  );

  const loadSampleVideo = useCallback(async () => {
    setErrorMessage(null);
    const controller = new AbortController();
    sampleAbortRef.current = controller;
    setSampleProgress(0);

    try {
      const sampleFile = await generateSampleReelFile(
        (pct) => setSampleProgress(pct),
        controller.signal,
      );
      setSampleProgress(null);
      await stageVideoFile(sampleFile);
    } catch (err) {
      setSampleProgress(null);
      if (err instanceof DOMException && err.name === 'AbortError') return;
      setErrorMessage(
        err instanceof Error ? err.message : 'Could not create sample video.',
      );
    } finally {
      sampleAbortRef.current = null;
    }
  }, [stageVideoFile]);

  const openSavedProject = useCallback(
    async (projectId: string) => {
      setErrorMessage(null);
      const project = await getProjectById(projectId);
      if (!project) return;
      history.resetHistory();
      setPendingDraft(null);
      setActiveProject(project);
      setSelectedSegmentIds(project.segments[0] ? [project.segments[0].id] : []);
      setActiveView('editor');
    },
    [history],
  );

  const exitEditorToDashboard = useCallback(() => {
    setActiveView('dashboard');
  }, []);

  const removeProject = useCallback(
    async (projectId: string) => {
      await deleteProject(projectId);
      const { nextFolders } = await refreshMetadataLists();

      if (activeProject?.id === projectId) {
        history.resetHistory();
        setActiveProject(null);
        setSelectedSegmentIds([]);
        if (activeView === 'editor') {
          setActiveView('dashboard');
        }
      }

      if (
        folderLibrary.activeFolderId &&
        !nextFolders.some((f) => f.id === folderLibrary.activeFolderId)
      ) {
        folderLibrary.setActiveFolderId(nextFolders[0]?.id ?? null);
      }
    },
    [activeProject?.id, activeView, folderLibrary, history, refreshMetadataLists],
  );

  return {
    activeView,
    setActiveView,
    isHydrating,
    isAnalyzing,
    sampleProgress,
    errorMessage,
    clearError: () => setErrorMessage(null),
    pendingDraft,
    cancelDraft: () => setPendingDraft(null),
    stageVideoFile,
    createProjectFromDraft,
    createVideoProjectDirect,
    createImageProject,
    projects,
    activeProject,
    activeVideoUrl,
    selectedSegmentIds,
    setSelectedSegmentIds,
    folders: folderLibrary.folders,
    activeFolderId: folderLibrary.activeFolderId,
    setActiveFolderId: folderLibrary.setActiveFolderId,
    activeClips: folderLibrary.activeClips,
    storageSummary,
    cutProgress: batchCutter.cutProgress,
    canUndo: history.canUndo,
    canRedo: history.canRedo,
    saveStatus: history.saveStatus,
    ...timelineActions,
    ...projectAudio,
    loadSampleVideo,
    cancelSampleGeneration: () => sampleAbortRef.current?.abort(),
    openSavedProject,
    exitEditorToDashboard,
    removeProject,
    startBatchCut: batchCutter.startBatchCut,
    cancelBatchCut: batchCutter.cancelBatchCut,
    dismissCutError: batchCutter.dismissCutError,
    saveTrimmedClip: folderLibrary.saveTrimmedClip,
    removeClip: folderLibrary.removeClip,
    removeFolder: folderLibrary.removeFolder,
    updateFolderName: folderLibrary.updateFolderName,
  };
}
