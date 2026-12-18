'use client';

import { useMemo, useState } from 'react';
import { ArrowRight, Film, RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { PendingVideoDraft } from '../types/cutter.types';
import {
  buildIntervalSegments,
  formatFileSize,
  formatPresetLabel,
  formatShortDuration,
  formatTimecode,
  getSmartIntervalPresets,
  MIN_SEGMENT_DURATION,
} from '../utils/timecode';

type SplitMode = 'duration' | 'count';
type DurationUnit = 'seconds' | 'minutes';

export interface NewProjectSetupProps {
  draft: PendingVideoDraft;
  onGenerate: (projectName: string, intervalSeconds: number) => Promise<void>;
  onCancel: () => void;
  onChooseDifferent: () => void;
}

export function NewProjectSetup({
  draft,
  onGenerate,
  onCancel,
  onChooseDifferent,
}: NewProjectSetupProps) {
  const smartPresets = useMemo(
    () => getSmartIntervalPresets(draft.duration),
    [draft.duration],
  );

  const defaultInterval = smartPresets.includes(5)
    ? 5
    : (smartPresets[0] ?? 5);

  const [projectName, setProjectName] = useState(draft.name);
  const [splitMode, setSplitMode] = useState<SplitMode>('duration');
  const [unit, setUnit] = useState<DurationUnit>(
    defaultInterval >= 60 ? 'minutes' : 'seconds',
  );
  const [durationInput, setDurationInput] = useState(
    defaultInterval >= 60
      ? String(defaultInterval / 60)
      : String(defaultInterval),
  );
  const [splitCountInput, setSplitCountInput] = useState(
    String(Math.max(2, Math.min(20, Math.round(draft.duration / defaultInterval)))),
  );
  const [isCreating, setIsCreating] = useState(false);

  const resolvedIntervalSeconds = useMemo(() => {
    if (splitMode === 'duration') {
      const parsed = Number.parseFloat(durationInput);
      if (!Number.isFinite(parsed) || parsed <= 0) return defaultInterval;
      const rawSeconds = unit === 'minutes' ? parsed * 60 : parsed;
      return Math.min(draft.duration, Math.max(MIN_SEGMENT_DURATION, rawSeconds));
    }

    const parsedCount = Number.parseInt(splitCountInput, 10);
    const safeCount = Number.isFinite(parsedCount)
      ? Math.max(1, Math.min(500, parsedCount))
      : 4;
    return Math.max(MIN_SEGMENT_DURATION, draft.duration / safeCount);
  }, [
    defaultInterval,
    draft.duration,
    durationInput,
    splitCountInput,
    splitMode,
    unit,
  ]);

  const previewSegmentCount = useMemo(
    () => buildIntervalSegments(draft.duration, resolvedIntervalSeconds).length,
    [draft.duration, resolvedIntervalSeconds],
  );

  const handleSelectPreset = (seconds: number) => {
    setSplitMode('duration');
    if (seconds >= 60 && seconds % 60 === 0) {
      setUnit('minutes');
      setDurationInput(String(seconds / 60));
    } else {
      setUnit('seconds');
      setDurationInput(String(seconds));
    }
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setIsCreating(true);
    try {
      await onGenerate(projectName, resolvedIntervalSeconds);
    } finally {
      setIsCreating(false);
    }
  };

  return (
    <section className="mx-auto max-w-4xl px-6 py-8 lg:py-12">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/8 pb-5">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-[#F3F5F8]">
            Configure Initial Timeline Splits
          </h1>
          <p className="mt-1 text-sm text-[#8E96A8]">
            Choose how your video should be demarcated before entering the
            editor.
          </p>
        </div>
        <Button variant="ghost" size="sm" onClick={onCancel}>
          Cancel
        </Button>
      </div>

      <form
        onSubmit={handleSubmit}
        className="mt-8 grid gap-8 lg:grid-cols-12"
      >
        {/* Left: Staged video preview card */}
        <div className="space-y-4 lg:col-span-5">
          <div className="overflow-hidden rounded-xl border border-white/10 bg-[#12151C]">
            <div className="relative aspect-video w-full bg-[#07090C]">
              {draft.posterDataUrl ? (
                <img
                  src={draft.posterDataUrl}
                  alt={draft.name}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full items-center justify-center text-[#5A6275]">
                  <Film className="h-8 w-8" />
                </div>
              )}
              <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-center justify-between bg-gradient-to-t from-black/85 via-black/35 to-transparent px-3 py-2 font-mono text-xs tabular-nums text-[#F3F5F8]">
                <span>
                  {draft.width}×{draft.height}
                </span>
                <span>{formatTimecode(draft.duration)}</span>
              </div>
            </div>

            <div className="p-4">
              <p className="truncate text-sm font-medium text-[#F3F5F8]">
                {draft.file.name}
              </p>
              <div className="mt-1 flex items-center gap-2 font-mono text-xs tabular-nums text-[#8E96A8]">
                <span>{formatShortDuration(draft.duration)}</span>
                <span aria-hidden="true">·</span>
                <span>{formatFileSize(draft.size)}</span>
              </div>
              <Button
                variant="ghost"
                size="sm"
                className="mt-3 px-0 text-xs text-amber-400 hover:bg-transparent hover:text-amber-300"
                onClick={onChooseDifferent}
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                Choose another video
              </Button>
            </div>
          </div>
        </div>

        {/* Right: Project name & duration-aware split settings */}
        <div className="space-y-6 rounded-xl border border-white/8 bg-[#12151C] p-6 lg:col-span-7">
          <div>
            <label
              htmlFor="draft-project-name"
              className="block text-xs font-medium text-[#9AA2B5]"
            >
              Project Name
            </label>
            <input
              id="draft-project-name"
              type="text"
              value={projectName}
              onChange={(e) => setProjectName(e.target.value)}
              className="mt-1.5 h-10 w-full rounded-lg border border-white/10 bg-[#0B0D11] px-3 text-sm text-[#F3F5F8] focus:border-amber-400 focus:outline-none"
            />
          </div>

          <div>
            <span className="block text-xs font-medium text-[#9AA2B5]">
              Demarcation Method
            </span>
            <div className="mt-2 inline-flex rounded-lg bg-[#0B0D11] p-1">
              <button
                type="button"
                onClick={() => setSplitMode('duration')}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                  splitMode === 'duration'
                    ? 'bg-amber-500 text-[#0B0D11]'
                    : 'text-[#9AA2B5] hover:text-[#F3F5F8]'
                }`}
              >
                By Segment Length
              </button>
              <button
                type="button"
                onClick={() => setSplitMode('count')}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                  splitMode === 'count'
                    ? 'bg-amber-500 text-[#0B0D11]'
                    : 'text-[#9AA2B5] hover:text-[#F3F5F8]'
                }`}
              >
                By Number of Splits
              </button>
            </div>
          </div>

          {splitMode === 'duration' ? (
            <div className="space-y-4">
              <div>
                <span className="block text-xs text-[#8E96A8]">
                  Suggested for this {formatShortDuration(draft.duration)} video
                </span>
                <div className="mt-2 flex flex-wrap gap-2">
                  {smartPresets.map((sec) => {
                    const isSelected =
                      Math.abs(resolvedIntervalSeconds - sec) < 0.05;
                    return (
                      <button
                        key={sec}
                        type="button"
                        onClick={() => handleSelectPreset(sec)}
                        className={`h-9 rounded-lg border px-3.5 font-mono text-xs font-medium tabular-nums transition-colors cursor-pointer ${
                          isSelected
                            ? 'border-amber-400 bg-amber-500/15 text-amber-300'
                            : 'border-white/10 bg-[#0B0D11] text-[#D5DBE8] hover:border-white/25'
                        }`}
                      >
                        {formatPresetLabel(sec)}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label
                  htmlFor="custom-split-duration"
                  className="block text-xs text-[#8E96A8]"
                >
                  Custom segment duration
                </label>
                <div className="mt-1.5 flex items-center gap-2">
                  <input
                    id="custom-split-duration"
                    type="number"
                    min={unit === 'minutes' ? 0.1 : MIN_SEGMENT_DURATION}
                    step={unit === 'minutes' ? '0.5' : '1'}
                    value={durationInput}
                    onChange={(e) => setDurationInput(e.target.value)}
                    className="h-10 w-28 rounded-lg border border-white/10 bg-[#0B0D11] px-3 font-mono text-sm tabular-nums text-[#F3F5F8] focus:border-amber-400 focus:outline-none"
                  />
                  <div className="inline-flex rounded-lg border border-white/10 bg-[#0B0D11] p-1">
                    <button
                      type="button"
                      onClick={() => setUnit('seconds')}
                      className={`rounded px-2.5 py-1 text-xs font-medium cursor-pointer ${
                        unit === 'seconds'
                          ? 'bg-[#1D2330] text-[#F3F5F8]'
                          : 'text-[#8E96A8] hover:text-[#F3F5F8]'
                      }`}
                    >
                      Seconds
                    </button>
                    <button
                      type="button"
                      onClick={() => setUnit('minutes')}
                      className={`rounded px-2.5 py-1 text-xs font-medium cursor-pointer ${
                        unit === 'minutes'
                          ? 'bg-[#1D2330] text-[#F3F5F8]'
                          : 'text-[#8E96A8] hover:text-[#F3F5F8]'
                      }`}
                    >
                      Minutes
                    </button>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div>
              <label
                htmlFor="split-count-input"
                className="block text-xs text-[#8E96A8]"
              >
                Number of equal segments
              </label>
              <input
                id="split-count-input"
                type="number"
                min={1}
                max={500}
                step={1}
                value={splitCountInput}
                onChange={(e) => setSplitCountInput(e.target.value)}
                className="mt-1.5 h-10 w-32 rounded-lg border border-white/10 bg-[#0B0D11] px-3 font-mono text-sm tabular-nums text-[#F3F5F8] focus:border-amber-400 focus:outline-none"
              />
            </div>
          )}

          {/* Live summary readout */}
          <div className="flex items-center justify-between border-t border-white/8 pt-5">
            <div className="text-xs text-[#8E96A8]">
              <span className="font-mono text-sm font-semibold tabular-nums text-[#F3F5F8]">
                {previewSegmentCount} segments
              </span>{' '}
              · ~{formatShortDuration(resolvedIntervalSeconds)} each
            </div>

            <Button
              type="submit"
              variant="primary"
              size="lg"
              disabled={isCreating}
            >
              {isCreating ? 'Creating…' : 'Generate Timeline'}
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Button>
          </div>
        </div>
      </form>
    </section>
  );
}
