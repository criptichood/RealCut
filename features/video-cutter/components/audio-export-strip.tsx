'use client';

import { useState } from 'react';
import { Archive, FileText, Loader2, Volume2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  downloadAlignedVoiceoverWav,
  downloadAudioPackZip,
  downloadSrtTranscript,
} from '../services/audio-export';
import type {
  BackgroundAudioTrack,
  TimelineSegment,
  VoiceoverAsset,
} from '../types/cutter.types';

export interface AudioExportStripProps {
  projectName: string;
  projectDuration: number;
  segments: TimelineSegment[];
  voiceovers: Record<string, VoiceoverAsset>;
  backgroundAudio: BackgroundAudioTrack | null;
  disabled?: boolean;
  compact?: boolean;
}

export function AudioExportStrip({
  projectName,
  projectDuration,
  segments,
  voiceovers,
  backgroundAudio,
  disabled = false,
  compact = false,
}: AudioExportStripProps) {
  const [busyMode, setBusyMode] = useState<'zip' | 'wav' | null>(null);

  const activeSegments = segments.filter((s) => s.enabled);
  const voicedCount = activeSegments.filter((s) =>
    Boolean(voiceovers[s.id]),
  ).length;
  const scriptedCount = activeSegments.filter((s) =>
    Boolean(s.voiceoverScript?.trim()),
  ).length;

  if (voicedCount === 0 && scriptedCount === 0) return null;

  const isBusy = disabled || busyMode !== null;

  const handleZip = async () => {
    setBusyMode('zip');
    try {
      await downloadAudioPackZip({
        projectName,
        segments,
        voiceovers,
        backgroundAudio,
        totalDuration: projectDuration,
      });
    } finally {
      setBusyMode(null);
    }
  };

  const handleWav = async () => {
    setBusyMode('wav');
    try {
      await downloadAlignedVoiceoverWav(
        projectName,
        segments,
        voiceovers,
        projectDuration,
      );
    } finally {
      setBusyMode(null);
    }
  };

  if (compact) {
    return (
      <div className="border-t border-white/8 bg-[#0E121A] px-3.5 py-2.5">
        <p className="mb-1.5 text-[10px] font-medium text-[#8E96A8]">
          Export Separate Audio &amp; Transcript
        </p>
        <div className="grid grid-cols-3 gap-1.5">
          <Button
            variant="secondary"
            size="sm"
            disabled={voicedCount === 0 || isBusy}
            onClick={() => void handleZip()}
            title="Download separate clip audio files, aligned WAV, and SRT transcript as ZIP"
            className="h-7.5 px-1.5 text-[11px]"
          >
            {busyMode === 'zip' ? (
              <Loader2 className="h-3 w-3 animate-spin" />
            ) : (
              <Archive className="h-3 w-3 text-teal-300" />
            )}
            Audio .zip
          </Button>
          <Button
            variant="secondary"
            size="sm"
            disabled={voicedCount === 0 || isBusy}
            onClick={() => void handleWav()}
            title="Download one timeline-aligned WAV voiceover track"
            className="h-7.5 px-1.5 text-[11px]"
          >
            {busyMode === 'wav' ? (
              <Loader2 className="h-3 w-3 animate-spin" />
            ) : (
              <Volume2 className="h-3 w-3 text-amber-300" />
            )}
            Full .wav
          </Button>
          <Button
            variant="secondary"
            size="sm"
            disabled={scriptedCount === 0 || disabled}
            onClick={() =>
              downloadSrtTranscript(projectName, segments, voiceovers)
            }
            title="Download timecoded SRT transcript"
            className="h-7.5 px-1.5 text-[11px]"
          >
            <FileText className="h-3 w-3 text-[#C5CCDB]" />
            SRT
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-white/10 bg-[#141923] px-3 py-2">
      <span className="text-[11px] font-medium text-[#C5CCDB]">
        Separate Audio &amp; Transcript ({voicedCount} voiceovers)
      </span>
      <div className="flex flex-wrap items-center gap-1.5">
        <Button
          variant="secondary"
          size="sm"
          disabled={voicedCount === 0 || isBusy}
          onClick={() => void handleZip()}
          className="h-7 px-2.5 text-[11px]"
        >
          {busyMode === 'zip' ? (
            <Loader2 className="h-3 w-3 animate-spin" />
          ) : (
            <Archive className="h-3 w-3 text-teal-300" />
          )}
          Audio Pack (.zip)
        </Button>
        <Button
          variant="secondary"
          size="sm"
          disabled={voicedCount === 0 || isBusy}
          onClick={() => void handleWav()}
          className="h-7 px-2.5 text-[11px]"
        >
          {busyMode === 'wav' ? (
            <Loader2 className="h-3 w-3 animate-spin" />
          ) : (
            <Volume2 className="h-3 w-3 text-amber-300" />
          )}
          Aligned .wav
        </Button>
        <Button
          variant="secondary"
          size="sm"
          disabled={scriptedCount === 0 || disabled}
          onClick={() =>
            downloadSrtTranscript(projectName, segments, voiceovers)
          }
          className="h-7 px-2.5 text-[11px]"
        >
          <FileText className="h-3 w-3 text-[#C5CCDB]" />
          SRT
        </Button>
      </div>
    </div>
  );
}
