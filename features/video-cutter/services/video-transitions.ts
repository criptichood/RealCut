import type { SegmentTransitionType } from '../types/cutter.types';

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

/**
 * Composites two full-resolution frame buffers (outgoing -> incoming) onto the
 * destination export canvas using the selected transition style.
 */
export function renderTransitionFrame(params: {
  ctx: CanvasRenderingContext2D;
  width: number;
  height: number;
  fromBuffer: HTMLCanvasElement;
  toBuffer: HTMLCanvasElement;
  type: SegmentTransitionType;
  progress: number; // 0 to 1
}): void {
  const { ctx, width, height, fromBuffer, toBuffer, type } = params;
  const t = Math.min(1, Math.max(0, params.progress));
  const eased = easeInOutCubic(t);

  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.globalAlpha = 1;

  if (type === 'none') {
    ctx.drawImage(t < 0.5 ? fromBuffer : toBuffer, 0, 0, width, height);
    ctx.restore();
    return;
  }

  if (type === 'crossfade') {
    ctx.drawImage(fromBuffer, 0, 0, width, height);
    ctx.globalAlpha = eased;
    ctx.drawImage(toBuffer, 0, 0, width, height);
    ctx.restore();
    return;
  }

  if (type === 'fade-black') {
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, width, height);
    if (t < 0.5) {
      ctx.globalAlpha = Math.max(0, 1 - t * 2);
      ctx.drawImage(fromBuffer, 0, 0, width, height);
    } else {
      ctx.globalAlpha = Math.min(1, (t - 0.5) * 2);
      ctx.drawImage(toBuffer, 0, 0, width, height);
    }
    ctx.restore();
    return;
  }

  if (type === 'slide-left') {
    const shiftX = Math.round(eased * width);
    ctx.drawImage(fromBuffer, -shiftX, 0, width, height);
    ctx.drawImage(toBuffer, width - shiftX, 0, width, height);
    ctx.restore();
    return;
  }

  if (type === 'slide-up') {
    const shiftY = Math.round(eased * height);
    ctx.drawImage(fromBuffer, 0, -shiftY, width, height);
    ctx.drawImage(toBuffer, 0, height - shiftY, width, height);
    ctx.restore();
    return;
  }

  if (type === 'wipe-left') {
    const revealW = Math.round(eased * width);
    ctx.drawImage(fromBuffer, 0, 0, width, height);
    if (revealW > 0) {
      ctx.beginPath();
      ctx.rect(width - revealW, 0, revealW, height);
      ctx.clip();
      ctx.drawImage(toBuffer, 0, 0, width, height);
    }
    ctx.restore();
    return;
  }

  if (type === 'zoom-in') {
    const outScale = 1 + eased * 0.12;
    const outW = width * outScale;
    const outH = height * outScale;
    ctx.drawImage(
      fromBuffer,
      (width - outW) / 2,
      (height - outH) / 2,
      outW,
      outH,
    );
    const inScale = 0.92 + eased * 0.08;
    const inW = width * inScale;
    const inH = height * inScale;
    ctx.globalAlpha = eased;
    ctx.drawImage(
      toBuffer,
      (width - inW) / 2,
      (height - inH) / 2,
      inW,
      inH,
    );
    ctx.restore();
    return;
  }

  ctx.drawImage(toBuffer, 0, 0, width, height);
  ctx.restore();
}
