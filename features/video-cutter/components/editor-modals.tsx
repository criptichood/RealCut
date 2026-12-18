'use client';

import type { BatchVoiceoverProgress } from '../hooks/use-project-audio';
import type {
  BackgroundAudioTrack,
  SegmentTransition,
  TimelineSegment,
  VideoProject,
  VoiceoverAsset,
} from '../types/cutter.types';
import { ClipVoiceoverModal } from './clip-voiceover-modal';
import { ExportClipsModal } from './export-clips-modal';
import { TransitionPickerModal } from './transition-picker-modal';
import type { VoiceoverPanelProps } from './voiceover-panel';

export interface EditorModalsProps {
  project: VideoProject;
  primarySegment: TimelineSegment | null;
  primaryIndex: number;
  primaryVoiceover: VoiceoverAsset | null;
  voiceovers: Record<string, VoiceoverAsset>;
  backgroundAudio: BackgroundAudioTrack | null;
  projectMutedOriginal: boolean;
  generatingSegmentId: string | null;
  fittingSegmentId: string | null;
  batchProgress: BatchVoiceoverProgress;
  audioError: string | null;
  isCutting: boolean;
  voiceoverModalOpen: boolean;
  exportModalOpen: boolean;
  transitionIndex: number | null;
  onCloseVoiceoverModal: () => void;
  onCloseExportModal: () => void;
  onCloseTransitionModal: () => void;
  onSelectTransition: (segmentId: string, transition: SegmentTransition) => void;
  onApplyTransitionToAll: (transition: SegmentTransition) => void;
  onClearAudioError: () => void;
  onToggleSegmentMute: (segmentId: string) => void;
  onUpdateSegmentMeta: (segmentId: string, patch: Partial<TimelineSegment>) => void;
  onFitScript: VoiceoverPanelProps['onFitScript'];
  onGenerateVoiceover: VoiceoverPanelProps['onGenerateVoiceover'];
  onSaveCustomVoiceover: VoiceoverPanelProps['onSaveCustomVoiceover'];
  onRemoveVoiceover: VoiceoverPanelProps['onRemoveVoiceover'];
  onStartBatchCut: (folderName: string) => void;
}

export function EditorModals({
  project,
  primarySegment,
  primaryIndex,
  primaryVoiceover,
  voiceovers,
  backgroundAudio,
  projectMutedOriginal,
  generatingSegmentId,
  fittingSegmentId,
  batchProgress,
  audioError,
  isCutting,
  voiceoverModalOpen,
  exportModalOpen,
  transitionIndex,
  onCloseVoiceoverModal,
  onCloseExportModal,
  onCloseTransitionModal,
  onSelectTransition,
  onApplyTransitionToAll,
  onClearAudioError,
  onToggleSegmentMute,
  onUpdateSegmentMeta,
  onFitScript,
  onGenerateVoiceover,
  onSaveCustomVoiceover,
  onRemoveVoiceover,
  onStartBatchCut,
}: EditorModalsProps) {
  const transitionFrom =
    transitionIndex !== null ? project.segments[transitionIndex] ?? null : null;
  const transitionTo =
    transitionIndex !== null ? project.segments[transitionIndex + 1] ?? null : null;

  return (
    <>
      <ClipVoiceoverModal
        isOpen={voiceoverModalOpen}
        segment={primarySegment}
        prevLine={
          primaryIndex > 0
            ? project.segments[primaryIndex - 1]?.voiceoverScript ?? ''
            : ''
        }
        nextLine={
          primaryIndex >= 0 && primaryIndex < project.segments.length - 1
            ? project.segments[primaryIndex + 1]?.voiceoverScript ?? ''
            : ''
        }
        activeVoiceover={primaryVoiceover}
        projectMutedOriginal={projectMutedOriginal}
        isGenerating={
          primarySegment !== null && generatingSegmentId === primarySegment.id
        }
        isFitting={
          primarySegment !== null && fittingSegmentId === primarySegment.id
        }
        isBatchBusy={batchProgress.isRunning}
        audioError={audioError}
        onClearAudioError={onClearAudioError}
        onClose={onCloseVoiceoverModal}
        onToggleSegmentMute={onToggleSegmentMute}
        onUpdateSegmentMeta={onUpdateSegmentMeta}
        onFitScript={onFitScript}
        onGenerateVoiceover={onGenerateVoiceover}
        onSaveCustomVoiceover={onSaveCustomVoiceover}
        onRemoveVoiceover={onRemoveVoiceover}
      />

      <ExportClipsModal
        isOpen={exportModalOpen}
        project={project}
        voiceovers={voiceovers}
        backgroundAudio={backgroundAudio}
        isBatchCutting={isCutting}
        onClose={onCloseExportModal}
        onStartBatchCut={onStartBatchCut}
      />

      <TransitionPickerModal
        open={transitionFrom !== null && transitionTo !== null}
        fromSegment={transitionFrom}
        toSegment={transitionTo}
        onSelectTransition={onSelectTransition}
        onApplyToAll={onApplyTransitionToAll}
        onClose={onCloseTransitionModal}
      />
    </>
  );
}
