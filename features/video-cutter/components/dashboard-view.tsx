'use client';

import { useState } from 'react';
import {
  Clapperboard,
  Film,
  Folder,
  FolderOpen,
  FolderPlus,
  Upload,
  X,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import type {
  CutFolder,
  PendingVideoDraft,
  VideoProjectSummary,
} from '../types/cutter.types';
import {
  formatDateCompact,
  formatFileSize,
  formatTimecode,
} from '../utils/timecode';
import { NewProjectSetup } from './new-project-setup';

export interface DashboardViewProps {
  pendingDraft: PendingVideoDraft | null;
  projects: VideoProjectSummary[];
  folders: CutFolder[];
  isAnalyzing: boolean;
  sampleProgress: number | null;
  onDropMediaFiles: (files: File[]) => void;
  onOpenCreateProject: () => void;
  onLoadSample: () => void;
  onCancelSample: () => void;
  onGenerateFromDraft: (
    projectName: string,
    intervalSeconds: number,
  ) => Promise<void>;
  onCancelDraft: () => void;
  onOpenProject: (projectId: string) => void;
  onOpenFolder: (folderId: string) => void;
}

export function DashboardView({
  pendingDraft,
  projects,
  folders,
  isAnalyzing,
  sampleProgress,
  onDropMediaFiles,
  onOpenCreateProject,
  onLoadSample,
  onCancelSample,
  onGenerateFromDraft,
  onCancelDraft,
  onOpenProject,
  onOpenFolder,
}: DashboardViewProps) {
  const [isDragging, setIsDragging] = useState(false);

  if (pendingDraft) {
    return (
      <NewProjectSetup
        key={`${pendingDraft.file.name}-${pendingDraft.file.size}`}
        draft={pendingDraft}
        onGenerate={onGenerateFromDraft}
        onCancel={onCancelDraft}
        onChooseDifferent={onOpenCreateProject}
      />
    );
  }

  const isBusy = isAnalyzing || sampleProgress !== null;

  const handleDrop = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDragging(false);
    const files = Array.from(event.dataTransfer.files ?? []);
    if (files.length > 0) onDropMediaFiles(files);
  };

  return (
    <section className="mx-auto max-w-5xl px-6 py-8 lg:py-12">
      <div className="grid gap-8 lg:grid-cols-12 lg:items-center">
        <div className="lg:col-span-6">
          <h1
            className="font-display text-3xl font-bold tracking-tight text-[#F3F5F8] sm:text-4xl"
            style={{ textWrap: 'balance' }}
          >
            Cut videos or turn images into narrated reels.
          </h1>
          <p className="mt-3 max-w-lg text-sm leading-relaxed text-[#9AA2B5]">
            Create a project from a video or multiple images, arrange and stretch
            shots on the timeline, add AI voiceover and background music, and
            export privately from your browser.
          </p>

          <div className="mt-6 flex flex-wrap items-center gap-3">
            <Button
              variant="primary"
              size="lg"
              disabled={isBusy}
              onClick={onOpenCreateProject}
            >
              <FolderPlus className="h-4 w-4" aria-hidden="true" />
              Create New Project
            </Button>
            <Button
              variant="secondary"
              size="lg"
              disabled={isBusy}
              onClick={onLoadSample}
            >
              <Clapperboard className="h-4 w-4" aria-hidden="true" />
              Try 12s Sample Reel
            </Button>
          </div>
        </div>

        <div className="lg:col-span-6">
          <div
            onDragOver={(e) => {
              e.preventDefault();
              if (!isBusy) setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            className={`flex min-h-[250px] flex-col items-center justify-center rounded-xl border border-dashed p-7 text-center transition-colors ${
              isDragging
                ? 'border-amber-400 bg-amber-500/8'
                : 'border-white/15 bg-[#12151C] hover:border-white/25'
            }`}
          >
            {sampleProgress !== null ? (
              <div className="w-full max-w-xs space-y-4">
                <Film className="mx-auto h-7 w-7 text-amber-400" />
                <div>
                  <p className="font-display text-sm font-semibold text-[#F3F5F8]">
                    Rendering 3-scene sample reel
                  </p>
                  <p className="mt-1 font-mono text-xs tabular-nums text-[#8E96A8]">
                    {sampleProgress}% complete
                  </p>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                  <div
                    className="h-full bg-amber-500 transition-[width] duration-150"
                    style={{ width: `${sampleProgress}%` }}
                  />
                </div>
                <Button variant="ghost" size="sm" onClick={onCancelSample}>
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                  Cancel
                </Button>
              </div>
            ) : isAnalyzing ? (
              <div className="space-y-2.5">
                <Film className="mx-auto h-7 w-7 animate-pulse text-amber-400" />
                <p className="font-display text-sm font-semibold text-[#F3F5F8]">
                  Inspecting media &amp; extracting frames...
                </p>
              </div>
            ) : (
              <>
                <div className="flex h-11 w-11 items-center justify-center rounded-lg border border-white/10 bg-[#181C25] text-amber-400">
                  <Upload className="h-5 w-5" aria-hidden="true" />
                </div>
                <p className="mt-3.5 font-display text-sm font-semibold text-[#F3F5F8]">
                  Drop a video or images here
                </p>
                <p className="mt-1 text-xs text-[#8E96A8]">
                  MP4, WebM, MOV or PNG, JPG, WebP · Stored locally in IndexedDB
                </p>
                <Button
                  variant="secondary"
                  size="sm"
                  className="mt-4"
                  onClick={onOpenCreateProject}
                >
                  Create Project
                </Button>
              </>
            )}
          </div>
        </div>
      </div>

      {projects.length > 0 && (
        <div className="mt-12 border-t border-white/8 pt-7">
          <h2 className="font-display text-base font-semibold text-[#F3F5F8]">
            Recent Projects
          </h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {projects.slice(0, 6).map((project) => (
              <button
                key={project.id}
                type="button"
                onClick={() => onOpenProject(project.id)}
                className="group overflow-hidden rounded-xl border border-white/8 bg-[#12151C] text-left transition-colors hover:border-amber-500/40 cursor-pointer"
              >
                <div className="relative aspect-video w-full overflow-hidden bg-[#07090C]">
                  {project.posterDataUrl ? (
                    <img
                      src={project.posterDataUrl}
                      alt={project.name}
                      className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.02]"
                    />
                  ) : (
                    <div className="flex h-full items-center justify-center text-[#5A6275]">
                      <FolderOpen className="h-7 w-7" />
                    </div>
                  )}
                  <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/30 to-transparent px-3 py-2 font-mono text-xs tabular-nums text-[#F3F5F8]">
                    {formatTimecode(project.duration)}
                  </div>
                </div>
                <div className="p-3.5">
                  <p className="truncate font-display text-sm font-semibold text-[#F3F5F8]">
                    {project.name}
                  </p>
                  <div className="mt-1 flex items-center gap-2 text-xs text-[#8E96A8]">
                    <span className="font-mono tabular-nums">
                      {project.segments.length} cuts
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">
                      {formatFileSize(project.size)}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{formatDateCompact(project.updatedAt)}</span>
                  </div>
                </div>
              </button>
            ))}
          </div>
        </div>
      )}

      {folders.length > 0 && (
        <div className="mt-10 border-t border-white/8 pt-7">
          <h2 className="font-display text-base font-semibold text-[#F3F5F8]">
            Recent Cut Folders
          </h2>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {folders.slice(0, 3).map((folder) => (
              <button
                key={folder.id}
                type="button"
                onClick={() => onOpenFolder(folder.id)}
                className="flex items-center gap-3 rounded-xl border border-white/8 bg-[#12151C] p-4 text-left transition-colors hover:border-amber-500/40 cursor-pointer"
              >
                <Folder
                  className="h-5 w-5 shrink-0 text-amber-400"
                  aria-hidden="true"
                />
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-[#F3F5F8]">
                    {folder.name}
                  </p>
                  <p className="mt-0.5 font-mono text-xs tabular-nums text-[#8E96A8]">
                    {folder.clipCount} clips · {formatFileSize(folder.totalSize)}
                  </p>
                </div>
              </button>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
