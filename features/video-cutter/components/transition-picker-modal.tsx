'use client';

import { useEffect } from 'react';
import {
  ArrowLeft,
  ArrowUp,
  Blend,
  Check,
  Columns2,
  Maximize2,
  Moon,
  Scissors,
  Sparkles,
  X,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import type {
  SegmentTransition,
  SegmentTransitionType,
  TimelineSegment,
} from '../types/cutter.types';
import {
  DEFAULT_TRANSITION_DURATION,
  normalizeTransition,
  TRANSITION_DURATION_PRESETS,
  TRANSITION_OPTIONS,
} from '../utils/transitions';

export interface TransitionPickerModalProps {
  open: boolean;
  fromSegment: TimelineSegment | null;
  toSegment: TimelineSegment | null;
  onSelectTransition: (segmentId: string, transition: SegmentTransition) => void;
  onApplyToAll: (transition: SegmentTransition) => void;
  onClose: () => void;
}

function TransitionIcon({ type }: { type: SegmentTransitionType }) {
  switch (type) {
    case 'none':
      return <Scissors className="h-4 w-4" aria-hidden="true" />;
    case 'crossfade':
      return <Blend className="h-4 w-4" aria-hidden="true" />;
    case 'fade-black':
      return <Moon className="h-4 w-4" aria-hidden="true" />;
    case 'slide-left':
      return <ArrowLeft className="h-4 w-4" aria-hidden="true" />;
    case 'slide-up':
      return <ArrowUp className="h-4 w-4" aria-hidden="true" />;
    case 'wipe-left':
      return <Columns2 className="h-4 w-4" aria-hidden="true" />;
    case 'zoom-in':
      return <Maximize2 className="h-4 w-4" aria-hidden="true" />;
  }
}

export function TransitionPickerModal({
  open,
  fromSegment,
  toSegment,
  onSelectTransition,
  onApplyToAll,
  onClose,
}: TransitionPickerModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose, open]);

  if (!open || !fromSegment || !toSegment) return null;

  const active = normalizeTransition(fromSegment.transitionOut);
  const currentDuration =
    active.type === 'none'
      ? DEFAULT_TRANSITION_DURATION
      : active.duration || DEFAULT_TRANSITION_DURATION;

  const handleChooseType = (type: SegmentTransitionType) => {
    const next: SegmentTransition =
      type === 'none'
        ? { type: 'none', duration: 0 }
        : { type, duration: currentDuration };
    onSelectTransition(fromSegment.id, next);
  };

  const handleChooseDuration = (duration: number) => {
    if (active.type === 'none') return;
    onSelectTransition(fromSegment.id, { type: active.type, duration });
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="transition-picker-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg overflow-hidden rounded-2xl border border-white/12 bg-[#12151C] shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-white/8 bg-[#0E1117] px-5 py-3.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-violet-500/15 text-violet-300">
              <Sparkles className="h-4 w-4" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2
                id="transition-picker-title"
                className="font-display text-sm font-semibold text-[#F3F5F8]"
              >
                Clip Transition
              </h2>
              <p className="truncate text-xs text-[#8E96A8]">
                {fromSegment.title} → {toSegment.title}
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Close transition picker"
            onClick={onClose}
            className="rounded-lg p-1.5 text-[#8E96A8] transition-colors hover:bg-white/8 hover:text-[#F3F5F8] cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="space-y-4 p-5">
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {TRANSITION_OPTIONS.map((option) => {
              const isSelected = active.type === option.type;
              return (
                <button
                  key={option.type}
                  type="button"
                  onClick={() => handleChooseType(option.type)}
                  className={`flex items-start gap-2.5 rounded-xl border p-3 text-left transition-colors cursor-pointer ${
                    isSelected
                      ? option.type === 'none'
                        ? 'border-amber-400/70 bg-amber-500/12 text-[#F3F5F8]'
                        : 'border-violet-400/70 bg-violet-500/15 text-[#F3F5F8]'
                      : 'border-white/8 bg-[#0B0D11] text-[#C5CCDB] hover:border-white/20 hover:bg-[#141822]'
                  }`}
                >
                  <div
                    className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${
                      isSelected
                        ? option.type === 'none'
                          ? 'bg-amber-400/20 text-amber-300'
                          : 'bg-violet-400/20 text-violet-200'
                        : 'bg-white/6 text-[#8E96A8]'
                    }`}
                  >
                    <TransitionIcon type={option.type} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-xs font-semibold">{option.label}</span>
                      {isSelected && (
                        <Check
                          className={`h-3.5 w-3.5 shrink-0 ${
                            option.type === 'none' ? 'text-amber-300' : 'text-violet-300'
                          }`}
                          aria-hidden="true"
                        />
                      )}
                    </div>
                    <p className="mt-0.5 text-[11px] leading-snug text-[#8E96A8]">
                      {option.description}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>

          {active.type !== 'none' && (
            <div className="flex items-center justify-between gap-3 rounded-xl border border-white/8 bg-[#0B0D11] px-3.5 py-2.5">
              <span className="text-xs font-medium text-[#C5CCDB]">
                Transition Duration
              </span>
              <div className="flex items-center gap-1.5">
                {TRANSITION_DURATION_PRESETS.map((sec) => (
                  <button
                    key={sec}
                    type="button"
                    onClick={() => handleChooseDuration(sec)}
                    className={`rounded-md border px-2.5 py-1 font-mono text-xs transition-colors cursor-pointer ${
                      Math.abs(active.duration - sec) < 0.05
                        ? 'border-violet-400 bg-violet-500/20 text-violet-200'
                        : 'border-white/10 bg-[#151923] text-[#A8B0C2] hover:border-white/25'
                    }`}
                  >
                    {sec.toFixed(1)}s
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/8 bg-[#0E1117] px-5 py-3.5">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => {
              onApplyToAll(active);
              onClose();
            }}
          >
            Apply to All Cuts
          </Button>
          <Button type="button" variant="primary" size="sm" onClick={onClose}>
            Done
          </Button>
        </div>
      </div>
    </div>
  );
}
