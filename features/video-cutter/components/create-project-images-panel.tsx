'use client';

import {
  ArrowLeft,
  ArrowRight,
  ImagePlus,
  Loader2,
  Trash2,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { StagedImageItem } from '../types/cutter.types';
import { formatFileSize, formatShortDuration } from '../utils/timecode';

const IMAGE_DURATION_PRESETS = [3, 5, 8, 10, 15];

export interface CreateProjectImagesPanelProps {
  stagedImages: StagedImageItem[];
  slideDuration: number;
  isInspecting: boolean;
  isDragOver: boolean;
  onDragOverChange: (active: boolean) => void;
  onDropFiles: (files: File[]) => void;
  onBrowseImages: () => void;
  onMoveImage: (index: number, delta: -1 | 1) => void;
  onRemoveImage: (id: string) => void;
  onChangeSlideDuration: (seconds: number) => void;
}

export function CreateProjectImagesPanel({
  stagedImages,
  slideDuration,
  isInspecting,
  isDragOver,
  onDragOverChange,
  onDropFiles,
  onBrowseImages,
  onMoveImage,
  onRemoveImage,
  onChangeSlideDuration,
}: CreateProjectImagesPanelProps) {
  const totalImageDuration = stagedImages.length * Math.max(0.5, slideDuration);

  return (
    <div className="space-y-4">
      <div
        onDragOver={(e) => {
          e.preventDefault();
          onDragOverChange(true);
        }}
        onDragLeave={() => onDragOverChange(false)}
        onDrop={(e) => {
          e.preventDefault();
          onDragOverChange(false);
          const files = Array.from(e.dataTransfer.files ?? []);
          onDropFiles(files);
        }}
        className={`rounded-xl border border-dashed p-4 text-center transition-colors ${
          isDragOver
            ? 'border-amber-400 bg-amber-500/8'
            : 'border-white/15 bg-[#0B0D11]'
        }`}
      >
        {isInspecting ? (
          <div className="flex items-center justify-center gap-2 py-6 text-xs text-[#A8B0C2]">
            <Loader2 className="h-5 w-5 animate-spin text-amber-400" />
            <span>Preparing image slides...</span>
          </div>
        ) : (
          <div className="flex flex-col items-center py-3">
            <ImagePlus className="h-6 w-6 text-amber-400" aria-hidden="true" />
            <p className="mt-2 text-sm font-medium text-[#F3F5F8]">
              {stagedImages.length > 0
                ? 'Add more images to your timeline'
                : 'Drop one or multiple images here'}
            </p>
            <p className="mt-0.5 text-xs text-[#8E96A8]">
              PNG, JPG, WebP · Extend any slide duration freely on the timeline
            </p>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              className="mt-3"
              onClick={onBrowseImages}
            >
              <ImagePlus className="h-3.5 w-3.5" aria-hidden="true" />
              {stagedImages.length > 0 ? 'Add More Images' : 'Browse Images'}
            </Button>
          </div>
        )}
      </div>

      {stagedImages.length > 0 && (
        <>
          <div className="max-h-[210px] space-y-1.5 overflow-y-auto pr-1">
            {stagedImages.map((img, idx) => (
              <div
                key={img.id}
                className="flex items-center gap-3 rounded-lg border border-white/8 bg-[#0B0D11] p-2"
              >
                <span className="w-6 text-center font-mono text-[11px] text-[#7E879A]">
                  #{idx + 1}
                </span>
                <img
                  src={img.thumbnailDataUrl}
                  alt={img.name}
                  className="h-10 w-16 shrink-0 rounded border border-white/10 object-cover"
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-medium text-[#F3F5F8]">
                    {img.name}
                  </p>
                  <p className="font-mono text-[10px] text-[#8E96A8]">
                    {img.width}x{img.height} · {formatFileSize(img.size)}
                  </p>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={idx === 0}
                    aria-label="Move slide earlier"
                    onClick={() => onMoveImage(idx, -1)}
                    className="rounded p-1 text-[#8E96A8] hover:bg-white/8 hover:text-white disabled:opacity-30 cursor-pointer"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === stagedImages.length - 1}
                    aria-label="Move slide later"
                    onClick={() => onMoveImage(idx, 1)}
                    className="rounded p-1 text-[#8E96A8] hover:bg-white/8 hover:text-white disabled:opacity-30 cursor-pointer"
                  >
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    aria-label={`Remove ${img.name}`}
                    onClick={() => onRemoveImage(img.id)}
                    className="rounded p-1 text-[#8E96A8] hover:bg-red-500/15 hover:text-red-300 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div className="rounded-xl border border-white/8 bg-[#0B0D11] p-3.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-[#C5CCDB]">
                Default Length per Image Slide
              </span>
              <span className="font-mono text-xs text-amber-400">
                {stagedImages.length} slide{stagedImages.length === 1 ? '' : 's'} ·{' '}
                {formatShortDuration(totalImageDuration)} total
              </span>
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              {IMAGE_DURATION_PRESETS.map((sec) => (
                <button
                  key={sec}
                  type="button"
                  onClick={() => onChangeSlideDuration(sec)}
                  className={`rounded-md border px-2.5 py-1 font-mono text-xs transition-colors cursor-pointer ${
                    slideDuration === sec
                      ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                      : 'border-white/10 bg-[#151923] text-[#A8B0C2] hover:border-white/25'
                  }`}
                >
                  {sec}s
                </button>
              ))}
              <div className="ml-auto flex items-center gap-1.5">
                <input
                  type="number"
                  min={0.5}
                  max={120}
                  step={0.5}
                  value={slideDuration}
                  aria-label="Custom seconds per slide"
                  onChange={(e) =>
                    onChangeSlideDuration(Math.max(0.5, Number(e.target.value) || 5))
                  }
                  className="w-16 rounded-md border border-white/12 bg-[#151923] px-2 py-1 text-right font-mono text-xs text-[#F3F5F8] focus:border-amber-400 focus:outline-none"
                />
                <span className="text-xs text-[#8E96A8]">sec</span>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
