'use client';

import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Download,
  Film,
  FolderPlus,
  Loader2,
  Mic,
  VolumeX,
  X,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { downloadVideoBlob } from '../services/clip-export';
import { AudioExportStrip } from './audio-export-strip';
import {
  cutSingleSegment,
  exportMergedSingleVideo,
} from '../services/video-cutter';
import type {
  BackgroundAudioTrack,
  ExportQuality,
  TimelineSegment,
  VideoProject,
  VoiceoverAsset,
} from '../types/cutter.types';
import {
  formatFileSize,
  formatPresetLabel,
  formatShortDuration,
  formatTimecode,
} from '../utils/timecode';
import { countActiveTransitions } from '../utils/transitions';

export interface ExportClipsModalProps {
  isOpen: boolean;
  project: VideoProject;
  voiceovers: Record<string, VoiceoverAsset>;
  backgroundAudio: BackgroundAudioTrack | null;
  isBatchCutting: boolean;
  onClose: () => void;
  onStartBatchCut: (folderName: string) => void;
}

export function ExportClipsModal({
  isOpen,
  project,
  voiceovers,
  backgroundAudio,
  isBatchCutting,
  onClose,
  onStartBatchCut,
}: ExportClipsModalProps) {
  if (!isOpen) return null;

  return (
    <ExportClipsDialogContent
      key={`${project.id}-${project.intervalSeconds}`}
      project={project}
      voiceovers={voiceovers}
      backgroundAudio={backgroundAudio}
      isBatchCutting={isBatchCutting}
      onClose={onClose}
      onStartBatchCut={onStartBatchCut}
    />
  );
}

type ExportClipsDialogContentProps = Omit<ExportClipsModalProps, 'isOpen'>;

function ExportClipsDialogContent({
  project,
  voiceovers,
  backgroundAudio,
  isBatchCutting,
  onClose,
  onStartBatchCut,
}: ExportClipsDialogContentProps) {
  const [outputName, setOutputName] = useState(
    `${project.name} (${formatPresetLabel(project.intervalSeconds)} cuts)`,
  );
  const [quality, setQuality] = useState<ExportQuality>('high');
  const [activeClipId, setActiveClipId] = useState<string | null>(null);
  const [clipPercent, setClipPercent] = useState(0);
  const [mergedPercent, setMergedPercent] = useState<number | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const enabledSegments = project.segments.filter((seg) => seg.enabled);
  const totalDuration = enabledSegments.reduce(
    (sum, seg) => sum + Math.max(0, seg.endTime - seg.startTime),
    0,
  );
  const estimatedSizeBytes =
    project.duration > 0
      ? Math.round((totalDuration / project.duration) * project.size)
      : project.size;

  const isBusy =
    isBatchCutting || activeClipId !== null || mergedPercent !== null;

  const handleDownloadSingleClip = async (
    segment: TimelineSegment,
    index: number,
  ) => {
    if (isBusy) return;
    setExportError(null);
    setActiveClipId(segment.id);
    setClipPercent(0);
    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const rendered = await cutSingleSegment({
        sourceBlob: project.videoBlob,
        segment,
        canvasWidth: project.width,
        canvasHeight: project.height,
        quality,
        projectMutedOriginal: project.muteOriginalAudio,
        voiceovers,
        backgroundAudio,
        signal: controller.signal,
        onProgress: setClipPercent,
      });
      const order = String(index + 1).padStart(2, '0');
      downloadVideoBlob(
        rendered.blob,
        `${project.name}_${order}_${segment.title}`,
        rendered.mimeType,
      );
    } catch (err) {
      if (!(err instanceof DOMException && err.name === 'AbortError')) {
        setExportError(
          err instanceof Error ? err.message : 'Unable to export this clip.',
        );
      }
    } finally {
      abortRef.current = null;
      setActiveClipId(null);
      setClipPercent(0);
    }
  };

  const handleDownloadMergedVideo = async () => {
    if (isBusy || enabledSegments.length === 0) return;
    setExportError(null);
    setMergedPercent(0);
    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const rendered = await exportMergedSingleVideo({
        sourceBlob: project.videoBlob,
        segments: enabledSegments,
        canvasWidth: project.width,
        canvasHeight: project.height,
        quality,
        projectMutedOriginal: project.muteOriginalAudio,
        voiceovers,
        backgroundAudio,
        signal: controller.signal,
        onProgress: setMergedPercent,
      });
      const base = outputName.trim() || `${project.name}_edited`;
      downloadVideoBlob(rendered.blob, base, rendered.mimeType);
    } catch (err) {
      if (!(err instanceof DOMException && err.name === 'AbortError')) {
        setExportError(
          err instanceof Error
            ? err.message
            : 'Unable to export combined video.',
        );
      }
    } finally {
      abortRef.current = null;
      setMergedPercent(null);
    }
  };

  const handleCutAllToFolder = () => {
    if (isBusy || enabledSegments.length === 0) return;
    const finalName =
      outputName.trim() ||
      `${project.name} (${formatPresetLabel(project.intervalSeconds)} cuts)`;
    onClose();
    onStartBatchCut(finalName);
  };

  const handleCancelActive = () => {
    abortRef.current?.abort();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="export-clips-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isBusy) onClose();
      }}
    >
      <div className="flex max-h-[85vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-white/12 bg-[#12151C] shadow-2xl">
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-white/10 px-5 py-4">
          <div className="min-w-0">
            <h2
              id="export-clips-modal-title"
              className="font-display text-base font-semibold text-[#F3F5F8]"
            >
              Export &amp; Download Clips
            </h2>
            <p className="mt-0.5 font-mono text-xs tabular-nums text-[#8E96A8]">
              {enabledSegments.length} of {project.segments.length} clips active
              {' · '}
              {formatShortDuration(totalDuration)} total
              {' · '}
              Est. ~{formatFileSize(estimatedSizeBytes)}
            </p>
          </div>
          <Button
            variant="ghost"
            size="icon"
            aria-label="Close export modal"
            disabled={isBusy}
            onClick={onClose}
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </Button>
        </div>

        {/* Output Name & Full Export Options */}
        <div className="shrink-0 space-y-3 border-b border-white/10 bg-[#0F1219] px-5 py-4">
          <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto]">
            <div>
              <label
                htmlFor="export-output-name"
                className="block text-[11px] font-medium text-[#A8B0C2]"
              >
                Folder / File Name
              </label>
              <input
                id="export-output-name"
                type="text"
                value={outputName}
                disabled={isBusy}
                onChange={(e) => setOutputName(e.target.value)}
                placeholder="Output folder or video name"
                className="mt-1 h-9 w-full rounded-lg border border-white/12 bg-[#0B0D11] px-3 text-xs text-[#F3F5F8] placeholder:text-[#616A7D] focus:border-amber-400 focus:outline-none disabled:opacity-60"
              />
            </div>

            <div>
              <span className="block text-[11px] font-medium text-[#A8B0C2]">
                Video Quality
              </span>
              <div className="mt-1 inline-flex h-9 items-center gap-0.5 rounded-lg border border-white/12 bg-[#0B0D11] p-0.5">
                {(
                  [
                    { id: 'standard', label: 'Compact' },
                    { id: 'high', label: 'High' },
                    { id: 'max', label: 'Max' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    disabled={isBusy}
                    onClick={() => setQuality(opt.id)}
                    className={`h-7 rounded-md px-2.5 text-[11px] font-medium transition-colors cursor-pointer disabled:opacity-50 ${
                      quality === opt.id
                        ? 'bg-amber-500/20 text-amber-200 ring-1 ring-amber-400/50'
                        : 'text-[#8E96A8] hover:text-[#F3F5F8]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <p className="font-mono text-[10px] text-[#7E879A]">
            {(() => {
              const activeTrCount = countActiveTransitions(enabledSegments);
              return activeTrCount > 0
                ? `${activeTrCount} custom transition${activeTrCount === 1 ? '' : 's'} active · Continuous H.264 render`
                : 'Transitions: Smooth cut (None) · Continuous H.264 render';
            })()}
          </p>

          <div className="grid gap-2.5 sm:grid-cols-2">
            <Button
              variant="primary"
              size="md"
              disabled={isBusy || enabledSegments.length === 0}
              onClick={handleCutAllToFolder}
              className="w-full"
            >
              <FolderPlus className="h-4 w-4" aria-hidden="true" />
              Cut &amp; Save All ({enabledSegments.length} Clips)
            </Button>

            <Button
              variant="secondary"
              size="md"
              disabled={isBusy || enabledSegments.length === 0}
              onClick={() => void handleDownloadMergedVideo()}
              className="w-full border-teal-500/35 bg-teal-500/12 text-teal-100 hover:bg-teal-500/20"
            >
              {mergedPercent !== null ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  Exporting Single Video ({mergedPercent}%)
                </>
              ) : (
                <>
                  <Film className="h-4 w-4 text-teal-300" aria-hidden="true" />
                  Download as Single Video
                </>
              )}
            </Button>
          </div>

          {mergedPercent !== null && (
            <div className="space-y-1.5 pt-1">
              <div className="flex items-center justify-between text-xs">
                <span className="text-[#C5CCDB]">
                  Rendering combined playable video...
                </span>
                <button
                  type="button"
                  onClick={handleCancelActive}
                  className="text-xs font-medium text-red-300 hover:text-red-200 cursor-pointer"
                >
                  Cancel
                </button>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                <div
                  className="h-full bg-teal-400 transition-[width] duration-150"
                  style={{ width: `${mergedPercent}%` }}
                />
              </div>
            </div>
          )}

          {exportError && (
            <div className="flex items-center gap-2 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-200">
              <AlertCircle className="h-4 w-4 shrink-0 text-red-400" />
              <span>{exportError}</span>
            </div>
          )}

          <AudioExportStrip
            projectName={outputName.trim() || project.name}
            projectDuration={project.duration}
            segments={project.segments}
            voiceovers={voiceovers}
            backgroundAudio={backgroundAudio}
            disabled={isBusy}
          />
        </div>

        {/* Individual Clip Downloads List */}
        <div className="flex shrink-0 items-center justify-between border-b border-white/8 px-5 py-2.5 text-[11px] font-medium text-[#8E96A8]">
          <span>Download Individual Scenes</span>
          <span className="font-mono tabular-nums">
            {enabledSegments.length} ready
            {enabledSegments.length > 4 ? ' · scroll for more' : ''}
          </span>
        </div>

        <div className="max-h-[268px] min-h-0 flex-1 divide-y divide-white/8 overflow-y-auto overscroll-contain">
          {enabledSegments.length === 0 ? (
            <div className="px-5 py-10 text-center text-sm text-[#8E96A8]">
              Enable at least one clip in the timeline to export.
            </div>
          ) : (
            enabledSegments.map((segment, index) => {
              const duration = Math.max(0, segment.endTime - segment.startTime);
              const isExportingThis = activeClipId === segment.id;
              const hasVo = Boolean(voiceovers[segment.id]);
              const isMuted =
                Boolean(project.muteOriginalAudio) ||
                Boolean(segment.muteOriginalAudio);

              return (
                <div
                  key={segment.id}
                  className="flex items-center justify-between gap-3 px-5 py-3 hover:bg-white/[0.02]"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs text-[#7E879A]">
                        #{String(index + 1).padStart(2, '0')}
                      </span>
                      <span className="truncate text-sm font-medium text-[#F3F5F8]">
                        {segment.title}
                      </span>
                      {hasVo && (
                        <span
                          title="Includes clip voiceover"
                          className="inline-flex items-center gap-1 rounded bg-teal-500/15 px-1.5 py-0.5 text-[10px] font-medium text-teal-300"
                        >
                          <Mic className="h-2.5 w-2.5" aria-hidden="true" />
                          VO
                        </span>
                      )}
                      {isMuted && (
                        <span
                          title="Original video audio muted"
                          className="inline-flex items-center gap-1 rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-medium text-amber-300"
                        >
                          <VolumeX className="h-2.5 w-2.5" aria-hidden="true" />
                          Muted
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 font-mono text-[11px] tabular-nums text-[#8E96A8]">
                      {formatTimecode(segment.startTime)} to{' '}
                      {formatTimecode(segment.endTime)} ·{' '}
                      {formatShortDuration(duration)}
                    </p>
                  </div>

                  {isExportingThis ? (
                    <div className="flex items-center gap-2">
                      <span className="inline-flex items-center gap-1.5 font-mono text-xs tabular-nums text-amber-300">
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        {clipPercent}%
                      </span>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={handleCancelActive}
                        className="h-8 px-2 text-xs text-red-300 hover:text-red-200"
                      >
                        Cancel
                      </Button>
                    </div>
                  ) : (
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={isBusy}
                      onClick={() => void handleDownloadSingleClip(segment, index)}
                      className="h-8 shrink-0 px-3 text-xs"
                    >
                      <Download className="h-3.5 w-3.5" aria-hidden="true" />
                      Download
                    </Button>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
