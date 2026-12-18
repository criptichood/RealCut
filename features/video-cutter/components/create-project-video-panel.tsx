'use client';

import { Loader2, Upload } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { PendingVideoDraft } from '../types/cutter.types';
import {
  formatFileSize,
  formatPresetLabel,
  formatTimecode,
  getSmartIntervalPresets,
} from '../utils/timecode';

export interface CreateProjectVideoPanelProps {
  videoDraft: PendingVideoDraft | null;
  intervalSeconds: number;
  isInspecting: boolean;
  isDragOver: boolean;
  onDragOverChange: (active: boolean) => void;
  onDropFiles: (files: File[]) => void;
  onBrowseVideo: () => void;
  onChangeIntervalSeconds: (seconds: number) => void;
}

export function CreateProjectVideoPanel({
  videoDraft,
  intervalSeconds,
  isInspecting,
  isDragOver,
  onDragOverChange,
  onDropFiles,
  onBrowseVideo,
  onChangeIntervalSeconds,
}: CreateProjectVideoPanelProps) {
  const videoPresets = videoDraft
    ? getSmartIntervalPresets(videoDraft.duration)
    : [3, 5, 8, 10, 15];
  const estimatedCuts = videoDraft
    ? Math.max(1, Math.ceil(videoDraft.duration / Math.max(0.5, intervalSeconds)))
    : 0;

  return (
    <div className="space-y-4">
      {videoDraft ? (
        <div className="rounded-xl border border-white/10 bg-[#0B0D11] p-3.5">
          <div className="flex flex-col gap-3.5 sm:flex-row sm:items-center">
            <div className="relative h-24 w-40 shrink-0 overflow-hidden rounded-lg border border-white/10 bg-black">
              <img
                src={videoDraft.posterDataUrl}
                alt={videoDraft.name}
                className="h-full w-full object-cover"
              />
              <span className="absolute right-1.5 bottom-1.5 rounded bg-black/80 px-1.5 py-0.5 font-mono text-[10px] text-[#F3F5F8]">
                {formatTimecode(videoDraft.duration)}
              </span>
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-[#F3F5F8]">
                {videoDraft.file.name}
              </p>
              <p className="mt-1 font-mono text-xs text-[#8E96A8]">
                {videoDraft.width}x{videoDraft.height} ·{' '}
                {formatFileSize(videoDraft.size)}
              </p>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="mt-2 h-7 px-2.5 text-xs"
                onClick={onBrowseVideo}
              >
                Choose Different Video
              </Button>
            </div>
          </div>

          <div className="mt-4 border-t border-white/8 pt-3.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-[#C5CCDB]">
                Initial Shot Split Length
              </span>
              <span className="font-mono text-xs text-amber-400">
                ~{estimatedCuts} shots
              </span>
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              {videoPresets.map((sec) => (
                <button
                  key={sec}
                  type="button"
                  onClick={() => onChangeIntervalSeconds(sec)}
                  className={`rounded-md border px-2.5 py-1 font-mono text-xs transition-colors cursor-pointer ${
                    intervalSeconds === sec
                      ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                      : 'border-white/10 bg-[#151923] text-[#A8B0C2] hover:border-white/25'
                  }`}
                >
                  {formatPresetLabel(sec)}
                </button>
              ))}
              <div className="ml-auto flex items-center gap-1.5">
                <input
                  type="number"
                  min={0.5}
                  max={Math.max(1, Math.floor(videoDraft.duration))}
                  step={0.5}
                  value={intervalSeconds}
                  aria-label="Custom split interval in seconds"
                  onChange={(e) =>
                    onChangeIntervalSeconds(Math.max(0.5, Number(e.target.value) || 5))
                  }
                  className="w-16 rounded-md border border-white/12 bg-[#151923] px-2 py-1 text-right font-mono text-xs text-[#F3F5F8] focus:border-amber-400 focus:outline-none"
                />
                <span className="text-xs text-[#8E96A8]">sec</span>
              </div>
            </div>
          </div>
        </div>
      ) : (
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
          className={`flex min-h-[180px] flex-col items-center justify-center rounded-xl border border-dashed p-6 text-center transition-colors ${
            isDragOver
              ? 'border-amber-400 bg-amber-500/8'
              : 'border-white/15 bg-[#0B0D11]'
          }`}
        >
          {isInspecting ? (
            <div className="flex flex-col items-center gap-2 text-xs text-[#A8B0C2]">
              <Loader2 className="h-6 w-6 animate-spin text-amber-400" />
              <span>Inspecting video frames...</span>
            </div>
          ) : (
            <>
              <Upload className="h-6 w-6 text-amber-400" aria-hidden="true" />
              <p className="mt-2.5 text-sm font-medium text-[#F3F5F8]">
                Drop a video file here
              </p>
              <p className="mt-1 text-xs text-[#8E96A8]">
                MP4, WebM, MOV · Stored locally in IndexedDB
              </p>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                className="mt-3.5"
                onClick={onBrowseVideo}
              >
                Browse Video
              </Button>
            </>
          )}
        </div>
      )}
    </div>
  );
}
