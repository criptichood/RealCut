'use client';

import { useCallback, useMemo, useRef, useState } from 'react';
import { useEditorPlayback } from '../hooks/use-editor-playback';
import { useEditorShortcuts } from '../hooks/use-editor-shortcuts';
import type { BatchVoiceoverProgress } from '../hooks/use-project-audio';
import type { SaveStatus } from '../hooks/use-segment-history';
import { inspectImageFiles } from '../services/image-media';
import type {
  BackgroundAudioTrack,
  SegmentTransition,
  StagedImageItem,
  TimelineSegment,
  VideoProject,
  VoiceoverAsset,
} from '../types/cutter.types';
import {
  getContiguousSelectionIndices,
  resolveSegmentClickSelection,
} from '../utils/timecode';
import { EditorHeader } from './editor-header';
import { EditorModals } from './editor-modals';
import { ShotsRail } from './shots-rail';
import { TimelineEditor } from './timeline-editor';
import { MIN_TIMELINE_ZOOM, TimelineToolbox } from './timeline-toolbox';
import { VideoPreviewStage } from './video-preview-stage';
import {
  VoiceoverPanel,
  type VoiceoverPanelMode,
  type VoiceoverPanelProps,
} from './voiceover-panel';

type AudioCallbacks = Pick<
  VoiceoverPanelProps,
  | 'musicLibrary'
  | 'musicStatus'
  | 'musicSteps'
  | 'applyingBedId'
  | 'onFitScript'
  | 'onPlanVideoNarration'
  | 'onGenerateVoiceover'
  | 'onGenerateAllVoiceovers'
  | 'onSaveCustomVoiceover'
  | 'onRemoveVoiceover'
  | 'onUploadBackgroundAudio'
  | 'onApplySavedMusicTrack'
  | 'onApplyRoyaltyFreeBed'
  | 'onGenerateAiMusic'
  | 'onOpenBackgroundAudioLibrary'
  | 'onUpdateBackgroundAudio'
  | 'onRemoveBackgroundAudio'
>;

export interface EditorWorkspaceProps extends AudioCallbacks {
  project: VideoProject;
  videoUrl: string | null;
  selectedSegmentIds: string[];
  voiceovers: Record<string, VoiceoverAsset>;
  backgroundAudio: BackgroundAudioTrack | null;
  generatingSegmentId: string | null;
  fittingSegmentId: string | null;
  planningStatus: string | null;
  planningSteps: string[];
  batchProgress: BatchVoiceoverProgress;
  audioError: string | null;
  audioErrorDetail: VoiceoverPanelProps['audioErrorDetail'];
  isCutting: boolean;
  canUndo: boolean;
  canRedo: boolean;
  saveStatus: SaveStatus;
  onClearAudioError: () => void;
  onBackToDashboard: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onToggleMarker: (time: number) => void;
  onRemoveMarker: (markerId: string) => void;
  onBoundaryDragStart: () => void;
  onChangeSelectedIds: (ids: string[]) => void;
  onMoveBoundary: (idx: number, targetTime: number, recordHistory?: boolean) => void;
  onTrimSegmentEdge: (idx: number, edge: 'start' | 'end', targetTime: number, recordHistory?: boolean) => void;
  onSplitAtPlayhead: (time: number) => void;
  onDeleteSegments: (segmentIds: string[]) => void;
  onReorderSegments: (fromIndex: number, toIndex: number) => void;
  onInsertImageClips: (images: StagedImageItem[], insertIndex: number, slideDurationSeconds?: number) => void;
  onResizeImageSegment: (segmentIndex: number, nextDurationSeconds: number, recordHistory?: boolean) => void;
  onMergeWithNext: (firstIndex: number) => void;
  onMergeSelection: (selectedIds: string[]) => void;
  onToggleSegmentEnabled: (segmentId: string) => void;
  onToggleSegmentOriginalMute: (segmentId: string) => void;
  onToggleProjectOriginalMute: () => void;
  onRenameSegment: (segmentId: string, title: string) => void;
  onUpdateSegmentMeta: (segmentId: string, patch: Partial<TimelineSegment>) => void;
  onSetSegmentTransition: (segmentId: string, transition: SegmentTransition) => void;
  onApplyTransitionToAll: (transition: SegmentTransition) => void;
  onStartCut: (folderName: string) => void;
}

export function EditorWorkspace(props: EditorWorkspaceProps) {
  const {
    project, videoUrl, selectedSegmentIds, voiceovers, backgroundAudio,
    musicLibrary, musicStatus, musicSteps, applyingBedId, generatingSegmentId,
    fittingSegmentId, planningStatus, planningSteps, batchProgress, audioError,
    audioErrorDetail, isCutting, canUndo, canRedo, saveStatus, onClearAudioError,
    onBackToDashboard, onUndo, onRedo, onToggleMarker, onRemoveMarker,
    onBoundaryDragStart, onChangeSelectedIds, onMoveBoundary, onTrimSegmentEdge,
    onSplitAtPlayhead, onDeleteSegments, onReorderSegments, onInsertImageClips,
    onResizeImageSegment, onMergeWithNext, onMergeSelection,
    onToggleSegmentEnabled, onToggleSegmentOriginalMute, onToggleProjectOriginalMute,
    onRenameSegment, onUpdateSegmentMeta, onSetSegmentTransition, onApplyTransitionToAll,
    onFitScript, onPlanVideoNarration, onGenerateVoiceover,
    onGenerateAllVoiceovers, onSaveCustomVoiceover, onRemoveVoiceover,
    onUploadBackgroundAudio, onApplySavedMusicTrack, onApplyRoyaltyFreeBed,
    onGenerateAiMusic, onOpenBackgroundAudioLibrary, onUpdateBackgroundAudio,
    onRemoveBackgroundAudio, onStartCut,
  } = props;

  const insertImageInputRef = useRef<HTMLInputElement | null>(null);
  const insertTargetIndexRef = useRef<number>(project.segments.length);

  const [multiSelectMode, setMultiSelectMode] = useState(false);
  const [panToolActive, setPanToolActive] = useState(false);
  const [zoomLevel, setZoomLevel] = useState(MIN_TIMELINE_ZOOM);
  const [showShotsRail, setShowShotsRail] = useState(true);
  const [showVoiceoverRail, setShowVoiceoverRail] = useState(true);
  const [voiceoverMode, setVoiceoverMode] = useState<VoiceoverPanelMode>('full');
  const [voiceoverModalOpen, setVoiceoverModalOpen] = useState(false);
  const [exportModalOpen, setExportModalOpen] = useState(false);
  const [transitionIndex, setTransitionIndex] = useState<number | null>(null);
  const [liveStatus, setLiveStatus] = useState<{ text: string | null; isSnap: boolean }>({
    text: null,
    isSnap: false,
  });

  const markers = useMemo(() => project.markers ?? [], [project.markers]);
  const projectMutedOriginal = Boolean(project.muteOriginalAudio);

  const primarySegment = useMemo(() => {
    const primaryId = selectedSegmentIds[selectedSegmentIds.length - 1];
    return project.segments.find((seg) => seg.id === primaryId) ?? project.segments[0] ?? null;
  }, [project.segments, selectedSegmentIds]);

  const primaryIndex = primarySegment ? project.segments.findIndex((s) => s.id === primarySegment.id) : -1;
  const primaryVoiceover = primarySegment ? voiceovers[primarySegment.id] ?? null : null;
  const primaryVoOverflow = Boolean(
    primarySegment && primaryVoiceover && primaryVoiceover.duration > primarySegment.endTime - primarySegment.startTime + 0.15,
  );

  const enabledCount = useMemo(() => project.segments.filter((seg) => seg.enabled).length, [project.segments]);
  const canMergeSelection = useMemo(
    () => getContiguousSelectionIndices(project.segments, selectedSegmentIds) !== null,
    [project.segments, selectedSegmentIds],
  );
  const canDeleteSelection = useMemo(() => {
    if (selectedSegmentIds.length === 0 || project.segments.length <= 1) return false;
    const selSet = new Set(selectedSegmentIds);
    return project.segments.some((s) => !selSet.has(s.id));
  }, [project.segments, selectedSegmentIds]);

  const handleChangeZoom = useCallback((nextZoom: number) => {
    setZoomLevel(nextZoom);
    if (nextZoom <= MIN_TIMELINE_ZOOM) setPanToolActive(false);
  }, []);

  const syncSelectedSegmentForTime = useCallback(
    (time: number) => {
      if (!multiSelectMode && selectedSegmentIds.length <= 1) {
        const hit = project.segments.find((seg) => time >= seg.startTime && time <= seg.endTime);
        if (hit && hit.id !== selectedSegmentIds[0]) onChangeSelectedIds([hit.id]);
      }
    },
    [multiSelectMode, onChangeSelectedIds, project.segments, selectedSegmentIds],
  );

  const playback = useEditorPlayback({
    duration: project.duration,
    videoUrl,
    segments: project.segments,
    primarySegment,
    projectMutedOriginal,
    voiceovers,
    backgroundAudio,
    onSyncSegmentForTime: syncSelectedSegmentForTime,
  });

  const hasMarkerAtPlayhead = useMemo(
    () => markers.some((m) => Math.abs(m.time - playback.currentTime) <= 0.15),
    [markers, playback.currentTime],
  );

  const handleClickSegment = useCallback(
    (segment: TimelineSegment, modifiers: { ctrlOrMeta: boolean; shiftKey: boolean }) => {
      const { nextIds, shouldSeek } = resolveSegmentClickSelection(
        project.segments,
        selectedSegmentIds,
        segment,
        modifiers,
        multiSelectMode,
      );
      onChangeSelectedIds(nextIds);
      if (shouldSeek) playback.seekMainVideo(segment.startTime);
    },
    [multiSelectMode, onChangeSelectedIds, playback, project.segments, selectedSegmentIds],
  );

  const handleOpenShotVoiceover = useCallback(
    (seg: TimelineSegment) => {
      handleClickSegment(seg, { ctrlOrMeta: false, shiftKey: false });
      setShowVoiceoverRail(true);
      setVoiceoverMode('clip');
    },
    [handleClickSegment],
  );

  const handleDeleteSelected = useCallback(() => {
    if (!canDeleteSelection) return;
    onDeleteSegments(selectedSegmentIds);
    setMultiSelectMode(false);
  }, [canDeleteSelection, onDeleteSegments, selectedSegmentIds]);

  useEditorShortcuts({
    targetTimeRef: playback.targetTimeRef,
    canDeleteSelection,
    onUndo, onRedo,
    onTogglePlay: playback.togglePlay,
    onStepPlayhead: playback.stepPlayhead,
    onSplitAtPlayhead, onToggleMarker,
    onDeleteSelected: handleDeleteSelected,
  });

  const handleMergeSelected = () => {
    if (!canMergeSelection) return;
    onMergeSelection(selectedSegmentIds);
    setMultiSelectMode(false);
  };

  const handleInsertImageFilesAt = useCallback(
    async (files: File[], insertIndex: number) => {
      if (files.length === 0) return;
      try {
        const inspected = await inspectImageFiles(files);
        onInsertImageClips(inspected, insertIndex, 5);
      } catch {
        // Ignore invalid dropped files
      }
    },
    [onInsertImageClips],
  );

  const triggerInsertImageAt = useCallback((insertIndex: number) => {
    insertTargetIndexRef.current = insertIndex;
    insertImageInputRef.current?.click();
  }, []);

  const insertAfterSelectedIndex =
    primaryIndex >= 0 ? primaryIndex + 1 : project.segments.length;

  const gridColsClass =
    showShotsRail && showVoiceoverRail
      ? 'lg:grid-cols-[248px_minmax(0,1fr)_332px] xl:grid-cols-[268px_minmax(0,1fr)_356px]'
      : showShotsRail
        ? 'lg:grid-cols-[268px_minmax(0,1fr)]'
        : showVoiceoverRail
          ? 'lg:grid-cols-[minmax(0,1fr)_356px]'
          : 'grid-cols-1';

  return (
    <div className="min-h-screen bg-[#0B0D11]">
      <input
        ref={insertImageInputRef}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={(e) => {
          const files = Array.from(e.target.files ?? []);
          if (files.length > 0) void handleInsertImageFilesAt(files, insertTargetIndexRef.current);
          e.target.value = '';
        }}
      />
      <EditorHeader
        projectName={project.name}
        width={project.width}
        height={project.height}
        duration={project.duration}
        fileSize={project.size}
        enabledSegmentCount={enabledCount}
        totalSegmentCount={project.segments.length}
        savedMusicCount={musicLibrary.length}
        isCutting={isCutting}
        saveStatus={saveStatus}
        showShotsRail={showShotsRail}
        showVoiceoverRail={showVoiceoverRail}
        onToggleShotsRail={() => setShowShotsRail((prev) => !prev)}
        onToggleVoiceoverRail={() => setShowVoiceoverRail((prev) => !prev)}
        onOpenBackgroundAudioLibrary={onOpenBackgroundAudioLibrary}
        onBack={onBackToDashboard}
        onOpenExport={() => setExportModalOpen(true)}
      />

      <section className="mx-auto max-w-[1720px] px-3 py-3 sm:px-4">
        <div
          className={`grid items-stretch gap-3.5 ${gridColsClass} lg:h-[calc(100vh-4.75rem)] lg:min-h-[660px]`}
        >
          {/* Left Rail: Shots List with Thumbnails */}
          {showShotsRail && (
            <ShotsRail
              duration={project.duration}
              filmstripFrames={project.filmstripFrames}
              segments={project.segments}
              selectedSegmentIds={selectedSegmentIds}
              projectMutedOriginal={projectMutedOriginal}
              voiceovers={voiceovers}
              onClickSegment={handleClickSegment}
              onOpenClipVoiceover={handleOpenShotVoiceover}
              onReorderSegments={onReorderSegments}
              onInsertImageAfterSelected={() => triggerInsertImageAt(insertAfterSelectedIndex)}
              onResizeImageDuration={(segIdx, nextDur) => onResizeImageSegment(segIdx, nextDur, true)}
              onNudgeBoundary={(idx, t) => onMoveBoundary(idx, t, true)}
              onMergeWithNext={onMergeWithNext}
              onDeleteSegment={(id) => onDeleteSegments([id])}
              onToggleEnabled={onToggleSegmentEnabled}
              onToggleSegmentMute={onToggleSegmentOriginalMute}
              onRenameSegment={onRenameSegment}
              onOpenTransitionPicker={setTransitionIndex}
            />
          )}

          {/* Center Stage: Video Preview + Unified Multi-Track Timeline Dock */}
          <div className="flex min-w-0 flex-col gap-3 overflow-y-auto lg:pr-0.5">
            <VideoPreviewStage
              project={project}
              videoUrl={videoUrl}
              videoRef={playback.videoRef}
              currentTime={playback.currentTime}
              isPlaying={playback.isPlaying}
              isMuted={playback.isMuted}
              loopSelected={playback.loopSelected}
              selectedSegment={primarySegment}
              onTogglePlay={playback.togglePlay}
              onToggleMute={playback.toggleMute}
              onToggleLoopSelected={playback.toggleLoopSelected}
              onSeek={playback.handleJumpToTime}
              onStep={playback.stepPlayhead}
            />

            <div className="rounded-xl border border-white/8 bg-[#12151C]">
              <TimelineToolbox
                hasMarkerAtPlayhead={hasMarkerAtPlayhead}
                multiSelectMode={multiSelectMode}
                panToolActive={panToolActive}
                selectedCount={selectedSegmentIds.length}
                selectedClipMuted={Boolean(primarySegment?.muteOriginalAudio)}
                selectedClipHasVoiceover={Boolean(primaryVoiceover)}
                selectedClipVoiceoverOverflow={primaryVoOverflow}
                projectMutedOriginal={projectMutedOriginal}
                canMergeSelection={canMergeSelection}
                canDeleteSelection={canDeleteSelection}
                canUndo={canUndo}
                canRedo={canRedo}
                zoomLevel={zoomLevel}
                liveStatusText={liveStatus.text}
                liveStatusIsSnap={liveStatus.isSnap}
                onSplitAtPlayhead={() => onSplitAtPlayhead(playback.targetTimeRef.current)}
                onInsertImage={() => triggerInsertImageAt(insertAfterSelectedIndex)}
                onDeleteSelected={handleDeleteSelected}
                onToggleMarker={() => onToggleMarker(playback.targetTimeRef.current)}
                onToggleMultiSelect={() => setMultiSelectMode((prev) => !prev)}
                onTogglePanTool={() => setPanToolActive((prev) => !prev)}
                onMergeSelected={handleMergeSelected}
                onToggleSelectedClipMute={() => {
                  if (primarySegment) onToggleSegmentOriginalMute(primarySegment.id);
                }}
                onOpenClipVoiceover={() => {
                  if (primarySegment) setVoiceoverModalOpen(true);
                }}
                onUndo={onUndo}
                onRedo={onRedo}
                onChangeZoom={handleChangeZoom}
              />

              <TimelineEditor
                videoUrl={videoUrl}
                duration={project.duration}
                currentTime={playback.currentTime}
                filmstripFrames={project.filmstripFrames}
                segments={project.segments}
                markers={markers}
                voiceovers={voiceovers}
                backgroundAudio={backgroundAudio}
                projectMutedOriginal={projectMutedOriginal}
                selectedSegmentIds={selectedSegmentIds}
                zoomLevel={zoomLevel}
                panToolActive={panToolActive}
                onChangeZoom={handleChangeZoom}
                onScrubStart={playback.handleScrubStart}
                onScrubMove={playback.handleScrubMove}
                onScrubEnd={playback.handleScrubEnd}
                onJumpToTime={playback.handleJumpToTime}
                onClickSegment={handleClickSegment}
                onReorderSegments={onReorderSegments}
                onAddImagesAtEnd={() => triggerInsertImageAt(project.segments.length)}
                onDropImageFilesAtIndex={(files, idx) => void handleInsertImageFilesAt(files, idx)}
                onSelectClipVoiceover={handleOpenShotVoiceover}
                onOpenBackgroundAudio={() => {
                  setShowVoiceoverRail(true);
                  setVoiceoverMode('music');
                }}
                onBoundaryDragStart={onBoundaryDragStart}
                onMoveBoundary={(idx, t) => onMoveBoundary(idx, t, false)}
                onTrimSegmentEdge={(idx, edge, t) => onTrimSegmentEdge(idx, edge, t, false)}
                onRemoveMarker={onRemoveMarker}
                onOpenTransitionPicker={setTransitionIndex}
                onLiveStatusChange={setLiveStatus}
              />
            </div>
          </div>

          {/* Right Rail: Dedicated AI Director, Voiceover & Music Studio */}
          {showVoiceoverRail && (
            <VoiceoverPanel
              projectName={project.name}
              projectDuration={project.duration}
              videoSizeBytes={project.videoBlob.size || project.size}
              mode={voiceoverMode}
              onChangeMode={setVoiceoverMode}
              segments={project.segments}
              selectedSegment={primarySegment}
              projectMutedOriginal={projectMutedOriginal}
              voiceovers={voiceovers}
              backgroundAudio={backgroundAudio}
              musicLibrary={musicLibrary}
              musicStatus={musicStatus}
              musicSteps={musicSteps}
              applyingBedId={applyingBedId}
              generatingSegmentId={generatingSegmentId}
              fittingSegmentId={fittingSegmentId}
              planningStatus={planningStatus}
              planningSteps={planningSteps}
              batchProgress={batchProgress}
              audioError={audioError}
              audioErrorDetail={audioErrorDetail}
              onClearAudioError={onClearAudioError}
              onSelectSegment={(seg) =>
                handleClickSegment(seg, { ctrlOrMeta: false, shiftKey: false })
              }
              onToggleSegmentMute={onToggleSegmentOriginalMute}
              onToggleProjectMute={onToggleProjectOriginalMute}
              onUpdateSegmentMeta={onUpdateSegmentMeta}
              onFitScript={onFitScript}
              onPlanVideoNarration={onPlanVideoNarration}
              onGenerateVoiceover={onGenerateVoiceover}
              onGenerateAllVoiceovers={onGenerateAllVoiceovers}
              onSaveCustomVoiceover={onSaveCustomVoiceover}
              onRemoveVoiceover={onRemoveVoiceover}
              onUploadBackgroundAudio={onUploadBackgroundAudio}
              onApplySavedMusicTrack={onApplySavedMusicTrack}
              onApplyRoyaltyFreeBed={onApplyRoyaltyFreeBed}
              onGenerateAiMusic={onGenerateAiMusic}
              onOpenBackgroundAudioLibrary={onOpenBackgroundAudioLibrary}
              onUpdateBackgroundAudio={onUpdateBackgroundAudio}
              onRemoveBackgroundAudio={onRemoveBackgroundAudio}
            />
          )}
        </div>
      </section>

      <EditorModals
        project={project}
        primarySegment={primarySegment}
        primaryIndex={primaryIndex}
        primaryVoiceover={primaryVoiceover}
        voiceovers={voiceovers}
        backgroundAudio={backgroundAudio}
        projectMutedOriginal={projectMutedOriginal}
        generatingSegmentId={generatingSegmentId}
        fittingSegmentId={fittingSegmentId}
        batchProgress={batchProgress}
        audioError={audioError}
        isCutting={isCutting}
        voiceoverModalOpen={voiceoverModalOpen}
        exportModalOpen={exportModalOpen}
        transitionIndex={transitionIndex}
        onCloseVoiceoverModal={() => setVoiceoverModalOpen(false)}
        onCloseExportModal={() => setExportModalOpen(false)}
        onCloseTransitionModal={() => setTransitionIndex(null)}
        onSelectTransition={onSetSegmentTransition}
        onApplyTransitionToAll={onApplyTransitionToAll}
        onClearAudioError={onClearAudioError}
        onToggleSegmentMute={onToggleSegmentOriginalMute}
        onUpdateSegmentMeta={onUpdateSegmentMeta}
        onFitScript={onFitScript}
        onGenerateVoiceover={onGenerateVoiceover}
        onSaveCustomVoiceover={onSaveCustomVoiceover}
        onRemoveVoiceover={onRemoveVoiceover}
        onStartBatchCut={onStartCut}
      />
    </div>
  );
}
