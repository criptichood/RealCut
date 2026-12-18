'use client';

import {
  Bookmark,
  CheckSquare,
  Hand,
  ImagePlus,
  Maximize2,
  Merge,
  Mic,
  Redo2,
  SplitSquareHorizontal,
  Trash2,
  Undo2,
  Volume2,
  VolumeX,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { Button } from '@/components/ui/button';

export const MIN_TIMELINE_ZOOM = 1;
export const MAX_TIMELINE_ZOOM = 8;

export interface TimelineToolboxProps {
  hasMarkerAtPlayhead: boolean;
  multiSelectMode: boolean;
  panToolActive: boolean;
  selectedCount: number;
  selectedClipMuted: boolean;
  selectedClipHasVoiceover: boolean;
  selectedClipVoiceoverOverflow: boolean;
  projectMutedOriginal: boolean;
  canMergeSelection: boolean;
  canDeleteSelection: boolean;
  canUndo: boolean;
  canRedo: boolean;
  zoomLevel: number;
  liveStatusText: string | null;
  liveStatusIsSnap: boolean;
  onSplitAtPlayhead: () => void;
  onInsertImage: () => void;
  onDeleteSelected: () => void;
  onToggleMarker: () => void;
  onToggleMultiSelect: () => void;
  onTogglePanTool: () => void;
  onMergeSelected: () => void;
  onToggleSelectedClipMute: () => void;
  onOpenClipVoiceover: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onChangeZoom: (nextZoom: number) => void;
}

export function TimelineToolbox({
  hasMarkerAtPlayhead,
  multiSelectMode,
  panToolActive,
  selectedCount,
  selectedClipMuted,
  selectedClipHasVoiceover,
  selectedClipVoiceoverOverflow,
  projectMutedOriginal,
  canMergeSelection,
  canDeleteSelection,
  canUndo,
  canRedo,
  zoomLevel,
  liveStatusText,
  liveStatusIsSnap,
  onSplitAtPlayhead,
  onInsertImage,
  onDeleteSelected,
  onToggleMarker,
  onToggleMultiSelect,
  onTogglePanTool,
  onMergeSelected,
  onToggleSelectedClipMute,
  onOpenClipVoiceover,
  onUndo,
  onRedo,
  onChangeZoom,
}: TimelineToolboxProps) {
  const clampZoom = (val: number) =>
    Math.min(
      MAX_TIMELINE_ZOOM,
      Math.max(MIN_TIMELINE_ZOOM, Math.round(val * 4) / 4),
    );

  const effectiveMuted = projectMutedOriginal || selectedClipMuted;

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-t-xl border-b border-white/8 bg-[#10131A] px-3 py-2">
      <div className="flex flex-wrap items-center gap-1.5">
        <Button
          variant="secondary"
          size="sm"
          title="Split clip at playhead"
          onClick={onSplitAtPlayhead}
        >
          <SplitSquareHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
          Split
        </Button>

        <Button
          variant="secondary"
          size="sm"
          title="Insert one or more image slides after the selected shot"
          onClick={onInsertImage}
          className="border-sky-500/35 bg-sky-500/12 text-sky-200 hover:bg-sky-500/20"
        >
          <ImagePlus className="h-3.5 w-3.5" aria-hidden="true" />
          Add Image
        </Button>

        <Button
          variant="ghost"
          size="sm"
          disabled={!canDeleteSelection}
          title={
            canDeleteSelection
              ? `Delete selected clip${selectedCount > 1 ? 's' : ''}`
              : 'At least one clip must remain'
          }
          onClick={onDeleteSelected}
          className="border border-white/8 bg-[#181D27] text-[#D5DBE8] hover:border-red-500/40 hover:bg-red-500/15 hover:text-red-300"
        >
          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
          Delete{selectedCount > 1 ? ` (${selectedCount})` : ''}
        </Button>

        <Button
          variant={hasMarkerAtPlayhead ? 'secondary' : 'ghost'}
          size="sm"
          title="Pin or remove snap marker at playhead"
          onClick={onToggleMarker}
          className={
            hasMarkerAtPlayhead
              ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/20'
              : undefined
          }
        >
          <Bookmark className="h-3.5 w-3.5" aria-hidden="true" />
          {hasMarkerAtPlayhead ? 'Unmark' : 'Mark'}
        </Button>

        <span aria-hidden="true" className="mx-0.5 h-4 w-px bg-white/10" />

        <Button
          variant="secondary"
          size="sm"
          title="Add, record, or listen to voiceover for the selected clip"
          onClick={onOpenClipVoiceover}
          className={
            selectedClipVoiceoverOverflow
              ? 'border-amber-500/50 bg-amber-500/18 text-amber-200 hover:bg-amber-500/25'
              : selectedClipHasVoiceover
                ? 'border-teal-500/45 bg-teal-500/18 text-teal-200 hover:bg-teal-500/25'
                : 'border-white/10 bg-[#181D27] text-[#E6EBF5] hover:border-teal-400/40 hover:text-teal-200'
          }
        >
          <Mic className="h-3.5 w-3.5" aria-hidden="true" />
          Voiceover
        </Button>

        <Button
          variant="ghost"
          size="sm"
          disabled={projectMutedOriginal}
          title={
            projectMutedOriginal
              ? 'Original video audio is muted on all clips'
              : effectiveMuted
                ? 'Unmute original audio on selected clip'
                : 'Mute original audio on selected clip'
          }
          onClick={onToggleSelectedClipMute}
          className={
            effectiveMuted
              ? 'border border-amber-500/45 bg-amber-500/18 text-amber-200 hover:bg-amber-500/25'
              : 'border border-white/8 bg-[#181D27] text-[#D5DBE8] hover:border-white/20 hover:text-white'
          }
        >
          {effectiveMuted ? (
            <VolumeX className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
          ) : (
            <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
          )}
          {effectiveMuted ? 'Clip Muted' : 'Mute Clip'}
        </Button>

        <span aria-hidden="true" className="mx-0.5 h-4 w-px bg-white/10" />

        <Button
          variant={multiSelectMode ? 'secondary' : 'ghost'}
          size="sm"
          title="Select multiple clips to merge or delete"
          onClick={onToggleMultiSelect}
          className={
            multiSelectMode
              ? 'border-amber-500/40 bg-amber-500/15 text-amber-300 hover:bg-amber-500/20'
              : undefined
          }
        >
          <CheckSquare className="h-3.5 w-3.5" aria-hidden="true" />
          Select{selectedCount > 1 ? ` (${selectedCount})` : ''}
        </Button>

        <Button
          variant={canMergeSelection ? 'primary' : 'ghost'}
          size="sm"
          disabled={!canMergeSelection}
          title={
            canMergeSelection
              ? `Merge ${selectedCount} selected clips into one`
              : 'Select 2 or more adjacent clips to merge'
          }
          onClick={onMergeSelected}
        >
          <Merge className="h-3.5 w-3.5" aria-hidden="true" />
          {canMergeSelection ? `Merge (${selectedCount})` : 'Merge'}
        </Button>

        <span aria-hidden="true" className="mx-0.5 h-4 w-px bg-white/10" />

        <Button
          variant="ghost"
          size="icon"
          className="h-8 w-8"
          disabled={!canUndo}
          title="Undo"
          aria-label="Undo"
          onClick={onUndo}
        >
          <Undo2 className="h-3.5 w-3.5" aria-hidden="true" />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          className="h-8 w-8"
          disabled={!canRedo}
          title="Redo"
          aria-label="Redo"
          onClick={onRedo}
        >
          <Redo2 className="h-3.5 w-3.5" aria-hidden="true" />
        </Button>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {liveStatusText && (
          <span
            className={`font-mono text-xs font-medium tabular-nums ${
              liveStatusIsSnap ? 'text-emerald-400' : 'text-amber-400'
            }`}
          >
            {liveStatusText}
          </span>
        )}

        <div className="flex items-center gap-1 rounded-lg border border-white/10 bg-[#0B0D11] px-1.5 py-0.5">
          <Button
            variant="ghost"
            size="icon"
            className={`h-6 w-6 ${
              panToolActive
                ? 'bg-amber-500/20 text-amber-300'
                : 'text-[#A8B0C2]'
            }`}
            disabled={zoomLevel <= MIN_TIMELINE_ZOOM}
            title="Pan tool: drag timeline left/right (you can also drag anytime when zoomed)"
            aria-label="Toggle pan tool"
            onClick={onTogglePanTool}
          >
            <Hand className="h-3.5 w-3.5" aria-hidden="true" />
          </Button>

          <span aria-hidden="true" className="mx-0.5 h-3.5 w-px bg-white/10" />

          <Button
            variant="ghost"
            size="icon"
            className="h-6 w-6"
            disabled={zoomLevel <= MIN_TIMELINE_ZOOM}
            title="Zoom out timeline (or scroll mouse wheel on timeline)"
            aria-label="Zoom out timeline"
            onClick={() => onChangeZoom(clampZoom(zoomLevel / 1.5))}
          >
            <ZoomOut className="h-3.5 w-3.5" aria-hidden="true" />
          </Button>

          <input
            type="range"
            aria-label="Timeline zoom level"
            min={MIN_TIMELINE_ZOOM}
            max={MAX_TIMELINE_ZOOM}
            step={0.25}
            value={zoomLevel}
            onChange={(e) => onChangeZoom(Number(e.target.value))}
            className="h-1 w-14 cursor-pointer accent-amber-500 sm:w-18"
          />

          <Button
            variant="ghost"
            size="icon"
            className="h-6 w-6"
            disabled={zoomLevel >= MAX_TIMELINE_ZOOM}
            title="Zoom in timeline (or scroll mouse wheel on timeline)"
            aria-label="Zoom in timeline"
            onClick={() => onChangeZoom(clampZoom(zoomLevel * 1.5))}
          >
            <ZoomIn className="h-3.5 w-3.5" aria-hidden="true" />
          </Button>

          <span className="min-w-[2.2rem] text-center font-mono text-[11px] tabular-nums text-[#C5CCDB]">
            {zoomLevel.toFixed(zoomLevel % 1 === 0 ? 0 : 1)}x
          </span>

          {zoomLevel > MIN_TIMELINE_ZOOM && (
            <Button
              variant="ghost"
              size="icon"
              className="h-6 w-6"
              title="Reset zoom to fit"
              aria-label="Reset zoom to fit"
              onClick={() => onChangeZoom(MIN_TIMELINE_ZOOM)}
            >
              <Maximize2 className="h-3 w-3" aria-hidden="true" />
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
