'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  deleteBackgroundAudio,
  deleteMusicLibraryTrack,
  getBackgroundAudio,
  listMusicLibraryTracks,
  renameMusicLibraryTrack,
  saveBackgroundAudio,
  saveMusicLibraryTrack,
} from '../services/indexed-db';
import {
  type MusicEnergy,
  requestLyriaInstrumental,
} from '../services/music-service';
import {
  type RoyaltyFreeBedPreset,
  synthesizeRoyaltyFreeBed,
} from '../services/royalty-free-beds';
import {
  type AiErrorFeedback,
  toAiErrorFeedback,
} from '../services/segment-frames';
import type {
  BackgroundAudioTrack,
  MusicGeneratorModel,
  SavedMusicTrack,
  VideoProject,
} from '../types/cutter.types';
import { measureAudioBlobDuration } from '../utils/speech-timing';
import { createId } from '../utils/timecode';

export function useBackgroundMusic(params: {
  activeProject: VideoProject | null;
  onStorageChanged: () => Promise<unknown>;
  onError: (detail: AiErrorFeedback | null) => void;
}) {
  const { activeProject, onStorageChanged, onError } = params;
  const projectId = activeProject?.id ?? null;

  const [backgroundAudio, setBackgroundAudio] =
    useState<BackgroundAudioTrack | null>(null);
  const [musicLibrary, setMusicLibrary] = useState<SavedMusicTrack[]>([]);
  const [musicStatus, setMusicStatus] = useState<string | null>(null);
  const [musicSteps, setMusicSteps] = useState<string[]>([]);
  const [applyingBedId, setApplyingBedId] = useState<string | null>(null);

  const refreshLibrary = useCallback(async () => {
    try {
      const items = await listMusicLibraryTracks();
      setMusicLibrary(items);
      return items;
    } catch {
      return [];
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    async function loadLibrary() {
      try {
        const items = await listMusicLibraryTracks();
        if (!cancelled) setMusicLibrary(items);
      } catch {
        // Ignore transient hydration issues
      }
    }
    void loadLibrary();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!projectId) return;
    let cancelled = false;

    async function loadBg() {
      try {
        const bg = await getBackgroundAudio(projectId!);
        if (cancelled) return;
        setBackgroundAudio(bg);

        // Backfill any previously generated Lyria track into the reusable library
        if (bg && !bg.libraryTrackId && bg.source === 'ai-lyria') {
          const existing = await listMusicLibraryTracks();
          const alreadySaved = existing.some(
            (item) =>
              (bg.interactionId && item.interactionId === bg.interactionId) ||
              (item.fileName === bg.fileName && item.size === bg.blob.size),
          );
          if (!alreadySaved && !cancelled) {
            const trackId = createId('bgm');
            const entry: SavedMusicTrack = {
              id: trackId,
              title: bg.fileName.replace(/\.[^/.]+$/, ''),
              fileName: bg.fileName,
              mimeType: bg.mimeType,
              duration: bg.duration,
              size: bg.blob.size,
              blob: bg.blob,
              source: 'ai-lyria',
              model: bg.model,
              prompt: bg.prompt,
              interactionId: bg.interactionId,
              sourceProjectName: activeProject?.name,
              createdAt: bg.updatedAt,
            };
            await saveMusicLibraryTrack(entry);
            await saveBackgroundAudio({ ...bg, libraryTrackId: trackId });
            if (!cancelled) {
              setBackgroundAudio({ ...bg, libraryTrackId: trackId });
              await refreshLibrary();
            }
          }
        }
      } catch {
        // Ignore transient hydration issues
      }
    }

    void loadBg();
    return () => {
      cancelled = true;
    };
  }, [activeProject?.name, projectId, refreshLibrary]);

  const activeBackgroundAudio = projectId ? backgroundAudio : null;

  const persistProjectTrack = useCallback(
    async (track: BackgroundAudioTrack) => {
      await saveBackgroundAudio(track);
      setBackgroundAudio(track);
      await onStorageChanged();
    },
    [onStorageChanged],
  );

  const saveTrackToLibrary = useCallback(
    async (entry: SavedMusicTrack) => {
      await saveMusicLibraryTrack(entry);
      await refreshLibrary();
      await onStorageChanged();
    },
    [onStorageChanged, refreshLibrary],
  );

  const uploadLibraryMusicTrack = useCallback(
    async (file: File): Promise<SavedMusicTrack | null> => {
      if (!file.type.startsWith('audio/')) {
        onError({
          title: 'Invalid Audio File',
          stage: 'validate-file',
          message: 'Please choose a valid audio file (MP3, WAV, M4A, or OGG).',
          suggestion: 'Select a standard audio track file.',
        });
        return null;
      }
      onError(null);
      const duration = await measureAudioBlobDuration(file);
      const entry: SavedMusicTrack = {
        id: createId('bgm'),
        title: file.name.replace(/\.[^/.]+$/, '') || 'Uploaded Track',
        fileName: file.name,
        mimeType: file.type || 'audio/mpeg',
        duration,
        size: file.size,
        blob: file,
        source: 'uploaded',
        sourceProjectName: activeProject?.name,
        createdAt: Date.now(),
      };
      await saveTrackToLibrary(entry);
      return entry;
    },
    [activeProject?.name, onError, saveTrackToLibrary],
  );

  const uploadBackgroundAudio = useCallback(
    async (file: File) => {
      const saved = await uploadLibraryMusicTrack(file);
      if (!saved || !projectId) return;
      await persistProjectTrack({
        projectId,
        libraryTrackId: saved.id,
        fileName: saved.fileName,
        mimeType: saved.mimeType,
        duration: saved.duration,
        volume: activeBackgroundAudio?.volume ?? 0.22,
        muted: false,
        blob: saved.blob,
        source: 'uploaded',
        updatedAt: Date.now(),
      });
    },
    [activeBackgroundAudio, persistProjectTrack, projectId, uploadLibraryMusicTrack],
  );

  const applySavedMusicTrack = useCallback(
    async (track: SavedMusicTrack) => {
      if (!projectId) return;
      onError(null);
      await persistProjectTrack({
        projectId,
        libraryTrackId: track.id,
        fileName: track.title,
        mimeType: track.mimeType,
        duration: track.duration,
        volume: activeBackgroundAudio?.volume ?? 0.22,
        muted: false,
        blob: track.blob,
        source: track.source,
        model: track.model,
        prompt: track.prompt,
        interactionId: track.interactionId,
        updatedAt: Date.now(),
      });
    },
    [activeBackgroundAudio, onError, persistProjectTrack, projectId],
  );

  const applyRoyaltyFreeBed = useCallback(
    async (preset: RoyaltyFreeBedPreset) => {
      if (!projectId || !activeProject) return;
      onError(null);
      setApplyingBedId(preset.id);
      try {
        const rendered = await synthesizeRoyaltyFreeBed(
          preset,
          Math.max(20, activeProject.duration),
        );
        await persistProjectTrack({
          projectId,
          fileName: rendered.fileName,
          mimeType: 'audio/wav',
          duration: rendered.duration,
          volume: activeBackgroundAudio?.volume ?? 0.22,
          muted: false,
          blob: rendered.blob,
          source: 'builtin-bed',
          model: 'built-in-procedural',
          prompt: preset.vibe,
          updatedAt: Date.now(),
        });
      } catch (err) {
        onError(
          toAiErrorFeedback(err, 'Music Bed Synthesis Failed', 'synthesize-bed'),
        );
      } finally {
        setApplyingBedId(null);
      }
    },
    [activeBackgroundAudio, activeProject, onError, persistProjectTrack, projectId],
  );

  const generateAiBackgroundMusic = useCallback(
    async (options: {
      prompt: string;
      model: MusicGeneratorModel;
      energy: MusicEnergy;
      targetDurationSeconds?: number;
      isRefinement?: boolean;
    }): Promise<boolean> => {
      if (!projectId || !activeProject) return false;
      const trimmed = options.prompt.trim();
      if (!trimmed) {
        onError({
          title: 'Missing Music Prompt',
          stage: 'validate-input',
          message: 'Describe the instrumental beat or choose a style preset first.',
          suggestion: 'Click a style chip or "Match My Video" to fill a prompt.',
        });
        return false;
      }

      onError(null);
      setMusicSteps([]);
      setMusicStatus('Starting Lyria instrumental generation...');
      const appendStep = (step: string) =>
        setMusicSteps((prev) => [...prev.slice(-4), step]);

      try {
        const durationSeconds =
          options.model === 'lyria-3-clip-preview'
            ? 30
            : options.targetDurationSeconds ?? activeProject.duration;

        const result = await requestLyriaInstrumental({
          prompt: trimmed,
          model: options.model,
          energy: options.energy,
          durationSeconds,
          previousInteractionId: options.isRefinement
            ? activeBackgroundAudio?.interactionId
            : undefined,
          isRefinement: options.isRefinement,
          onStatus: setMusicStatus,
          onTrace: appendStep,
        });

        const duration = await measureAudioBlobDuration(result.blob);
        const ext = result.mimeType.includes('wav') ? 'wav' : 'mp3';
        const shortLabel = trimmed.slice(0, 34).replace(/[^\w\s-]/g, '').trim();
        const title = `${result.model === 'lyria-4' ? 'Lyria 4' : 'Lyria 3'} - ${shortLabel || 'Instrumental Beat'}`;
        const fileName = `${title}.${ext}`;
        const libraryTrackId = createId('bgm');

        await saveTrackToLibrary({
          id: libraryTrackId,
          title,
          fileName,
          mimeType: result.mimeType,
          duration,
          size: result.blob.size,
          blob: result.blob,
          source: 'ai-lyria',
          model: result.model,
          prompt: trimmed,
          interactionId: result.interactionId,
          sourceProjectName: activeProject.name,
          createdAt: Date.now(),
        });

        await persistProjectTrack({
          projectId,
          libraryTrackId,
          fileName: title,
          mimeType: result.mimeType,
          duration,
          volume: activeBackgroundAudio?.volume ?? 0.22,
          muted: false,
          blob: result.blob,
          source: 'ai-lyria',
          model: result.model,
          prompt: trimmed,
          interactionId: result.interactionId,
          updatedAt: Date.now(),
        });

        appendStep(
          `Saved to Background Audio folder (${duration.toFixed(1)}s) and applied to A2.`,
        );
        return true;
      } catch (err) {
        const fb = toAiErrorFeedback(
          err,
          'AI Music Generation Failed',
          'call-lyria',
        );
        console.error('[CutReel AI Music] Final Error:', fb, err);
        appendStep(`Failed at ${fb.stage}: ${fb.message}`);
        onError(fb);
        return false;
      } finally {
        setMusicStatus(null);
      }
    },
    [
      activeBackgroundAudio,
      activeProject,
      onError,
      persistProjectTrack,
      projectId,
      saveTrackToLibrary,
    ],
  );

  const renameSavedMusicTrack = useCallback(
    async (id: string, title: string) => {
      await renameMusicLibraryTrack(id, title);
      await refreshLibrary();
    },
    [refreshLibrary],
  );

  const deleteSavedMusicTrack = useCallback(
    async (id: string) => {
      await deleteMusicLibraryTrack(id);
      await refreshLibrary();
      await onStorageChanged();
    },
    [onStorageChanged, refreshLibrary],
  );

  const updateBackgroundAudioSettings = useCallback(
    async (patch: Partial<Pick<BackgroundAudioTrack, 'volume' | 'muted'>>) => {
      if (!activeBackgroundAudio) return;
      const updated: BackgroundAudioTrack = {
        ...activeBackgroundAudio,
        ...patch,
        updatedAt: Date.now(),
      };
      setBackgroundAudio(updated);
      await saveBackgroundAudio(updated);
    },
    [activeBackgroundAudio],
  );

  const removeBackgroundAudio = useCallback(async () => {
    if (!projectId) return;
    await deleteBackgroundAudio(projectId);
    setBackgroundAudio(null);
    await onStorageChanged();
  }, [onStorageChanged, projectId]);

  return {
    backgroundAudio: activeBackgroundAudio,
    musicLibrary,
    musicStatus,
    musicSteps,
    applyingBedId,
    uploadBackgroundAudio,
    uploadLibraryMusicTrack,
    applySavedMusicTrack,
    applyRoyaltyFreeBed,
    generateAiBackgroundMusic,
    renameSavedMusicTrack,
    deleteSavedMusicTrack,
    updateBackgroundAudioSettings,
    removeBackgroundAudio,
  };
}
