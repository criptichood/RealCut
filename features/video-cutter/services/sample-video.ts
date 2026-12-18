interface SceneDefinition {
  label: string;
  subtitle: string;
  startSec: number;
  endSec: number;
  bgStart: string;
  bgEnd: string;
  accent: string;
}

/**
 * Scenes deliberately change at 3.8s and 8.2s (not exact 5s multiples)
 * so users immediately experience adjusting timeline demarcations to scene edges.
 */
const SAMPLE_SCENES: SceneDefinition[] = [
  {
    label: 'Scene 01: Exterior Establishing',
    subtitle: 'Cut naturally near 00:03.80',
    startSec: 0,
    endSec: 3.8,
    bgStart: '#17253B',
    bgEnd: '#0D131F',
    accent: '#F59E0B',
  },
  {
    label: 'Scene 02: Studio Close-Up',
    subtitle: 'Cut naturally near 00:08.20',
    startSec: 3.8,
    endSec: 8.2,
    bgStart: '#2A1D15',
    bgEnd: '#120E0C',
    accent: '#FB923C',
  },
  {
    label: 'Scene 03: Aerial Pan Finale',
    subtitle: 'Ends cleanly at 00:12.00',
    startSec: 8.2,
    endSec: 12,
    bgStart: '#122A28',
    bgEnd: '#0A1414',
    accent: '#2DD4BF',
  },
];

const TOTAL_SAMPLE_SECONDS = 12;

export async function generateSampleReelFile(
  onProgress?: (percent: number) => void,
  signal?: AbortSignal,
): Promise<File> {
  const canvas = document.createElement('canvas');
  canvas.width = 960;
  canvas.height = 540;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context unavailable.');
  }

  const preferredMimes = [
    'video/mp4;codecs=avc1.42E01E',
    'video/mp4',
    'video/webm;codecs=vp9',
    'video/webm;codecs=vp8',
    'video/webm',
  ];
  const mimeType =
    preferredMimes.find((type) => MediaRecorder.isTypeSupported(type)) ?? '';

  const stream = canvas.captureStream(30);
  const recorder = new MediaRecorder(
    stream,
    mimeType ? { mimeType, videoBitsPerSecond: 3_500_000 } : undefined,
  );
  const chunks: BlobPart[] = [];

  recorder.ondataavailable = (event) => {
    if (event.data && event.data.size > 0) {
      chunks.push(event.data);
    }
  };

  const stopPromise = new Promise<void>((resolve) => {
    recorder.onstop = () => resolve();
  });

  const startMs = performance.now();
  recorder.start(100);

  await new Promise<void>((resolve, reject) => {
    let rafId = 0;

    const handleAbort = () => {
      window.cancelAnimationFrame(rafId);
      if (recorder.state !== 'inactive') recorder.stop();
      stream.getTracks().forEach((track) => track.stop());
      reject(new DOMException('Sample generation cancelled.', 'AbortError'));
    };

    signal?.addEventListener('abort', handleAbort, { once: true });

    const renderFrame = (now: number) => {
      const elapsedSec = (now - startMs) / 1000;
      const clampedSec = Math.min(TOTAL_SAMPLE_SECONDS, elapsedSec);

      const scene =
        SAMPLE_SCENES.find(
          (item) => clampedSec >= item.startSec && clampedSec < item.endSec,
        ) ?? SAMPLE_SCENES[SAMPLE_SCENES.length - 1];

      const gradient = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
      gradient.addColorStop(0, scene.bgStart);
      gradient.addColorStop(1, scene.bgEnd);
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      // Subtle animated geometric motion bar to make scrubbing visibly smooth
      const sceneProgress =
        (clampedSec - scene.startSec) /
        Math.max(0.1, scene.endSec - scene.startSec);

      ctx.strokeStyle = 'rgba(255,255,255,0.08)';
      ctx.lineWidth = 1;
      for (let x = 80; x < canvas.width; x += 80) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, canvas.height);
        ctx.stroke();
      }

      // Moving horizon marker
      const circleX = 120 + sceneProgress * (canvas.width - 240);
      const circleY = 270 + Math.sin(clampedSec * 2.4) * 52;
      ctx.fillStyle = scene.accent;
      ctx.globalAlpha = 0.22;
      ctx.beginPath();
      ctx.arc(circleX, circleY, 92, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;

      ctx.strokeStyle = scene.accent;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(circleX, circleY, 34, 0, Math.PI * 2);
      ctx.stroke();

      // Letterbox frame guide
      ctx.strokeStyle = 'rgba(255,255,255,0.16)';
      ctx.strokeRect(42, 42, canvas.width - 84, canvas.height - 84);

      // Scene title & timecode slate
      ctx.fillStyle = '#F3F5F8';
      ctx.font = '600 32px sans-serif';
      ctx.fillText(scene.label, 72, 128);

      ctx.fillStyle = 'rgba(243,245,248,0.68)';
      ctx.font = '400 19px sans-serif';
      ctx.fillText(scene.subtitle, 72, 162);

      const mins = Math.floor(clampedSec / 60);
      const secs = Math.floor(clampedSec % 60);
      const hundredths = Math.floor((clampedSec - Math.floor(clampedSec)) * 100);
      const tc = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${String(hundredths).padStart(2, '0')}`;

      ctx.fillStyle = scene.accent;
      ctx.font = '600 44px monospace';
      ctx.fillText(tc, 72, canvas.height - 76);

      // Bottom progress bar inside slate
      ctx.fillStyle = 'rgba(255,255,255,0.14)';
      ctx.fillRect(72, canvas.height - 54, canvas.width - 144, 4);
      ctx.fillStyle = scene.accent;
      ctx.fillRect(
        72,
        canvas.height - 54,
        (canvas.width - 144) * (clampedSec / TOTAL_SAMPLE_SECONDS),
        4,
      );

      onProgress?.(Math.min(100, Math.round((clampedSec / TOTAL_SAMPLE_SECONDS) * 100)));

      if (elapsedSec >= TOTAL_SAMPLE_SECONDS) {
        signal?.removeEventListener('abort', handleAbort);
        if (recorder.state !== 'inactive') recorder.stop();
        stream.getTracks().forEach((track) => track.stop());
        resolve();
        return;
      }

      rafId = window.requestAnimationFrame(renderFrame);
    };

    rafId = window.requestAnimationFrame(renderFrame);
  });

  await stopPromise;

  const finalMime = recorder.mimeType || mimeType || 'video/webm';
  const ext = finalMime.includes('mp4') ? 'mp4' : 'webm';
  const blob = new Blob(chunks, { type: finalMime });

  return new File([blob], `studio-sample-reel.${ext}`, {
    type: finalMime,
    lastModified: Date.now(),
  });
}
