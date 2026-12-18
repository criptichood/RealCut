'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Download,
  Film,
  Music,
  Pencil,
  Play,
  Search,
  Sparkles,
  Square,
  Trash2,
  Upload,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import type {
  BackgroundAudioTrack,
  SavedMusicTrack,
  VideoProject,
} from '../types/cutter.types';
import { formatFileSize, formatTimecode } from '../utils/timecode';

export interface BackgroundAudioLibraryViewProps {
  tracks: SavedMusicTrack[];
  activeProject: VideoProject | null;
  activeBackgroundAudio: BackgroundAudioTrack | null;
  onUploadTrack: (file: File) => Promise<SavedMusicTrack | null>;
  onApplyToProject: (track: SavedMusicTrack) => Promise<void>;
  onRenameTrack: (id: string, title: string) => Promise<void>;
  onDeleteTrack: (id: string) => Promise<void>;
  onOpenEditor: () => void;
}

type SourceFilter = 'all' | 'ai-lyria' | 'uploaded';

function sourceLabel(track: SavedMusicTrack): string {
  if (track.source === 'ai-lyria') {
    return track.model === 'lyria-4' ? 'Lyria 4 AI' : 'Lyria 3 Clip';
  }
  if (track.source === 'builtin-bed') return 'Free Bed';
  return 'Uploaded';
}

export function BackgroundAudioLibraryView({
  tracks,
  activeProject,
  activeBackgroundAudio,
  onUploadTrack,
  onApplyToProject,
  onRenameTrack,
  onDeleteTrack,
  onOpenEditor,
}: BackgroundAudioLibraryViewProps) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<SourceFilter>('all');
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [playProgress, setPlayProgress] = useState(0);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [appliedId, setAppliedId] = useState<string | null>(null);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioUrlRef = useRef<string | null>(null);
  const uploadInputRef = useRef<HTMLInputElement | null>(null);

  const stopPlayback = () => {
    audioRef.current?.pause();
    audioRef.current = null;
    if (audioUrlRef.current) {
      URL.revokeObjectURL(audioUrlRef.current);
      audioUrlRef.current = null;
    }
    setPlayingId(null);
    setPlayProgress(0);
  };

  useEffect(() => () => stopPlayback(), []);

  const filteredTracks = useMemo(() => {
    const q = query.trim().toLowerCase();
    return tracks.filter((track) => {
      if (filter !== 'all' && track.source !== filter) return false;
      if (!q) return true;
      return (
        track.title.toLowerCase().includes(q) ||
        (track.prompt ?? '').toLowerCase().includes(q) ||
        (track.sourceProjectName ?? '').toLowerCase().includes(q)
      );
    });
  }, [filter, query, tracks]);

  const totalBytes = useMemo(
    () => tracks.reduce((sum, t) => sum + (t.blob?.size ?? t.size ?? 0), 0),
    [tracks],
  );

  const handleTogglePlay = async (track: SavedMusicTrack) => {
    if (playingId === track.id) {
      stopPlayback();
      return;
    }
    stopPlayback();
    try {
      const url = URL.createObjectURL(track.blob);
      audioUrlRef.current = url;
      const audio = new Audio(url);
      audio.volume = 0.8;
      audio.ontimeupdate = () => {
        if (audio.duration > 0) {
          setPlayProgress(Math.min(1, audio.currentTime / audio.duration));
        }
      };
      audio.onended = () => stopPlayback();
      audioRef.current = audio;
      setPlayingId(track.id);
      await audio.play();
    } catch {
      stopPlayback();
    }
  };

  const handleDownload = (track: SavedMusicTrack) => {
    const url = URL.createObjectURL(track.blob);
    const a = document.createElement('a');
    a.href = url;
    const ext = track.mimeType.includes('wav') ? 'wav' : 'mp3';
    const safeName = track.title.replace(/[^\w\s-]/g, '').trim() || 'background-audio';
    a.download = track.fileName.includes('.') ? track.fileName : `${safeName}.${ext}`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleApply = async (track: SavedMusicTrack) => {
    await onApplyToProject(track);
    setAppliedId(track.id);
    window.setTimeout(() => setAppliedId(null), 1600);
  };

  const handleCommitRename = async (trackId: string) => {
    await onRenameTrack(trackId, editTitle);
    setEditingId(null);
  };

  return (
    <div className="mx-auto max-w-[1280px] px-4 py-6 sm:px-6 lg:py-8">
      <input
        ref={uploadInputRef}
        type="file"
        accept="audio/*"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) void onUploadTrack(file);
          e.target.value = '';
        }}
      />

      {/* Page Header */}
      <div className="flex flex-col gap-4 border-b border-white/8 pb-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-indigo-400/25 bg-indigo-500/15 text-indigo-300">
              <Music className="h-4.5 w-4.5" aria-hidden="true" />
            </div>
            <div>
              <h1 className="font-display text-xl font-bold text-[#F3F5F8]">
                Background Audio
              </h1>
              <p className="text-xs text-[#8E96A8]">
                Reusable local library of AI-generated instrumental beats and uploaded music tracks ({tracks.length} saved · {formatFileSize(totalBytes)})
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {activeProject && (
            <Button variant="secondary" size="sm" onClick={onOpenEditor}>
              <Film className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
              Back to {activeProject.name}
            </Button>
          )}
          <Button
            variant="primary"
            size="sm"
            onClick={() => uploadInputRef.current?.click()}
          >
            <Upload className="h-3.5 w-3.5" aria-hidden="true" />
            Upload Audio Track
          </Button>
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="inline-flex rounded-lg border border-white/10 bg-[#12151C] p-0.5">
          {(
            [
              { id: 'all', label: `All (${tracks.length})` },
              {
                id: 'ai-lyria',
                label: `Lyria AI (${tracks.filter((t) => t.source === 'ai-lyria').length})`,
              },
              {
                id: 'uploaded',
                label: `Uploaded (${tracks.filter((t) => t.source === 'uploaded').length})`,
              },
            ] as Array<{ id: SourceFilter; label: string }>
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                filter === tab.id
                  ? 'bg-indigo-500/20 text-indigo-200'
                  : 'text-[#8E96A8] hover:text-[#F3F5F8]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-72">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#6F788C]"
            aria-hidden="true"
          />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search tracks or prompts..."
            className="w-full rounded-lg border border-white/10 bg-[#12151C] py-2 pl-8 pr-3 text-xs text-[#F3F5F8] placeholder:text-[#6F788C] focus:border-indigo-400/50 focus:outline-none"
          />
        </div>
      </div>

      {/* Saved Tracks Grid */}
      {filteredTracks.length === 0 ? (
        <div className="mt-10 rounded-xl border border-dashed border-white/12 bg-[#12151C]/60 px-6 py-14 text-center">
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl border border-indigo-400/25 bg-indigo-500/10 text-indigo-300">
            <Sparkles className="h-5 w-5" aria-hidden="true" />
          </div>
          <h2 className="mt-4 font-display text-base font-semibold text-[#F3F5F8]">
            {tracks.length === 0
              ? 'No saved background audio yet'
              : 'No matching audio tracks'}
          </h2>
          <p className="mx-auto mt-1.5 max-w-md text-xs leading-relaxed text-[#8E96A8]">
            {tracks.length === 0
              ? 'Every instrumental beat you generate with Lyria 4 or upload in the editor is automatically saved here in local IndexedDB so you can reuse it across any video project.'
              : 'Try clearing your search or switching filter tabs.'}
          </p>
          <div className="mt-5 flex justify-center gap-2">
            {activeProject && (
              <Button variant="primary" size="sm" onClick={onOpenEditor}>
                Open Editor Music Studio
              </Button>
            )}
            <Button
              variant="secondary"
              size="sm"
              onClick={() => uploadInputRef.current?.click()}
            >
              <Upload className="h-3.5 w-3.5" aria-hidden="true" />
              Upload Audio
            </Button>
          </div>
        </div>
      ) : (
        <div className="mt-5 grid gap-3 md:grid-cols-2">
          {filteredTracks.map((track) => {
            const isPlaying = playingId === track.id;
            const isAppliedOnCurrent =
              activeProject !== null &&
              activeBackgroundAudio?.libraryTrackId === track.id;

            return (
              <div
                key={track.id}
                className={`rounded-xl border p-4 transition-colors ${
                  isAppliedOnCurrent
                    ? 'border-indigo-400/45 bg-[#151A26]'
                    : 'border-white/8 bg-[#12151C]'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 flex-1 items-start gap-3">
                    <button
                      type="button"
                      onClick={() => void handleTogglePlay(track)}
                      aria-label={isPlaying ? `Stop ${track.title}` : `Play ${track.title}`}
                      className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border transition-colors cursor-pointer ${
                        isPlaying
                          ? 'border-amber-400/50 bg-amber-500/20 text-amber-300'
                          : 'border-indigo-400/30 bg-indigo-500/15 text-indigo-200 hover:bg-indigo-500/25'
                      }`}
                    >
                      {isPlaying ? (
                        <Square className="h-3.5 w-3.5" />
                      ) : (
                        <Play className="h-3.5 w-3.5" />
                      )}
                    </button>

                    <div className="min-w-0 flex-1">
                      {editingId === track.id ? (
                        <div className="flex items-center gap-1.5">
                          <input
                            type="text"
                            autoFocus
                            value={editTitle}
                            onChange={(e) => setEditTitle(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') void handleCommitRename(track.id);
                              if (e.key === 'Escape') setEditingId(null);
                            }}
                            onBlur={() => void handleCommitRename(track.id)}
                            className="w-full rounded border border-indigo-400/50 bg-[#0E1117] px-2 py-1 text-xs text-[#F3F5F8] focus:outline-none"
                          />
                        </div>
                      ) : (
                        <div className="flex items-center gap-1.5">
                          <h3 className="truncate text-sm font-semibold text-[#F3F5F8]">
                            {track.title}
                          </h3>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingId(track.id);
                              setEditTitle(track.title);
                            }}
                            aria-label={`Rename ${track.title}`}
                            className="rounded p-1 text-[#6F788C] hover:bg-white/8 hover:text-[#F3F5F8] cursor-pointer"
                          >
                            <Pencil className="h-3 w-3" />
                          </button>
                        </div>
                      )}

                      <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 font-mono text-[11px] text-[#8E96A8]">
                        <span className="rounded bg-indigo-500/15 px-1.5 py-0.5 text-[10px] text-indigo-300">
                          {sourceLabel(track)}
                        </span>
                        <span>{formatTimecode(track.duration)}</span>
                        <span>{formatFileSize(track.blob?.size ?? track.size)}</span>
                        {track.sourceProjectName && (
                          <span className="truncate text-[#6F788C]">
                            from {track.sourceProjectName}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                </div>

                {track.prompt && (
                  <p className="mt-2.5 line-clamp-2 text-xs leading-relaxed text-[#9AA2B5]">
                    {track.prompt}
                  </p>
                )}

                {isPlaying && (
                  <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                    <div
                      className="h-full bg-indigo-400 transition-all duration-150"
                      style={{ width: `${Math.round(playProgress * 100)}%` }}
                    />
                  </div>
                )}

                <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 border-t border-white/6 pt-3">
                  <div className="flex items-center gap-1.5">
                    {activeProject && (
                      <button
                        type="button"
                        onClick={() => void handleApply(track)}
                        className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                          isAppliedOnCurrent || appliedId === track.id
                            ? 'bg-emerald-500/20 text-emerald-200'
                            : 'bg-indigo-500 text-white hover:bg-indigo-400'
                        }`}
                      >
                        <Check className="h-3.5 w-3.5" />
                        <span>
                          {isAppliedOnCurrent
                            ? `Active on ${activeProject.name}`
                            : appliedId === track.id
                              ? 'Applied!'
                              : `Use in ${activeProject.name}`}
                        </span>
                      </button>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleDownload(track)}
                      className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-[#171B24] px-2.5 py-1.5 text-xs font-medium text-[#D5DBE8] hover:border-white/20 hover:text-white cursor-pointer"
                    >
                      <Download className="h-3.5 w-3.5" />
                      <span>Download</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (playingId === track.id) stopPlayback();
                        void onDeleteTrack(track.id);
                      }}
                      aria-label={`Delete ${track.title}`}
                      className="rounded-lg border border-white/10 bg-[#171B24] p-1.5 text-[#8E96A8] hover:border-red-500/35 hover:bg-red-500/15 hover:text-red-300 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
