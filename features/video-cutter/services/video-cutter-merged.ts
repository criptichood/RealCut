import type {
  BackgroundAudioTrack,
  ExportQuality,
  SegmentTransitionType,
  TimelineSegment,
  VoiceoverAsset,
} from '../types/cutter.types';
import { roundTime } from '../utils/timecode';
import {
  getSegmentSourceRange,
  isImageSegment,
} from '../utils/timeline-sequence';
import {
  getEffectiveTransitionDuration,
  normalizeTransition,
} from '../utils/transitions';
import { drawImageFitted, loadHtmlImage } from './image-media';
import {
  captureCanvasThumbnail,
  type RenderedClipResult,
  seekVideo,
  setupRenderContext,
  shouldAttachAudioTrack,
} from './video-cutter-utils';
import { renderTransitionFrame } from './video-transitions';

function createBufferCanvas(width: number, height: number) {
  const c = document.createElement('canvas');
  c.width = width;
  c.height = height;
  const ctx = c.getContext('2d', { alpha: false });
  if (ctx) {
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
  }
  return { canvas: c, ctx };
}

/**
 * Renders all enabled segments into one continuous playable video without ever
 * pausing the MediaRecorder (preventing encoder keyframe resets, blinking, and
 * macroblock blurriness at clip boundaries). Supports seamless straight cuts
 * and real 2-layer Canvas transitions between any combination of video/image clips.
 */
export async function exportMergedSingleVideo(params: {
  sourceBlob: Blob;
  segments: TimelineSegment[];
  canvasWidth?: number;
  canvasHeight?: number;
  quality?: ExportQuality;
  projectMutedOriginal?: boolean;
  voiceovers?: Record<string, VoiceoverAsset>;
  backgroundAudio?: BackgroundAudioTrack | null;
  signal?: AbortSignal;
  onProgress?: (percent: number) => void;
}): Promise<RenderedClipResult> {
  const activeSegments = params.segments.filter((seg) => seg.enabled);
  if (activeSegments.length === 0) {
    throw new Error('Enable at least one clip before exporting.');
  }

  const totalDuration = activeSegments.reduce(
    (sum, s) => sum + Math.max(0.25, s.endTime - s.startTime),
    0,
  );
  const hasVideoSegments = activeSegments.some((seg) => !isImageSegment(seg));
  const includeAudio = shouldAttachAudioTrack({
    segments: activeSegments,
    projectMutedOriginal: params.projectMutedOriginal,
    voiceovers: params.voiceovers,
    backgroundAudio: params.backgroundAudio,
  });

  // Preload all image slides upfront so transitions never hitch waiting for image decode.
  const preloadedImages = new Map<string, HTMLImageElement>();
  for (const seg of activeSegments) {
    if (isImageSegment(seg) && seg.imageDataUrl) {
      const img = await loadHtmlImage(seg.imageDataUrl);
      preloadedImages.set(seg.id, img);
    }
  }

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

  const fromBuf = createBufferCanvas(env.canvas.width, env.canvas.height);
  const toBuf = createBufferCanvas(env.canvas.width, env.canvas.height);

  try {
    const firstSeg = activeSegments[0];
    if (isImageSegment(firstSeg)) {
      const img = preloadedImages.get(firstSeg.id);
      if (img) drawImageFitted(env.ctx, img, env.canvas.width, env.canvas.height);
    } else if (env.video) {
      const { sourceStart } = getSegmentSourceRange(firstSeg);
      await seekVideo(env.video, sourceStart);
      env.ctx.drawImage(env.video, 0, 0, env.canvas.width, env.canvas.height);
    }
    const thumbnailDataUrl = captureCanvasThumbnail(env.canvas);

    const chunks: BlobPart[] = [];
    const recorder = new MediaRecorder(env.stream, env.recorderOptions);
    recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) chunks.push(ev.data);
    };
    const stopPromise = new Promise<void>((resolve, reject) => {
      recorder.onstop = () => resolve();
      recorder.onerror = () => reject(new Error('Single video export failed.'));
    });

    recorder.start(1000);
    let completedDuration = 0;

    for (let i = 0; i < activeSegments.length; i += 1) {
      if (params.signal?.aborted) {
        if (recorder.state !== 'inactive') recorder.stop();
        throw new DOMException('Export cancelled.', 'AbortError');
      }

      const segment = activeSegments[i];
      const prevSeg = i > 0 ? activeSegments[i - 1] : null;
      const segDuration = Math.max(0.25, segment.endTime - segment.startTime);
      const incomingTransitionType: SegmentTransitionType = prevSeg
        ? normalizeTransition(prevSeg.transitionOut).type
        : 'none';
      const transitionDur = prevSeg
        ? getEffectiveTransitionDuration(prevSeg, segment)
        : 0;

      // Capture outgoing frame right before the new segment starts so transitions
      // blend cleanly from the exact last rendered frame.
      if (prevSeg && fromBuf.ctx) {
        fromBuf.ctx.drawImage(env.canvas, 0, 0, env.canvas.width, env.canvas.height);
      }

      if (isImageSegment(segment)) {
        if (env.video && !env.video.paused) env.video.pause();
        const img = preloadedImages.get(segment.id);
        if (img && toBuf.ctx) {
          drawImageFitted(toBuf.ctx, img, env.canvas.width, env.canvas.height);
        }

        const stopAudio = env.mixer?.startSegmentAudio(segment);
        const startedAt = performance.now();

        await new Promise<void>((resolve, reject) => {
          let rafId = 0;
          let settled = false;

          const finish = () => {
            if (settled) return;
            settled = true;
            window.cancelAnimationFrame(rafId);
            window.clearTimeout(safetyTimer);
            params.signal?.removeEventListener('abort', handleAbort);
            stopAudio?.();
            resolve();
          };

          const handleAbort = () => {
            if (settled) return;
            settled = true;
            window.cancelAnimationFrame(rafId);
            window.clearTimeout(safetyTimer);
            stopAudio?.();
            if (recorder.state !== 'inactive') recorder.stop();
            reject(new DOMException('Export cancelled.', 'AbortError'));
          };

          params.signal?.addEventListener('abort', handleAbort, { once: true });
          const safetyTimer = window.setTimeout(
            finish,
            Math.ceil((segDuration + 0.6) * 1000),
          );

          const tick = () => {
            if (settled) return;
            const elapsed = Math.min(
              segDuration,
              (performance.now() - startedAt) / 1000,
            );

            if (transitionDur > 0 && elapsed < transitionDur && incomingTransitionType !== 'none') {
              renderTransitionFrame({
                ctx: env.ctx,
                width: env.canvas.width,
                height: env.canvas.height,
                fromBuffer: fromBuf.canvas,
                toBuffer: toBuf.canvas,
                type: incomingTransitionType,
                progress: elapsed / transitionDur,
              });
            } else if (img) {
              drawImageFitted(env.ctx, img, env.canvas.width, env.canvas.height);
            }

            const pct = Math.min(
              99,
              Math.round(((completedDuration + elapsed) / totalDuration) * 100),
            );
            params.onProgress?.(pct);

            if (elapsed >= segDuration - 0.015) {
              finish();
              return;
            }
            rafId = window.requestAnimationFrame(tick);
          };

          rafId = window.requestAnimationFrame(tick);
        });
      } else if (env.video) {
        const video = env.video;
        const { sourceStart, sourceEnd } = getSegmentSourceRange(segment);
        const isContiguousFromPrevVideo =
          Boolean(prevSeg) &&
          !isImageSegment(prevSeg) &&
          Math.abs(getSegmentSourceRange(prevSeg!).sourceEnd - sourceStart) <= 0.14;

        // Only seek when truly non-contiguous (reordered, deleted gap, or after image).
        // Never pause MediaRecorder during a seek: keep the last crisp canvas frame visible
        // for the ~30ms local seek so there is zero blink or encoder keyframe drop.
        const needsSeek =
          i === 0 ||
          (!isContiguousFromPrevVideo &&
            Math.abs(video.currentTime - sourceStart) > 0.12);

        if (needsSeek) {
          video.pause();
          await seekVideo(video, sourceStart);
        }

        const stopAudio = env.mixer?.startSegmentAudio(segment);
        if (video.paused) await video.play();
        const segPlayStartMs = performance.now();

        await new Promise<void>((resolve, reject) => {
          let rafId = 0;
          let settled = false;

          const finishSeg = () => {
            if (settled) return;
            settled = true;
            window.cancelAnimationFrame(rafId);
            window.clearTimeout(safetyTimer);
            params.signal?.removeEventListener('abort', handleAbort);
            stopAudio?.();
            resolve();
          };

          const handleAbort = () => {
            if (settled) return;
            settled = true;
            window.cancelAnimationFrame(rafId);
            window.clearTimeout(safetyTimer);
            video.pause();
            stopAudio?.();
            if (recorder.state !== 'inactive') recorder.stop();
            reject(new DOMException('Export cancelled.', 'AbortError'));
          };

          params.signal?.addEventListener('abort', handleAbort, { once: true });
          const safetyTimer = window.setTimeout(
            finishSeg,
            Math.ceil((segDuration + 1.5) * 1000),
          );

          const tick = () => {
            if (settled) return;
            const elapsedClock = (performance.now() - segPlayStartMs) / 1000;

            if (
              transitionDur > 0 &&
              elapsedClock < transitionDur &&
              incomingTransitionType !== 'none' &&
              toBuf.ctx
            ) {
              toBuf.ctx.drawImage(video, 0, 0, env.canvas.width, env.canvas.height);
              renderTransitionFrame({
                ctx: env.ctx,
                width: env.canvas.width,
                height: env.canvas.height,
                fromBuffer: fromBuf.canvas,
                toBuffer: toBuf.canvas,
                type: incomingTransitionType,
                progress: elapsedClock / transitionDur,
              });
            } else {
              env.ctx.drawImage(video, 0, 0, env.canvas.width, env.canvas.height);
            }

            const segElapsed = Math.max(
              0,
              Math.min(segDuration, video.currentTime - sourceStart),
            );
            const pct = Math.min(
              99,
              Math.round(((completedDuration + segElapsed) / totalDuration) * 100),
            );
            params.onProgress?.(pct);

            if (video.currentTime >= sourceEnd - 0.015 || video.ended) {
              finishSeg();
              return;
            }
            rafId = window.requestAnimationFrame(tick);
          };

          rafId = window.requestAnimationFrame(tick);
        });
      }

      completedDuration += segDuration;
    }

    if (env.video) env.video.pause();
    if (recorder.state !== 'inactive') recorder.stop();
    await stopPromise;
    params.onProgress?.(100);

    const finalMime =
      recorder.mimeType || env.recorderOptions.mimeType || 'video/webm';
    return {
      blob: new Blob(chunks, { type: finalMime }),
      mimeType: finalMime,
      duration: roundTime(totalDuration),
      width: env.canvas.width,
      height: env.canvas.height,
      thumbnailDataUrl,
    };
  } finally {
    await env.dispose();
  }
}
