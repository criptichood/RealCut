import type { TimelineSegment } from '../types/cutter.types';
import {
  getSegmentSourceRange,
  isImageSegment,
} from '../utils/timeline-sequence';
import { imageDataUrlToVisionBase64 } from './image-media';
import { seekVideo, waitForLoadedData } from './video-cutter-utils';

/**
 * Extracts crisp JPEG keyframes per shot (directly from image slides, or 1-3
 * frames from each video segment's exact source range) for Gemini vision analysis.
 */
export async function extractSegmentKeyframes(
  sourceBlob: Blob,
  segments: TimelineSegment[],
): Promise<{
  frames: Record<string, string[]>;
  totalFrames: number;
  approxKB: number;
}> {
  if (segments.length === 0) return { frames: {}, totalFrames: 0, approxKB: 0 };

  const cappedSegments = segments.slice(0, 24);
  const frames: Record<string, string[]> = {};
  let totalFrames = 0;
  let totalChars = 0;

  for (const seg of cappedSegments) {
    if (isImageSegment(seg) && seg.imageDataUrl) {
      const b64 = await imageDataUrlToVisionBase64(seg.imageDataUrl, 768);
      if (b64) {
        frames[seg.id] = [b64];
        totalFrames += 1;
        totalChars += b64.length;
      }
    }
  }

  const videoSegments = cappedSegments.filter((seg) => !isImageSegment(seg));
  if (videoSegments.length === 0 || sourceBlob.size === 0) {
    return { frames, totalFrames, approxKB: Math.round(totalChars / 1024) };
  }

  const objectUrl = URL.createObjectURL(sourceBlob);
  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.preload = 'auto';
  video.src = objectUrl;

  try {
    await waitForLoadedData(video);
    const srcW = video.videoWidth || 640;
    const srcH = video.videoHeight || 360;
    const targetW = Math.min(640, srcW);
    const targetH = Math.max(96, Math.round((targetW * srcH) / Math.max(1, srcW)));

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) return { frames, totalFrames, approxKB: Math.round(totalChars / 1024) };

    const ratios =
      videoSegments.length <= 8
        ? [0.15, 0.5, 0.85]
        : videoSegments.length <= 12
          ? [0.25, 0.75]
          : [0.5];

    const maxVideoTime = Math.max(0, (video.duration || 0) - 0.05);

    for (const seg of videoSegments) {
      const { sourceStart, sourceEnd } = getSegmentSourceRange(seg);
      const segDuration = Math.max(0.1, sourceEnd - sourceStart);
      const list: string[] = [];

      for (const ratio of ratios) {
        const sampleTime = sourceStart + segDuration * ratio;
        const clampedTime = Math.min(
          Math.max(0, sampleTime),
          maxVideoTime > 0 ? maxVideoTime : sourceEnd,
        );
        await seekVideo(video, clampedTime);
        ctx.drawImage(video, 0, 0, targetW, targetH);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.72);
        const commaIdx = dataUrl.indexOf(',');
        if (commaIdx !== -1) {
          const b64 = dataUrl.slice(commaIdx + 1);
          list.push(b64);
          totalFrames += 1;
          totalChars += b64.length;
        }
      }

      if (list.length > 0) frames[seg.id] = list;
    }

    return { frames, totalFrames, approxKB: Math.round(totalChars / 1024) };
  } finally {
    video.pause();
    video.removeAttribute('src');
    video.load();
    URL.revokeObjectURL(objectUrl);
  }
}
