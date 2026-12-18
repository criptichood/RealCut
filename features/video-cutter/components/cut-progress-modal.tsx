'use client';

import { AlertCircle, Scissors, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { CutProgressState } from '../types/cutter.types';

export interface CutProgressModalProps {
  progress: CutProgressState;
  onCancel: () => void;
  onDismissError: () => void;
}

export function CutProgressModal({
  progress,
  onCancel,
  onDismissError,
}: CutProgressModalProps) {
  if (!progress.isRunning && !progress.error) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="cut-progress-title"
    >
      <div className="w-full max-w-md rounded-xl border border-white/10 bg-[#141821] p-6">
        {progress.error ? (
          <>
            <div className="flex items-start gap-3">
              <AlertCircle
                className="mt-0.5 h-5 w-5 shrink-0 text-red-400"
                aria-hidden="true"
              />
              <div>
                <h2
                  id="cut-progress-title"
                  className="font-display text-base font-semibold text-[#F3F5F8]"
                >
                  Cutting failed
                </h2>
                <p className="mt-1.5 text-sm text-[#9AA2B5]">
                  {progress.error}
                </p>
              </div>
            </div>
            <div className="mt-6 flex justify-end">
              <Button variant="secondary" size="md" onClick={onDismissError}>
                Close
              </Button>
            </div>
          </>
        ) : (
          <>
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-amber-500/15 text-amber-400">
                <Scissors className="h-5 w-5" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <h2
                  id="cut-progress-title"
                  className="truncate font-display text-base font-semibold text-[#F3F5F8]"
                >
                  Cutting into “{progress.folderName}”
                </h2>
                <p className="mt-0.5 font-mono text-xs tabular-nums text-[#8E96A8]">
                  Clip {progress.currentClipIndex} of {progress.totalClips} ·{' '}
                  {progress.currentClipTitle}
                </p>
              </div>
            </div>

            <div className="mt-5 space-y-4">
              <div>
                <div className="mb-1.5 flex items-center justify-between text-xs">
                  <span className="text-[#9AA2B5]">Overall folder progress</span>
                  <span className="font-mono tabular-nums text-[#F3F5F8]">
                    {progress.overallPercent}%
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-white/10">
                  <div
                    className="h-full bg-amber-500 transition-[width] duration-150"
                    style={{ width: `${progress.overallPercent}%` }}
                  />
                </div>
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between text-xs">
                  <span className="text-[#9AA2B5]">
                    Current clip ({progress.currentClipTitle})
                  </span>
                  <span className="font-mono tabular-nums text-[#8E96A8]">
                    {progress.currentClipPercent}%
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/8">
                  <div
                    className="h-full bg-[#F3F5F8]/70 transition-[width] duration-150"
                    style={{ width: `${progress.currentClipPercent}%` }}
                  />
                </div>
              </div>
            </div>

            <p className="mt-4 text-xs text-[#7E879A]">
              Clips render locally in real time and save directly to IndexedDB.
            </p>

            <div className="mt-6 flex justify-end">
              <Button variant="ghost" size="sm" onClick={onCancel}>
                <X className="h-3.5 w-3.5" aria-hidden="true" />
                Cancel Cutting
              </Button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
