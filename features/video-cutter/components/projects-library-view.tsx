'use client';

import { useState } from 'react';
import { Film, FolderOpen, FolderPlus, Images, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import type {
  StorageUsageSummary,
  VideoProjectSummary,
} from '../types/cutter.types';
import {
  formatDateCompact,
  formatFileSize,
  formatTimecode,
} from '../utils/timecode';

export interface ProjectsLibraryViewProps {
  projects: VideoProjectSummary[];
  activeProjectId: string | null;
  storageSummary: StorageUsageSummary;
  onOpenProject: (projectId: string) => void;
  onDeleteProject: (projectId: string) => Promise<void>;
  onCreateProject: () => void;
}

export function ProjectsLibraryView({
  projects,
  activeProjectId,
  storageSummary,
  onOpenProject,
  onDeleteProject,
  onCreateProject,
}: ProjectsLibraryViewProps) {
  const [pendingDelete, setPendingDelete] =
    useState<VideoProjectSummary | null>(null);

  return (
    <section className="mx-auto max-w-[1440px] px-6 py-8">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-white/8 pb-6">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-[#F3F5F8]">
            Projects
          </h1>
          <div className="mt-1.5 flex flex-wrap items-center gap-x-2 text-xs text-[#8E96A8]">
            <span className="font-mono tabular-nums">
              {storageSummary.projectCount} projects
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">
              {storageSummary.folderCount} cut folders
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">
              {storageSummary.clipCount} clips
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums text-[#D5DBE8]">
              {formatFileSize(storageSummary.totalBytes)} in IndexedDB
            </span>
          </div>
        </div>

        <Button variant="primary" size="md" onClick={onCreateProject}>
          <FolderPlus className="h-4 w-4" aria-hidden="true" />
          Create New Project
        </Button>
      </div>

      {projects.length === 0 ? (
        <div className="mt-12 rounded-xl border border-white/8 bg-[#12151C] p-12 text-center">
          <Film className="mx-auto h-9 w-9 text-[#616A7D]" aria-hidden="true" />
          <p className="mt-4 font-display text-base font-semibold text-[#F3F5F8]">
            No projects yet
          </p>
          <p className="mt-1.5 text-sm text-[#8E96A8]">
            Create a project from a video or multiple images. Everything is stored
            privately in your browser.
          </p>
        </div>
      ) : (
        <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {projects.map((project) => {
            const isCurrent = project.id === activeProjectId;
            const isImageProject = project.projectType === 'images';
            return (
              <article
                key={project.id}
                className={`overflow-hidden rounded-xl border bg-[#12151C] transition-colors ${
                  isCurrent ? 'border-amber-500/50' : 'border-white/8'
                }`}
              >
                <div className="relative aspect-video w-full overflow-hidden bg-[#07090C]">
                  {project.posterDataUrl ? (
                    <img
                      src={project.posterDataUrl}
                      alt={project.name}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full items-center justify-center text-[#5A6275]">
                      {isImageProject ? (
                        <Images className="h-8 w-8" />
                      ) : (
                        <Film className="h-8 w-8" />
                      )}
                    </div>
                  )}
                  <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-center justify-between bg-gradient-to-t from-black/85 via-black/40 to-transparent px-3 py-2 font-mono text-xs tabular-nums text-[#F3F5F8]">
                    <span>
                      {isImageProject ? 'Images' : `${project.width}x${project.height}`}
                    </span>
                    <span>{formatTimecode(project.duration)}</span>
                  </div>
                </div>

                <div className="p-4">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="truncate font-display text-sm font-semibold text-[#F3F5F8]">
                      {project.name}
                    </h2>
                    {isCurrent && (
                      <span className="shrink-0 text-xs font-medium text-amber-400">
                        Active
                      </span>
                    )}
                  </div>

                  <div className="mt-1.5 flex flex-wrap items-center gap-x-2 text-xs text-[#8E96A8]">
                    <span className="font-mono tabular-nums">
                      {project.segments.length}{' '}
                      {isImageProject ? 'slides' : 'shots'}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">
                      {project.intervalSeconds}s base
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">
                      {formatFileSize(project.size)}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-[#6F788C]">
                    Updated {formatDateCompact(project.updatedAt)}
                  </p>

                  <div className="mt-4 flex items-center gap-2">
                    <Button
                      variant={isCurrent ? 'secondary' : 'primary'}
                      size="sm"
                      className="flex-1"
                      onClick={() => onOpenProject(project.id)}
                    >
                      <FolderOpen className="h-3.5 w-3.5" aria-hidden="true" />
                      {isCurrent ? 'Return to Timeline' : 'Open in Editor'}
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 text-[#7E879A] hover:text-red-400"
                      aria-label={`Delete project ${project.name}`}
                      onClick={() => setPendingDelete(project)}
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </Button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <ConfirmDialog
        open={pendingDelete !== null}
        title="Delete project and its cut folders?"
        description={`Deleting “${pendingDelete?.name ?? ''}” removes the source video and all cut folders created from it in IndexedDB.`}
        confirmLabel="Delete Project"
        destructive
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => {
          if (pendingDelete) {
            onDeleteProject(pendingDelete.id);
          }
          setPendingDelete(null);
        }}
      />
    </section>
  );
}
