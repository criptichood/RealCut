import type { StagedImageItem } from '../types/cutter.types';
import { createId } from '../utils/timecode';

const MAX_IMAGE_WIDTH = 1920;
const MAX_IMAGE_HEIGHT = 1080;
const THUMB_WIDTH = 360;

export function loadHtmlImage(src: string): Promise<HTMLImageElement> {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Failed to decode image file.'));
    img.src = src;
  });
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error(`Unable to read ${file.name}.`));
      }
    };
    reader.onerror = () => reject(new Error(`Failed to read ${file.name}.`));
    reader.readAsDataURL(file);
  });
}

/**
 * Draws an image centered inside the target canvas while preserving its exact
 * aspect ratio on a clean dark stage so diagrams and screenshots never crop.
 */
export function drawImageFitted(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  canvasWidth: number,
  canvasHeight: number,
): void {
  ctx.fillStyle = '#07090C';
  ctx.fillRect(0, 0, canvasWidth, canvasHeight);

  const imgW = img.naturalWidth || img.width || canvasWidth;
  const imgH = img.naturalHeight || img.height || canvasHeight;
  const scale = Math.min(canvasWidth / imgW, canvasHeight / imgH);
  const drawW = Math.round(imgW * scale);
  const drawH = Math.round(imgH * scale);
  const offsetX = Math.round((canvasWidth - drawW) / 2);
  const offsetY = Math.round((canvasHeight - drawH) / 2);

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, offsetX, offsetY, drawW, drawH);
}

/**
 * Inspects one or more uploaded image files, normalizes oversized assets to HD
 * so IndexedDB stays fast and responsive, and builds thumbnails for the studio UI.
 */
export async function inspectImageFiles(
  files: File[],
): Promise<StagedImageItem[]> {
  const validFiles = files.filter((file) => file.type.startsWith('image/'));
  if (validFiles.length === 0) {
    throw new Error(
      'Please select at least one valid image file (PNG, JPG, or WebP).',
    );
  }

  const results: StagedImageItem[] = [];

  for (const file of validFiles) {
    const rawUrl = await readFileAsDataUrl(file);
    const img = await loadHtmlImage(rawUrl);
    const naturalW = img.naturalWidth || 1280;
    const naturalH = img.naturalHeight || 720;

    const scale = Math.min(
      1,
      MAX_IMAGE_WIDTH / Math.max(1, naturalW),
      MAX_IMAGE_HEIGHT / Math.max(1, naturalH),
    );
    const targetW = Math.max(2, Math.floor((naturalW * scale) / 2) * 2);
    const targetH = Math.max(2, Math.floor((naturalH * scale) / 2) * 2);

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Unable to initialize canvas for image import.');
    ctx.drawImage(img, 0, 0, targetW, targetH);

    const isPng = file.type === 'image/png';
    const normalizedDataUrl = canvas.toDataURL(
      isPng ? 'image/png' : 'image/jpeg',
      isPng ? undefined : 0.9,
    );

    const thumbW = Math.min(THUMB_WIDTH, targetW);
    const thumbH = Math.max(
      90,
      Math.round((thumbW * targetH) / Math.max(1, targetW)),
    );
    const thumbCanvas = document.createElement('canvas');
    thumbCanvas.width = thumbW;
    thumbCanvas.height = thumbH;
    const thumbCtx = thumbCanvas.getContext('2d');
    thumbCtx?.drawImage(canvas, 0, 0, thumbW, thumbH);
    const thumbnailDataUrl = thumbCanvas.toDataURL('image/jpeg', 0.78);

    const cleanName =
      file.name.replace(/\.[^/.]+$/, '').trim() || `Slide ${results.length + 1}`;

    results.push({
      id: createId('img'),
      name: cleanName,
      fileName: file.name,
      size: file.size,
      width: targetW,
      height: targetH,
      dataUrl: normalizedDataUrl,
      thumbnailDataUrl,
    });
  }

  return results;
}

/**
 * Resizes an image data URL to a compact JPEG base64 string for Gemini vision analysis.
 */
export async function imageDataUrlToVisionBase64(
  dataUrl: string,
  maxWidth = 768,
): Promise<string | null> {
  const img = await loadHtmlImage(dataUrl);
  const srcW = img.naturalWidth || 640;
  const srcH = img.naturalHeight || 360;
  const targetW = Math.min(maxWidth, srcW);
  const targetH = Math.max(96, Math.round((targetW * srcH) / Math.max(1, srcW)));

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.drawImage(img, 0, 0, targetW, targetH);
  const jpeg = canvas.toDataURL('image/jpeg', 0.78);
  const commaIdx = jpeg.indexOf(',');
  return commaIdx === -1 ? null : jpeg.slice(commaIdx + 1);
}
