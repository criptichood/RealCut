'use client';

import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckSquare,
  Film,
  GripVertical,
  ImagePlus,
  Images,
  Mic,
  Play,
  Square,
  Trash2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { TimelineSegment, VoiceoverAsset } from '../types/cutter.types';
import {
  areSegmentsTouching,
  formatShortDuration,
  formatTimecode,
} from '../utils/timecode';
import { getSegmentSourceRange, isImageSegment } from '../utils/timeline-sequence';
import { ShotFineControls } from './shot-fine-controls';

export interface ShotsRailProps {
  duration: number;
  filmstripFrames: string[];
  segments: TimelineSegment[];
  selectedSegmentIds: string[];
  projectMutedOriginal: boolean;
  voiceovers: Record<string, VoiceoverAsset>;
  onClickSegment: (
    segment: TimelineSegment,
    modifiers: { ctrlOrMeta: boolean; shiftKey: boolean },
  ) => void;
  onOpenClipVoiceover: (segment: TimelineSegment) => void;
  onReorderSegments: (fromIndex: number, toIndex: number) => void;
  onInsertImageAfterSelected: () => void;
  onResizeImageDuration: (segmentIndex: number, nextDuration: number) => void;
  onNudgeBoundary: (boundaryIndex: number, targetTime: number) => void;
  onMergeWithNext: (firstIndex: number) => void;
  onDeleteSegment: (segmentId: string) => void;
  onToggleEnabled: (segmentId: string) => void;
  onToggleSegmentMute: (segmentId: string) => void;
  onRenameSegment: (segmentId: string, title: string) => void;
  onOpenTransitionPicker: (segmentIndex: number) => void;
}

function getShotThumbnail(
  filmstripFrames: string[],
  segment: TimelineSegment,
  duration: number,
): string | null {
  if (isImageSegment(segment) && segment.imageDataUrl) {
    return segment.imageDataUrl;
  }
  if (filmstripFrames.length === 0 || duration <= 0) return null;
  const { sourceStart, sourceEnd } = getSegmentSourceRange(segment);
  const midpoint = (sourceStart + sourceEnd) / 2;
  const ratio = Math.min(0.999, Math.max(0, midpoint / duration));
  const idx = Math.floor(ratio * filmstripFrames.length);
  return filmstripFrames[idx] ?? filmstripFrames[0] ?? null;
}

export function ShotsRail({
  duration,
  filmstripFrames,
  segments,
  selectedSegmentIds,
  projectMutedOriginal,
  voiceovers,
  onClickSegment,
  onOpenClipVoiceover,
  onReorderSegments,
  onInsertImageAfterSelected,
  onResizeImageDuration,
  onNudgeBoundary,
  onMergeWithNext,
  onDeleteSegment,
  onToggleEnabled,
  onToggleSegmentMute,
  onRenameSegment,
  onOpenTransitionPicker,
}: ShotsRailProps) {
  const [dragFromIdx, setDragFromIdx] = useState<number | null>(null);
  const [dropTargetIdx, setDropTargetIdx] = useState<number | null>(null);

  const enabledCount = segments.filter((s) => s.enabled).length;
  const selectedSet = useMemo(
    () => new Set(selectedSegmentIds),
    [selectedSegmentIds],
  );
  const singleSelectedId =
    selectedSegmentIds.length === 1 ? selectedSegmentIds[0] : null;
  const canDeleteAny = segments.length > 1;

  const commitDrop = (insertIndex: number) => {
    if (dragFromIdx === null) return;
    const adjusted = insertIndex > dragFromIdx ? insertIndex - 1 : insertIndex;
    const clamped = Math.max(0, Math.min(segments.length - 1, adjusted));
    if (clamped !== dragFromIdx) {
      onReorderSegments(dragFromIdx, clamped);
    }
    setDragFromIdx(null);
    setDropTargetIdx(null);
  };

  return (
    <aside className="flex h-full min-h-0 flex-col overflow-hidden rounded-xl border border-white/8 bg-[#12151C]">
      {/* Rail Header */}
      <div className="flex items-center justify-between gap-2 border-b border-white/8 bg-[#0E1117] px-3 py-2.5">
        <div className="flex items-center gap-1.5">
          <Film className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
          <h2 className="text-xs font-semibold text-[#F3F5F8]">
            Shots ({segments.length})
          </h2>
          <span className="font-mono text-[10px] tabular-nums text-[#7E879A]">
            {enabledCount}/{segments.length}
          </span>
        </div>

        <button
          type="button"
          onClick={onInsertImageAfterSelected}
          title="Insert image slide(s) after the selected shot"
          className="inline-flex items-center gap-1 rounded-md border border-sky-500/35 bg-sky-500/12 px-2 py-1 text-[10px] font-medium text-sky-200 transition-colors hover:bg-sky-500/20 cursor-pointer"
        >
          <ImagePlus className="h-3 w-3" aria-hidden="true" />
          Add Image
        </button>
      </div>

      {/* Scrollable Shot Cards with Drag-and-Drop Reorder */}
      <div className="flex-1 space-y-1.5 overflow-y-auto p-2">
        {segments.map((segment, index) => {
          const isSelected = selectedSet.has(segment.id);
          const showFineControls = singleSelectedId === segment.id;
          const segDuration = segment.endTime - segment.startTime;
          const isImg = isImageSegment(segment);
          const nextSeg =
            index < segments.length - 1 ? segments[index + 1] : null;
          const touchesNext = nextSeg
            ? areSegmentsTouching(segment, nextSeg) && !isImg && !isImageSegment(nextSeg)
            : false;
          const vo = voiceovers[segment.id];
          const voOverflow = Boolean(vo && vo.duration > segDuration + 0.15);
          const isMuted =
            isImg || projectMutedOriginal || Boolean(segment.muteOriginalAudio);
          const thumb = getShotThumbnail(filmstripFrames, segment, duration);
          const isDragged = dragFromIdx === index;
          const showDropBefore = dropTargetIdx === index;
          const showDropAfter =
            index === segments.length - 1 && dropTargetIdx === segments.length;

          return (
            <div key={segment.id} className="relative">
              {showDropBefore && (
                <div className="mb-1 h-0.5 w-full rounded-full bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.9)]" />
              )}

              <div
                draggable={segments.length > 1}
                onDragStart={(e) => {
                  setDragFromIdx(index);
                  e.dataTransfer.effectAllowed = 'move';
                  e.dataTransfer.setData('text/plain', String(index));
                }}
                onDragOver={(e) => {
                  if (dragFromIdx === null) return;
                  e.preventDefault();
                  const rect = e.currentTarget.getBoundingClientRect();
                  const isBelowMid = e.clientY > rect.top + rect.height / 2;
                  setDropTargetIdx(isBelowMid ? index + 1 : index);
                }}
                onDrop={(e) => {
                  if (dragFromIdx === null) return;
                  e.preventDefault();
                  const rect = e.currentTarget.getBoundingClientRect();
                  const isBelowMid = e.clientY > rect.top + rect.height / 2;
                  commitDrop(isBelowMid ? index + 1 : index);
                }}
                onDragEnd={() => {
                  setDragFromIdx(null);
                  setDropTargetIdx(null);
                }}
                onClick={(event) =>
                  onClickSegment(segment, {
                    ctrlOrMeta: event.ctrlKey || event.metaKey,
                    shiftKey: event.shiftKey,
                  })
                }
                className={`group cursor-pointer rounded-lg border p-2 transition-colors ${
                  isDragged
                    ? 'border-amber-400/70 opacity-45'
                    : isSelected
                      ? 'border-amber-400/55 bg-amber-500/12'
                      : 'border-white/6 bg-[#0D1017]/80 hover:border-white/15 hover:bg-[#141923]'
                } ${!segment.enabled ? 'opacity-50' : ''}`}
              >
                <div className="flex items-start gap-2">
                  {/* Drag Handle */}
                  {segments.length > 1 && (
                    <div
                      title="Drag to reorder shot"
                      className="mt-3 shrink-0 cursor-grab text-white/25 hover:text-amber-300 active:cursor-grabbing"
                    >
                      <GripVertical className="h-3.5 w-3.5" aria-hidden="true" />
                    </div>
                  )}

                  {/* Shot Thumbnail Preview */}
                  <div className="relative h-11 w-[64px] shrink-0 overflow-hidden rounded-md border border-white/10 bg-[#07090C]">
                    {thumb ? (
                      <img
                        src={thumb}
                        alt={segment.title}
                        draggable={false}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-[10px] font-mono text-[#6E778A]">
                        #{index + 1}
                      </div>
                    )}
                    <button
                      type="button"
                      aria-label={
                        segment.enabled
                          ? `Exclude ${segment.title} from export`
                          : `Include ${segment.title} in export`
                      }
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggleEnabled(segment.id);
                      }}
                      className="absolute top-1 left-1 flex h-4 w-4 items-center justify-center rounded bg-[#0B0D11]/85 text-[#8E96A8] hover:text-amber-400 cursor-pointer"
                    >
                      {segment.enabled ? (
                        <CheckSquare className="h-3 w-3 text-amber-400" />
                      ) : (
                        <Square className="h-3 w-3" />
                      )}
                    </button>
                    {isImg && (
                      <span className="pointer-events-none absolute right-1 bottom-1 flex h-3.5 w-3.5 items-center justify-center rounded bg-black/80 text-sky-300">
                        <Images className="h-2.5 w-2.5" aria-hidden="true" />
                      </span>
                    )}
                  </div>

                  {/* Title, Duration & Timecode */}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-1.5">
                      <input
                        type="text"
                        value={segment.title}
                        aria-label={`Title for clip ${index + 1}`}
                        onClick={(e) => e.stopPropagation()}
                        onChange={(e) =>
                          onRenameSegment(segment.id, e.target.value)
                        }
                        className="min-w-0 flex-1 truncate rounded bg-transparent px-1 py-0.5 text-xs font-medium text-[#F3F5F8] hover:bg-white/5 focus:bg-[#0B0D11] focus:outline-none focus:ring-1 focus:ring-amber-400"
                      />
                      <span className="shrink-0 font-mono text-[11px] font-semibold tabular-nums text-amber-400">
                        {formatShortDuration(segDuration)}
                      </span>
                    </div>

                    <span className="mt-0.5 block px-1 font-mono text-[10px] tabular-nums text-[#8E96A8]">
                      {formatTimecode(segment.startTime)} →{' '}
                      {formatTimecode(segment.endTime)}
                    </span>

                    {/* Action Row */}
                    <div className="mt-1.5 flex items-center justify-between gap-1 px-0.5">
                      <div className="min-w-0 truncate">
                        {vo ? (
                          <span
                            className={`block truncate font-mono text-[10px] tabular-nums ${
                              voOverflow ? 'text-amber-300' : 'text-teal-300'
                            }`}
                          >
                            {vo.source === 'recorded'
                              ? 'Mic VO'
                              : vo.source === 'uploaded'
                                ? 'Audio VO'
                                : vo.voice}{' '}
                            · {formatShortDuration(vo.duration)}
                          </span>
                        ) : segment.voiceoverScript?.trim() ? (
                          <span className="block truncate text-[10px] text-[#7E879A]">
                            Script drafted
                          </span>
                        ) : isImg ? (
                          <span className="block truncate text-[10px] text-sky-300/80">
                            Image slide
                          </span>
                        ) : null}
                      </div>

                      <div className="flex shrink-0 items-center gap-1">
                        {!isImg && (
                          <button
                            type="button"
                            title={
                              isMuted
                                ? 'Original clip audio muted (click to unmute)'
                                : 'Mute original clip audio'
                            }
                            aria-label={`Toggle original audio mute for ${segment.title}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              onToggleSegmentMute(segment.id);
                            }}
                            className={`flex h-6 w-6 items-center justify-center rounded border transition-colors cursor-pointer ${
                              isMuted
                                ? 'border-amber-500/45 bg-amber-500/20 text-amber-300 hover:bg-amber-500/30'
                                : 'border-white/10 bg-[#181D27] text-[#C5CCDB] hover:border-white/25 hover:text-white'
                            }`}
                          >
                            {isMuted ? (
                              <VolumeX className="h-3 w-3" aria-hidden="true" />
                            ) : (
                              <Volume2 className="h-3 w-3" aria-hidden="true" />
                            )}
                          </button>
                        )}

                        <button
                          type="button"
                          title={
                            vo
                              ? voOverflow
                                ? `Voiceover (${formatShortDuration(vo.duration)}) exceeds clip length`
                                : 'Edit or preview clip voiceover'
                              : 'Add or record voiceover for this clip'
                          }
                          aria-label={`Voiceover for ${segment.title}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            onOpenClipVoiceover(segment);
                          }}
                          className={`flex h-6 w-6 items-center justify-center rounded border transition-colors cursor-pointer ${
                            voOverflow
                              ? 'border-amber-500/45 bg-amber-500/20 text-amber-300 hover:bg-amber-500/30'
                              : vo
                                ? 'border-teal-400/45 bg-teal-500/20 text-teal-200 hover:bg-teal-500/30'
                                : 'border-white/10 bg-[#181D27] text-[#C5CCDB] hover:border-teal-400/50 hover:text-teal-200'
                          }`}
                        >
                          {voOverflow ? (
                            <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                          ) : (
                            <Mic className="h-3 w-3" aria-hidden="true" />
                          )}
                        </button>

                        <button
                          type="button"
                          title="Jump playhead to clip start"
                          aria-label={`Jump to ${segment.title}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            onClickSegment(segment, {
                              ctrlOrMeta: false,
                              shiftKey: false,
                            });
                          }}
                          className="flex h-6 w-6 items-center justify-center rounded border border-white/10 bg-[#181D27] text-[#C5CCDB] transition-colors hover:border-amber-400/50 hover:text-amber-300 cursor-pointer"
                        >
                          <Play
                            className="h-3 w-3 translate-x-[0.5px]"
                            aria-hidden="true"
                          />
                        </button>

                        <button
                          type="button"
                          disabled={!canDeleteAny}
                          title={
                            canDeleteAny
                              ? `Delete ${segment.title}`
                              : 'At least one clip must remain'
                          }
                          aria-label={`Delete ${segment.title}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            onDeleteSegment(segment.id);
                          }}
                          className="flex h-6 w-6 items-center justify-center rounded border border-white/10 bg-[#181D27] text-[#C5CCDB] transition-colors hover:border-red-400/50 hover:bg-red-500/20 hover:text-red-300 disabled:opacity-30 cursor-pointer"
                        >
                          <Trash2 className="h-3 w-3" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Selected Shot Fine Controls */}
                {showFineControls && (
                  <ShotFineControls
                    segment={segment}
                    index={index}
                    isImage={isImg}
                    segDuration={segDuration}
                    hasNext={Boolean(nextSeg)}
                    touchesNext={touchesNext}
                    onResizeImageDuration={onResizeImageDuration}
                    onNudgeBoundary={onNudgeBoundary}
                    onMergeWithNext={onMergeWithNext}
                    onOpenTransitionPicker={onOpenTransitionPicker}
                  />
                )}
              </div>

              {showDropAfter && (
                <div className="mt-1 h-0.5 w-full rounded-full bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.9)]" />
              )}
            </div>
          );
        })}
      </div>
    </aside>
  );
}
