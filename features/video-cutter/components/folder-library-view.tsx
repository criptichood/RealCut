'use client';

import { useMemo, useState } from 'react';
import {
  Archive,
  Download,
  Folder,
  Play,
  Scissors,
  Search,
  Trash2,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import {
  downloadFolderAsZip,
  downloadSingleClip,
} from '../services/clip-export';
import type { CutClip, CutFolder } from '../types/cutter.types';
import {
  formatDateCompact,
  formatFileSize,
  formatShortDuration,
  formatTimecode,
} from '../utils/timecode';
import { ClipTrimModal } from './clip-trim-modal';

export interface FolderLibraryViewProps {
  folders: CutFolder[];
  activeFolderId: string | null;
  clips: CutClip[];
  onSelectFolder: (folderId: string) => void;
  onSaveTrimmedClip: (
    clip: CutClip,
    trimStart: number,
    trimEnd: number,
    nextTitle: string,
    onProgress?: (percent: number) => void,
  ) => Promise<void>;
  onDeleteClip: (clip: CutClip) => Promise<void>;
  onDeleteFolder: (folderId: string) => Promise<void>;
  onRenameFolder: (folderId: string, name: string) => Promise<void>;
  onGoToEditor: () => void;
}

export function FolderLibraryView({
  folders,
  activeFolderId,
  clips,
  onSelectFolder,
  onSaveTrimmedClip,
  onDeleteClip,
  onDeleteFolder,
  onRenameFolder,
  onGoToEditor,
}: FolderLibraryViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [reviewClip, setReviewClip] = useState<CutClip | null>(null);
  const [isZipping, setIsZipping] = useState(false);
  const [confirmDeleteFolder, setConfirmDeleteFolder] =
    useState<CutFolder | null>(null);
  const [confirmDeleteClip, setConfirmDeleteClip] = useState<CutClip | null>(
    null,
  );

  const activeFolder = useMemo(
    () => folders.find((f) => f.id === activeFolderId) ?? null,
    [folders, activeFolderId],
  );

  const filteredClips = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return clips;
    return clips.filter((clip) => clip.title.toLowerCase().includes(q));
  }, [clips, searchQuery]);

  const handleDownloadZip = async () => {
    if (!activeFolder || clips.length === 0) return;
    setIsZipping(true);
    try {
      await downloadFolderAsZip(activeFolder, clips);
    } finally {
      setIsZipping(false);
    }
  };

  if (folders.length === 0) {
    return (
      <section className="mx-auto max-w-[1440px] px-6 py-16 text-center">
        <div className="mx-auto max-w-md rounded-xl border border-white/8 bg-[#12151C] p-8">
          <Folder
            className="mx-auto h-9 w-9 text-[#616A7D]"
            aria-hidden="true"
          />
          <h1 className="mt-4 font-display text-lg font-semibold text-[#F3F5F8]">
            No cut folders yet
          </h1>
          <p className="mt-2 text-sm text-[#8E96A8]">
            Demarcate your video timeline and click Cut Clips to create an
            organized folder of downloadable video segments in IndexedDB.
          </p>
          <Button
            variant="primary"
            size="md"
            className="mt-6"
            onClick={onGoToEditor}
          >
            <Scissors className="h-4 w-4" aria-hidden="true" />
            Open Timeline Editor
          </Button>
        </div>
      </section>
    );
  }

  return (
    <section className="mx-auto grid max-w-[1440px] gap-6 px-6 py-6 lg:grid-cols-[270px_1fr]">
      {/* Folder sidebar */}
      <aside className="rounded-xl border border-white/8 bg-[#12151C] p-3">
        <div className="flex items-center justify-between px-2 pb-3">
          <h2 className="font-display text-sm font-semibold text-[#F3F5F8]">
            Cut Folders
          </h2>
          <span className="font-mono text-xs tabular-nums text-[#8E96A8]">
            {folders.length}
          </span>
        </div>

        <div className="space-y-1">
          {folders.map((folder) => {
            const isActive = folder.id === activeFolderId;
            return (
              <button
                key={folder.id}
                type="button"
                onClick={() => onSelectFolder(folder.id)}
                className={`w-full rounded-lg px-3 py-2.5 text-left transition-colors cursor-pointer ${
                  isActive
                    ? 'bg-amber-500/12 text-[#F3F5F8]'
                    : 'text-[#A8B0C2] hover:bg-white/5 hover:text-[#F3F5F8]'
                }`}
              >
                <div className="flex items-center gap-2">
                  <Folder
                    className={`h-4 w-4 shrink-0 ${isActive ? 'text-amber-400' : 'text-[#6F788C]'}`}
                    aria-hidden="true"
                  />
                  <span className="truncate text-sm font-medium">
                    {folder.name}
                  </span>
                </div>
                <div className="mt-1 flex items-center gap-1.5 pl-6 font-mono text-[11px] tabular-nums text-[#7E879A]">
                  <span>{folder.clipCount} clips</span>
                  <span aria-hidden="true">·</span>
                  <span>{formatFileSize(folder.totalSize)}</span>
                </div>
              </button>
            );
          })}
        </div>
      </aside>

      {/* Active folder clips grid */}
      <div className="min-w-0 space-y-5">
        {activeFolder && (
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-white/8 bg-[#12151C] p-4">
            <div className="min-w-0 flex-1">
              <input
                type="text"
                defaultValue={activeFolder.name}
                key={activeFolder.id}
                aria-label="Folder name"
                onBlur={(e) => {
                  const val = e.target.value.trim();
                  if (val && val !== activeFolder.name) {
                    onRenameFolder(activeFolder.id, val);
                  }
                }}
                className="w-full max-w-md truncate rounded bg-transparent font-display text-lg font-semibold text-[#F3F5F8] hover:bg-white/5 focus:bg-[#0B0D11] focus:px-2 focus:outline-none focus:ring-1 focus:ring-amber-400"
              />
              <div className="mt-1 flex flex-wrap items-center gap-x-2 text-xs text-[#8E96A8]">
                <span>Source: {activeFolder.projectName}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">
                  {activeFolder.clipCount} clips
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">
                  {formatShortDuration(activeFolder.totalDuration)} total
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">
                  {formatFileSize(activeFolder.totalSize)}
                </span>
                <span aria-hidden="true">·</span>
                <span>{formatDateCompact(activeFolder.createdAt)}</span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <div className="relative">
                <Search
                  className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[#6F788C]"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Filter clips…"
                  className="h-9 w-44 rounded-lg border border-white/10 bg-[#0B0D11] pr-3 pl-8 text-xs text-[#F3F5F8] placeholder:text-[#616A7D] focus:border-amber-400 focus:outline-none"
                />
              </div>

              <Button
                variant="primary"
                size="sm"
                className="h-9"
                disabled={isZipping || clips.length === 0}
                onClick={handleDownloadZip}
              >
                <Archive className="h-3.5 w-3.5" aria-hidden="true" />
                {isZipping ? 'Packing ZIP…' : 'Download Folder (.zip)'}
              </Button>

              <Button
                variant="danger"
                size="sm"
                className="h-9"
                onClick={() => setConfirmDeleteFolder(activeFolder)}
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                Delete Folder
              </Button>
            </div>
          </div>
        )}

        {filteredClips.length === 0 ? (
          <div className="rounded-xl border border-white/8 bg-[#12151C] p-10 text-center text-sm text-[#8E96A8]">
            No clips match your filter.
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {filteredClips.map((clip) => (
              <article
                key={clip.id}
                className="overflow-hidden rounded-xl border border-white/8 bg-[#12151C] transition-colors hover:border-white/15"
              >
                <button
                  type="button"
                  onClick={() => setReviewClip(clip)}
                  className="group relative block aspect-video w-full overflow-hidden bg-[#07090C] text-left cursor-pointer"
                >
                  {clip.thumbnailDataUrl ? (
                    <img
                      src={clip.thumbnailDataUrl}
                      alt={clip.title}
                      className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.03]"
                    />
                  ) : (
                    <div className="flex h-full items-center justify-center text-[#5A6275]">
                      <Play className="h-7 w-7" />
                    </div>
                  )}

                  <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/0 transition-colors group-hover:bg-black/35">
                    <span className="flex h-10 w-10 items-center justify-center rounded-full bg-amber-500 text-[#0B0D11] opacity-0 transition-opacity group-hover:opacity-100">
                      <Play className="h-4 w-4 translate-x-[1px]" />
                    </span>
                  </div>

                  <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-center justify-between bg-gradient-to-t from-black/85 via-black/40 to-transparent px-3 py-2 font-mono text-xs tabular-nums text-[#F3F5F8]">
                    <span>#{String(clip.index + 1).padStart(2, '0')}</span>
                    <span>{formatShortDuration(clip.duration)}</span>
                  </div>
                </button>

                <div className="p-4">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="truncate font-display text-sm font-semibold text-[#F3F5F8]">
                      {clip.title}
                    </h3>
                    <span className="shrink-0 font-mono text-xs tabular-nums text-[#8E96A8]">
                      {formatFileSize(clip.size)}
                    </span>
                  </div>

                  <p className="mt-1 font-mono text-xs tabular-nums text-[#7E879A]">
                    {formatTimecode(clip.startTime)} -{' '}
                    {formatTimecode(clip.endTime)}
                  </p>

                  <div className="mt-4 flex items-center gap-2">
                    <Button
                      variant="secondary"
                      size="sm"
                      className="flex-1"
                      onClick={() => setReviewClip(clip)}
                    >
                      <Scissors className="h-3.5 w-3.5" aria-hidden="true" />
                      Review &amp; Trim
                    </Button>
                    <Button
                      variant="primary"
                      size="sm"
                      aria-label={`Download ${clip.title}`}
                      onClick={() =>
                        downloadSingleClip(clip, activeFolder?.name)
                      }
                    >
                      <Download className="h-3.5 w-3.5" aria-hidden="true" />
                      Download
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 text-[#7E879A] hover:text-red-400"
                      aria-label={`Delete ${clip.title}`}
                      onClick={() => setConfirmDeleteClip(clip)}
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </Button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>

      <ClipTrimModal
        clip={reviewClip}
        folderName={activeFolder?.name ?? 'Cut Folder'}
        onClose={() => setReviewClip(null)}
        onSaveTrim={onSaveTrimmedClip}
      />

      <ConfirmDialog
        open={confirmDeleteFolder !== null}
        title="Delete cut folder?"
        description={`This removes “${confirmDeleteFolder?.name ?? ''}” and all ${confirmDeleteFolder?.clipCount ?? 0} exported clips from IndexedDB.`}
        confirmLabel="Delete Folder"
        destructive
        onCancel={() => setConfirmDeleteFolder(null)}
        onConfirm={() => {
          if (confirmDeleteFolder) {
            onDeleteFolder(confirmDeleteFolder.id);
          }
          setConfirmDeleteFolder(null);
        }}
      />

      <ConfirmDialog
        open={confirmDeleteClip !== null}
        title="Delete cut clip?"
        description={`Remove “${confirmDeleteClip?.title ?? ''}” from this folder in IndexedDB?`}
        confirmLabel="Delete Clip"
        destructive
        onCancel={() => setConfirmDeleteClip(null)}
        onConfirm={() => {
          if (confirmDeleteClip) {
            onDeleteClip(confirmDeleteClip);
          }
          setConfirmDeleteClip(null);
        }}
      />
    </section>
  );
}
