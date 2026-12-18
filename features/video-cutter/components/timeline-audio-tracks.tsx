'use client';

import { AlertTriangle, Film, Mic, Music, VolumeX } from 'lucide-react';
import type {
  BackgroundAudioTrack,
  TimelineSegment,
  VoiceoverAsset,
} from '../types/cutter.types';
import { formatShortDuration } from '../utils/timecode';

export function TimelineTrackHeaders() {
  return (
    <div className="hidden w-[92px] shrink-0 select-none flex-col border-r border-white/8 bg-[#0E1117]/80 px-2 pb-3 pt-3 sm:flex xl:w-[104px]">
      <div className="flex h-8 items-center border-b border-white/10 px-1 font-mono text-[10px] text-[#6E778A]">
        Tracks
      </div>
      <div className="flex h-24 flex-col justify-center gap-0.5 border-b border-white/6 px-1">
        <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#D5DBE8]">
          <Film className="h-3 w-3 text-amber-400" aria-hidden="true" />
          <span>V1</span>
        </div>
        <span className="text-[10px] text-[#7E879A]">Video Clips</span>
      </div>
      <div className="mt-1.5 flex h-10 flex-col justify-center px-1">
        <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#D5DBE8]">
          <Mic className="h-3 w-3 text-teal-400" aria-hidden="true" />
          <span>A1</span>
        </div>
        <span className="text-[10px] text-[#7E879A]">Voiceover</span>
      </div>
      <div className="mt-1 flex h-8 items-center gap-1.5 px-1 text-[11px] font-medium text-[#9EA7B8]">
        <Music className="h-3 w-3 text-indigo-400" aria-hidden="true" />
        <span>A2</span>
        <span className="truncate text-[10px] font-normal text-[#7E879A]">
          Audio
        </span>
      </div>
    </div>
  );
}

export interface TimelineAudioTracksProps {
  duration: number;
  trackSpan: number;
  segments: TimelineSegment[];
  voiceovers: Record<string, VoiceoverAsset>;
  backgroundAudio: BackgroundAudioTrack | null;
  selectedSegmentIds: string[];
  onSelectClipVoiceover: (segment: TimelineSegment) => void;
  onOpenBackgroundAudio: () => void;
}

const WAVE_BARS = [
  34, 72, 52, 90, 64, 42, 82, 58, 76, 40, 88, 54, 68, 46, 84, 60, 74, 38,
];

export function TimelineAudioTracks({
  duration,
  trackSpan,
  segments,
  voiceovers,
  backgroundAudio,
  selectedSegmentIds,
  onSelectClipVoiceover,
  onOpenBackgroundAudio,
}: TimelineAudioTracksProps) {
  const safeSpan = Math.max(0.5, trackSpan);
  const contentWidthPct = Math.min(100, (duration / safeSpan) * 100);
  const hasAnyVoiceoverOrScript = segments.some(
    (seg) => Boolean(voiceovers[seg.id]) || Boolean(seg.voiceoverScript?.trim()),
  );
  const firstSelected =
    segments.find((s) => selectedSegmentIds.includes(s.id)) ?? segments[0];

  return (
    <div className="mt-1.5 space-y-1">
      {/* A1 Voiceover Track (always visible for consistent NLE multi-track layout) */}
      <div className="relative h-10 w-full overflow-hidden rounded-md border border-white/8 bg-[#0A0D13]">
        {!hasAnyVoiceoverOrScript ? (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              if (firstSelected) onSelectClipVoiceover(firstSelected);
            }}
            className="flex h-full w-full items-center gap-2 px-2.5 text-left text-[11px] text-[#646D82] transition-colors hover:bg-white/[0.03] hover:text-[#A8B0C2] cursor-pointer"
          >
            <Mic className="h-3 w-3 shrink-0 opacity-75" aria-hidden="true" />
            <span className="truncate">
              No voiceovers yet (use AI Director or click a clip to record)
            </span>
          </button>
        ) : (
          segments.map((segment) => {
            const vo = voiceovers[segment.id];
            const hasScriptOnly = !vo && Boolean(segment.voiceoverScript?.trim());
            if (!vo && !hasScriptOnly) return null;

            const leftPct = (segment.startTime / safeSpan) * 100;
            const clipDuration = segment.endTime - segment.startTime;
            const clipWidthPct = (clipDuration / safeSpan) * 100;
            const isOverflow = Boolean(vo && vo.duration > clipDuration + 0.15);
            const isSelected = selectedSegmentIds.includes(segment.id);

            return (
              <button
                key={`vo-${segment.id}`}
                type="button"
                style={{ left: `${leftPct}%`, width: `${clipWidthPct}%` }}
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectClipVoiceover(segment);
                }}
                title={
                  vo
                    ? `${segment.title} · ${vo.source === 'recorded' ? 'Mic Recording' : vo.source === 'uploaded' ? vo.label || 'Audio' : vo.voice} (${formatShortDuration(vo.duration)})`
                    : `${segment.title} · Draft script (not generated yet)`
                }
                className={`absolute top-0.5 bottom-0.5 flex items-center justify-between overflow-hidden rounded px-1.5 text-left transition-colors cursor-pointer ${
                  vo
                    ? isOverflow
                      ? 'border border-amber-400/70 bg-amber-500/20 text-amber-200 hover:bg-amber-500/30'
                      : isSelected
                        ? 'border border-teal-400/85 bg-teal-500/25 text-teal-100'
                        : 'border border-teal-500/40 bg-teal-500/15 text-teal-200 hover:bg-teal-500/25'
                    : 'border border-dashed border-white/20 bg-white/[0.04] text-[#9EA6B8] hover:bg-white/[0.08]'
                }`}
              >
                <div className="flex min-w-0 items-center gap-1">
                  {isOverflow ? (
                    <AlertTriangle
                      className="h-3 w-3 shrink-0 text-amber-300"
                      aria-hidden="true"
                    />
                  ) : (
                    <Mic
                      className="h-2.5 w-2.5 shrink-0 opacity-80"
                      aria-hidden="true"
                    />
                  )}
                  <span className="truncate text-[10px] font-medium">
                    {vo
                      ? `${vo.source === 'recorded' ? 'Mic' : vo.source === 'uploaded' ? vo.label || 'Audio' : vo.voice} · ${formatShortDuration(vo.duration)}`
                      : 'Draft script'}
                  </span>
                </div>

                {vo && (
                  <div
                    aria-hidden="true"
                    className="ml-1.5 hidden h-5 shrink-0 items-center gap-[1.5px] opacity-70 sm:flex"
                  >
                    {WAVE_BARS.map((height, idx) => (
                      <span
                        key={idx}
                        style={{ height: `${height}%` }}
                        className={`w-[2px] rounded-full ${
                          isOverflow ? 'bg-amber-300' : 'bg-teal-300'
                        }`}
                      />
                    ))}
                  </div>
                )}
              </button>
            );
          })
        )}
      </div>

      {/* A2 Background Audio Track (always visible) */}
      <div className="relative h-8 w-full overflow-hidden rounded-md border border-white/8 bg-[#0A0D13]">
        {backgroundAudio ? (
          <button
            type="button"
            style={{ width: `${contentWidthPct}%` }}
            onClick={onOpenBackgroundAudio}
            className={`relative flex h-full items-center justify-between overflow-hidden rounded-md border-r px-2.5 text-left text-[11px] transition-colors cursor-pointer ${
              backgroundAudio.muted
                ? 'border-white/8 bg-[#0A0D13] text-[#6C7589]'
                : 'border-indigo-500/35 bg-indigo-500/14 text-indigo-200 hover:bg-indigo-500/20'
            }`}
          >
            <span className="flex min-w-0 items-center gap-1.5">
              {backgroundAudio.muted ? (
                <VolumeX className="h-3 w-3 shrink-0" aria-hidden="true" />
              ) : (
                <Music className="h-3 w-3 shrink-0" aria-hidden="true" />
              )}
              <span className="truncate font-medium">
                {backgroundAudio.fileName}
              </span>
            </span>
            <span className="shrink-0 font-mono text-[10px] tabular-nums opacity-80">
              {backgroundAudio.muted
                ? 'Muted'
                : `${Math.round(backgroundAudio.volume * 100)}%`}
            </span>
          </button>
        ) : (
          <button
            type="button"
            onClick={onOpenBackgroundAudio}
            className="flex h-full w-full items-center gap-2 px-2.5 text-left text-[11px] text-[#646D82] transition-colors hover:bg-white/[0.03] hover:text-[#A8B0C2] cursor-pointer"
          >
            <Music className="h-3 w-3 shrink-0 opacity-75" aria-hidden="true" />
            <span className="truncate">
              Background Audio (click to add music track)
            </span>
          </button>
        )}
      </div>
    </div>
  );
}
