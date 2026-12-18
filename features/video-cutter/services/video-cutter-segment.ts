import type { TimelineSegment } from '../types/cutter.types';
import { roundTime } from '../utils/timecode';
import {
  getSegmentSourceRange,
  isImageSegment,
} from '../utils/timeline-sequence';
import { drawImageFitted, loadHtmlImage } from './image-media';
import {
  captureCanvasThumbnail,
  type RenderedClipResult,
  seekVideo,
} from './video-cutter-utils';

export async function renderImageHoldDuration(params: {
  image: HTMLImageElement;
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  duration: number;
  onStartAudio?: () => () => void;
  signal?: AbortSignal;
  onProgress?: (elapsedSeconds: number) => void;
}): Promise<void> {
  const { image, canvas, ctx, duration, onStartAudio, signal, onProgress } =
    params;
  if (signal?.aborted) {
    throw new DOMException('Cut operation cancelled.', 'AbortError');
  }

  drawImageFitted(ctx, image, canvas.width, canvas.height);
  const stopAudio = onStartAudio?.();
  const startedAt = performance.now();

  await new Promise<void>((resolve, reject) => {
    let rafId = 0;
    let settled = false;

    const finish = () => {
      if (settled) return;
      settled = true;
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(safetyTimer);
      signal?.removeEventListener('abort', handleAbort);
      stopAudio?.();
      resolve();
    };

    const handleAbort = () => {
      if (settled) return;
      settled = true;
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(safetyTimer);
      stopAudio?.();
      reject(new DOMException('Cut operation cancelled.', 'AbortError'));
    };

    signal?.addEventListener('abort', handleAbort, { once: true });
    const safetyTimer = window.setTimeout(
      finish,
      Math.ceil((duration + 0.5) * 1000),
    );

    const drawTick = () => {
      if (settled) return;
      drawImageFitted(ctx, image, canvas.width, canvas.height);
      const elapsed = Math.min(duration, (performance.now() - startedAt) / 1000);
      onProgress?.(elapsed);
      if (elapsed >= duration - 0.015) {
        onProgress?.(duration);
        finish();
        return;
      }
      rafId = window.requestAnimationFrame(drawTick);
    };

    rafId = window.requestAnimationFrame(drawTick);
  });
}

export async function captureSingleSegment(params: {
  video: HTMLVideoElement | null;
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  stream: MediaStream;
  recorderOptions: MediaRecorderOptions;
  segment: TimelineSegment;
  onStartAudio?: () => () => void;
  signal?: AbortSignal;
  onProgress?: (percent: number) => void;
}): Promise<RenderedClipResult> {
  const {
    video,
    canvas,
    ctx,
    stream,
    recorderOptions,
    segment,
    onStartAudio,
    signal,
    onProgress,
  } = params;

  if (signal?.aborted) {
    throw new DOMException('Cut operation cancelled.', 'AbortError');
  }

  const segmentDuration = Math.max(0.25, segment.endTime - segment.startTime);
  const isImage = isImageSegment(segment);
  let loadedImage: HTMLImageElement | null = null;
  const { sourceStart, sourceEnd } = getSegmentSourceRange(segment);

  if (isImage && segment.imageDataUrl) {
    loadedImage = await loadHtmlImage(segment.imageDataUrl);
    drawImageFitted(ctx, loadedImage, canvas.width, canvas.height);
  } else if (video) {
    await seekVideo(video, sourceStart);
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
  } else {
    throw new Error('Source video is missing for this video segment.');
  }

  const thumbnailDataUrl = captureCanvasThumbnail(canvas);
  const chunks: BlobPart[] = [];
  const recorder = new MediaRecorder(stream, recorderOptions);
  recorder.ondataavailable = (event) => {
    if (event.data && event.data.size > 0) chunks.push(event.data);
  };

  const stopPromise = new Promise<void>((resolve, reject) => {
    recorder.onstop = () => resolve();
    recorder.onerror = () => reject(new Error('Video recording failed.'));
  });

  recorder.start(1000);

  if (loadedImage) {
    try {
      await renderImageHoldDuration({
        image: loadedImage,
        canvas,
        ctx,
        duration: segmentDuration,
        onStartAudio,
        signal,
        onProgress: (elapsed) =>
          onProgress?.(Math.min(100, Math.round((elapsed / segmentDuration) * 100))),
      });
    } finally {
      if (recorder.state !== 'inactive') recorder.stop();
    }
  } else if (video) {
    const stopAudio = onStartAudio?.();
    await video.play();

    await new Promise<void>((resolve, reject) => {
      let rafId = 0;
      let settled = false;

      const finish = () => {
        if (settled) return;
        settled = true;
        window.cancelAnimationFrame(rafId);
        window.clearTimeout(safetyTimer);
        signal?.removeEventListener('abort', handleAbort);
        video.pause();
        stopAudio?.();
        if (recorder.state !== 'inactive') recorder.stop();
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
        reject(new DOMException('Cut operation cancelled.', 'AbortError'));
      };

      signal?.addEventListener('abort', handleAbort, { once: true });
      const safetyTimer = window.setTimeout(
        finish,
        Math.ceil((segmentDuration + 1.5) * 1000),
      );

      const drawTick = () => {
        if (settled) return;
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        const elapsed = Math.max(0, video.currentTime - sourceStart);
        onProgress?.(Math.min(100, Math.round((elapsed / segmentDuration) * 100)));

        if (video.currentTime >= sourceEnd - 0.02 || video.ended) {
          onProgress?.(100);
          finish();
          return;
        }
        rafId = window.requestAnimationFrame(drawTick);
      };

      rafId = window.requestAnimationFrame(drawTick);
    });
  }

  await stopPromise;
  const finalMime =
    recorder.mimeType || recorderOptions.mimeType || 'video/webm';
  return {
    blob: new Blob(chunks, { type: finalMime }),
    mimeType: finalMime,
    duration: roundTime(segmentDuration),
    width: canvas.width,
    height: canvas.height,
    thumbnailDataUrl,
  };
}
