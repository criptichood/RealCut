'use client';

import {
  ArrowLeft,
  Check,
  Download,
  Music,
  PanelLeft,
  PanelRight,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { SaveStatus } from '../hooks/use-segment-history';
import { formatFileSize, formatTimecode } from '../utils/timecode';

export interface EditorHeaderProps {
  projectName: string;
  width: number;
  height: number;
  duration: number;
  fileSize: number;
  enabledSegmentCount: number;
  totalSegmentCount: number;
  savedMusicCount: number;
  isCutting: boolean;
  saveStatus: SaveStatus;
  showShotsRail: boolean;
  showVoiceoverRail: boolean;
  onToggleShotsRail: () => void;
  onToggleVoiceoverRail: () => void;
  onOpenBackgroundAudioLibrary: () => void;
  onBack: () => void;
  onOpenExport: () => void;
}

export function EditorHeader({
  projectName,
  width,
  height,
  duration,
  fileSize,
  enabledSegmentCount,
  totalSegmentCount,
  savedMusicCount,
  isCutting,
  saveStatus,
  showShotsRail,
  showVoiceoverRail,
  onToggleShotsRail,
  onToggleVoiceoverRail,
  onOpenBackgroundAudioLibrary,
  onBack,
  onOpenExport,
}: EditorHeaderProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-white/8 bg-[#0E1117]/95 backdrop-blur-sm">
      <div className="mx-auto flex min-h-14 max-w-[1720px] items-center justify-between gap-4 px-3 py-2 sm:px-4">
        {/* Left Zone: Back + Project Identity & Video Specs */}
        <div className="flex min-w-0 items-center gap-3">
          <Button
            variant="ghost"
            size="sm"
            onClick={onBack}
            className="shrink-0 px-2.5 whitespace-nowrap"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Dashboard
          </Button>

          <button
            type="button"
            onClick={onOpenBackgroundAudioLibrary}
            title="Open saved Background Audio library"
            className="hidden items-center gap-1.5 rounded-lg border border-white/10 bg-[#141822] px-2.5 py-1.5 text-xs font-medium text-[#C5CCDC] transition-colors hover:border-indigo-400/40 hover:text-indigo-200 whitespace-nowrap md:inline-flex cursor-pointer"
          >
            <Music className="h-3.5 w-3.5 text-indigo-300" aria-hidden="true" />
            <span>Background Audio</span>
            {savedMusicCount > 0 && (
              <span className="rounded bg-indigo-500/20 px-1.5 py-0.5 font-mono text-[10px] tabular-nums text-indigo-200">
                {savedMusicCount}
              </span>
            )}
          </button>

          <span
            aria-hidden="true"
            className="hidden h-5 w-px bg-white/12 sm:block"
          />

          <div className="min-w-0">
            <div className="flex items-center gap-2.5">
              <h1 className="max-w-[180px] truncate font-display text-sm font-semibold text-[#F3F5F8] sm:max-w-[280px]">
                {projectName}
              </h1>
              <span
                aria-live="polite"
                className={`hidden items-center gap-1 text-[11px] whitespace-nowrap md:inline-flex ${
                  saveStatus === 'error'
                    ? 'text-red-400'
                    : saveStatus === 'saving'
                      ? 'text-amber-300'
                      : 'text-[#7E879A]'
                }`}
              >
                {saveStatus === 'saved' && (
                  <Check
                    className="h-3 w-3 text-emerald-400"
                    aria-hidden="true"
                  />
                )}
                {saveStatus === 'saving'
                  ? 'Saving...'
                  : saveStatus === 'error'
                    ? 'Save failed'
                    : 'Saved'}
              </span>
            </div>

            <div className="hidden items-center gap-1.5 font-mono text-[11px] tabular-nums text-[#7E879A] sm:flex">
              <span>
                {width}×{height}
              </span>
              <span aria-hidden="true">·</span>
              <span>{formatTimecode(duration)}</span>
              <span aria-hidden="true">·</span>
              <span>{formatFileSize(fileSize)}</span>
            </div>
          </div>
        </div>

        {/* Right Zone: Workspace Rail Toggles + Primary Export CTA */}
        <div className="flex shrink-0 items-center gap-2">
          <div className="hidden items-center gap-1 rounded-lg border border-white/10 bg-[#141822] p-0.5 lg:flex">
            <button
              type="button"
              onClick={onToggleShotsRail}
              title={showShotsRail ? 'Hide Shots panel' : 'Show Shots panel'}
              aria-label={showShotsRail ? 'Hide Shots panel' : 'Show Shots panel'}
              className={`flex h-7 items-center gap-1.5 rounded-md px-2 text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                showShotsRail
                  ? 'bg-white/10 text-[#F3F5F8]'
                  : 'text-[#8E96A8] hover:text-[#D5DBE8]'
              }`}
            >
              <PanelLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Shots</span>
            </button>
            <button
              type="button"
              onClick={onToggleVoiceoverRail}
              title={
                showVoiceoverRail
                  ? 'Hide AI Voiceover panel'
                  : 'Show AI Voiceover panel'
              }
              aria-label={
                showVoiceoverRail
                  ? 'Hide AI Voiceover panel'
                  : 'Show AI Voiceover panel'
              }
              className={`flex h-7 items-center gap-1.5 rounded-md px-2 text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                showVoiceoverRail
                  ? 'bg-teal-500/20 text-teal-200'
                  : 'text-[#8E96A8] hover:text-[#D5DBE8]'
              }`}
            >
              <PanelRight className="h-3.5 w-3.5" aria-hidden="true" />
              <span>AI Voiceover</span>
            </button>
          </div>

          <Button
            variant="primary"
            size="sm"
            disabled={isCutting || enabledSegmentCount === 0}
            onClick={onOpenExport}
            className="h-8.5 px-3.5 whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            Export ({enabledSegmentCount}/{totalSegmentCount})
          </Button>
        </div>
      </div>
    </header>
  );
}
