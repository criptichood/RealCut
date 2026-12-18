import type {
  BackgroundAudioTrack,
  ExportQuality,
  TimelineSegment,
  VoiceoverAsset,
} from '../types/cutter.types';

export interface RenderedClipResult {
  blob: Blob;
  mimeType: string;
  duration: number;
  width: number;
  height: number;
  thumbnailDataUrl: string;
}

export function selectSupportedMimeType(hasAudio: boolean): string {
  if (typeof MediaRecorder === 'undefined') {
    throw new Error('MediaRecorder API is not supported in this browser.');
  }

  // Prefer H.264 High / Main profiles over Constrained Baseline so text and
  // transitions stay sharp without macroblocking.
  const candidates = hasAudio
    ? [
        'video/mp4;codecs=avc1.640028,mp4a.40.2',
        'video/mp4;codecs=avc1.4D4028,mp4a.40.2',
        'video/mp4;codecs=avc1.64001F,mp4a.40.2',
        'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
        'video/mp4',
        'video/webm;codecs=vp9,opus',
        'video/webm;codecs=vp8,opus',
        'video/webm',
      ]
    : [
        'video/mp4;codecs=avc1.640028',
        'video/mp4;codecs=avc1.4D4028',
        'video/mp4;codecs=avc1.64001F',
        'video/mp4;codecs=avc1.42E01E',
        'video/mp4',
        'video/webm;codecs=vp9',
        'video/webm;codecs=vp8',
        'video/webm',
      ];

  for (const mime of candidates) {
    if (MediaRecorder.isTypeSupported(mime)) {
      return mime;
    }
  }
  return '';
}

/**
 * Computes a resolution- and quality-aware bitrate suitable for single-pass
 * browser MediaRecorder encoding so sharp UI text and clip transitions never
 * turn blurry or depixelated.
 */
export function computeTargetVideoBitrate(params: {
  sourceBlob: Blob;
  sourceDuration: number;
  width: number;
  height: number;
  hasAudio: boolean;
  quality?: ExportQuality;
}): number {
  const { sourceBlob, sourceDuration, width, height, hasAudio } = params;
  const quality = params.quality ?? 'high';
  const pixels = Math.max(1, width * height);

  const resFloor =
    pixels >= 1_800_000
      ? quality === 'max'
        ? 9_000_000
        : quality === 'high'
          ? 5_200_000
          : 3_000_000
      : pixels >= 850_000
        ? quality === 'max'
          ? 6_000_000
          : quality === 'high'
            ? 3_600_000
            : 2_200_000
        : quality === 'max'
          ? 3_800_000
          : quality === 'high'
            ? 2_200_000
            : 1_400_000;

  const cap =
    quality === 'max'
      ? 14_000_000
      : quality === 'high'
        ? 8_500_000
        : 4_800_000;

  if (sourceBlob.size <= 0 || !Number.isFinite(sourceDuration) || sourceDuration <= 0.25) {
    return resFloor;
  }

  const sourceBps = (sourceBlob.size * 8) / sourceDuration;
  const audioAllowance = hasAudio ? 128_000 : 0;
  // Real-time 1-pass MediaRecorder needs ~1.4x-1.6x of offline 2-pass source bitrate
  // to preserve crisp edges across scene cuts.
  const sourceMultiplier =
    quality === 'max' ? 2.2 : quality === 'high' ? 1.55 : 1.05;
  const desired = Math.max(resFloor, sourceBps * sourceMultiplier - audioAllowance);
  return Math.round(Math.min(cap, desired));
}

export function buildRecorderOptions(params: {
  mimeType: string;
  videoBitsPerSecond: number;
  hasAudio: boolean;
  quality?: ExportQuality;
}): MediaRecorderOptions {
  const options: MediaRecorderOptions = {
    videoBitsPerSecond: params.videoBitsPerSecond,
  };
  if (params.hasAudio) {
    options.audioBitsPerSecond = params.quality === 'standard' ? 96_000 : 128_000;
  }
  if (params.mimeType) {
    options.mimeType = params.mimeType;
  }
  return options;
}

export function shouldAttachAudioTrack(params: {
  segments: TimelineSegment[];
  projectMutedOriginal?: boolean;
  voiceovers?: Record<string, VoiceoverAsset>;
  backgroundAudio?: BackgroundAudioTrack | null;
}): boolean {
  const { segments, projectMutedOriginal, voiceovers, backgroundAudio } = params;

  if (backgroundAudio && !backgroundAudio.muted && backgroundAudio.volume > 0) {
    return true;
  }
  if (voiceovers && segments.some((seg) => Boolean(voiceovers[seg.id]))) {
    return true;
  }
  if (!projectMutedOriginal && segments.some((seg) => !seg.muteOriginalAudio)) {
    return true;
  }
  return false;
}

export function seekVideo(video: HTMLVideoElement, time: number): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    const safeTime = Math.max(0, time);
    if (Math.abs(video.currentTime - safeTime) <= 0.015 && video.readyState >= 2) {
      resolve();
      return;
    }
    const onSeeked = () => {
      cleanup();
      resolve();
    };
    const onError = () => {
      cleanup();
      reject(new Error('Failed to seek video to segment start.'));
    };
    const timer = window.setTimeout(() => {
      cleanup();
      resolve();
    }, 3000);

    const cleanup = () => {
      window.clearTimeout(timer);
      video.removeEventListener('seeked', onSeeked);
      video.removeEventListener('error', onError);
    };

    video.addEventListener('seeked', onSeeked, { once: true });
    video.addEventListener('error', onError, { once: true });
    video.currentTime = safeTime;
  });
}

export function waitForLoadedData(video: HTMLVideoElement): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    if (video.readyState >= 2) {
      resolve();
      return;
    }
    const onLoaded = () => {
      cleanup();
      resolve();
    };
    const onError = () => {
      cleanup();
      reject(new Error('Failed to load source video for cutting.'));
    };
    const cleanup = () => {
      video.removeEventListener('loadeddata', onLoaded);
      video.removeEventListener('error', onError);
    };
    video.addEventListener('loadeddata', onLoaded, { once: true });
    video.addEventListener('error', onError, { once: true });
  });
}

export function computeTargetDimensions(
  sourceWidth: number,
  sourceHeight: number,
) {
  const maxWidth = 1920;
  const maxHeight = 1080;
  const scale = Math.min(
    1,
    maxWidth / Math.max(1, sourceWidth),
    maxHeight / Math.max(1, sourceHeight),
  );
  const width = Math.max(2, Math.floor((sourceWidth * scale) / 2) * 2);
  const height = Math.max(2, Math.floor((sourceHeight * scale) / 2) * 2);
  return { width, height };
}

export function captureCanvasThumbnail(canvas: HTMLCanvasElement): string {
  const thumbCanvas = document.createElement('canvas');
  thumbCanvas.width = 360;
  thumbCanvas.height = Math.max(
    90,
    Math.round((360 * canvas.height) / Math.max(1, canvas.width)),
  );
  const thumbCtx = thumbCanvas.getContext('2d');
  if (thumbCtx) {
    thumbCtx.imageSmoothingEnabled = true;
    thumbCtx.imageSmoothingQuality = 'high';
    thumbCtx.drawImage(canvas, 0, 0, thumbCanvas.width, thumbCanvas.height);
  }
  return thumbCanvas.toDataURL('image/jpeg', 0.82);
}

export async function setupRenderContext(params: {
  sourceBlob: Blob;
  includeAudio: boolean;
  hasVideoSegments?: boolean;
  canvasWidth?: number;
  canvasHeight?: number;
  quality?: ExportQuality;
  projectMutedOriginal?: boolean;
  voiceovers?: Record<string, VoiceoverAsset>;
  backgroundAudio?: BackgroundAudioTrack | null;
}) {
  const { createExportAudioMixer } = await import('./audio-mixer');
  const shouldLoadVideo =
    params.sourceBlob.size > 0 && params.hasVideoSegments !== false;

  let objectUrl: string | null = null;
  let video: HTMLVideoElement | null = null;

  if (shouldLoadVideo) {
    objectUrl = URL.createObjectURL(params.sourceBlob);
    video = document.createElement('video');
    video.playsInline = true;
    video.preload = 'auto';
    video.crossOrigin = 'anonymous';
    video.muted = !params.includeAudio;
    video.src = objectUrl;
    await waitForLoadedData(video);
  }

  const { width, height } = computeTargetDimensions(
    video?.videoWidth || params.canvasWidth || 1280,
    video?.videoHeight || params.canvasHeight || 720,
  );
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx) {
    if (objectUrl) URL.revokeObjectURL(objectUrl);
    throw new Error('Unable to initialize canvas video renderer.');
  }
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  const canvasStream = canvas.captureStream(30);
  const tracks: MediaStreamTrack[] = [...canvasStream.getVideoTracks()];

  let mixer: Awaited<ReturnType<typeof createExportAudioMixer>> = null;
  if (params.includeAudio) {
    mixer = await createExportAudioMixer({
      video,
      projectMutedOriginal: params.projectMutedOriginal,
      voiceovers: params.voiceovers,
      backgroundAudio: params.backgroundAudio,
    });
    if (mixer) {
      tracks.push(...mixer.audioTracks);
    }
  }

  const hasAudio = Boolean(mixer && mixer.audioTracks.length > 0);
  const mimeType = selectSupportedMimeType(hasAudio);
  const videoBitsPerSecond = computeTargetVideoBitrate({
    sourceBlob: params.sourceBlob,
    sourceDuration: video?.duration ?? 0,
    width,
    height,
    hasAudio,
    quality: params.quality,
  });
  const recorderOptions = buildRecorderOptions({
    mimeType,
    videoBitsPerSecond,
    hasAudio,
    quality: params.quality,
  });
  const stream = new MediaStream(tracks);

  const dispose = async () => {
    if (video) video.pause();
    stream.getTracks().forEach((track) => track.stop());
    await mixer?.dispose();
    if (video) {
      video.removeAttribute('src');
      video.load();
    }
    if (objectUrl) URL.revokeObjectURL(objectUrl);
  };

  return { video, canvas, ctx, stream, mixer, recorderOptions, dispose };
}
