'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  deleteVoiceover,
  listVoiceoversByProject,
  saveVoiceover,
} from '../services/indexed-db';
import {
  type AiErrorFeedback,
  type PlannedNarrationSummary,
  requestFitScript,
  requestPlannedNarration,
  requestVoiceoverTts,
  toAiErrorFeedback,
} from '../services/segment-frames';
import type {
  ScriptPlannerModel,
  TimelineSegment,
  VideoNarrationGoal,
  VideoProject,
  VoiceoverAsset,
  VoiceoverModel,
  VoiceoverVoice,
} from '../types/cutter.types';
import {
  base64ToAudioBlob,
  measureAudioBlobDuration,
  resolveClipPosition,
  runConcurrentTaskPool,
} from '../utils/speech-timing';
import { useBackgroundMusic } from './use-background-music';

export interface BatchVoiceoverProgress {
  isRunning: boolean;
  currentIndex: number;
  total: number;
  currentTitle: string;
}

const IDLE_BATCH_PROGRESS: BatchVoiceoverProgress = {
  isRunning: false,
  currentIndex: 0,
  total: 0,
  currentTitle: '',
};

function validationError(
  title: string,
  stage: string,
  message: string,
  suggestion: string,
): AiErrorFeedback {
  return { title, stage, message, suggestion };
}

export function useProjectAudio(params: {
  activeProject: VideoProject | null;
  onUpdateSegmentMeta: (
    segmentId: string,
    patch: Partial<TimelineSegment>,
  ) => void;
  onStorageChanged: () => Promise<unknown>;
}) {
  const { activeProject, onUpdateSegmentMeta, onStorageChanged } = params;
  const projectId = activeProject?.id ?? null;

  const [voiceovers, setVoiceovers] = useState<Record<string, VoiceoverAsset>>(
    {},
  );
  const [generatingSegmentId, setGeneratingSegmentId] = useState<string | null>(
    null,
  );
  const [fittingSegmentId, setFittingSegmentId] = useState<string | null>(null);
  const [planningStatus, setPlanningStatus] = useState<string | null>(null);
  const [planningSteps, setPlanningSteps] = useState<string[]>([]);
  const [batchProgress, setBatchProgress] =
    useState<BatchVoiceoverProgress>(IDLE_BATCH_PROGRESS);
  const [audioErrorDetail, setAudioErrorDetail] =
    useState<AiErrorFeedback | null>(null);
  const audioError = audioErrorDetail?.message ?? null;

  const bgMusic = useBackgroundMusic({
    activeProject,
    onStorageChanged,
    onError: setAudioErrorDetail,
  });

  useEffect(() => {
    if (!projectId) return;
    let cancelled = false;

    async function loadVoiceovers() {
      try {
        const voList = await listVoiceoversByProject(projectId!);
        if (cancelled) return;
        const map: Record<string, VoiceoverAsset> = {};
        for (const item of voList) {
          map[item.segmentId] = item;
        }
        setVoiceovers(map);
      } catch {
        // Ignore transient hydration issues
      }
    }

    void loadVoiceovers();
    return () => {
      cancelled = true;
    };
  }, [projectId]);

  const activeVoiceovers = projectId ? voiceovers : {};

  const fitScriptToClip = useCallback(
    async (
      segment: TimelineSegment,
      options?: {
        scriptOverride?: string;
        style?: string;
        contextBefore?: string;
        contextAfter?: string;
      },
    ): Promise<string | null> => {
      const script = (
        options?.scriptOverride ??
        segment.voiceoverScript ??
        ''
      ).trim();
      if (!script) return null;

      setAudioErrorDetail(null);
      setFittingSegmentId(segment.id);
      try {
        const clipDuration = Math.max(0.5, segment.endTime - segment.startTime);
        const fittedScript = await requestFitScript({
          script,
          targetDurationSeconds: clipDuration,
          style: options?.style ?? segment.voiceoverStyle ?? '',
          contextBefore: options?.contextBefore ?? '',
          contextAfter: options?.contextAfter ?? '',
        });

        onUpdateSegmentMeta(segment.id, { voiceoverScript: fittedScript });
        return fittedScript;
      } catch (err) {
        const fb = toAiErrorFeedback(err, 'Script Fitting Failed', 'fit-script');
        console.error('[CutReel AI FitScript] Error:', fb, err);
        setAudioErrorDetail(fb);
        return null;
      } finally {
        setFittingSegmentId(null);
      }
    },
    [onUpdateSegmentMeta],
  );

  const generateClipVoiceover = useCallback(
    async (
      segment: TimelineSegment,
      options: {
        script: string;
        voice: VoiceoverVoice;
        model: VoiceoverModel;
        style: string;
        clipPosition?: 'solo' | 'opening' | 'middle' | 'closing';
      },
    ): Promise<VoiceoverAsset | null> => {
      if (!projectId) return null;
      const trimmed = options.script.trim();
      if (!trimmed) {
        setAudioErrorDetail(validationError('Missing Script', 'validate-input', 'Enter a voiceover script before generating audio.', 'Type a script or run Step 1 (Draft Script) first.'));
        return null;
      }

      setAudioErrorDetail(null);
      setGeneratingSegmentId(segment.id);
      try {
        const clipDuration = Math.max(0.5, segment.endTime - segment.startTime);
        const { audioBase64, mimeType } = await requestVoiceoverTts({
          text: trimmed,
          voice: options.voice,
          model: options.model,
          style: options.style,
          clipPosition: options.clipPosition ?? 'solo',
          targetDurationSeconds: clipDuration,
        });

        const blob = base64ToAudioBlob(audioBase64, mimeType);
        const duration = await measureAudioBlobDuration(blob);

        const asset: VoiceoverAsset = {
          segmentId: segment.id,
          projectId,
          blob,
          mimeType,
          duration,
          voice: options.voice,
          model: options.model,
          script: trimmed,
          style: options.style,
          createdAt: Date.now(),
        };

        await saveVoiceover(asset);
        setVoiceovers((prev) => ({ ...prev, [segment.id]: asset }));
        onUpdateSegmentMeta(segment.id, {
          voiceoverScript: trimmed,
          voiceoverVoice: options.voice,
          voiceoverStyle: options.style,
          voiceoverModel: options.model,
          voiceoverDuration: duration,
        });
        await onStorageChanged();
        return asset;
      } catch (err) {
        const fb = toAiErrorFeedback(
          err,
          `Voiceover Failed (${segment.title})`,
          'call-gemini-tts',
        );
        console.error(`[CutReel AI TTS] Failed on ${segment.title}:`, fb, err);
        setAudioErrorDetail(fb);
        return null;
      } finally {
        setGeneratingSegmentId(null);
      }
    },
    [onStorageChanged, onUpdateSegmentMeta, projectId],
  );

  const generateAllVoiceovers = useCallback(
    async (options: {
      voice: VoiceoverVoice;
      model: VoiceoverModel;
      style: string;
    }) => {
      if (!activeProject) return;
      const scriptedSegments = activeProject.segments.filter(
        (seg) => seg.enabled && seg.voiceoverScript?.trim(),
      );
      if (scriptedSegments.length === 0) {
        setAudioErrorDetail(validationError('No Scripts Ready', 'validate-input', 'Add or draft a script for at least one active clip first.', 'Run Step 1 (Analyze Video & Draft Script) before generating audio.'));
        return;
      }

      setAudioErrorDetail(null);
      setBatchProgress({
        isRunning: true,
        currentIndex: 0,
        total: scriptedSegments.length,
        currentTitle: scriptedSegments[0].title,
      });

      try {
        let completed = 0;
        await runConcurrentTaskPool(scriptedSegments, 3, async (seg, idx) => {
          const asset = await generateClipVoiceover(seg, {
            script: seg.voiceoverScript ?? '',
            voice: options.voice,
            model: options.model,
            style: seg.voiceoverStyle?.trim() || options.style,
            clipPosition: resolveClipPosition(idx, scriptedSegments.length),
          });
          if (!asset) return false;
          completed += 1;
          setBatchProgress({
            isRunning: true,
            currentIndex: completed,
            total: scriptedSegments.length,
            currentTitle: seg.title,
          });
          return true;
        });
      } finally {
        setBatchProgress(IDLE_BATCH_PROGRESS);
      }
    },
    [activeProject, generateClipVoiceover],
  );

  const planVideoNarration = useCallback(
    async (options: {
      brief: string;
      goal: VideoNarrationGoal;
      model: ScriptPlannerModel;
      includeFrames: boolean;
      forceMultiFrame?: boolean;
    }): Promise<PlannedNarrationSummary | null> => {
      if (!activeProject) return null;
      const enabledSegments = activeProject.segments.filter((s) => s.enabled);
      if (enabledSegments.length === 0) {
        setAudioErrorDetail(validationError('No Active Clips', 'validate-segments', 'Enable at least one clip before drafting a script.', 'Check at least one shot in the left Shots panel.'));
        return null;
      }

      setAudioErrorDetail(null);
      setPlanningSteps([]);
      setPlanningStatus('Preparing video analysis...');
      const appendStep = (step: string) =>
        setPlanningSteps((prev) => [...prev.slice(-5), step]);

      try {
        const planned = await requestPlannedNarration({
          projectName: activeProject.name,
          sourceBlob: activeProject.videoBlob,
          segments: enabledSegments,
          brief: options.brief,
          goal: options.goal,
          model: options.model,
          includeFrames: options.includeFrames,
          forceMultiFrame: options.forceMultiFrame,
          onStatus: setPlanningStatus,
          onTrace: appendStep,
        });

        for (const item of planned.segments) {
          if (!item.segmentId || !item.script) continue;
          onUpdateSegmentMeta(item.segmentId, {
            voiceoverScript: item.script,
            voiceoverStyle: item.deliveryTone || planned.recommendedStyle,
            sceneSummary: item.sceneSummary || undefined,
            onScreenText: item.onScreenText || undefined,
            soundCue: item.soundCue || undefined,
          });
        }

        appendStep(
          `Script ready for ${planned.segments.length} shots (${planned.elapsedMs ? `${(planned.elapsedMs / 1000).toFixed(1)}s` : 'done'}). Review below before generating audio.`,
        );

        return {
          modelUsed: planned.modelUsed,
          analysisMode: planned.analysisMode,
          elapsedMs: planned.elapsedMs,
          fallbackNotice: planned.fallbackNotice,
          inferredContext: planned.inferredContext,
          recommendedStyle: planned.recommendedStyle,
          segmentCount: planned.segments.length,
        };
      } catch (err) {
        const fb = toAiErrorFeedback(err, 'Script Drafting Failed', 'plan-script');
        console.error('[CutReel AI Script] Final Error:', fb, err);
        appendStep(`Failed at ${fb.stage}: ${fb.message}`);
        setAudioErrorDetail(fb);
        return null;
      } finally {
        setPlanningStatus(null);
      }
    },
    [activeProject, onUpdateSegmentMeta],
  );

  const saveCustomClipVoiceover = useCallback(
    async (
      segment: TimelineSegment,
      params: {
        blob: Blob;
        source: 'recorded' | 'uploaded';
        label: string;
      },
    ): Promise<VoiceoverAsset | null> => {
      if (!projectId) return null;
      setAudioErrorDetail(null);
      try {
        const duration = await measureAudioBlobDuration(params.blob);
        const asset: VoiceoverAsset = {
          segmentId: segment.id,
          projectId,
          blob: params.blob,
          mimeType: params.blob.type || 'audio/webm',
          duration,
          source: params.source,
          label: params.label,
          voice: segment.voiceoverVoice ?? 'Kore',
          model: segment.voiceoverModel ?? 'gemini-3.8-flash-lite-tts',
          script: segment.voiceoverScript ?? '',
          style: segment.voiceoverStyle ?? '',
          createdAt: Date.now(),
        };
        await saveVoiceover(asset);
        setVoiceovers((prev) => ({ ...prev, [segment.id]: asset }));
        onUpdateSegmentMeta(segment.id, { voiceoverDuration: duration });
        await onStorageChanged();
        return asset;
      } catch (err) {
        setAudioErrorDetail(
          toAiErrorFeedback(err, 'Save Audio Failed', 'save-custom-audio'),
        );
        return null;
      }
    },
    [onStorageChanged, onUpdateSegmentMeta, projectId],
  );

  const removeClipVoiceover = useCallback(
    async (segmentId: string) => {
      await deleteVoiceover(segmentId);
      setVoiceovers((prev) => {
        const next = { ...prev };
        delete next[segmentId];
        return next;
      });
      onUpdateSegmentMeta(segmentId, { voiceoverDuration: undefined });
      await onStorageChanged();
    },
    [onStorageChanged, onUpdateSegmentMeta],
  );

  return {
    voiceovers: activeVoiceovers,
    backgroundAudio: bgMusic.backgroundAudio,
    musicLibrary: bgMusic.musicLibrary,
    musicStatus: bgMusic.musicStatus,
    musicSteps: bgMusic.musicSteps,
    applyingBedId: bgMusic.applyingBedId,
    generatingSegmentId,
    fittingSegmentId,
    planningStatus,
    planningSteps,
    batchProgress,
    audioError,
    audioErrorDetail,
    clearAudioError: () => setAudioErrorDetail(null),
    fitScriptToClip,
    planVideoNarration,
    generateClipVoiceover,
    generateAllVoiceovers,
    saveCustomClipVoiceover,
    removeClipVoiceover,
    uploadBackgroundAudio: bgMusic.uploadBackgroundAudio,
    uploadLibraryMusicTrack: bgMusic.uploadLibraryMusicTrack,
    applySavedMusicTrack: bgMusic.applySavedMusicTrack,
    applyRoyaltyFreeBed: bgMusic.applyRoyaltyFreeBed,
    generateAiBackgroundMusic: bgMusic.generateAiBackgroundMusic,
    renameSavedMusicTrack: bgMusic.renameSavedMusicTrack,
    deleteSavedMusicTrack: bgMusic.deleteSavedMusicTrack,
    updateBackgroundAudioSettings: bgMusic.updateBackgroundAudioSettings,
    removeBackgroundAudio: bgMusic.removeBackgroundAudio,
  };
}
