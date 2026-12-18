'use client';

import { Merge, Minus, Plus, Scissors, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { TimelineSegment } from '../types/cutter.types';
import { getTransitionMeta, normalizeTransition } from '../utils/transitions';

export interface ShotFineControlsProps {
  segment: TimelineSegment;
  index: number;
  isImage: boolean;
  segDuration: number;
  hasNext: boolean;
  touchesNext: boolean;
  onResizeImageDuration: (segmentIndex: number, nextDuration: number) => void;
  onNudgeBoundary: (boundaryIndex: number, targetTime: number) => void;
  onMergeWithNext: (firstIndex: number) => void;
  onOpenTransitionPicker: (segmentIndex: number) => void;
}

export function ShotFineControls({
  segment,
  index,
  isImage,
  segDuration,
  hasNext,
  touchesNext,
  onResizeImageDuration,
  onNudgeBoundary,
  onMergeWithNext,
  onOpenTransitionPicker,
}: ShotFineControlsProps) {
  const tr = normalizeTransition(segment.transitionOut);
  const meta = getTransitionMeta(tr.type);
  const hasAnim = tr.type !== 'none';

  return (
    <div
      className="mt-2 flex flex-wrap items-center justify-between gap-1.5 border-t border-white/8 pt-2"
      onClick={(e) => e.stopPropagation()}
    >
      {isImage ? (
        <div className="flex w-full items-center justify-between gap-1">
          <span className="text-[10px] text-sky-300">Slide length:</span>
          <div className="flex items-center gap-1">
            {([-1, -0.5, 0.5, 1] as const).map((delta) => (
              <Button
                key={delta}
                variant="secondary"
                size="sm"
                className="h-6 px-1.5 font-mono text-[10px]"
                onClick={() => onResizeImageDuration(index, segDuration + delta)}
              >
                {delta > 0 ? `+${delta}s` : `${delta}s`}
              </Button>
            ))}
          </div>
        </div>
      ) : hasNext ? (
        <>
          <div className="flex items-center gap-1">
            <span className="text-[10px] text-[#8E96A8]">End:</span>
            <Button
              variant="secondary"
              size="sm"
              className="h-6 px-1.5 font-mono text-[10px]"
              onClick={() => onNudgeBoundary(index, segment.endTime - 0.1)}
            >
              <Minus className="h-2.5 w-2.5" aria-hidden="true" />
              0.1s
            </Button>
            <Button
              variant="secondary"
              size="sm"
              className="h-6 px-1.5 font-mono text-[10px]"
              onClick={() => onNudgeBoundary(index, segment.endTime + 0.1)}
            >
              <Plus className="h-2.5 w-2.5" aria-hidden="true" />
              0.1s
            </Button>
          </div>

          {touchesNext && (
            <Button
              variant="ghost"
              size="sm"
              title="Merge with next clip"
              className="h-6 px-1.5 text-[10px]"
              onClick={() => onMergeWithNext(index)}
            >
              <Merge className="h-2.5 w-2.5" aria-hidden="true" />
              Merge
            </Button>
          )}
        </>
      ) : (
        <span className="text-[10px] text-[#7E879A]">Final clip</span>
      )}

      {hasNext && (
        <button
          type="button"
          onClick={() => onOpenTransitionPicker(index)}
          className={`mt-0.5 flex w-full items-center justify-between gap-1.5 rounded-md border px-2 py-1 text-[10px] transition-colors cursor-pointer ${
            hasAnim
              ? 'border-violet-400/45 bg-violet-500/15 text-violet-200 hover:bg-violet-500/22'
              : 'border-white/10 bg-[#151923] text-[#A8B0C2] hover:border-white/25 hover:text-[#F3F5F8]'
          }`}
        >
          <span className="inline-flex items-center gap-1">
            {hasAnim ? (
              <Sparkles className="h-2.5 w-2.5 text-violet-300" aria-hidden="true" />
            ) : (
              <Scissors className="h-2.5 w-2.5 text-[#8E96A8]" aria-hidden="true" />
            )}
            Transition to next
          </span>
          <span className="font-mono font-medium">
            {hasAnim ? `${meta.shortLabel} ${tr.duration.toFixed(1)}s` : 'None (Cut)'}
          </span>
        </button>
      )}
    </div>
  );
}
