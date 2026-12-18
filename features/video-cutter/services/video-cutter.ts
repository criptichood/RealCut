import type {
  BackgroundAudioTrack,
  CutClip,
  ExportQuality,
  TimelineSegment,
  VoiceoverAsset,
} from '../types/cutter.types';
import { createId } from '../utils/timecode';
import { isImageSegment } from '../utils/timeline-sequence';
import { exportMergedSingleVideo } from './video-cutter-merged';
import { captureSingleSegment } from './video-cutter-segment';
import {
  type RenderedClipResult,
  setupRenderContext,
  shouldAttachAudioTrack,
} from './video-cutter-utils';

export type { RenderedClipResult };
export { exportMergedSingleVideo };

export interface SegmentCutUpdate {
  clipIndex: number;
  totalClips: number;
  clipTitle: string;
  clipPercent: number;
  overallPercent: number;
}

export async function cutVideoSegments(params: {
  sourceBlob: Blob;
  projectId: string;
  folderId: string;
  segments: TimelineSegment[];
  canvasWidth?: number;
  canvasHeight?: number;
  quality?: ExportQuality;
  projectMutedOriginal?: boolean;
  voiceovers?: Record<string, VoiceoverAsset>;
  backgroundAudio?: BackgroundAudioTrack | null;
  signal?: AbortSignal;
  onProgress?: (update: SegmentCutUpdate) => void;
}): Promise<CutClip[]> {
  const activeSegments = params.segments.filter((seg) => seg.enabled);
  if (activeSegments.length === 0) {
    throw new Error('Enable at least one clip before cutting.');
  }

  const hasVideoSegments = activeSegments.some((seg) => !isImageSegment(seg));
  const includeAudio = shouldAttachAudioTrack({
    segments: activeSegments,
    projectMutedOriginal: params.projectMutedOriginal,
    voiceovers: params.voiceovers,
    backgroundAudio: params.backgroundAudio,
  });

  const env = await setupRenderContext({
    sourceBlob: params.sourceBlob,
    includeAudio,
    hasVideoSegments,
    canvasWidth: params.canvasWidth,
    canvasHeight: params.canvasHeight,
    quality: params.quality ?? 'high',
    projectMutedOriginal: params.projectMutedOriginal,
    voiceovers: params.voiceovers,
    backgroundAudio: params.backgroundAudio,
  });

  try {
    const clips: CutClip[] = [];
    for (let i = 0; i < activeSegments.length; i += 1) {
      const segment = activeSegments[i];
      const rendered = await captureSingleSegment({
        video: env.video,
        canvas: env.canvas,
        ctx: env.ctx,
        stream: env.stream,
        recorderOptions: env.recorderOptions,
        segment,
        onStartAudio: env.mixer
          ? () => env.mixer!.startSegmentAudio(segment)
          : undefined,
        signal: params.signal,
        onProgress: (clipPercent) => {
          const overallPercent = Math.round(
            ((i + clipPercent / 100) / activeSegments.length) * 100,
          );
          params.onProgress?.({
            clipIndex: i + 1,
            totalClips: activeSegments.length,
            clipTitle: segment.title,
            clipPercent,
            overallPercent,
          });
        },
      });

      clips.push({
        id: createId('clip'),
        folderId: params.folderId,
        projectId: params.projectId,
        index: i,
        title: segment.title,
        startTime: segment.startTime,
        endTime: segment.endTime,
        duration: rendered.duration,
        size: rendered.blob.size,
        mimeType: rendered.mimeType,
        width: rendered.width,
        height: rendered.height,
        thumbnailDataUrl: rendered.thumbnailDataUrl,
        videoBlob: rendered.blob,
        createdAt: Date.now(),
      });
    }
    return clips;
  } finally {
    await env.dispose();
  }
}

export async function cutSingleSegment(params: {
  sourceBlob: Blob;
  segment: TimelineSegment;
  canvasWidth?: number;
  canvasHeight?: number;
  quality?: ExportQuality;
  projectMutedOriginal?: boolean;
  voiceovers?: Record<string, VoiceoverAsset>;
  backgroundAudio?: BackgroundAudioTrack | null;
  signal?: AbortSignal;
  onProgress?: (percent: number) => void;
}): Promise<RenderedClipResult> {
  const hasVideoSegments = !isImageSegment(params.segment);
  const includeAudio = shouldAttachAudioTrack({
    segments: [params.segment],
    projectMutedOriginal: params.projectMutedOriginal,
    voiceovers: params.voiceovers,
    backgroundAudio: params.backgroundAudio,
  });

  const env = await setupRenderContext({
    sourceBlob: params.sourceBlob,
    includeAudio,
    hasVideoSegments,
    canvasWidth: params.canvasWidth,
    canvasHeight: params.canvasHeight,
    quality: params.quality ?? 'high',
    projectMutedOriginal: params.projectMutedOriginal,
    voiceovers: params.voiceovers,
    backgroundAudio: params.backgroundAudio,
  });

  try {
    return await captureSingleSegment({
      video: env.video,
      canvas: env.canvas,
      ctx: env.ctx,
      stream: env.stream,
      recorderOptions: env.recorderOptions,
      segment: params.segment,
      onStartAudio: env.mixer
        ? () => env.mixer!.startSegmentAudio(params.segment)
        : undefined,
      signal: params.signal,
      onProgress: params.onProgress,
    });
  } finally {
    await env.dispose();
  }
}

export async function trimSingleClip(params: {
  sourceBlob: Blob;
  trimStart: number;
  trimEnd: number;
  signal?: AbortSignal;
  onProgress?: (percent: number) => void;
}): Promise<RenderedClipResult> {
  const env = await setupRenderContext({
    sourceBlob: params.sourceBlob,
    includeAudio: true,
    hasVideoSegments: true,
    quality: 'high',
  });

  try {
    return await captureSingleSegment({
      video: env.video,
      canvas: env.canvas,
      ctx: env.ctx,
      stream: env.stream,
      recorderOptions: env.recorderOptions,
      segment: {
        id: 'trim',
        title: 'Trim',
        startTime: params.trimStart,
        endTime: params.trimEnd,
        enabled: true,
      },
      signal: params.signal,
      onProgress: params.onProgress,
    });
  } finally {
    await env.dispose();
  }
}
