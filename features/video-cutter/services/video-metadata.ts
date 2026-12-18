export interface DetectedVideoMetadata {
  duration: number;
  width: number;
  height: number;
  posterDataUrl: string;
  filmstripFrames: string[];
}

function seekVideoElement(video: HTMLVideoElement, time: number): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    const safeTime = Math.min(
      Math.max(0, time),
      Math.max(0, (video.duration || 0) - 0.04),
    );

    const onSeeked = () => {
      cleanup();
      resolve();
    };
    const onError = () => {
      cleanup();
      reject(new Error('Unable to seek video frame.'));
    };
    const timeoutId = window.setTimeout(() => {
      cleanup();
      resolve();
    }, 2500);

    const cleanup = () => {
      window.clearTimeout(timeoutId);
      video.removeEventListener('seeked', onSeeked);
      video.removeEventListener('error', onError);
    };

    video.addEventListener('seeked', onSeeked, { once: true });
    video.addEventListener('error', onError, { once: true });
    video.currentTime = safeTime;
  });
}

function loadVideoMetadata(video: HTMLVideoElement): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    const onLoaded = () => {
      cleanup();
      resolve();
    };
    const onError = () => {
      cleanup();
      reject(new Error('Unsupported or unreadable video format.'));
    };

    const cleanup = () => {
      video.removeEventListener('loadedmetadata', onLoaded);
      video.removeEventListener('error', onError);
    };

    video.addEventListener('loadedmetadata', onLoaded, { once: true });
    video.addEventListener('error', onError, { once: true });
  });
}

async function resolveVideoDuration(video: HTMLVideoElement): Promise<number> {
  if (Number.isFinite(video.duration) && video.duration > 0) {
    return video.duration;
  }

  // Workaround for recorded WebM blobs whose container header reports Infinity duration
  await new Promise<void>((resolve) => {
    const onTimeUpdate = () => {
      video.removeEventListener('timeupdate', onTimeUpdate);
      video.currentTime = 0;
      resolve();
    };
    video.addEventListener('timeupdate', onTimeUpdate, { once: true });
    video.currentTime = 1e6;
  });

  if (Number.isFinite(video.duration) && video.duration > 0) {
    return video.duration;
  }

  return 0;
}

export async function inspectVideoBlob(
  blob: Blob,
  frameCount = 14,
): Promise<DetectedVideoMetadata> {
  const objectUrl = URL.createObjectURL(blob);
  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.preload = 'auto';
  video.src = objectUrl;

  try {
    await loadVideoMetadata(video);
    const duration = await resolveVideoDuration(video);

    if (duration <= 0) {
      throw new Error('Could not determine video duration.');
    }

    const width = video.videoWidth || 1280;
    const height = video.videoHeight || 720;
    const aspectRatio = width / Math.max(1, height);

    const posterCanvas = document.createElement('canvas');
    posterCanvas.width = 480;
    posterCanvas.height = Math.max(120, Math.round(480 / aspectRatio));
    const posterCtx = posterCanvas.getContext('2d');

    const thumbCanvas = document.createElement('canvas');
    thumbCanvas.width = 160;
    thumbCanvas.height = Math.max(60, Math.round(160 / aspectRatio));
    const thumbCtx = thumbCanvas.getContext('2d');

    await seekVideoElement(video, Math.min(0.25, duration * 0.1));
    let posterDataUrl = '';
    if (posterCtx) {
      posterCtx.drawImage(video, 0, 0, posterCanvas.width, posterCanvas.height);
      posterDataUrl = posterCanvas.toDataURL('image/jpeg', 0.78);
    }

    const filmstripFrames: string[] = [];
    const totalFrames = Math.max(6, Math.min(20, frameCount));

    if (thumbCtx) {
      for (let idx = 0; idx < totalFrames; idx += 1) {
        const sampleTime = ((idx + 0.5) / totalFrames) * duration;
        await seekVideoElement(video, sampleTime);
        thumbCtx.drawImage(video, 0, 0, thumbCanvas.width, thumbCanvas.height);
        filmstripFrames.push(thumbCanvas.toDataURL('image/jpeg', 0.62));
      }
    }

    return {
      duration,
      width,
      height,
      posterDataUrl,
      filmstripFrames,
    };
  } finally {
    video.pause();
    video.removeAttribute('src');
    video.load();
    URL.revokeObjectURL(objectUrl);
  }
}
