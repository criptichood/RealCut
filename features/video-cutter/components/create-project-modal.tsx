'use client';

import { useEffect, useRef, useState } from 'react';
import { Film, FolderPlus, Images, Loader2, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { inspectImageFiles } from '../services/image-media';
import { inspectVideoBlob } from '../services/video-metadata';
import type {
  PendingVideoDraft,
  ProjectType,
  StagedImageItem,
} from '../types/cutter.types';
import {
  DEFAULT_INTERVAL_SECONDS,
  getSmartIntervalPresets,
} from '../utils/timecode';
import { DEFAULT_IMAGE_SLIDE_DURATION } from '../utils/timeline-sequence';
import { CreateProjectImagesPanel } from './create-project-images-panel';
import { CreateProjectVideoPanel } from './create-project-video-panel';

export interface CreateProjectModalProps {
  open: boolean;
  initialFiles?: File[] | null;
  onClose: () => void;
  onCreateVideoProject: (
    projectName: string,
    draft: PendingVideoDraft,
    intervalSeconds: number,
  ) => Promise<void>;
  onCreateImageProject: (
    projectName: string,
    images: StagedImageItem[],
    slideDurationSeconds: number,
  ) => Promise<void>;
}

export function CreateProjectModal(props: CreateProjectModalProps) {
  if (!props.open) return null;
  return <CreateProjectModalInner {...props} />;
}

function CreateProjectModalInner({
  initialFiles,
  onClose,
  onCreateVideoProject,
  onCreateImageProject,
}: CreateProjectModalProps) {
  const videoInputRef = useRef<HTMLInputElement | null>(null);
  const imageInputRef = useRef<HTMLInputElement | null>(null);

  const initialHasVideo = Boolean(initialFiles?.some((f) => f.type.startsWith('video/')));
  const initialHasImages = Boolean(initialFiles?.some((f) => f.type.startsWith('image/')));

  const [mode, setMode] = useState<ProjectType>(
    initialHasImages && !initialHasVideo ? 'images' : 'video',
  );
  const [projectName, setProjectName] = useState('');
  const [isInspecting, setIsInspecting] = useState(
    Boolean(initialFiles && initialFiles.length > 0),
  );
  const [isCreating, setIsCreating] = useState(false);
  const [isDragOver, setIsDragOver] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [videoDraft, setVideoDraft] = useState<PendingVideoDraft | null>(null);
  const [intervalSeconds, setIntervalSeconds] = useState(DEFAULT_INTERVAL_SECONDS);

  const [stagedImages, setStagedImages] = useState<StagedImageItem[]>([]);
  const [slideDuration, setSlideDuration] = useState(DEFAULT_IMAGE_SLIDE_DURATION);

  const ingestFiles = async (files: File[], preferredMode?: ProjectType) => {
    if (files.length === 0) return;
    setError(null);
    const activeMode = preferredMode ?? mode;
    const videoFile = files.find((f) => f.type.startsWith('video/'));
    const imageFiles = files.filter((f) => f.type.startsWith('image/'));

    if (videoFile && (activeMode === 'video' || imageFiles.length === 0)) {
      setMode('video');
      setIsInspecting(true);
      try {
        const detected = await inspectVideoBlob(videoFile, 16);
        const autoName =
          videoFile.name.replace(/\.[^/.]+$/, '').trim() || 'Untitled Video';
        setVideoDraft({
          file: videoFile,
          name: autoName,
          duration: detected.duration,
          width: detected.width,
          height: detected.height,
          size: videoFile.size,
          mimeType: videoFile.type || 'video/mp4',
          posterDataUrl: detected.posterDataUrl,
          filmstripFrames: detected.filmstripFrames,
        });
        setProjectName((prev) => prev.trim() || autoName);
        const presets = getSmartIntervalPresets(detected.duration);
        setIntervalSeconds(presets[0] ?? DEFAULT_INTERVAL_SECONDS);
      } catch (err) {
        setError(
          err instanceof Error ? err.message : 'Unable to inspect video file.',
        );
      } finally {
        setIsInspecting(false);
      }
      return;
    }

    if (imageFiles.length > 0) {
      setMode('images');
      setIsInspecting(true);
      try {
        const inspected = await inspectImageFiles(imageFiles);
        setStagedImages((prev) => [...prev, ...inspected]);
        setProjectName(
          (prev) =>
            prev.trim() ||
            (inspected.length === 1
              ? inspected[0].name
              : `${inspected[0].name} Reel`),
        );
      } catch (err) {
        setError(
          err instanceof Error ? err.message : 'Unable to inspect image files.',
        );
      } finally {
        setIsInspecting(false);
      }
      return;
    }

    setError('Please choose a video file (MP4, WebM, MOV) or images (PNG, JPG, WebP).');
  };

  useEffect(() => {
    if (!initialFiles || initialFiles.length === 0) return;
    let cancelled = false;
    const videoFile = initialFiles.find((f) => f.type.startsWith('video/'));
    const imageFiles = initialFiles.filter((f) => f.type.startsWith('image/'));

    const run = async () => {
      try {
        if (videoFile) {
          const detected = await inspectVideoBlob(videoFile, 16);
          if (cancelled) return;
          const autoName =
            videoFile.name.replace(/\.[^/.]+$/, '').trim() || 'Untitled Video';
          setVideoDraft({
            file: videoFile,
            name: autoName,
            duration: detected.duration,
            width: detected.width,
            height: detected.height,
            size: videoFile.size,
            mimeType: videoFile.type || 'video/mp4',
            posterDataUrl: detected.posterDataUrl,
            filmstripFrames: detected.filmstripFrames,
          });
          setProjectName((prev) => prev.trim() || autoName);
          const presets = getSmartIntervalPresets(detected.duration);
          setIntervalSeconds(presets[0] ?? DEFAULT_INTERVAL_SECONDS);
        } else if (imageFiles.length > 0) {
          const inspected = await inspectImageFiles(imageFiles);
          if (cancelled) return;
          setStagedImages(inspected);
          setProjectName(
            (prev) =>
              prev.trim() ||
              (inspected.length === 1
                ? inspected[0].name
                : `${inspected[0].name} Reel`),
          );
        } else if (!cancelled) {
          setError('Please choose a video file (MP4, WebM, MOV) or images (PNG, JPG, WebP).');
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Unable to inspect dropped files.');
        }
      } finally {
        if (!cancelled) setIsInspecting(false);
      }
    };

    void run();
    return () => {
      cancelled = true;
    };
  }, [initialFiles]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isCreating) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isCreating, onClose]);

  const moveImage = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= stagedImages.length) return;
    setStagedImages((prev) => {
      const next = [...prev];
      const [item] = next.splice(index, 1);
      next.splice(target, 0, item);
      return next;
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const trimmedName = projectName.trim();

    if (mode === 'video') {
      if (!videoDraft) {
        setError('Upload a video file to create a video project.');
        return;
      }
      setIsCreating(true);
      try {
        await onCreateVideoProject(
          trimmedName || videoDraft.name,
          videoDraft,
          Math.max(0.5, intervalSeconds),
        );
        onClose();
      } catch (err) {
        setError(
          err instanceof Error ? err.message : 'Failed to create video project.',
        );
      } finally {
        setIsCreating(false);
      }
      return;
    }

    if (stagedImages.length === 0) {
      setError('Upload at least one image to create an image slideshow project.');
      return;
    }
    setIsCreating(true);
    try {
      await onCreateImageProject(
        trimmedName || stagedImages[0].name || 'Untitled Image Project',
        stagedImages,
        Math.max(0.5, slideDuration),
      );
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to create image project.',
      );
    } finally {
      setIsCreating(false);
    }
  };

  const canSubmit =
    !isInspecting &&
    !isCreating &&
    (mode === 'video' ? videoDraft !== null : stagedImages.length > 0);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="create-project-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
      onClick={() => {
        if (!isCreating) onClose();
      }}
    >
      <input
        ref={videoInputRef}
        type="file"
        accept="video/*"
        className="hidden"
        onChange={(e) => {
          const files = Array.from(e.target.files ?? []);
          if (files.length > 0) void ingestFiles(files);
          e.target.value = '';
        }}
      />
      <input
        ref={imageInputRef}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={(e) => {
          const files = Array.from(e.target.files ?? []);
          if (files.length > 0) void ingestFiles(files);
          e.target.value = '';
        }}
      />

      <form
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-white/12 bg-[#12151C] shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-white/8 bg-[#0E1117] px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-500/15 text-amber-400">
              <FolderPlus className="h-4 w-4" aria-hidden="true" />
            </div>
            <div>
              <h2
                id="create-project-title"
                className="font-display text-base font-semibold text-[#F3F5F8]"
              >
                Create New Project
              </h2>
              <p className="text-xs text-[#8E96A8]">
                Name your project, then upload a video or one or more images.
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={isCreating}
            aria-label="Close create project dialog"
            onClick={onClose}
            className="rounded-lg p-1.5 text-[#8E96A8] transition-colors hover:bg-white/8 hover:text-[#F3F5F8] cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-5">
          {error && (
            <div className="rounded-lg border border-red-500/35 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-200">
              {error}
            </div>
          )}

          <div>
            <label
              htmlFor="new-project-name"
              className="block text-xs font-medium text-[#C5CCDB]"
            >
              Project Name
            </label>
            <input
              id="new-project-name"
              type="text"
              autoFocus
              value={projectName}
              onChange={(e) => setProjectName(e.target.value)}
              placeholder="e.g. Product Explainer, Launch Demo, Architecture Deck"
              className="mt-1.5 w-full rounded-lg border border-white/12 bg-[#0B0D11] px-3.5 py-2.5 text-sm text-[#F3F5F8] placeholder-[#5A6275] focus:border-amber-400 focus:outline-none"
            />
          </div>

          <div>
            <span className="block text-xs font-medium text-[#C5CCDB]">
              Project Media
            </span>
            <div className="mt-1.5 grid grid-cols-2 gap-2 rounded-xl border border-white/8 bg-[#0B0D11] p-1">
              <button
                type="button"
                onClick={() => setMode('video')}
                className={`flex items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-medium transition-colors cursor-pointer ${
                  mode === 'video'
                    ? 'bg-amber-500/18 text-amber-300 ring-1 ring-amber-400/40'
                    : 'text-[#8E96A8] hover:text-[#F3F5F8]'
                }`}
              >
                <Film className="h-3.5 w-3.5" aria-hidden="true" />
                Video File
              </button>
              <button
                type="button"
                onClick={() => setMode('images')}
                className={`flex items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-medium transition-colors cursor-pointer ${
                  mode === 'images'
                    ? 'bg-amber-500/18 text-amber-300 ring-1 ring-amber-400/40'
                    : 'text-[#8E96A8] hover:text-[#F3F5F8]'
                }`}
              >
                <Images className="h-3.5 w-3.5" aria-hidden="true" />
                Images to Video
              </button>
            </div>
          </div>

          {mode === 'video' ? (
            <CreateProjectVideoPanel
              videoDraft={videoDraft}
              intervalSeconds={intervalSeconds}
              isInspecting={isInspecting}
              isDragOver={isDragOver}
              onDragOverChange={setIsDragOver}
              onDropFiles={(files) => void ingestFiles(files)}
              onBrowseVideo={() => videoInputRef.current?.click()}
              onChangeIntervalSeconds={setIntervalSeconds}
            />
          ) : (
            <CreateProjectImagesPanel
              stagedImages={stagedImages}
              slideDuration={slideDuration}
              isInspecting={isInspecting}
              isDragOver={isDragOver}
              onDragOverChange={setIsDragOver}
              onDropFiles={(files) => void ingestFiles(files)}
              onBrowseImages={() => imageInputRef.current?.click()}
              onMoveImage={moveImage}
              onRemoveImage={(id) =>
                setStagedImages((prev) => prev.filter((item) => item.id !== id))
              }
              onChangeSlideDuration={setSlideDuration}
            />
          )}
        </div>

        <div className="flex items-center justify-end gap-2.5 border-t border-white/8 bg-[#0E1117] px-5 py-3.5">
          <Button
            type="button"
            variant="ghost"
            size="md"
            disabled={isCreating}
            onClick={onClose}
          >
            Cancel
          </Button>
          <Button type="submit" variant="primary" size="md" disabled={!canSubmit}>
            {isCreating ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                Creating...
              </>
            ) : (
              'Create Project'
            )}
          </Button>
        </div>
      </form>
    </div>
  );
}
