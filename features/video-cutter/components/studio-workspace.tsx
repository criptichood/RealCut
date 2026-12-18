'use client';

import { useState } from 'react';
import { AlertCircle, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useCutterStudio } from '../hooks/use-cutter-studio';
import { AppSidebar } from './app-sidebar';
import { BackgroundAudioLibraryView } from './background-audio-library-view';
import { CreateProjectModal } from './create-project-modal';
import { CutProgressModal } from './cut-progress-modal';
import { DashboardView } from './dashboard-view';
import { EditorWorkspace } from './editor-workspace';
import { FolderLibraryView } from './folder-library-view';
import { ProjectsLibraryView } from './projects-library-view';

export function StudioWorkspace() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [initialModalFiles, setInitialModalFiles] = useState<File[] | null>(null);
  const studio = useCutterStudio();

  const openCreateProjectModal = (files?: File[]) => {
    setInitialModalFiles(files && files.length > 0 ? files : null);
    setCreateModalOpen(true);
  };

  const closeCreateProjectModal = () => {
    setCreateModalOpen(false);
    setInitialModalFiles(null);
  };

  const isEditorMode =
    studio.activeView === 'editor' && studio.activeProject !== null;

  const errorBanner = studio.errorMessage ? (
    <div className="mx-auto mt-4 max-w-[1440px] px-4 sm:px-6">
      <div
        role="alert"
        className="flex items-center justify-between gap-3 rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-2.5 text-sm text-red-200"
      >
        <div className="flex items-center gap-2.5">
          <AlertCircle
            className="h-4 w-4 shrink-0 text-red-400"
            aria-hidden="true"
          />
          <span>{studio.errorMessage}</span>
        </div>
        <button
          type="button"
          aria-label="Dismiss error"
          onClick={studio.clearError}
          className="rounded p-1 text-red-300 hover:bg-red-500/20 cursor-pointer"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  ) : null;

  return (
    <div className="min-h-screen bg-[#0B0D11] text-[#F3F5F8]">
      {isEditorMode && studio.activeProject ? (
        <>
          {errorBanner}
          <EditorWorkspace
            project={studio.activeProject}
            videoUrl={studio.activeVideoUrl}
            selectedSegmentIds={studio.selectedSegmentIds}
            voiceovers={studio.voiceovers}
            backgroundAudio={studio.backgroundAudio}
            musicLibrary={studio.musicLibrary}
            musicStatus={studio.musicStatus}
            musicSteps={studio.musicSteps}
            applyingBedId={studio.applyingBedId}
            generatingSegmentId={studio.generatingSegmentId}
            fittingSegmentId={studio.fittingSegmentId}
            planningStatus={studio.planningStatus}
            planningSteps={studio.planningSteps}
            batchProgress={studio.batchProgress}
            audioError={studio.audioError}
            audioErrorDetail={studio.audioErrorDetail}
            isCutting={studio.cutProgress.isRunning}
            canUndo={studio.canUndo}
            canRedo={studio.canRedo}
            saveStatus={studio.saveStatus}
            onClearAudioError={studio.clearAudioError}
            onBackToDashboard={studio.exitEditorToDashboard}
            onUndo={studio.undoEdit}
            onRedo={studio.redoEdit}
            onToggleMarker={studio.toggleMarkerAtTime}
            onRemoveMarker={studio.removeMarker}
            onBoundaryDragStart={studio.captureUndoCheckpoint}
            onChangeSelectedIds={studio.setSelectedSegmentIds}
            onMoveBoundary={studio.adjustBoundary}
            onTrimSegmentEdge={studio.adjustSegmentEdge}
            onSplitAtPlayhead={studio.splitAtPlayhead}
            onDeleteSegments={studio.deleteSegments}
            onReorderSegments={studio.reorderSegments}
            onInsertImageClips={studio.insertImageClips}
            onResizeImageSegment={studio.resizeImageSegment}
            onMergeWithNext={studio.mergeWithNext}
            onMergeSelection={studio.mergeSelection}
            onToggleSegmentEnabled={studio.toggleSegmentEnabled}
            onToggleSegmentOriginalMute={studio.toggleSegmentOriginalMute}
            onToggleProjectOriginalMute={studio.toggleProjectOriginalMute}
            onRenameSegment={studio.renameSegment}
            onUpdateSegmentMeta={studio.updateSegmentMeta}
            onSetSegmentTransition={studio.setSegmentTransition}
            onApplyTransitionToAll={studio.applyTransitionToAll}
            onFitScript={studio.fitScriptToClip}
            onPlanVideoNarration={studio.planVideoNarration}
            onGenerateVoiceover={studio.generateClipVoiceover}
            onGenerateAllVoiceovers={studio.generateAllVoiceovers}
            onSaveCustomVoiceover={studio.saveCustomClipVoiceover}
            onRemoveVoiceover={studio.removeClipVoiceover}
            onUploadBackgroundAudio={studio.uploadBackgroundAudio}
            onApplySavedMusicTrack={studio.applySavedMusicTrack}
            onApplyRoyaltyFreeBed={studio.applyRoyaltyFreeBed}
            onGenerateAiMusic={studio.generateAiBackgroundMusic}
            onOpenBackgroundAudioLibrary={() =>
              studio.setActiveView('music-library')
            }
            onUpdateBackgroundAudio={studio.updateBackgroundAudioSettings}
            onRemoveBackgroundAudio={studio.removeBackgroundAudio}
            onStartCut={studio.startBatchCut}
          />
        </>
      ) : (
        <div className="min-h-screen lg:flex">
          <AppSidebar
            activeView={studio.activeView}
            activeProject={studio.activeProject}
            projectCount={studio.projects.length}
            folderCount={studio.folders.length}
            musicCount={studio.musicLibrary.length}
            storageSummary={studio.storageSummary}
            mobileOpen={mobileMenuOpen}
            onToggleMobile={() => setMobileMenuOpen((prev) => !prev)}
            onSelectView={(view) => {
              if (view !== 'dashboard') studio.cancelDraft();
              studio.setActiveView(view);
            }}
            onNewProject={() => openCreateProjectModal()}
          />

          <main className="min-w-0 flex-1">
            {errorBanner}

            {studio.isHydrating ? (
              <div className="px-6 py-20 text-center text-sm text-[#8E96A8]">
                Loading IndexedDB workspace...
              </div>
            ) : (
              <AnimatePresence mode="wait">
                <motion.div
                  key={`${studio.activeView}-${studio.pendingDraft ? 'draft' : 'idle'}`}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                >
                  {studio.activeView === 'dashboard' && (
                    <DashboardView
                      pendingDraft={studio.pendingDraft}
                      projects={studio.projects}
                      folders={studio.folders}
                      isAnalyzing={studio.isAnalyzing}
                      sampleProgress={studio.sampleProgress}
                      onDropMediaFiles={(files) => openCreateProjectModal(files)}
                      onOpenCreateProject={() => openCreateProjectModal()}
                      onLoadSample={studio.loadSampleVideo}
                      onCancelSample={studio.cancelSampleGeneration}
                      onGenerateFromDraft={studio.createProjectFromDraft}
                      onCancelDraft={studio.cancelDraft}
                      onOpenProject={studio.openSavedProject}
                      onOpenFolder={(folderId) => {
                        studio.setActiveFolderId(folderId);
                        studio.setActiveView('folders');
                      }}
                    />
                  )}

                  {studio.activeView === 'folders' && (
                    <FolderLibraryView
                      folders={studio.folders}
                      activeFolderId={studio.activeFolderId}
                      clips={studio.activeClips}
                      onSelectFolder={studio.setActiveFolderId}
                      onSaveTrimmedClip={studio.saveTrimmedClip}
                      onDeleteClip={studio.removeClip}
                      onDeleteFolder={studio.removeFolder}
                      onRenameFolder={studio.updateFolderName}
                      onGoToEditor={() =>
                        studio.setActiveView(
                          studio.activeProject ? 'editor' : 'dashboard',
                        )
                      }
                    />
                  )}

                  {studio.activeView === 'music-library' && (
                    <BackgroundAudioLibraryView
                      tracks={studio.musicLibrary}
                      activeProject={studio.activeProject}
                      activeBackgroundAudio={studio.backgroundAudio}
                      onUploadTrack={studio.uploadLibraryMusicTrack}
                      onApplyToProject={studio.applySavedMusicTrack}
                      onRenameTrack={studio.renameSavedMusicTrack}
                      onDeleteTrack={studio.deleteSavedMusicTrack}
                      onOpenEditor={() =>
                        studio.setActiveView(
                          studio.activeProject ? 'editor' : 'dashboard',
                        )
                      }
                    />
                  )}

                  {studio.activeView === 'projects' && (
                    <ProjectsLibraryView
                      projects={studio.projects}
                      activeProjectId={studio.activeProject?.id ?? null}
                      storageSummary={studio.storageSummary}
                      onOpenProject={studio.openSavedProject}
                      onDeleteProject={studio.removeProject}
                      onCreateProject={() => openCreateProjectModal()}
                    />
                  )}
                </motion.div>
              </AnimatePresence>
            )}
          </main>
        </div>
      )}

      <CreateProjectModal
        open={createModalOpen}
        initialFiles={initialModalFiles}
        onClose={closeCreateProjectModal}
        onCreateVideoProject={studio.createVideoProjectDirect}
        onCreateImageProject={studio.createImageProject}
      />

      <CutProgressModal
        progress={studio.cutProgress}
        onCancel={studio.cancelBatchCut}
        onDismissError={studio.dismissCutError}
      />
    </div>
  );
}
